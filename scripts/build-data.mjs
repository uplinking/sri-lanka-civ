// Builds public/data/world.json: Sri Lanka on a hex grid, every number from the developing-country.org API.
//
//   node scripts/build-data.mjs        (or: bun scripts/build-data.mjs)
//   DC_API_KEY=dc_live_… node scripts/build-data.mjs     → calls /v1 (the key can also live in .env)
//   OFFLINE=1 node scripts/build-data.mjs                → reuse .cache/ without touching the network
//
// No dependencies: Node 20+ (fetch, zlib). The rules that turn data into game pieces are written next to the
// code that applies them, and repeated in the `rules` block of the output so the app can show them.

import { writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { rows, features, describe, bytes, MODE, calls } from './api.mjs';
import { makeGrid } from '../public/js/hex.js';

const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const round = (v, d = 0) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s-])\w/g, (m) => m.toUpperCase());

console.log(`Building with the ${MODE === 'v1' ? 'keyed /v1 API' : 'keyless export (no DC_API_KEY found)'}`);

// ---------------------------------------------------------------------------------------------------------
// 1. Districts (shapes) and GN divisions (people)
// ---------------------------------------------------------------------------------------------------------
const districtFeats = await features('demographics', { layer: 'district', file: 'demographics.geojson' });
// GN divisions are not served by /v1 (its `demographics` dataset has only a district layer), so they come from the
// public GN index file that the explorer itself loads. Listed as an API gap in the README.
const gnRaw = await features('demographics', { layer: 'gnd', file: 'gnd-index.json', v1: false });
const gns = gnRaw
  .map((f) => (f.properties ? { ...f.properties, lng: f.properties.lng ?? f.geometry?.coordinates?.[0], lat: f.properties.lat ?? f.geometry?.coordinates?.[1] } : f))
  .filter((g) => Number.isFinite(g.lat) && Number.isFinite(g.lng));
console.log(`  ${districtFeats.length} districts, ${gns.length} GN divisions`);

const districts = districtFeats.map((f) => ({
  id: f.properties.id, name: f.properties.name, province: f.properties.province || f.properties.parent,
  pop2024: f.properties.pop, pop2012: f.properties.pop_2012, area: f.properties.area,
  polys: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates),
}));
const provinces = [...new Set(districts.map((d) => d.province))].sort();

// Projection: Sri Lanka is small enough for an equirectangular projection at its mid-latitude, in km.
let W = 180, S = 90, E = -180, N = -90;
for (const d of districts) for (const p of d.polys) for (const [x, y] of p[0]) { W = Math.min(W, x); E = Math.max(E, x); S = Math.min(S, y); N = Math.max(N, y); }
const PAD = 70; // km of sea around the island
const LAT0 = (S + N) / 2;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KY = 110.57;
const proj = (lng, lat) => [(lng - W) * KX + PAD, (N - lat) * KY + PAD];
const unproj = (x, y) => [(x - PAD) / KX + W, N - (y - PAD) / KY];
const worldW = (E - W) * KX + 2 * PAD, worldH = (N - S) * KY + 2 * PAD;

const R = 3.2; // hex radius in km: a hex is ~27 km², close to the 0.05° land-cover cells
const grid = makeGrid({ radius: R, cols: Math.ceil(worldW / (Math.sqrt(3) * R)) + 1, rows: Math.ceil(worldH / (1.5 * R)) + 1 });
const HEX_AREA = 1.5 * Math.sqrt(3) * R * R;
console.log(`  grid ${grid.cols}×${grid.rows} hexes of ${HEX_AREA.toFixed(1)} km², world ${worldW.toFixed(0)}×${worldH.toFixed(0)} km`);

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const bboxes = districts.map((d) => {
  let b = [180, 90, -180, -90];
  for (const p of d.polys) for (const [x, y] of p[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b;
});
function districtAt(lng, lat) {
  for (let i = 0; i < districts.length; i++) {
    const b = bboxes[i];
    if (lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]) continue;
    for (const p of districts[i].polys) if (inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))) return i;
  }
  return -1;
}

// Seven sample points per hex: the centre and six at 60% of the radius.
const samplesOf = (i) => {
  const cx = grid.cx(i), cy = grid.cy(i), pts = [[cx, cy]];
  for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k; pts.push([cx + 0.6 * R * Math.cos(a), cy + 0.6 * R * Math.sin(a)]); }
  return pts.map(([x, y]) => unproj(x, y));
};

const n = grid.size;
const hexDistrict = new Int16Array(n).fill(-1);
const gnByHex = new Map();
for (const g of gns) {
  const [x, y] = proj(g.lng, g.lat);
  const i = grid.cellAt(x, y);
  if (i < 0) continue;
  if (!gnByHex.has(i)) gnByHex.set(i, []);
  gnByHex.get(i).push(g);
}
for (let i = 0; i < n; i++) {
  const hits = samplesOf(i).map(([lng, lat]) => districtAt(lng, lat)).filter((d) => d >= 0);
  // Land if most of the hex is inside a district, or if any GN division's centre falls in it (keeps thin
  // spits and islands such as Mannar, Kalpitiya and the Jaffna islands on the map).
  const hasPeople = gnByHex.has(i);
  if (hits.length >= 3 || (hasPeople && hits.length >= 1) || hasPeople) {
    const counts = {};
    for (const d of hits) counts[d] = (counts[d] || 0) + 1;
    let best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (best == null && hasPeople) best = districts.findIndex((d) => d.name === gnByHex.get(i)[0].district);
    if (best != null && best >= 0) hexDistrict[i] = Number(best);
  }
}
const land = [...hexDistrict].map((d) => d >= 0);
console.log(`  ${land.filter(Boolean).length} land hexes`);

// ---------------------------------------------------------------------------------------------------------
// 2. Land cover (ESA WorldCover 2021 via the API's land-cover-grid) → base terrain
// ---------------------------------------------------------------------------------------------------------
const lcFeats = await features('land-cover-grid', { layer: 'land_cover_cell', file: 'land-cover-grid.geojson' });
const CELL = 0.05;
const lcByCell = new Map();
for (const f of lcFeats) {
  const [r, c] = f.properties.grid_id.split(':').map(Number);
  lcByCell.set(`${r}:${c}`, f.properties.class_code);
}
const lcAt = (lng, lat) => lcByCell.get(`${Math.floor(lat / CELL)}:${Math.floor(lng / CELL)}`);
const LC_TERRAIN = { 10: 'forest', 20: 'scrub', 30: 'grassland', 40: 'farmland', 50: 'urban', 60: 'bare', 80: 'lake', 90: 'marsh', 95: 'mangrove' };
const LC_LABEL = { 10: 'Tree cover', 20: 'Shrubland', 30: 'Grassland', 40: 'Cropland', 50: 'Built-up', 60: 'Bare / sparse vegetation', 80: 'Permanent water bodies', 90: 'Herbaceous wetland', 95: 'Mangroves' };
const hexLC = new Int16Array(n);
for (let i = 0; i < n; i++) {
  if (!land[i]) continue;
  const counts = {};
  for (const [lng, lat] of samplesOf(i)) { const c = lcAt(lng, lat); if (c != null) counts[c] = (counts[c] || 0) + 1; }
  let best = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  if (best == null) {
    // Coastal hex whose samples all missed the clipped grid: take the nearest cell within two cells.
    const [lng, lat] = samplesOf(i)[0];
    outer: for (let d = 1; d <= 2; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      const c = lcByCell.get(`${Math.floor(lat / CELL) + dr}:${Math.floor(lng / CELL) + dc}`);
      if (c != null) { best = c; break outer; }
    }
  }
  hexLC[i] = Number(best ?? 30);
}

