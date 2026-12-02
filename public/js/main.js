// Sri Lanka Civ: the real country as a strategy-game map. Plain ES modules and Canvas 2D; the data is baked by scripts/build-data.mjs
// from the developing-country.org API into data/world.json.
import { makeGrid } from './hex.js';
import { Camera } from './camera.js';
import { hexColor, drawGround, drawRelief, drawSettlement, drawCity, drawWonder, drawResource, drawAnchor, drawWork, drawHQ, PROVINCE_COLORS, rgb, mix, TERRAIN } from './art.js';
import { makeLenses, lensColor, ramp } from './lenses.js';
import { initUI } from './ui.js';

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');

// The data always revalidates (cheap 304s), so code and data never drift apart; a failed load is retried once.
async function loadWorld() {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch('data/world.json', { cache: 'no-cache' });
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  document.body.insertAdjacentHTML('beforeend', '<p class="load-error">The map data did not load. <a href="">Try again</a>.</p>');
  throw new Error('world.json did not load');
}
const world = await loadWorld();
const grid = makeGrid(world.grid);
const H = world.hexes;
const N = grid.size;
const tName = (i) => world.terrainNames[H.terrain[i]];
const isLand = (i) => H.district[i] >= 0;
const P = world.projection;
const proj = (lng, lat) => [(lng - P.west) * P.kx + P.pad, (P.north - lat) * P.ky + P.pad];

const lenses = makeLenses(world);
const state = {
  lens: 'terrain',
  layers: { cities: true, wonders: true, resources: true, works: true, hqs: true, roads: true, sea: true, grid: true, names: true },
  selected: null, // { type: 'hex'|'city'|'wonder'|'port'|'resource', ... }
  hover: -1,
};

// ---------------------------------------------------------------------------------------------------------
// Precomputed per-hex values: light (hill-shading) and density.
// ---------------------------------------------------------------------------------------------------------
const light = new Float32Array(N);
for (let i = 0; i < N; i++) {
  if (!isLand(i)) continue;
  const e = (d) => { const j = grid.neighbour(i, d); return j >= 0 ? Math.max(0, H.elev[j]) : Math.max(0, H.elev[i]); };
  const slope = (e(4) + e(3) * 0.5 + e(5) * 0.5 - e(1) - e(0) * 0.5 - e(2) * 0.5) / (2 * grid.W * 1000);
  light[i] = Math.max(-0.35, Math.min(0.3, -slope * 9));
}
const density = (i) => (H.pop[i] > 0 && H.gnArea[i] > 0 ? H.pop[i] / H.gnArea[i] : 0);
const province = (i) => (isLand(i) ? world.districts[H.district[i]].province : null);

// Edges: coast, district and province boundaries.
const edges = [];
for (let i = 0; i < N; i++) {
  if (!isLand(i)) continue;
  for (let d = 0; d < 6; d++) {
    const j = grid.neighbour(i, d);
    const landJ = j >= 0 && isLand(j);
    if (!landJ) edges.push({ i, d, kind: 'coast' });
    else if (H.district[j] !== H.district[i]) edges.push({ i, d, kind: province(j) !== province(i) ? 'province' : 'district', j });
  }
}

const cityAtHex = new Map(world.cities.map((c) => [c.hex, c]));
const portAtHex = new Map(world.ports.map((p) => [p.hex, p]));
const resByHex = new Map();
for (const r of world.resources) { if (!resByHex.has(r.hex)) resByHex.set(r.hex, []); resByHex.get(r.hex).push(r); }
for (const w of world.wonders) [w.x, w.y] = proj(w.lng, w.lat);
for (const r of world.resources) if (r.lng != null) [r.x, r.y] = proj(r.lng, r.lat);
world.developments ||= [];
world.hqs ||= [];
for (const d of world.developments) [d.x, d.y] = proj(d.lng, d.lat);

