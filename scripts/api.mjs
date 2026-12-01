// A small client for the developing-country.org data API, used only at build time.
//
// With DC_API_KEY set (in the environment or in a git-ignored .env file) every call goes to the keyed,
// versioned API at https://api.developing-country.org/v1. Without a key it falls back to the platform's
// keyless routes, which serve the same rows: the table export at /api/tables and the public files that the
// /v1 spatial datasets list as their distributions. Every call is logged in `calls`, and the route used is
// written into the map's data so the app can say exactly where each number came from.
//
// The key is read here and sent only in the Authorization header. It is never written to any output file.

import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const V1 = 'https://api.developing-country.org/v1';
export const EXPLORE = 'https://explore.developing-country.org';
const KEYLESS_TABLES = `${EXPLORE}/api/tables`;

function readKey() {
  if (process.env.DC_API_KEY) return process.env.DC_API_KEY.trim();
  const envFile = new URL('../.env', import.meta.url);
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split('\n')) {
      const m = line.match(/^\s*DC_API_KEY\s*=\s*"?([^"\s]+)"?\s*$/);
      if (m) return m[1];
    }
  }
  return null;
}

const KEY = readKey();
export const MODE = KEY ? 'v1' : 'keyless';
export const calls = [];

const CACHE = new URL('../.cache/', import.meta.url).pathname;
mkdirSync(CACHE, { recursive: true });

async function get(url, { accept = 'application/json', keyed = false, binary = false } = {}) {
  const cacheFile = join(CACHE, createHash('sha1').update(url).digest('hex') + (binary ? '.bin' : '.txt'));
  if (process.env.OFFLINE && existsSync(cacheFile)) return binary ? readFileSync(cacheFile) : readFileSync(cacheFile, 'utf8');
  const headers = { Accept: accept, 'User-Agent': 'sri-lanka-civ build' };
  if (keyed && KEY) headers.Authorization = `Bearer ${KEY}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers });
    if (res.status === 429 && attempt < 5) {
      const wait = Number(res.headers.get('retry-after') || 5);
      console.warn(`  429 on ${url}; waiting ${wait}s`);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`${res.status} ${url}\n${body.slice(0, 400)}`);
    }
    const out = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    writeFileSync(cacheFile, out);
    return out;
  }
}

// RFC 4180 CSV → array of objects (all values strings; '' for missing).
export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const qs = (params) => {
  const s = new URLSearchParams(params).toString();
  return s ? `?${s}` : '';
};

// Rows of an Indicator Table, with the filters in `params` (the row grammar is the same on both routes).
// Values come back as strings or null, whichever route was used.
export async function rows(id, params = {}) {
  if (MODE === 'v1') {
    let url = `${V1}/datasets/${id}/rows${qs({ ...params, limit: 50000 })}`;
    const out = [];
    while (url) {
      const page = JSON.parse(await get(url, { keyed: true }));
      for (const r of page.data) out.push(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)])));
      url = page.links?.next || null;
    }
    calls.push({ dataset: id, route: `GET /v1/datasets/${id}/rows${qs(params)}`, rows: out.length });
    return out;
  }
  const url = `${KEYLESS_TABLES}/${id}.csv${qs(params)}`;
  const out = parseCSV(await get(url, { accept: 'text/csv' }));
  calls.push({ dataset: id, route: `GET /api/tables/${id}.csv${qs(params)}`, rows: out.length });
  return out;
}

// Dataset metadata: title, publisher, vintage, licence, citation, sources.
let catalogCache = null;
export async function describe(id, { spatialLayer } = {}) {
  if (MODE === 'v1') {
    const d = JSON.parse(await get(`${V1}/datasets/${id}`, { keyed: true })).data;
    return {
      id, kind: d.kind, title: d.title, publisher: d.publisher?.name, vintage: d.vintage,
      licence: d.licence?.label ?? null, licence_status: d.licence?.status ?? null,
      attribution: d.licence?.attribution ?? null, citation: d.citation ?? null,
      sources: (d.sources || []).map((s) => ({ name: s.name, publisher: s.publisher, url: s.url, vintage: s.vintage })),
      web: d.links?.web ?? `https://developing-country.org/data/${id}`,
      distributions: d.distributions || [],
    };
  }
  try {
    const m = JSON.parse(await get(`${KEYLESS_TABLES}/${id}`));
    return {
      id, kind: 'table', title: m.title, publisher: m.publisher, vintage: m.vintage ?? m.sources?.[0]?.vintage ?? null,
      licence: m.reuse?.label ?? null, licence_status: m.reuse?.status ?? null,
      attribution: m.reuse?.attribution ?? null, citation: m.citation ?? null,
      sources: (m.sources || []).map((s) => ({ name: s.name, publisher: s.publisher, url: s.url, vintage: s.vintage })),
      web: `https://developing-country.org/data/${id}`,
    };
  } catch {
    catalogCache ??= JSON.parse(await get(`${EXPLORE}/api/catalog`));
    const layer = catalogCache.layers.find((l) => l.id === (spatialLayer || id)) || catalogCache.layers.find((l) => l.dataset_ids?.includes(id));
    if (!layer) throw new Error(`no catalogue entry for ${id}`);
    return {
      id, kind: 'spatial', title: layer.title, publisher: layer.sources?.[0]?.publisher ?? layer.source, vintage: layer.vintage,
      licence: layer.licence ?? null, licence_status: layer.licence_status ?? null, attribution: null, citation: null,
      sources: (layer.sources || []).map((s) => ({ name: s.name, publisher: s.publisher, url: s.url, vintage: s.vintage })),
      web: `https://developing-country.org/data/${id}`,
    };
  }
}

// GeoJSON features of a spatial dataset. On /v1 this pages through /features; keyless it reads the dataset's
// public file (the same file /v1 lists under `distributions`).
export async function features(id, { layer, file, v1 = true }) {
  if (MODE === 'v1' && v1) {
    try {
      let url = `${V1}/datasets/${id}/features${qs({ ...(layer ? { layer } : {}), limit: 1000 })}`;
      const out = [];
      let meta = null;
      while (url) {
        const page = JSON.parse(await get(url, { keyed: true }));
        meta ??= page.meta;
        out.push(...page.features);
        url = page.links?.next || null;
      }
      calls.push({ dataset: id, route: `GET /v1/datasets/${id}/features${qs(layer ? { layer } : {})}`, rows: out.length });
      return out;
    } catch (e) {
      console.warn(`  /v1 features for ${id}${layer ? ` (${layer})` : ''} failed, reading its distribution file instead: ${e.message.split('\n')[0]}`);
    }
  }
  const url = `${EXPLORE}/data/${file}`;
  const json = JSON.parse(await get(url));
  const feats = json.features;
  calls.push({ dataset: id, route: `GET ${url.replace(EXPLORE, 'explore.developing-country.org')}`, rows: feats.length, note: v1 ? 'distribution file' : 'not served by /v1' });
  return feats;
}

// Raw bytes (terrain tiles named by the `hillshade` dataset).
export async function bytes(url) {
  return get(url, { binary: true, accept: 'image/png' });
}