// ---------------------------------------------------------------------------------------------------------
// 3. Elevation: the terrain tiles that the API's `hillshade` dataset names (NASA SRTM via AWS, terrarium
//    encoding: metres = R×256 + G + B/256 − 32768). Also gives sea depth, used to shade the ocean.
// ---------------------------------------------------------------------------------------------------------
const Z = 10;
const tileCache = new Map();
function decodePNG(buf) {
  let pos = 8, w = 0, h = 0, ctype = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ctype = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = ctype === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(w * h * bpp), stride = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[dst - stride + x] : 0, c = x >= bpp && y ? out[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + x] = v & 255;
    }
  }
  return { w, h, bpp, px: out };
}
async function elevationAt(lng, lat) {
  const s = 2 ** Z, tx = ((lng + 180) / 360) * s;
  const lr = (lat * Math.PI) / 180, ty = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * s;
  const key = `${Math.floor(tx)}/${Math.floor(ty)}`;
  if (!tileCache.has(key)) tileCache.set(key, decodePNG(await bytes(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${key}.png`)));
  const t = tileCache.get(key);
  const px = Math.min(t.w - 1, Math.floor((tx % 1) * t.w)), py = Math.min(t.h - 1, Math.floor((ty % 1) * t.h));
  const o = (py * t.w + px) * t.bpp;
  return t.px[o] * 256 + t.px[o + 1] + t.px[o + 2] / 256 - 32768;
}
const hexElev = new Float32Array(n), hexRelief = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const pts = [];
  const cx = grid.cx(i), cy = grid.cy(i);
  for (let ring = 0; ring <= 2; ring++) {
    const k = ring === 0 ? 1 : 6 * ring;
    for (let j = 0; j < k; j++) { const a = (2 * Math.PI * j) / k + ring; pts.push(unproj(cx + (ring * 0.42 * R) * Math.cos(a), cy + (ring * 0.42 * R) * Math.sin(a))); }
  }
  const es = [];
  for (const [lng, lat] of pts) es.push(await elevationAt(lng, lat));
  hexElev[i] = es.reduce((a, b) => a + b, 0) / es.length;
  hexRelief[i] = Math.max(...es) - Math.min(...es);
}
console.log(`  elevation from ${tileCache.size} terrain tiles; highest hex mean ${Math.max(...hexElev).toFixed(0)} m`);

// Terrain rule: land cover gives the ground, elevation gives the relief.
//   mean ≥ 1,500 m → mountains; mean ≥ 500 m, or relief within the hex ≥ 350 m → hills.
const hexTerrain = new Array(n);
const hexRelief3 = new Uint8Array(n); // 0 flat, 1 hills, 2 mountains
for (let i = 0; i < n; i++) {
  if (!land[i]) {
    hexTerrain[i] = hexElev[i] > -40 ? 'shallows' : 'ocean';
    continue;
  }
  hexTerrain[i] = LC_TERRAIN[hexLC[i]] || 'grassland';
  if (hexTerrain[i] !== 'lake') hexRelief3[i] = hexElev[i] >= 1500 ? 2 : hexElev[i] >= 500 || hexRelief[i] >= 350 ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------------------
// 4. People per hex (Census 2024 GN divisions) and the DSD each hex mostly belongs to
// ---------------------------------------------------------------------------------------------------------
const dsdOfGn = (g) => String(g.id).slice(0, 7); // LK-DDSS GGG → LK-DDSS
const hexPop = new Float64Array(n), hexPop12 = new Float64Array(n), hexGnArea = new Float64Array(n);
const hexDsd = new Array(n).fill(null);
for (const [i, list] of gnByHex) {
  const byDsd = {};
  for (const g of list) {
    hexPop[i] += g.pop || 0; hexPop12[i] += g.pop_2012 || 0; hexGnArea[i] += g.area || 0;
    byDsd[dsdOfGn(g)] = (byDsd[dsdOfGn(g)] || 0) + (g.pop || 0);
  }
  hexDsd[i] = Object.entries(byDsd).sort((a, b) => b[1] - a[1])[0][0];
}
// Hexes with no GN centre take the DSD of the nearest hex that has one (breadth-first over neighbours).
{
  let frontier = [...gnByHex.keys()];
  while (frontier.length) {
    const next = [];
    for (const i of frontier) for (let d = 0; d < 6; d++) {
      const j = grid.neighbour(i, d);
      if (j >= 0 && land[j] && !hexDsd[j]) { hexDsd[j] = hexDsd[i]; next.push(j); }
    }
    frontier = next;
  }
}

// ---------------------------------------------------------------------------------------------------------
// 5. DSD tables (Census 2024): population, age, households and services
// ---------------------------------------------------------------------------------------------------------
const ageRows = await rows('census-age-sex-dsd');
const hhRows = await rows('census-households-dsd');
const dsds = new Map();
for (const r of ageRows) dsds.set(r.geography_id, {
  id: r.geography_id, name: r.dsd, district: r.district, province: r.province, pop: num(r.population),
  child: num(r.child_share_pct), working: num(r.working_age_share_pct), older: num(r.older_60_plus_share_pct),
});
for (const r of hhRows) {
  const d = dsds.get(r.geography_id);
  if (!d) continue;
  Object.assign(d, {
    households: num(r.households), hhSize: num(r.average_household_size), piped: num(r.piped_water_share_pct),
    firewood: num(r.firewood_cooking_share_pct), gas: num(r.gas_cooking_share_pct), grid: num(r.grid_electricity_lighting_share_pct),
    toilet: num(r.exclusive_toilet_in_unit_share_pct),
  });
}
// DSD area and 2012 population from its GN divisions; its densest hex is where its town is drawn.
for (const g of gns) {
  const d = dsds.get(dsdOfGn(g));
  if (!d) continue;
  d.area = (d.area || 0) + (g.area || 0);
  d.pop2012 = (d.pop2012 || 0) + (g.pop_2012 || 0);
  d.gnPop = (d.gnPop || 0) + (g.pop || 0);
}
console.log(`  ${dsds.size} DSDs`);

// ---------------------------------------------------------------------------------------------------------
// 6. Cities. Rule: a DSD is a city if its 2024 density is at least 1,000 people per km², and every district
//    also gets its densest DSD, so no district is left without a city. It is drawn on the hex with the most
//    people from that DSD. Size class by 2024 population.
// ---------------------------------------------------------------------------------------------------------
const CITY_DENSITY = 1000;
for (const d of dsds.values()) d.density = d.area ? d.pop / d.area : null;
const cityIds = new Set([...dsds.values()].filter((d) => d.density >= CITY_DENSITY).map((d) => d.id));
for (const dist of districts) {
  const best = [...dsds.values()].filter((d) => d.district === dist.name).sort((a, b) => b.density - a.density)[0];
  if (best) cityIds.add(best.id);
}
// Divisions whose administrative name readers will not recognise, mapped to the well-known town that is the
// division's seat. Only certain cases are listed; the panel keeps the division's official name as a subtitle.
const KNOWN_TOWN = {
  'Nuwaragam Palatha East': 'Anuradhapura', Thamankaduwa: 'Polonnaruwa', 'Manmunai North': 'Batticaloa',
  Karachchi: 'Kilinochchi', Udapalatha: 'Gampola', 'Manmunai South & Eruvil pattu': 'Kaluwanchikudy',
  'Kalmunai North Sub': 'Kalmunai North',
};
const shortName = (name) => (KNOWN_TOWN[name] || name)
  .replace(/^.*\(([^)]+)\)\s*$/, '$1') // "Vadamaradchi North (Point Pedro)" → "Point Pedro"
  .replace(/\s+Town$/i, '')
  .replace(/\s+Four Gravets.*$/i, '')
  .replace(/\s+Town (and|&) Gravets$/i, '')
  .replace(/\s+MC$/i, '')
  .trim();

const hexDsdPop = new Map(); // `${hex}|${dsd}` → people
for (const g of gns) {
  const [x, y] = proj(g.lng, g.lat);
  const i = grid.cellAt(x, y);
  if (i < 0) continue;
  const k = `${i}|${dsdOfGn(g)}`;
  hexDsdPop.set(k, (hexDsdPop.get(k) || 0) + (g.pop || 0));
}
const bestHexOfDsd = new Map();
for (const [k, p] of hexDsdPop) {
  const [i, dsd] = k.split('|');
  const cur = bestHexOfDsd.get(dsd);
  if (!cur || p > cur.p) bestHexOfDsd.set(dsd, { i: Number(i), p });
}

// Hospitals and schools (OpenStreetMap, via the API), counted per DSD by the nearest GN centre.
const hospitals = await features('hospitals', { file: 'hospitals.geojson' });
const schools = await features('schools', { file: 'schools.geojson' });
const gnBucket = new Map();
for (const g of gns) { const k = `${Math.floor(g.lat * 20)}:${Math.floor(g.lng * 20)}`; if (!gnBucket.has(k)) gnBucket.set(k, []); gnBucket.get(k).push(g); }
function nearestGn(lng, lat) {
  let best = null, bd = Infinity;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) for (const g of gnBucket.get(`${Math.floor(lat * 20) + dr}:${Math.floor(lng * 20) + dc}`) || []) {
    const d = (g.lat - lat) ** 2 + ((g.lng - lng) * 0.99) ** 2;
    if (d < bd) { bd = d; best = g; }
  }
  return best;
}
const pointCoords = (f) => (f.geometry?.type === 'Point' ? f.geometry.coordinates : null);
for (const [list, key] of [[hospitals, 'hospitals'], [schools, 'schools']]) {
  for (const f of list) {
    const c = pointCoords(f);
    if (!c) continue;
    const g = nearestGn(c[0], c[1]);
    const d = g && dsds.get(dsdOfGn(g));
    if (d) d[key] = (d[key] || 0) + 1;
  }
}

const usedHexes = new Set();
const cities = [...cityIds].map((id) => dsds.get(id)).filter((d) => bestHexOfDsd.has(d.id))
  .sort((a, b) => b.pop - a.pop)
  .map((d) => {
    let i = bestHexOfDsd.get(d.id).i;
    // Two cities never share a hex: the smaller one moves to its own next-most-populous hex.
    if (usedHexes.has(i)) {
      const alt = [...hexDsdPop].filter(([k]) => k.endsWith(`|${d.id}`)).map(([k, p]) => ({ i: Number(k.split('|')[0]), p }))
        .filter((h) => !usedHexes.has(h.i)).sort((a, b) => b.p - a.p)[0];
      if (alt) i = alt.i;
    }
    usedHexes.add(i);
    return {
      id: d.id, name: shortName(d.name), dsd: d.name, district: d.district, province: d.province, hex: i,
      pop: d.pop, pop2012: d.pop2012 || null, growth: d.pop2012 ? round((d.pop / d.pop2012 - 1) * 100, 1) : null,
      density: round(d.density), area: round(d.area, 1), households: d.households, hhSize: round(d.hhSize, 2),
      piped: round(d.piped, 1), grid: round(d.grid, 1), firewood: round(d.firewood, 1), gas: round(d.gas, 1), toilet: round(d.toilet, 1),
      child: round(d.child, 1), working: round(d.working, 1), older: round(d.older, 1),
      hospitals: d.hospitals || 0, schools: d.schools || 0,
      size: d.pop >= 200000 ? 4 : d.pop >= 120000 ? 3 : d.pop >= 70000 ? 2 : 1,
    };
  });
console.log(`  ${cities.length} cities; largest: ${cities.slice(0, 6).map((c) => `${c.name} ${c.pop}`).join(', ')}`);

// ---------------------------------------------------------------------------------------------------------
// 7. District yields
// ---------------------------------------------------------------------------------------------------------
const byName = new Map(districts.map((d, i) => [d.name.toLowerCase(), i]));
const ALIASES = { mullativu: 'mullaitivu', monaragala: 'moneragala', 'nuwara-eliya': 'nuwara eliya', rathnapura: 'ratnapura' };
const distIdx = (name) => {
  const k = name.toLowerCase().trim();
  return byName.get(k) ?? byName.get(ALIASES[k]) ?? (k === 'moneragala' ? byName.get('monaragala') : undefined);
};
const yields = districts.map(() => ({}));

// Food: paddy production, thousand tonnes, in the latest year with both seasons for every district.
const paddy = await rows('paddy-production-history', { geography_type: 'district' });
const paddyYear = String(Math.max(...paddy.filter((r) => num(r.value) != null).map((r) => Number(r.year))));
for (const r of paddy) {
  if (r.year !== paddyYear) continue;
  const i = distIdx(r.geography);
  if (i == null) continue;
  yields[i].food = round((yields[i].food || 0) + (num(r.value) || 0), 2);
  yields[i]['food_' + r.season.toLowerCase()] = num(r.value);
}
// Production: new buildings completed (residential + non-residential + additions), 2024.
const build = await rows('building-construction-district', { metric: 'Buildings' });
for (const r of build) { const i = distIdx(r.geography); if (i != null) yields[i].production = (yields[i].production || 0) + (num(r.value) || 0); }
// Gold: bank branches of all licensed banks, latest year.
const banks = await rows('bank-branches-density', { geography_type: 'district' });
const bankYear = String(Math.max(...banks.map((r) => Number(r.year))));
const bankLabel = ['All licensed banks', 'All branches including rural banks'].find((b) => banks.some((r) => r.year === bankYear && r.bank === b && r.metric === 'Bank branches'));
for (const r of banks) {
  if (r.year !== bankYear) continue;
  const i = distIdx(r.geography);
  if (i == null) continue;
  if (r.metric === 'Bank branches' && r.bank === bankLabel) yields[i].gold = num(r.value);
  if (r.metric === 'Banking density') yields[i].bankDensity = num(r.value);
}
// Science: computer literacy rate (% of people aged 5+), Census 2024.
const lit = await rows('computer-digital-literacy');
const national = {};
for (const r of lit) {
  if (r.geography === 'Sri Lanka' && r.metric === 'Computer literacy rate') national.science = num(r.value);
  if (r.geography === 'Sri Lanka' && r.metric === 'Digital literacy rate') national.digital = num(r.value);
  const i = distIdx(r.geography);
  if (i == null) continue;
  if (r.metric === 'Computer literacy rate') yields[i].science = num(r.value);
  if (r.metric === 'Digital literacy rate') yields[i].digital = num(r.value);
}
// Other district facts for the lenses.
const pov = await rows('poverty-headcount-district', { survey_period: '2019' });
for (const r of pov) { const i = distIdx(r.geography_name); if (i != null) yields[i].poverty = num(r.poverty_headcount_ratio_pct); }
const informal = await rows('informal-sector-employment-district');
for (const r of informal) { const i = distIdx(r.geography); if (i != null) yields[i].informal = num(r.value); }
const unemp = await rows('unemployment-by-province', { sex: 'Both sexes' });
const unempYear = String(Math.max(...unemp.map((r) => Number(r.year))));
const provUnemp = Object.fromEntries(unemp.filter((r) => r.year === unempYear).map((r) => [r.geography, num(r.value)]));

// ---------------------------------------------------------------------------------------------------------
// 8. Wonders. Rule: every national park (blocks of one park merged), and every historic site (OSM `historic`
//    = archaeological site, ruins, monument, fort or castle) that has a Wikipedia article tagged.
// ---------------------------------------------------------------------------------------------------------
const parks = await features('parks', { file: 'parks.geojson' });
const attractions = await features('attractions', { file: 'attractions.geojson' });
const ringArea = (ring) => { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [x1, y1] = proj(...ring[j]), [x2, y2] = proj(...ring[i]); a += x1 * y2 - x2 * y1; } return Math.abs(a / 2); };
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const parkGroups = new Map();
for (const f of parks) {
  const p = f.properties;
  const name = p.name.replace(/\s*-\s*Block\s*\d+$/i, '');
  const g = parkGroups.get(name) || { name, category: p.category, area: 0, cx: 0, cy: 0, w: 0, wikipedia: p.wikipedia || null };
  for (const poly of polysOf(f.geometry)) {
    const a = ringArea(poly[0]);
    let sx = 0, sy = 0;
    for (const [x, y] of poly[0]) { sx += x; sy += y; }
    g.cx += (sx / poly[0].length) * a; g.cy += (sy / poly[0].length) * a; g.w += a; g.area += a;
  }
  g.wikipedia ||= p.wikipedia || null;
  parkGroups.set(name, g);
}
const hexOf = (lng, lat) => { const [x, y] = proj(lng, lat); return grid.cellAt(x, y); };
const wonders = [];
for (const g of parkGroups.values()) {
  if (g.category !== 'national_park' || !g.w) continue;
  const lng = g.cx / g.w, lat = g.cy / g.w;
  wonders.push({ kind: 'park', name: g.name, lng: round(lng, 5), lat: round(lat, 5), hex: hexOf(lng, lat), areaKm2: round(g.area), wikipedia: g.wikipedia, dataset: 'parks' });
}
const enTitle = (w) => (w && w.startsWith('en:') ? w.slice(3).replace(/_/g, ' ') : null);
const HISTORIC = new Set(['archaeological_site', 'ruins', 'monument', 'fort', 'castle']);
for (const f of attractions) {
  const p = f.properties, c = pointCoords(f);
  if (!c || !HISTORIC.has(p.historic) || !p.wikipedia) continue;
  const name = enTitle(p.wikipedia) || p.name;
  if (wonders.some((w) => w.name === name)) continue;
  wonders.push({ kind: 'heritage', name, localName: name !== p.name ? p.name : null, historic: p.historic, lng: round(c[0], 5), lat: round(c[1], 5), hex: hexOf(c[0], c[1]), wikipedia: p.wikipedia, dataset: 'attractions' });
}
// Protected land: hexes whose centre lies inside a national park, nature reserve or protected area.
const parkPolys = parks.flatMap((f) => polysOf(f.geometry).map((p) => ({ p, b: p[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]) })));
const hexProtected = new Uint8Array(n);
for (let i = 0; i < n; i++) {
  if (!land[i]) continue;
  const [lng, lat] = unproj(grid.cx(i), grid.cy(i));
  if (parkPolys.some(({ p, b }) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3] && inRing(lng, lat, p[0]))) hexProtected[i] = 1;
}
// Culture yield: historic and museum attractions in the district (OSM via the API).
for (const f of attractions) {
  const p = f.properties, c = pointCoords(f);
  if (!c || !(HISTORIC.has(p.historic) || p.category === 'museum')) continue;
  const i = hexOf(c[0], c[1]);
  const d = i >= 0 && hexDistrict[i] >= 0 ? hexDistrict[i] : districtAt(c[0], c[1]);
  if (d >= 0) yields[d].culture = (yields[d].culture || 0) + 1;
}

// ---------------------------------------------------------------------------------------------------------
// 9. Resources
//    Rice: one sheaf per 50,000 t of the district's paddy production, placed on its cropland hexes first and
//    then its lowest-lying hexes. The count is real; the spots within the district are schematic.
//    Waterfalls: every named waterfall, where it is. Industry: every BOI economic zone, where it is.
// ---------------------------------------------------------------------------------------------------------
const resources = [];
const RICE_T = 50; // thousand tonnes per sheaf
districts.forEach((d, di) => {
  const k = Math.round((yields[di].food || 0) / RICE_T);
  if (!k) return;
  const hexes = [];
  for (let i = 0; i < n; i++) if (hexDistrict[i] === di && hexTerrain[i] !== 'lake' && hexTerrain[i] !== 'urban') hexes.push(i);
  hexes.sort((a, b) => (hexTerrain[b] === 'farmland') - (hexTerrain[a] === 'farmland') || hexElev[a] - hexElev[b] || a - b);
  // Spread them out: skip hexes next to one already chosen.
  const chosen = [];
  for (const i of hexes) {
    if (chosen.length >= k) break;
    if (chosen.some((j) => Math.hypot(grid.cx(i) - grid.cx(j), grid.cy(i) - grid.cy(j)) < 2.2 * grid.W)) continue;
    if (usedHexes.has(i)) continue;
    chosen.push(i);
  }
  for (const i of chosen) resources.push({ kind: 'rice', hex: i, district: d.name });
});
const falls = await features('waterfalls', { file: 'waterfalls.geojson' });
for (const f of falls) {
  const c = pointCoords(f);
  if (!c || !f.properties.name) continue;
  resources.push({ kind: 'falls', name: f.properties.name, lng: round(c[0], 5), lat: round(c[1], 5), hex: hexOf(c[0], c[1]), height: f.properties.height ?? null });
}
const boi = await features('boi-zones', { file: 'boi-zones.geojson' });
for (const f of boi) {
  const ring = polysOf(f.geometry)[0]?.[0];
  if (!ring) continue;
  const lng = ring.reduce((s, p) => s + p[0], 0) / ring.length, lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  resources.push({ kind: 'industry', name: f.properties.name, zoneKind: f.properties.kind, status: f.properties.status, established: f.properties.established, extentHa: f.properties.extent_ha, lng: round(lng, 5), lat: round(lat, 5), hex: hexOf(lng, lat) });
}

// ---------------------------------------------------------------------------------------------------------
// 10. Infrastructure: expressways, sea routes and ferries, ports with cargo
// ---------------------------------------------------------------------------------------------------------
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  let md = 0, mi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    const d = Math.abs(dy * px - dx * py + bx * ay - by * ax) / L;
    if (d > md) { md = d; mi = i; }
  }
  if (md <= tol) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, mi + 1), tol).slice(0, -1), ...simplify(pts.slice(mi), tol)];
}
const toKm = (coords) => coords.map(([lng, lat]) => proj(lng, lat).map((v) => round(v, 2)));
const expressways = (await features('expressways', { file: 'expressways.geojson' }))
  .filter((f) => f.geometry?.type === 'LineString')
  .map((f) => ({ name: f.properties.name, ref: f.properties.ref, status: f.properties.status, line: simplify(toKm(f.geometry.coordinates), 0.25) }));
const seaFeats = await features('sea-routes', { file: 'sea-routes.geojson' });
const seaRoutes = seaFeats.map((f) => ({
  name: f.properties.name, service: f.properties.service, to: f.properties.to || null, km: f.properties.distance_km ?? null,
  line: simplify(toKm(f.geometry.coordinates), 0.4),
}));
// Ports: cargo handled (thousand tonnes) in the latest year each port reports. Colombo and Kankesanthurai
// are placed where the API's sea routes start and end; the others at the DSD that carries the port's name.
const portRows = await rows('port-traffic-cargo', { metric: 'Total cargo handled' });
const portCargo = {};
for (const r of portRows) {
  const v = num(r.value);
  if (v == null) continue;
  if (!portCargo[r.port] || Number(r.year) > portCargo[r.port].year) portCargo[r.port] = { year: Number(r.year), kt: v };
}
const ships = await rows('port-traffic-cargo', { metric: 'Ship arrivals' });
const portShips = {};
for (const r of ships) { const v = num(r.value); if (v != null && (!portShips[r.port] || Number(r.year) > portShips[r.port].year)) portShips[r.port] = { year: Number(r.year), n: v }; }
const colomboStart = seaFeats.find((f) => f.properties.from === 'Colombo' || /^Colombo/.test(f.properties.name))?.geometry.coordinates[0];
const kksFerry = seaFeats.find((f) => /Kankesanthurai/i.test(f.properties.name))?.geometry.coordinates;
const kksEnd = kksFerry?.[kksFerry.length - 1];
const coastalHexNear = (i) => {
  // the land hex nearest to i that touches the sea
  let best = i, bd = Infinity;
  for (let j = 0; j < n; j++) {
    if (!land[j]) continue;
    let coast = false;
    for (let d = 0; d < 6; d++) { const k = grid.neighbour(j, d); if (k >= 0 && !land[k] && hexTerrain[k] !== 'lake') coast = true; }
    if (!coast) continue;
    const dd = Math.hypot(grid.cx(i) - grid.cx(j), grid.cy(i) - grid.cy(j));
    if (dd < bd) { bd = dd; best = j; }
  }
  return best;
};
const PORT_PLACE = {
  Colombo: colomboStart && { lng: colomboStart[0], lat: colomboStart[1], how: 'start of the API’s Colombo sea routes' },
  'Kankesanthurai / Myliddy': kksEnd && { lng: kksEnd[0], lat: kksEnd[1], how: 'end of the Nagapattinam–Kankesanthurai ferry route' },
  Galle: { dsd: 'Galle Four Gravets' }, Hambantota: { dsd: 'Hambantota' }, Trincomalee: { dsd: 'Trincomalee Town and Gravets' },
};
const ports = Object.keys(portCargo).concat(Object.keys(portShips)).filter((v, i, a) => a.indexOf(v) === i).map((name) => {
  const pl = PORT_PLACE[name];
  let hex = -1, how = null;
  if (pl?.lng) { hex = coastalHexNear(hexOf(pl.lng, pl.lat)); how = pl.how; }
  else if (pl?.dsd) {
    const d = [...dsds.values()].find((x) => x.name.toLowerCase() === pl.dsd.toLowerCase());
    if (d && bestHexOfDsd.has(d.id)) { hex = coastalHexNear(bestHexOfDsd.get(d.id).i); how = `coast of the ${d.name} DSD`; }
  }
  return { name, hex, how, cargoKt: portCargo[name]?.kt ?? null, cargoYear: portCargo[name]?.year ?? null, ships: portShips[name]?.n ?? null, shipsYear: portShips[name]?.year ?? null };
}).filter((p) => p.hex >= 0);

// Density and growth of the GN division whose centre is nearest each hex centre, so every land hex has a value
// (hexes with no GN centre inside them would otherwise show as empty).
const hexDens = new Float32Array(n).fill(-1), hexGrowth = new Float32Array(n).fill(-999);
for (let i = 0; i < n; i++) {
  if (!land[i]) continue;
  const [lng, lat] = unproj(grid.cx(i), grid.cy(i));
  let g = nearestGn(lng, lat);
  if (!g) { // wider search for empty corners
    let bd = Infinity;
    for (const x of gns) { const d = (x.lat - lat) ** 2 + (x.lng - lng) ** 2; if (d < bd) { bd = d; g = x; } }
  }
  if (!g) continue;
  hexDens[i] = g.area > 0 ? g.pop / g.area : -1;
  if (g.pop_2012 > 50) hexGrowth[i] = (g.pop / g.pop_2012 - 1) * 100;
}

// Planned and ongoing developments (the API's `developments` dataset): drawn as works in progress.
const developments = (await features('developments', { file: 'developments.geojson' })).filter((f) => pointCoords(f)).map((f) => {
  const p = f.properties, [lng, lat] = pointCoords(f);
  return { name: p.name, type: p.type, status: p.status, stages: p.stages || null, cost: p.cost || null, note: p.note || null, source: p.source || null, sourceUrl: p.source_url || null, lng: round(lng, 5), lat: round(lat, 5), hex: hexOf(lng, lat) };
});

// Paddy history: each district's annual total (Maha + Yala) for every year both seasons are reported.
const paddySeries = districts.map(() => ({}));
const paddySeasons = districts.map(() => ({}));
for (const r of paddy) {
  const i = distIdx(r.geography), v = num(r.value);
  if (i == null || v == null) continue;
  paddySeries[i][r.year] = (paddySeries[i][r.year] || 0) + v;
  paddySeasons[i][r.year] = (paddySeasons[i][r.year] || 0) + 1;
}

// Company headquarters (the API's `lk-companies`, CC BY 4.0). Rule: a Sri Lankan company with an `hq_city` is
// placed when that name matches a DSD (as named or shortened) or a GN division (the most populous one with that
// name); otherwise it is counted as unplaced. Companies at the same hex form one headquarters cluster.
const companyRows = await rows('lk-companies', { country: 'Sri Lanka', fields: 'company_id,name,hq_city,sector_family,primary_sector,revenue_lkr,revenue_year,revenue_may_include_overseas,employees,listed,cse_symbol,is_group_head,group_name' });
const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
const dsdByName = new Map();
for (const d of dsds.values()) { dsdByName.set(norm(d.name), d); dsdByName.set(norm(shortName(d.name)), d); }
const gnByName = new Map();
for (const g of gns) { const k = norm(g.name); if (!gnByName.has(k) || g.pop > gnByName.get(k).pop) gnByName.set(k, g); }
const HQ_ALIAS = { dehiwalamountlavinia: 'dehiwala', srijayawardenepurakotte: 'srijayawardanapurakotte', kotte: 'srijayawardanapurakotte' };
const cityHexByDsd = new Map(cities.map((c) => [c.id, c.hex]));
const hqClusters = new Map();
let placedCount = 0, withHq = 0;
for (const r of companyRows) {
  if (!r.hq_city) continue;
  withHq++;
  let k = norm(r.hq_city); k = HQ_ALIAS[k] || k;
  let hex = -1, place = null, how = null;
  const d = dsdByName.get(k);
  if (d) { hex = cityHexByDsd.get(d.id) ?? bestHexOfDsd.get(d.id)?.i ?? -1; place = shortName(d.name); how = 'DSD'; }
  else if (gnByName.has(k)) { const g = gnByName.get(k); hex = hexOf(g.lng, g.lat); place = g.name; how = 'GN division'; }
  if (hex < 0) continue;
  placedCount++;
  const c = hqClusters.get(hex) || { hex, place, names: new Set(), count: 0, revenueLkr: 0, revenueN: 0, employees: 0, listed: 0, sectors: {}, top: [] };
  c.names.add(r.hq_city); c.count++;
  const rev = num(r.revenue_lkr);
  if (rev != null) { c.revenueLkr += rev; c.revenueN++; }
  if (num(r.employees) != null) c.employees += num(r.employees);
  if (r.listed === 'true' || r.listed === '1') c.listed++;
  const fam = r.sector_family || 'unclassified';
  c.sectors[fam] = (c.sectors[fam] || 0) + 1;
  c.top.push({ name: r.name, sector: r.primary_sector || r.sector_family || null, revenueLkr: rev, revenueYear: num(r.revenue_year), overseas: r.revenue_may_include_overseas === 'true', employees: num(r.employees), listed: r.listed === 'true' || r.listed === '1', cse: r.cse_symbol || null, group: r.group_name || null });
  hqClusters.set(hex, c);
}
const hqs = [...hqClusters.values()].map((c) => ({
  hex: c.hex, place: c.place, hqNames: [...c.names].sort(), count: c.count, listed: c.listed,
  revenueLkr: c.revenueN ? Math.round(c.revenueLkr) : null, revenueN: c.revenueN, employees: c.employees || null,
  sectors: Object.entries(c.sectors).sort((a, b) => b[1] - a[1]),
  top: c.top.sort((a, b) => (b.revenueLkr ?? -1) - (a.revenueLkr ?? -1)).slice(0, 8),
})).sort((a, b) => b.count - a.count);
const companies = { total: companyRows.length, withHq, placed: placedCount, unplaced: withHq - placedCount, clusters: hqs.length };
console.log(`  companies: ${companies.total} Sri Lankan, ${withHq} with an HQ city, ${placedCount} placed in ${hqs.length} clusters`);

// ---------------------------------------------------------------------------------------------------------
// 10b. The ledger: the national figures a strategy save file would hold (treasury, economy, trade, stockpile,
//      power, people, chronicle). National tables only; nothing here is placed on the map.
// ---------------------------------------------------------------------------------------------------------
const L = { sections: [] };
const latest = (list, key = 'year') => list.reduce((m, r) => (String(r[key]) > m ? String(r[key]) : m), '');
const series = (list, xKey, yKey, scale = 1) => list.filter((r) => num(r[yKey]) != null).map((r) => [Number(String(r[xKey]).slice(0, 4)), round(num(r[yKey]) * scale, 3)]).sort((a, b) => a[0] - b[0]);
const stat = (label, value, unit, year, dataset, extra = {}) => ({ kind: 'stat', label, value: value == null ? null : round(value, 3), unit, year, dataset, ...extra });
const bars = (label, list, unit, year, dataset, extra = {}) => ({ kind: 'bars', label, unit, year, dataset, bars: list.map(([l, v]) => ({ label: l, value: round(v, 3) })), ...extra });
const section = (id, title, blurb, items) => L.sections.push({ id, title, blurb, items: items.filter(Boolean) });

// Realm
const vital = await rows('vital-statistics');
const vSeries = (m) => series(vital.filter((r) => r.metric === m), 'year', 'value');
const vLatest = (m) => { const s = vSeries(m); return s[s.length - 1] || [null, null]; };
const gdpInd = await rows('gdp-by-industry', { price_basis: 'current' });
const gdpY = latest(gdpInd);
const gdpRow = (id, y = gdpY) => num(gdpInd.find((r) => r.activity_id === id && r.year === y)?.value_rs_million);
const wb = await rows('worldbank-economic-outlook');
const wbEd = latest(wb, 'edition');
const wbS = (m) => series(wb.filter((r) => r.edition === wbEd && r.metric === m), 'year', 'value');
const ncpi = await rows('ncpi-monthly', { group: 'All items' });
const ncpiLast = ncpi.filter((r) => num(r.year_on_year_pct) != null).sort((a, b) => a.period.localeCompare(b.period));
const lf = await rows('labour-force');
const usd = await rows('exchange-rates-monthly', { currency: 'usd', rate_kind: 'monthly_average' });
const usdSorted = usd.sort((a, b) => a.period.localeCompare(b.period));
const [popY, popV] = vLatest('Mid-year population');
const lfLast = lf.sort((a, b) => a.year - b.year)[lf.length - 1];
const wbYearNow = Number(wbEd.slice(0, 4));
section('realm', 'The realm', 'Where the country stands: its people, its output and the price of its money.', [
  stat('Mid-year population', popV * 1000, 'people', popY, 'vital-statistics', { series: vSeries('Mid-year population').map(([x, y]) => [x, y * 1000]) }),
  stat('GDP at current prices', gdpRow('gdp'), 'LKR million', Number(gdpY), 'gdp-by-industry', { series: series(gdpInd.filter((r) => r.activity_id === 'gdp'), 'year', 'value_rs_million') }),
  stat('Real GDP growth', wbS('real_gdp_growth').find(([x]) => x === wbYearNow - 1)?.[1], '%', wbYearNow - 1, 'worldbank-economic-outlook', { series: wbS('real_gdp_growth'), forecastFrom: wbYearNow, note: `World Bank, ${wbEd} edition; ${wbYearNow} onward are forecasts` }),
  stat('Inflation (NCPI, year on year)', num(ncpiLast[ncpiLast.length - 1]?.year_on_year_pct), '%', ncpiLast[ncpiLast.length - 1]?.period, 'ncpi-monthly', { series: ncpiLast.map((r) => [Number(r.period.slice(0, 4)) + (Number(r.period.slice(5, 7)) - 1) / 12, num(r.year_on_year_pct)]) }),
  stat('Unemployment rate', num(lfLast.unemployment_rate_pct), '%', Number(lfLast.year), 'labour-force', { series: series(lf, 'year', 'unemployment_rate_pct') }),
  stat('Rupees per US dollar', num(usdSorted[usdSorted.length - 1].lkr_per_unit), 'LKR', usdSorted[usdSorted.length - 1].period, 'exchange-rates-monthly', { series: usdSorted.filter((r) => r.period.endsWith('-01')).map((r) => [Number(r.period.slice(0, 4)), num(r.lkr_per_unit)]) }),
]);

// Treasury
const fiscal = await rows('government-fiscal-operations-annual');
const debt = await rows('central-government-debt-annual');
const rev = await rows('government-revenue-annual');
const fY = latest(fiscal), dY = latest(debt), rY = latest(rev);
const fRow = fiscal.find((r) => r.year === fY), dRow = debt.find((r) => r.year === dY), rRow = rev.find((r) => r.year === rY);
const prov = (r) => (r?.provisional === 'true' ? ' (provisional)' : '');
section('treasury', 'Treasury', 'The state’s income, its spending and what it owes.', [
  stat('Government revenue', num(fRow.total_revenue_rs_million), 'LKR million', Number(fY), 'government-fiscal-operations-annual', { note: prov(fRow).trim().replace(/[()]/g, ''), series: series(fiscal, 'year', 'total_revenue_rs_million') }),
  stat('Government spending', num(fRow.total_expenditure_rs_million), 'LKR million', Number(fY), 'government-fiscal-operations-annual', { series: series(fiscal, 'year', 'total_expenditure_rs_million') }),
  stat('Budget balance', num(fRow.overall_budget_balance_pct_gdp), '% of GDP', Number(fY), 'government-fiscal-operations-annual', { series: series(fiscal, 'year', 'overall_budget_balance_pct_gdp'), signed: true }),
  stat('Central government debt', num(dRow.total_debt_pct_gdp), '% of GDP', Number(dY), 'central-government-debt-annual', { note: `${prov(dRow).trim().replace(/[()]/g, '')}${prov(dRow) ? '; ' : ''}Rs ${Math.round(num(dRow.total_debt_rs_million) / 1e6).toLocaleString('en')} trillion`, series: series(debt, 'year', 'total_debt_pct_gdp') }),
  bars(`Revenue by type, ${rY}`, [['Indirect taxes', num(rRow.indirect_tax_rs_million)], ['Direct taxes', num(rRow.direct_tax_rs_million)], ['Non-tax revenue', num(rRow.non_tax_revenue_rs_million)]], 'LKR million', Number(rY), 'government-revenue-annual'),
]);

// Economy
const comps = gdpInd.filter((r) => r.year === gdpY && r.series_kind === 'gva_component').map((r) => [r.activity, num(r.value_rs_million)]).sort((a, b) => b[1] - a[1]);
const emp = await rows('employment-by-industry');
const eY = latest(emp);
const empBars = emp.filter((r) => r.year === eY).map((r) => [r.industry, num(r.employed)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
section('economy', 'Economy', 'What the country makes and where people work.', [
  bars(`Output by sector, ${gdpY}`, comps, 'LKR million', Number(gdpY), 'gdp-by-industry'),
  bars(`Jobs by industry, ${eY}`, empBars, 'people', Number(eY), 'employment-by-industry'),
]);

// Trade & relations
const trade = await rows('merchandise-trade-category-annual');
const fullYears = [...new Set(trade.filter((r) => r.partial_year !== 'true').map((r) => r.year))].sort();
const tY = fullYears[fullYears.length - 1];
const tot = (flow, y = tY) => num(trade.find((r) => r.year === y && r.flow === flow && r.category_id === 'total')?.value_usd_million);
const tSeries = (flow) => fullYears.map((y) => [Number(y), tot(flow, y)]).filter(([, v]) => v != null);
const topExports = trade.filter((r) => r.year === tY && r.flow === 'exports' && r.category_level === '1').map((r) => [r.category, num(r.value_usd_million)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
const cred = await rows('treasury-external-creditors', { metric: 'Outstanding debt' });
const cP = latest(cred, 'period');
const GROUPS = new Set(['Multilateral', 'Bilateral', 'Paris Club Countries', 'Non Paris Club Countries', 'Commercial', 'Total']);
const credRows = cred.filter((r) => r.period === cP);
const credBars = credRows.filter((r) => !GROUPS.has(r.subject) && num(r.value) != null).map((r) => [r.subject === 'ISBs' ? 'International sovereign bondholders' : r.subject, num(r.value)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
const credTotal = num(credRows.find((r) => r.subject === 'Total')?.value);
const remit = await rows('workers-remittances-monthly');
const tourEarn = await rows('tourism-earnings-monthly');
const annual = (list) => { const by = {}; const n = {}; for (const r of list) { const y = r.period.slice(0, 4); const v = num(r.value_usd_million); if (v == null) continue; by[y] = (by[y] || 0) + v; n[y] = (n[y] || 0) + 1; } return Object.entries(by).filter(([y]) => n[y] === 12).map(([y, v]) => [Number(y), round(v, 1)]).sort((a, b) => a[0] - b[0]); };
const remitA = annual(remit), tourA = annual(tourEarn);
const tourAct = await rows('tourism-activity', { metric: 'Tourist arrivals' });
const arrivals = tourAct.filter((r) => r.category === 'All tourism' || r.category === 'Total').filter((r) => num(r.value) != null);
const arrS = [...new Map(arrivals.sort((a, b) => (a.measurement_basis === 'As published' ? 1 : -1)).map((r) => [r.year, r])).values()].map((r) => [Number(r.year), num(r.value)]).sort((a, b) => a[0] - b[0]);
const dep = await rows('foreign-employment-departures', { category: 'Total' });
const depAll = dep.filter((r) => r.sex === 'All sexes' || r.sex === 'Not separately reported');
const depS = [...new Map(depAll.map((r) => [r.year, num(r.value)])).entries()].map(([y, v]) => [Number(y), v]).sort((a, b) => a[0] - b[0]);
section('trade', 'Trade and relations', 'What the island sells, who it owes, and the money its people send home.', [
  stat('Merchandise exports', tot('exports'), 'USD million', Number(tY), 'merchandise-trade-category-annual', { series: tSeries('exports') }),
  stat('Merchandise imports', tot('imports'), 'USD million', Number(tY), 'merchandise-trade-category-annual', { series: tSeries('imports') }),
  bars(`Top exports, ${tY}`, topExports, 'USD million', Number(tY), 'merchandise-trade-category-annual'),
  stat('External government debt', credTotal, 'USD million', cP, 'treasury-external-creditors', { note: `outstanding at ${cP}` }),
  bars(`Who the government owes, ${cP}`, credBars, 'USD million', cP, 'treasury-external-creditors'),
  remitA.length && stat('Workers’ remittances', remitA[remitA.length - 1][1], 'USD million', remitA[remitA.length - 1][0], 'workers-remittances-monthly', { series: remitA }),
  depS.length && stat('Departures for work abroad', depS[depS.length - 1][1], 'people', depS[depS.length - 1][0], 'foreign-employment-departures', { series: depS }),
  arrS.length && stat('Tourist arrivals', arrS[arrS.length - 1][1], 'people', arrS[arrS.length - 1][0], 'tourism-activity', { series: arrS }),
  tourA.length && stat('Earnings from tourism', tourA[tourA.length - 1][1], 'USD million', tourA[tourA.length - 1][0], 'tourism-earnings-monthly', { series: tourA }),
]);

// Stockpile (national production; none of these are available by district)
const crops = await rows('crop-area-production', { metric: 'Production' });
const fish = await rows('fisheries-production-capacity', { metric: 'Fish production', category: 'Total' });
const live = await rows('livestock-production');
const cropStat = (crop, label) => { const s = series(crops.filter((r) => r.crop === crop), 'year', 'value'); const u = crops.find((r) => r.crop === crop)?.unit; return s.length ? stat(label, s[s.length - 1][1], u, s[s.length - 1][0], 'crop-area-production', { series: s }) : null; };
const liveStat = (m, label) => { const s = series(live.filter((r) => r.metric === m), 'year', 'value'); const u = live.find((r) => r.metric === m)?.unit; return s.length ? stat(label, s[s.length - 1][1], u, s[s.length - 1][0], 'livestock-production', { series: s }) : null; };
const fishS = series(fish, 'year', 'value');
section('stockpile', 'Stockpile', 'National harvests and catches. The API has these for the whole country only, so they are not placed on the map.', [
  cropStat('Tea', 'Tea'), cropStat('Rubber', 'Rubber'), cropStat('Coconut', 'Coconuts'), cropStat('Paddy', 'Paddy'),
  fishS.length ? stat('Fish', fishS[fishS.length - 1][1], 'metric tonnes', fishS[fishS.length - 1][0], 'fisheries-production-capacity', { series: fishS }) : null,
  liveStat('Milk production', 'Milk'), liveStat('Egg production', 'Eggs'), liveStat('Cattle', 'Cattle'), liveStat('Poultry', 'Poultry'),
]);

// Power
const energy = await rows('energy-supply-consumption');
const enY = latest(energy.filter((r) => r.metric === 'Net electricity generation'));
const gen = (c, y = enY) => num(energy.find((r) => r.year === y && r.metric === 'Net electricity generation' && r.category === c)?.value);
const genS = [...new Set(energy.map((r) => r.year))].sort().map((y) => [Number(y), gen('Total', y)]).filter(([, v]) => v != null);
const petS = series(energy.filter((r) => r.metric === 'Refined petroleum imports'), 'year', 'value');
section('power', 'Power', 'Where the island’s electricity comes from.', [
  stat('Electricity generated', gen('Total'), 'GWh', Number(enY), 'energy-supply-consumption', { series: genS }),
  bars(`Generation by source, ${enY}`, [['Hydro (CEB)', gen('CEB hydro')], ['Coal (CEB)', gen('CEB thermal coal')], ['Other renewables (private)', gen('Private other renewables')], ['Oil (CEB)', gen('CEB thermal oil')], ['Mini hydro (private)', gen('Private mini hydro')], ['Oil (private)', gen('Private thermal')], ['Wind (CEB)', gen('CEB wind')]].filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]), 'GWh', Number(enY), 'energy-supply-consumption'),
  petS.length ? stat('Refined petroleum imports', petS[petS.length - 1][1], energy.find((r) => r.metric === 'Refined petroleum imports')?.unit, petS[petS.length - 1][0], 'energy-supply-consumption', { series: petS }) : null,
]);

// People
const health = await rows('government-health-services');
const hStat = (m, label) => { const s = series(health.filter((r) => r.metric === m), 'year', 'value'); return s.length ? stat(label, s[s.length - 1][1], health.find((r) => r.metric === m)?.unit, s[s.length - 1][0], 'government-health-services', { series: s }) : null; };
const school = await rows('school-resources', { school_type: 'All reported types' });
const sStat = (m, label) => { const s = series(school.filter((r) => r.metric === m), 'year', 'value'); return s.length ? stat(label, s[s.length - 1][1], school.find((r) => r.metric === m)?.unit, s[s.length - 1][0], 'school-resources', { series: s }) : null; };
const exams = await rows('school-examination-results', { candidate_group: 'All candidates' });
const uni = exams.filter((r) => r.metric === 'University qualification rate').sort((a, b) => a.year - b.year).pop();
const tel = await rows('telecom-services');
const telS = series(tel.filter((r) => r.service === 'Mobile broadband'), 'year', 'value');
const veh = await rows('registered-motor-vehicles-annual', { category: 'total' });
const vehS = series(veh, 'year', 'vehicles');
const vit = (m, label, unit) => { const s = vSeries(m); return s.length ? stat(label, s[s.length - 1][1], unit, s[s.length - 1][0], 'vital-statistics', { series: s }) : null; };
section('people', 'People', 'Births and deaths, health, schools and how people connect and move.', [
  vit('Birth rate', 'Birth rate', 'per 1,000 people'), vit('Death rate', 'Death rate', 'per 1,000 people'),
  vit('Infant mortality rate', 'Infant mortality', 'per 1,000 live births'), vit('Maternal mortality rate', 'Maternal mortality', 'per 100,000 live births'),
  hStat('Doctors per 100,000 people', 'Doctors per 100,000'), hStat('Hospital beds per 100,000 people', 'Hospital beds per 100,000'),
  sStat('Schools', 'Schools'), sStat('Pupils', 'Pupils'), sStat('Pupil–teacher ratio', 'Pupils per teacher'),
  uni ? stat('A/L candidates qualifying for university', num(uni.value), '%', Number(uni.year), 'school-examination-results') : null,
  telS.length ? stat('Mobile broadband subscriptions', telS[telS.length - 1][1], tel.find((r) => r.service === 'Mobile broadband')?.unit, telS[telS.length - 1][0], 'telecom-services', { series: telS }) : null,
  vehS.length ? stat('Registered motor vehicles', vehS[vehS.length - 1][1], 'vehicles', vehS[vehS.length - 1][0], 'registered-motor-vehicles-annual', { series: vehS }) : null,
]);

// Chronicle: natural disasters, year by year
const dis = await rows('natural-disaster-impacts');
const events = {};
for (const r of dis) {
  const k = `${r.year}|${r.hazard}`; const v = num(r.value); if (v == null) continue;
  events[k] ||= { year: Number(r.year), hazard: r.hazard, affected: null, deaths: null };
  if (r.metric === 'People affected') events[k].affected = v; else if (r.metric === 'Deaths') events[k].deaths = v;
}
L.chronicle = { dataset: 'natural-disaster-impacts', events: Object.values(events).sort((a, b) => b.year - a.year || (b.affected || 0) - (a.affected || 0)) };
L.datasets = [...new Set(L.sections.flatMap((s) => s.items.map((i) => i.dataset)).concat('natural-disaster-impacts'))];
console.log(`  ledger: ${L.sections.length} sections, ${L.sections.reduce((a, s) => a + s.items.length, 0)} entries, ${L.chronicle.events.length} chronicle events`);

// ---------------------------------------------------------------------------------------------------------
// 11. Hex arrays and lenses
// ---------------------------------------------------------------------------------------------------------
const dsdIndex = [...dsds.keys()];
const dsdPos = new Map(dsdIndex.map((id, k) => [id, k]));
const hexes = {
  terrain: hexTerrain.map((t) => ['ocean', 'shallows', 'lake', 'forest', 'scrub', 'grassland', 'farmland', 'urban', 'bare', 'marsh', 'mangrove'].indexOf(t)),
  relief: [...hexRelief3],
  elev: [...hexElev].map((v) => Math.round(v)),
  landcover: [...hexLC],
  district: [...hexDistrict],
  dsd: hexDsd.map((d) => (d && dsdPos.has(d) ? dsdPos.get(d) : -1)),
  pop: [...hexPop].map((v) => Math.round(v)),
  pop2012: [...hexPop12].map((v) => Math.round(v)),
  gnArea: [...hexGnArea].map((v) => round(v, 2)),
  protected: [...hexProtected],
  dens: [...hexDens].map((v) => (v < 0 ? null : Math.round(v))),
  growth: [...hexGrowth].map((v) => (v <= -999 ? null : round(v, 1))),
};

const out = {
  generated: new Date().toISOString().slice(0, 10),
  route: MODE,
  grid: { radius: R, cols: grid.cols, rows: grid.rows, worldW: round(worldW, 2), worldH: round(worldH, 2), hexAreaKm2: round(HEX_AREA, 2) },
  projection: { west: W, north: N, kx: KX, ky: KY, pad: PAD },
  terrainNames: ['ocean', 'shallows', 'lake', 'forest', 'scrub', 'grassland', 'farmland', 'urban', 'bare', 'marsh', 'mangrove'],
  landcoverLabels: LC_LABEL,
  provinces,
  national,
  districts: districts.map((d, i) => ({
    id: d.id, name: d.name, province: d.province, pop2024: d.pop2024, pop2012: d.pop2012, area: d.area,
    ...yields[i], unemployment: provUnemp[d.province] ?? null,
    paddySeries: Object.entries(paddySeries[i]).filter(([y]) => paddySeasons[i][y] === 2).map(([y, v]) => [Number(y), round(v, 1)]).sort((a, b) => a[0] - b[0]),
    outline: d.polys.map((p) => simplify(toKm(p[0]), 0.3)),
  })),
  dsds: dsdIndex.map((id) => { const d = dsds.get(id); return { id, name: d.name, district: d.district, pop: d.pop, pop2012: d.pop2012 || null, area: round(d.area, 1), child: round(d.child, 1), older: round(d.older, 1), piped: round(d.piped, 1), firewood: round(d.firewood, 1), grid: round(d.grid, 1), gas: round(d.gas, 1), hhSize: round(d.hhSize, 2) }; }),
  hexes, cities, wonders, resources, ports, expressways, seaRoutes, developments, hqs, companies, ledger: L,
  years: { paddy: Number(paddyYear), banks: Number(bankYear), bankLabel, unemployment: Number(unempYear), poverty: 2019, buildings: 2024, census: 2024, literacy: 2024, informal: 2025 },
  rules: {
    terrain: 'Ground: the most common ESA WorldCover 2021 class among seven points in the hex (land-cover-grid, 0.05° cells). Relief: mean elevation of 19 SRTM samples ≥ 1,500 m is mountains; ≥ 500 m, or ≥ 350 m between the highest and lowest sample, is hills.',
    land: 'A hex is land when at least three of seven sample points fall inside a district boundary, or when a GN division’s centre falls in it.',
    population: 'Each GN division (Census 2024) counts in the hex that holds its centre point. The density and growth lenses show the GN division whose centre is nearest the hex centre.',
    cities: `A Divisional Secretariat Division (DSD) is a city, labelled with its well-known town where the DSD is that town’s seat, when its 2024 density is at least ${CITY_DENSITY.toLocaleString('en')} people per km²; each district also gets its densest DSD. The city sits on the hex with most of that DSD’s people. Size: 4 dots ≥ 200,000 people, 3 ≥ 120,000, 2 ≥ 70,000.`,
    yields: 'District yields. Food: paddy production (thousand tonnes, both seasons). Production: new buildings completed. Gold: bank branches. Science: computer literacy (% of people aged 5+). Culture: historic sites and museums mapped in OpenStreetMap.',
    rice: `One rice sheaf per ${(RICE_T * 1000).toLocaleString('en')} t of the district’s paddy, placed on cropland hexes first and then the lowest-lying ones. The count is real; the spots within a district are schematic.`,
    wonders: 'Every national park (blocks of one park merged), and every historic site in OpenStreetMap (archaeological site, ruins, monument, fort or castle) that carries a Wikipedia link.',
    companies: 'A Sri Lankan company in lk-companies is placed when its hq_city matches a DSD or GN division name. Only companies with a recorded HQ city appear, so clusters show where recorded headquarters are, not all business activity.',
    ports: 'Total cargo handled in the latest year each port reports. Colombo and Kankesanthurai sit where the API’s sea routes begin and end; Galle, Hambantota and Trincomalee on the coast of the DSD that carries their name.',
  },
};

// Sources, each with what it is used for and the call that fetched it.
const USED = [
  ['demographics', 'District boundaries, provinces, GN divisions with Census 2024 population (land, borders, density, growth, city placement)', { spatialLayer: 'demographics', title: 'Districts and GN divisions, Census 2024' }],
  ['land-cover-grid', 'Hex ground: forest, farmland, grassland, built-up, wetland, mangrove, water', { spatialLayer: 'land_cover_cell' }],
  ['hillshade', 'Hills and mountains, elevation lens, sea depth (terrain tiles named by this dataset)', { spatialLayer: 'terrain' }],
  ['census-age-sex-dsd', 'City population and age structure; age lens'],
  ['census-households-dsd', 'City households, water, cooking fuel, electricity; water and firewood lenses'],
  ['paddy-production-history', `Food yield and rice resources (${paddyYear}); paddy history since 1979`],
  ['building-construction-district', 'Production yield (new buildings, 2024)'],
  ['bank-branches-density', `Gold yield and banking lens (${bankYear})`],
  ['computer-digital-literacy', 'Science yield and literacy lens (Census 2024)'],
  ['poverty-headcount-district', 'Poverty lens (HIES 2019)'],
  ['informal-sector-employment-district', 'Informal work lens (2025)'],
  ['unemployment-by-province', `Unemployment lens (${unempYear}, province)`],
  ['port-traffic-cargo', 'Ports and their cargo'],
  ['sea-routes', 'Trade routes and ferries', { spatialLayer: 'sea-routes' }],
  ['expressways', 'Expressways', { spatialLayer: 'expressways' }],
  ['parks', 'National-park wonders and protected land', { spatialLayer: 'parks' }],
  ['attractions', 'Heritage wonders and the Culture yield', { spatialLayer: 'attractions' }],
  ['waterfalls', 'Waterfall resources', { spatialLayer: 'waterfalls' }],
  ['boi-zones', 'Industry resources (BOI zones)', { spatialLayer: 'boi-zones' }],
  ['developments', 'Great works in progress: planned and ongoing developments', { spatialLayer: 'developments' }],
  ['lk-companies', 'Company headquarters: clusters, top companies by revenue, sector mix'],
  ['hospitals', 'Hospitals per city', { spatialLayer: 'hospitals' }],
  ['schools', 'Schools per city', { spatialLayer: 'schools' }],
];
for (const id of L.datasets) if (!USED.some(([u]) => u === id)) USED.push([id, 'Ledger: ' + (L.sections.find((sec) => sec.items.some((i) => i.dataset === id))?.title || 'Chronicle')]);
out.sources = [];
for (const [id, usedFor, opts] of USED) {
  const m = await describe(id, opts || {});
  if (opts?.title) m.title = opts.title;
  const myCalls = calls.filter((c) => c.dataset === id);
  out.sources.push({ ...m, distributions: undefined, usedFor, calls: myCalls.map((c) => c.route) });
}
if (MODE === 'keyless') {
  out.sources.find((s) => s.id === 'hillshade').calls = [`GET s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/{x}/{y}.png (${tileCache.size} tiles)`];
} else {
  out.sources.find((s) => s.id === 'hillshade').calls.push(`GET s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/{x}/{y}.png (${tileCache.size} tiles)`);
}
out.calls = calls;

mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });
const json = JSON.stringify(out);
writeFileSync(new URL('../public/data/world.json', import.meta.url), json);
console.log(`Wrote public/data/world.json (${(json.length / 1024).toFixed(0)} KB) from ${calls.length} API calls`);
console.log(`  wonders ${wonders.length}, resources ${resources.length}, ports ${ports.map((p) => p.name).join(', ')}`);