// Region label anchors: the mean hex centre of each district and province.
const regionAnchor = (key) => {
  const acc = new Map();
  for (let i = 0; i < N; i++) {
    if (!isLand(i)) continue;
    const k = key(i), a = acc.get(k) || [0, 0, 0];
    a[0] += grid.cx(i); a[1] += grid.cy(i); a[2]++; acc.set(k, a);
  }
  // Start from the mean hex centre, then move to the nearest hex of the region with no city within ~3 hexes,
  // so the name does not sit under a city banner.
  const cityXY = world.cities.map((c) => [grid.cx(c.hex), grid.cy(c.hex)]);
  return [...acc].map(([name, [x, y, c]]) => {
    const mx = x / c, my = y / c;
    let best = [mx, my], bd = Infinity;
    for (let i = 0; i < N; i++) {
      if (!isLand(i) || key(i) !== name) continue;
      const hx = grid.cx(i), hy = grid.cy(i);
      if (cityXY.some(([cx, cy]) => Math.abs(cx - hx) < grid.W * 3.2 && Math.abs(cy - hy) < grid.H * 2.6)) continue;
      const d = (hx - mx) ** 2 + (hy - my) ** 2;
      if (d < bd) { bd = d; best = [hx, hy]; }
    }
    return { name, x: best[0], y: best[1], hexes: c };
  });
};
const districtLabels = regionAnchor((i) => world.districts[H.district[i]].name);
const provinceLabels = regionAnchor((i) => world.districts[H.district[i]].province);

// ---------------------------------------------------------------------------------------------------------
// Camera and canvas
// ---------------------------------------------------------------------------------------------------------
const cam = new Camera(world.grid.worldW, world.grid.worldH);
cam.maxScale = 60;
let dpr = 1;
// The island's own extent (the world has 40 km of sea on every side).
const ISLAND = { x0: P.pad - 2, y0: P.pad - 2, x1: world.grid.worldW - P.pad + 2, y1: world.grid.worldH - P.pad + 2 };
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  cam.resize(w, h);
  dirty = true;
}
function home(animate = false) {
  const phone = cam.w < 760;
  const topbar = document.getElementById('topbar').offsetHeight;
  // Leave room for the lens card on the left (desktop) and the controls at the bottom (phone).
  const left = phone ? 12 : Math.min(250, cam.w * 0.2), right = phone ? 12 : 40;
  const top = topbar + (phone ? 40 : 20), bottom = phone ? 70 : 24;
  const iw = ISLAND.x1 - ISLAND.x0, ih = ISLAND.y1 - ISLAND.y0;
  const s = Math.min((cam.w - left - right) / iw, (cam.h - top - bottom) / ih);
  const cx = (ISLAND.x0 + ISLAND.x1) / 2 - ((left - right) / 2) / s;
  const cy = (ISLAND.y0 + ISLAND.y1) / 2 - ((top - bottom) / 2) / s;
  if (animate) cam.flyTo(cx, cy, s, 600);
  else { cam.stop(); cam.scale = s; cam.fitScale = s; cam.minScale = s * 0.6; cam.x = cx; cam.y = cy; }
  dirty = true;
}

// ---------------------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------------------
const SEA_BG = [16, 40, 66];
let dirty = true;
function hexPath(x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const [cx, cy] = grid.corners[k];
    const px = x + (cx / grid.R) * r, py = y + (cy / grid.R) * r;
    if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
const lensById = (id) => lenses.find((l) => l.id === id);

function render() {
  const lens = lensById(state.lens);
  const lensOn = lens.id !== 'terrain';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = cam.w, Hh = cam.h;
  ctx.fillStyle = rgb(SEA_BG); ctx.fillRect(0, 0, W, Hh);

  const s = cam.scale, r = grid.R * s;
  const v = cam.view();
  const { r0, r1, c0, c1 } = grid.range(v.x0, v.y0, v.x1, v.y1);
  const visible = [];
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) visible.push(row * grid.cols + col);
  const toS = (x, y) => [(x - cam.x) * s + W / 2, (y - cam.y) * s + Hh / 2];

  for (const q of world.hqs) q._xy = null;
  // 1. Fills
  for (const i of visible) {
    const [x, y] = toS(grid.cx(i), grid.cy(i));
    let c;
    if (lensOn && isLand(i)) {
      const lc = lensColor(lens, lens.value(i));
      c = lc ? mix(lc, [0, 0, 0], Math.max(0, -light[i]) * 0.6) : [120, 120, 112];
    } else {
      c = hexColor(world, i, light[i]);
      if (!isLand(i)) {
        // Fade the sea into the background towards the edge of the grid, so it has no hard rectangle.
        const cx = grid.cx(i), cy = grid.cy(i);
        const edge = Math.min(cx, cy, world.grid.worldW - cx, world.grid.worldH - cy);
        c = mix(SEA_BG, c, Math.min(1, Math.max(0, (edge - 4) / 45)));
      }
      if (lensOn) c = mix(c, [14, 30, 48], 0.35);
    }
    ctx.fillStyle = rgb(c);
    hexPath(x, y, r + 0.6);
    ctx.fill();
  }

  // 2. Ocean texture: faint wave strokes on deep water.
  if (r > 7) {
    ctx.strokeStyle = 'rgba(190,225,240,0.10)'; ctx.lineWidth = 1;
    for (const i of visible) {
      if (tName(i) !== 'ocean' || (i * 7) % 5) continue;
      const [x, y] = toS(grid.cx(i), grid.cy(i));
      ctx.beginPath(); ctx.moveTo(x - r * 0.4, y); ctx.quadraticCurveTo(x - r * 0.2, y - r * 0.18, x, y); ctx.quadraticCurveTo(x + r * 0.2, y + r * 0.18, x + r * 0.4, y); ctx.stroke();
    }
  }

  // 3. Ground detail, settlement and relief (terrain view only).
  if (!lensOn && r >= 9) {
    for (const i of visible) {
      if (!isLand(i)) continue;
      const [x, y] = toS(grid.cx(i), grid.cy(i));
      if (x < -r || y < -r || x > W + r || y > Hh + r) continue;
      const base = hexColor(world, i, light[i]);
      if (!cityAtHex.has(i)) {
        drawRelief(ctx, world, i, x, y, r);
        drawGround(ctx, world, i, x, y, r, base);
        if (tName(i) !== 'urban') drawSettlement(ctx, i, x, y, r, density(i));
      }
    }
  } else if (!lensOn && r >= 3.2) {
    for (const i of visible) {
      if (!isLand(i) || !H.relief[i]) continue;
      const [x, y] = toS(grid.cx(i), grid.cy(i));
      ctx.fillStyle = H.relief[i] === 2 ? 'rgba(70,62,54,0.75)' : 'rgba(96,80,50,0.4)';
      ctx.beginPath(); ctx.moveTo(x - r * 0.55, y + r * 0.3); ctx.lineTo(x, y - r * (H.relief[i] === 2 ? 0.7 : 0.4)); ctx.lineTo(x + r * 0.55, y + r * 0.3); ctx.closePath(); ctx.fill();
    }
  }

  // 4. Protected land: a soft hatch.
  if (!lensOn && state.layers.wonders && r >= 5) {
    ctx.strokeStyle = 'rgba(250,236,170,0.22)'; ctx.lineWidth = Math.max(1, r * 0.05);
    for (const i of visible) {
      if (!H.protected[i]) continue;
      const [x, y] = toS(grid.cx(i), grid.cy(i));
      ctx.beginPath();
      for (let k = -1; k <= 1; k++) { ctx.moveTo(x - r * 0.6 + k * r * 0.45, y + r * 0.6); ctx.lineTo(x + r * 0.2 + k * r * 0.45, y - r * 0.6); }
      ctx.stroke();
    }
  }

  // 5. Grid
  if (state.layers.grid && r >= 6) {
    ctx.strokeStyle = lensOn ? 'rgba(0,0,0,0.12)' : 'rgba(20,30,20,0.13)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const i of visible) {
      if (!isLand(i)) continue;
      const [x, y] = toS(grid.cx(i), grid.cy(i));
      for (let k = 0; k < 6; k++) { const [cx, cy] = grid.corners[k]; const px = x + cx * s, py = y + cy * s; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath();
    }
    ctx.stroke();
  }

  // 6. Edges: coast, districts, provinces.
  const edgeXY = (e, inset = 0) => {
    const [x, y] = toS(grid.cx(e.i), grid.cy(e.i));
    const [ax, ay] = grid.corners[e.d], [bx, by] = grid.corners[(e.d + 1) % 6];
    const k = 1 - inset;
    return [x + ax * s * k, y + ay * s * k, x + bx * s * k, y + by * s * k];
  };
  const inView = (e) => { const x = (grid.cx(e.i) - cam.x) * s + W / 2, y = (grid.cy(e.i) - cam.y) * s + Hh / 2; return x > -r * 2 && y > -r * 2 && x < W + r * 2 && y < Hh + r * 2; };
  const vis = edges.filter(inView);
  // coast
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(236,222,176,0.85)'; ctx.lineWidth = Math.max(1.2, r * 0.16);
  ctx.beginPath();
  for (const e of vis) if (e.kind === 'coast') { const [a, b, c, d] = edgeXY(e); ctx.moveTo(a, b); ctx.lineTo(c, d); }
  ctx.stroke();
  // province colour bands (inside each province, along its boundary and coast)
  if (r >= 2.5) {
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    const byColor = new Map();
    for (const e of vis) {
      if (e.kind === 'district') continue;
      const col = PROVINCE_COLORS[province(e.i)];
      if (!byColor.has(col)) byColor.set(col, []);
      byColor.get(col).push(e);
    }
    for (const [col, list] of byColor) {
      ctx.strokeStyle = col; ctx.globalAlpha = lensOn ? 0.55 : 0.85;
      ctx.beginPath();
      for (const e of list) { const [a, b, c, d] = edgeXY(e, e.kind === 'coast' ? 0.2 : 0.11); ctx.moveTo(a, b); ctx.lineTo(c, d); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(30,22,14,0.75)'; ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  for (const e of vis) if (e.kind === 'province') { const [a, b, c, d] = edgeXY(e); ctx.moveTo(a, b); ctx.lineTo(c, d); }
  ctx.stroke();
  ctx.setLineDash([Math.max(2, r * 0.25), Math.max(2, r * 0.2)]);
  ctx.strokeStyle = 'rgba(30,22,14,0.5)'; ctx.lineWidth = Math.max(0.8, r * 0.04);
  ctx.beginPath();
  for (const e of vis) if (e.kind === 'district' && e.i < e.j) { const [a, b, c, d] = edgeXY(e); ctx.moveTo(a, b); ctx.lineTo(c, d); }
  ctx.stroke();
  ctx.setLineDash([]);

  // 7. Sea routes and ferries
  if (state.layers.sea) {
    for (const route of world.seaRoutes) {
      const ferry = route.service === 'ferry';
      if (ferry && r < 5) continue;
      ctx.setLineDash(ferry ? [3, 3] : [Math.max(4, r * 0.5), Math.max(4, r * 0.4)]);
      ctx.strokeStyle = ferry ? 'rgba(240,240,230,0.7)' : route.service === 'trunk' ? 'rgba(255,226,150,0.6)' : 'rgba(220,235,240,0.38)';
      ctx.lineWidth = ferry ? 1.2 : route.service === 'trunk' ? 2 : 1.4;
      ctx.beginPath();
      route.line.forEach(([x, y], k) => { const [sx, sy] = toS(x, y); if (k) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Destination tags where trunk and feeder routes leave the map.
    ctx.font = `600 ${11}px "IBM Plex Sans", sans-serif`;
    for (const route of world.seaRoutes) {
      if (route.service === 'ferry' || !route.to) continue;
      const exit = route.line.find(([x, y]) => x < 4 || y < 4 || x > world.grid.worldW - 4 || y > world.grid.worldH - 4) || route.line[Math.min(route.line.length - 1, 6)];
      const [sx, sy] = toS(...exit);
      if (sx < (W >= 760 ? 250 : 0) || sy < 0 || sx > W || sy > Hh) continue;
      const label = `${route.to} · ${route.km?.toLocaleString('en') ?? ''} km`;
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(12,22,32,0.82)'; roundRect(sx - tw / 2, sy - 9, tw, 18, 9); ctx.fill();
      ctx.fillStyle = route.service === 'trunk' ? '#ffe29a' : '#d9ecf2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, sx, sy + 0.5);
    }
  }

  // 8. Expressways
  if (state.layers.roads) {
    for (const pass of [0, 1]) for (const ex of world.expressways) {
      const open = ex.status === 'open';
      if (pass === 0) { ctx.strokeStyle = 'rgba(40,24,10,0.6)'; ctx.lineWidth = Math.max(2.5, r * 0.22) + 2; ctx.setLineDash([]); if (!open) continue; }
      else { ctx.strokeStyle = open ? '#f2b84b' : 'rgba(242,184,75,0.8)'; ctx.lineWidth = Math.max(1.6, r * 0.16); ctx.setLineDash(open ? [] : [4, 4]); }
      ctx.beginPath();
      ex.line.forEach(([x, y], k) => { const [sx, sy] = toS(x, y); if (k) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // 9. Resources
  if (state.layers.resources && r >= 5) {
    for (const res of world.resources) {
      if (res.kind === 'falls' && r < 11) continue;
      if (res.kind === 'rice' && (cityAtHex.has(res.hex) || r < 7)) continue;
      let x, y;
      if (res.x != null) [x, y] = toS(res.x, res.y);
      else { [x, y] = toS(grid.cx(res.hex), grid.cy(res.hex)); x += r * 0.42; y += r * 0.35; }
      if (x < -20 || y < -20 || x > W + 20 || y > Hh + 20) continue;
      drawResource(ctx, x, y, Math.max(5, Math.min(14, r * 0.3)), res.kind);
    }
  }

  // 10. Ports
  if (state.layers.sea) {
    for (const p of world.ports) {
      const [x, y] = toS(grid.cx(p.hex), grid.cy(p.hex));
      drawAnchor(ctx, x - r * 0.55, y + r * 0.5, Math.max(6, Math.min(13, r * 0.32)));
    }
  }

  // 10b. Great works in progress
  if (state.layers.works && r >= 3.5) {
    for (const d of world.developments) {
      const [x, y] = toS(d.x, d.y);
      if (x < -20 || y < -20 || x > W + 20 || y > Hh + 20) continue;
      drawWork(ctx, x, y, Math.max(5.5, Math.min(13, r * 0.32)), /operational|complete|open/i.test(d.status || ''));
    }
  }

  // 11. Wonders
  if (state.layers.wonders) {
    for (const w of world.wonders) {
      const [x, y] = toS(w.x, w.y);
      if (x < -30 || y < -30 || x > W + 30 || y > Hh + 30) continue;
      const sz = Math.max(5, Math.min(16, r * 0.38));
      drawWonder(ctx, x, y, sz, w.kind);
      if (r >= 16) label(w.name.length > 30 ? w.name.slice(0, 29) + '…' : w.name, x, y + sz + 9, 'wonder');
    }
  }

  const drawHQs = () => {
  if (state.layers.hqs && r >= 3.5) {
    for (const q of world.hqs) {
      if (r < 8 && q.count < 5) continue;
      const [cx, cy] = toS(grid.cx(q.hex), grid.cy(q.hex));
      const x = cx + r * 0.62, y = cy + r * 0.05;
      if (x < -30 || y < -30 || x > W + 30 || y > Hh + 30) continue;
      const sz = Math.max(7, Math.min(18, r * 0.4)) * (q.count >= 100 ? 1.4 : q.count >= 10 ? 1.15 : 1);
      drawHQ(ctx, x, y, sz, q.count);
      q._xy = [x, y, sz];
    }
  }

  };
  // 12. Cities, company headquarters, then banners on top
  const bannerBoxes = [];
  if (state.layers.cities) {
    const boxes = bannerBoxes;
    const sorted = [...world.cities].sort((a, b) => b.pop - a.pop);
    for (const c of sorted) {
      const [x, y] = toS(grid.cx(c.hex), grid.cy(c.hex));
      if (x < -60 || y < -60 || x > W + 60 || y > Hh + 60) continue;
      const col = PROVINCE_COLORS[c.province];
      if (r >= 6) drawCity(ctx, x, y + r * 0.1, r * 1.05, c.size, col);
      else { ctx.fillStyle = col; ctx.strokeStyle = '#1b130c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 1.6 + c.size * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
    drawHQs();
    for (const c of sorted) {
      const [x, y] = toS(grid.cx(c.hex), grid.cy(c.hex));
      if (x < -80 || y < -40 || x > W + 80 || y > Hh + 40) continue;
      const box = cityBanner(c, x, y - Math.max(10, r * 0.95), boxes, r);
      if (box) boxes.push(box);
    }
  } else drawHQs();

  // 12b. Region names: provinces when zoomed out, districts in the middle range. Drawn last, so nothing
  // covers them, and moved to the nearest free spot so they never sit on a city banner or on each other.
  if (state.layers.names && !lensOn) {
    const showProv = r < 6.5, showDist = r >= 6.5 && r < 40;
    const list = showProv ? provinceLabels : showDist ? districtLabels : [];
    const fs = showProv ? Math.max(11, Math.min(17, r * 2.6)) : Math.max(12, Math.min(26, r * 1.3));
    ctx.font = `600 ${fs}px "Fraunces", serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const taken = [...bannerBoxes];
    const hit = (b) => taken.some((t) => !(b[2] < t[0] || b[0] > t[2] || b[3] < t[1] || b[1] > t[3]));
    const offsets = [[0, 0]];
    for (let k = 1; k <= 5; k++) for (const [dx, dy] of [[0, -1], [0, 1], [-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1], [-1, 0], [1, 0]]) offsets.push([dx * k, dy * k]);
    for (const L of list) {
      const [x0, y0] = toS(L.x, L.y);
      if (x0 < -200 || y0 < -50 || x0 > W + 200 || y0 > Hh + 50) continue;
      const text = (showProv ? L.name.replace(' ', '\u2009') : L.name).toUpperCase().split('').join('\u200a');
      const tw = ctx.measureText(text).width, th = fs * 1.1;
      let spot = null;
      for (const [dx, dy] of offsets) {
        const x = x0 + dx * tw * 0.5, y = y0 + dy * th * 1.1;
        const box = [x - tw / 2 - 3, y - th / 2, x + tw / 2 + 3, y + th / 2];
        if (!hit(box)) { spot = [x, y, box]; break; }
      }
      if (!spot) continue;
      const [x, y, box] = spot;
      taken.push(box);
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(16,12,6,0.6)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = showProv ? 'rgba(255,244,214,0.88)' : 'rgba(255,244,214,0.7)';
      ctx.fillText(text, x, y);
    }
  }

  // 13. Selection and hover
  const sel = state.selected;
  if (sel && sel.hex >= 0) {
    const [x, y] = toS(grid.cx(sel.hex), grid.cy(sel.hex));
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.5; hexPath(x, y, r); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,20,10,0.6)'; ctx.lineWidth = 1; hexPath(x, y, r + 2.5); ctx.stroke();
  }
  if (state.hover >= 0 && (!sel || sel.hex !== state.hover) && r >= 4) {
    const [x, y] = toS(grid.cx(state.hover), grid.cy(state.hover));
    ctx.strokeStyle = 'rgba(255,240,200,0.7)'; ctx.lineWidth = 1.5; hexPath(x, y, r); ctx.stroke();
  }
}

function roundRect(x, y, w, h, rad) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
}

function label(text, x, y, kind) {
  ctx.font = `italic 600 11px "Fraunces", serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,14,8,0.8)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = kind === 'wonder' ? '#ffe7a6' : '#fff'; ctx.fillText(text, x, y);
}

// A banner: province-coloured size badge (population in thousands) and the city name.
function cityBanner(c, x, y, boxes, r) {
  const big = c.size >= 3;
  // At the home zoom only the biggest cities get banners; more appear as you zoom in.
  const minSize = r < 4 ? 4 : r < 7 ? 3 : r < 12 ? 2 : 1;
  const isDistrictTop = world.cities.filter((k) => k.district === c.district)[0] === c;
  if (c.size < minSize && !(isDistrictTop && r >= 4.5)) return null;
  const fs = big ? 12.5 : 11.5;
  ctx.font = `600 ${fs}px "Fraunces", serif`;
  const name = c.name.length > 22 ? c.name.slice(0, 21) + '…' : c.name;
  const tw = ctx.measureText(name).width;
  const badge = `${Math.round(c.pop / 1000)}k`;
  ctx.font = `700 10px "IBM Plex Sans", sans-serif`;
  const bw = Math.max(22, ctx.measureText(badge).width + 10);
  const h = big ? 20 : 18, w = bw + tw + 14;
  const bx = x - w / 2, by = y - h;
  const box = [bx - 2, by - 2, bx + w + 2, by + h + 2];
  if (boxes.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) return null;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(bx + 1, by + 2, w, h, 4); ctx.fill();
  ctx.fillStyle = 'rgba(18,24,30,0.92)'; roundRect(bx, by, w, h, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(233,210,150,0.6)'; ctx.lineWidth = 1; roundRect(bx + 0.5, by + 0.5, w - 1, h - 1, 4); ctx.stroke();
  ctx.fillStyle = PROVINCE_COLORS[c.province]; roundRect(bx + 2, by + 2, bw, h - 4, 3); ctx.fill();
  ctx.fillStyle = '#16100a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(badge, bx + 2 + bw / 2, by + h / 2 + 0.5);
  ctx.font = `600 ${fs}px "Fraunces", serif`; ctx.fillStyle = '#f7ecd2'; ctx.textAlign = 'left';
  ctx.fillText(name, bx + bw + 8, by + h / 2 + 0.5);
  ctx.beginPath(); ctx.moveTo(x - 4, by + h); ctx.lineTo(x, by + h + 5); ctx.lineTo(x + 4, by + h); ctx.closePath();
  ctx.fillStyle = 'rgba(18,24,30,0.92)'; ctx.fill();
  c._box = box;
  return box;
}

// ---------------------------------------------------------------------------------------------------------
// Loop and input
// ---------------------------------------------------------------------------------------------------------
let last = performance.now();
const TRAILER = new URLSearchParams(location.search).has('trailer');
function frame(t) {
  if (TRAILER) return; // the trailer drives rendering frame by frame
  const dt = (t - last) / 1000; last = t;
  if (cam.step(dt)) dirty = true;
  if (dirty) { dirty = false; render(); ui.onCamera?.(); }
  requestAnimationFrame(frame);
}

const pointers = new Map();
let drag = null, pinch = null, moved = false;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
  moved = false;
  if (pointers.size === 1) drag = [e.offsetX, e.offsetY];
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
    drag = null;
  }
  cam.stop();
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    cam.panBy(mx - pinch.mx, my - pinch.my);
    cam.zoomAt(mx, my, d / pinch.d);
    pinch = { d, mx, my }; moved = true; dirty = true;
    return;
  }
  if (drag) {
    const dx = e.offsetX - drag[0], dy = e.offsetY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 3 || moved) {
      moved = true; cam.panBy(dx, dy); drag = [e.offsetX, e.offsetY]; dirty = true;
    }
    return;
  }
  if (e.pointerType === 'mouse') {
    const [wx, wy] = cam.toWorld(e.offsetX, e.offsetY);
    const i = grid.cellAt(wx, wy);
    if (i !== state.hover) { state.hover = i; dirty = true; ui.hover(i, e.offsetX, e.offsetY); }
    else ui.hover(i, e.offsetX, e.offsetY);
  }
});
const end = (e) => {
  const wasTap = pointers.size === 1 && !moved;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 1) drag = [...pointers.values()][0];
  if (!pointers.size) drag = null;
  if (wasTap && e.type === 'pointerup') pick(e.offsetX, e.offsetY);
};
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);
canvas.addEventListener('pointerleave', () => { if (state.hover !== -1) { state.hover = -1; dirty = true; ui.hover(-1); } });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
  cam.zoomBy(e.offsetX, e.offsetY, k);
  dirty = true;
}, { passive: false });
canvas.addEventListener('dblclick', (e) => { cam.zoomBy(e.offsetX, e.offsetY, 2); });

function pick(sx, sy) {
  const s = cam.scale, r = grid.R * s;
  const toS = (x, y) => [(x - cam.x) * s + cam.w / 2, (y - cam.y) * s + cam.h / 2];
  // Banners first, then wonders, then the hex underneath.
  for (const c of world.cities) {
    const b = c._box;
    if (b && sx >= b[0] && sx <= b[2] && sy >= b[1] && sy <= b[3]) return select({ type: 'city', city: c, hex: c.hex });
  }
  if (state.layers.wonders) {
    const sz = Math.max(7, Math.min(16, r * 0.38));
    for (const w of world.wonders) { const [x, y] = toS(w.x, w.y); if (Math.hypot(sx - x, sy - y) <= sz + 3) return select({ type: 'wonder', wonder: w, hex: w.hex }); }
  }
  if (state.layers.hqs) {
    for (const q of world.hqs) { if (!q._xy) continue; const [x, y, sz] = q._xy; if (Math.abs(sx - x) <= sz && sy >= y - sz * 0.9 && sy <= y + sz * 1.5) return select({ type: 'hq', hq: q, hex: q.hex }); }
  }
  if (state.layers.works && r >= 3.5) {
    const sz = Math.max(5.5, Math.min(13, r * 0.32));
    for (const d of world.developments) { const [x, y] = toS(d.x, d.y); if (Math.hypot(sx - x, sy - y) <= sz + 3) return select({ type: 'work', work: d, hex: d.hex }); }
  }
  if (state.layers.resources && r >= 11) {
    for (const res of world.resources) {
      if (res.x == null) continue;
      const [x, y] = toS(res.x, res.y);
      if (Math.hypot(sx - x, sy - y) <= Math.min(14, r * 0.3) + 3) return select({ type: 'resource', resource: res, hex: res.hex });
    }
  }
  const [wx, wy] = cam.toWorld(sx, sy);
  const i = grid.cellAt(wx, wy);
  if (i < 0) return select(null);
  if (cityAtHex.has(i)) return select({ type: 'city', city: cityAtHex.get(i), hex: i });
  if (!isLand(i) && !portAtHex.has(i)) return select(null);
  select({ type: 'hex', hex: i });
}
function select(sel) { state.selected = sel; dirty = true; ui.showSelection(sel); }

function jumpToHex(i, zoom = 14) {
  cam.stop(); cam.scale = Math.max(cam.scale, zoom / grid.R); cam.centerOn(grid.cx(i), grid.cy(i)); dirty = true;
}
function flyToHex(i, zoom = 14) {
  cam.flyTo(grid.cx(i), grid.cy(i), Math.max(cam.scale, zoom / grid.R), 900);
}

const ui = initUI({
  world, grid, lenses, state, cam,
  setLens: (id) => { state.lens = id; dirty = true; },
  setLayer: (k, v) => { state.layers[k] = v; dirty = true; },
  select, flyToHex, jumpToHex, home: () => home(true), redraw: () => { dirty = true; },
  zoom: (k) => { cam.zoomBy(cam.w / 2, cam.h / 2, k); dirty = true; },
  TERRAIN, PROVINCE_COLORS, lensColor, ramp,
});

window.addEventListener('resize', () => { resize(); });
resize();
home(false);
const hadHash = location.hash.length > 1;
ui.restoreFromHash?.();
// A short opening flight: start over the hill country and pull back to the whole island.
if (!TRAILER && !hadHash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const end = { x: cam.x, y: cam.y, s: cam.scale };
  const k = world.cities.find((c) => c.name === 'Kandy');
  if (k) { cam.scale = end.s * 4.5; cam.centerOn(grid.cx(k.hex), grid.cy(k.hex)); setTimeout(() => cam.flyTo(end.x, end.y, end.s, 2600), 350); }
}
document.fonts?.ready.then(() => { dirty = true; });
window.__map = { cam, world, grid, state, proj, render: () => render(), setLens: (id) => { state.lens = id; } };
if (TRAILER) { document.body.classList.add('trailer'); import('./trailer.js').then((m) => m.start(window.__map)); }
requestAnimationFrame(frame);
document.body.classList.add('ready');
