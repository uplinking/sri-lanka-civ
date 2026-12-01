// All map art for the Sri Lanka strategy map, drawn in code. Original work for this project.
import { hash01 } from './hex.js';

export const TERRAIN = {
  ocean: { color: [30, 66, 96], label: 'Ocean' },
  shallows: { color: [62, 128, 150], label: 'Shallow sea' },
  lake: { color: [70, 140, 178], label: 'Reservoir or lake' },
  forest: { color: [66, 112, 56], label: 'Tree cover' },
  scrub: { color: [138, 140, 78], label: 'Shrubland' },
  grassland: { color: [165, 172, 92], label: 'Grassland' },
  farmland: { color: [150, 186, 74], label: 'Cropland' },
  urban: { color: [184, 170, 150], label: 'Built-up' },
  bare: { color: [214, 196, 150], label: 'Bare or sparse' },
  marsh: { color: [104, 150, 120], label: 'Wetland' },
  mangrove: { color: [46, 104, 88], label: 'Mangrove' },
};

export const PROVINCE_COLORS = {
  Western: '#e0a43a', Central: '#c0564b', Southern: '#4fa3a5', Northern: '#7d6bc2', Eastern: '#d3794a',
  'North Western': '#6aa65b', 'North Central': '#c9a44e', Uva: '#b45f8f', Sabaragamuwa: '#5b86c4',
};

export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shade = (c, k) => (k >= 0 ? mix(c, [255, 248, 230], k) : mix(c, [12, 18, 14], -k));

// Base fill of a hex: terrain colour, cooled and lightened with altitude, plus hill-shading.
export function hexColor(world, i, light) {
  const h = world.hexes, t = world.terrainNames[h.terrain[i]];
  let c = TERRAIN[t].color;
  if (t === 'ocean') {
    const d = Math.min(1, Math.max(0, -h.elev[i] / 3000));
    return mix([52, 112, 138], [16, 40, 66], Math.sqrt(d));
  }
  if (t === 'shallows') return TERRAIN.shallows.color;
  if (t === 'lake') return c;
  const e = Math.max(0, h.elev[i]);
  if (t === 'forest') c = mix(c, [44, 92, 64], Math.min(1, e / 1600));
  if (e > 1200) c = mix(c, [128, 122, 104], Math.min(0.55, (e - 1200) / 1600));
  return shade(c, light);
}

// Small deterministic jitter inside a hex.
const jit = (i, k, r) => [(hash01(i, k) - 0.5) * r, (hash01(i, k + 97) - 0.5) * r];

function tree(ctx, x, y, s, base) {
  ctx.fillStyle = 'rgba(10,24,12,0.35)';
  ctx.beginPath(); ctx.ellipse(x + s * 0.2, y + s * 0.42, s * 0.6, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgb(shade(base, -0.42));
  ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgb(shade(base, -0.08));
  ctx.beginPath(); ctx.arc(x - s * 0.1, y - s * 0.12, s * 0.46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgb(shade(base, 0.28));
  ctx.beginPath(); ctx.arc(x - s * 0.22, y - s * 0.26, s * 0.2, 0, Math.PI * 2); ctx.fill();
}

function palm(ctx, x, y, s) {
  ctx.strokeStyle = 'rgba(70,52,30,0.9)'; ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.6); ctx.quadraticCurveTo(x + s * 0.12, y, x, y - s * 0.3); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,92,44,0.95)'; ctx.lineWidth = Math.max(1, s * 0.14);
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k - 2) * 0.7;
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.3);
    ctx.quadraticCurveTo(x + Math.cos(a) * s * 0.4, y - s * 0.3 + Math.sin(a) * s * 0.4 - s * 0.1, x + Math.cos(a) * s * 0.65, y - s * 0.3 + Math.sin(a) * s * 0.55 + s * 0.15);
    ctx.stroke();
  }
}

// Ground detail for one hex, drawn when the hex is at least ~10 px across.
export function drawGround(ctx, world, i, x, y, r, base) {
  const h = world.hexes, t = world.terrainNames[h.terrain[i]];
  const s = r * 0.24;
  if (t === 'forest' || t === 'mangrove') {
    const k = (t === 'mangrove' ? 6 : 5 + ((hash01(i, 3) * 3) | 0)) - (world.hexes.relief[i] ? 2 : 0);
    for (let j = 0; j < k; j++) {
      let [dx, dy] = jit(i, j, r * 1.05);
      if (world.hexes.relief[i]) dy = Math.abs(dy) * 0.8 + r * 0.12; // keep trees in front of the hills
      if (t === 'forest' && h.elev[i] < 120 && hash01(i, j + 40) < 0.3) palm(ctx, x + dx, y + dy, s * 1.1);
      else tree(ctx, x + dx, y + dy, s * (0.85 + hash01(i, j + 9) * 0.4), base);
    }
  } else if (t === 'farmland') {
    ctx.save();
    ctx.translate(x, y); ctx.rotate((hash01(i, 5) - 0.5) * 0.8);
    for (let j = -2; j <= 2; j++) {
      ctx.fillStyle = j % 2 ? rgb(shade(base, 0.14)) : rgb(shade(base, -0.1));
      ctx.fillRect(-r * 0.62, j * r * 0.22 - r * 0.09, r * 1.24, r * 0.18);
    }
    ctx.strokeStyle = 'rgba(70,90,40,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.55); ctx.lineTo(r * 0.05, r * 0.55); ctx.stroke();
    ctx.restore();
  } else if (t === 'grassland' || t === 'scrub') {
    ctx.strokeStyle = rgb(shade(base, -0.3), 0.8); ctx.lineWidth = Math.max(1, r * 0.04);
    for (let j = 0; j < 6; j++) {
      const [dx, dy] = jit(i, j, r * 1.2);
      ctx.beginPath();
      ctx.moveTo(x + dx - s * 0.3, y + dy); ctx.lineTo(x + dx - s * 0.1, y + dy - s * 0.5);
      ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx, y + dy - s * 0.65);
      ctx.moveTo(x + dx + s * 0.3, y + dy); ctx.lineTo(x + dx + s * 0.1, y + dy - s * 0.5);
      ctx.stroke();
    }
    if (t === 'scrub') for (let j = 0; j < 2; j++) { const [dx, dy] = jit(i, j + 20, r); tree(ctx, x + dx, y + dy, s * 0.7, base); }
  } else if (t === 'marsh') {
    ctx.strokeStyle = 'rgba(40,80,60,0.8)'; ctx.lineWidth = Math.max(1, r * 0.04);
    for (let j = 0; j < 7; j++) {
      const [dx, dy] = jit(i, j, r * 1.1);
      ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx + s * 0.15, y + dy - s * 0.8); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(90,150,180,0.5)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.25, r * 0.35, r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  } else if (t === 'urban') {
    for (let j = 0; j < 7; j++) {
      const [dx, dy] = jit(i, j, r * 1.1);
      ctx.fillStyle = j % 3 ? 'rgba(232,224,210,0.95)' : 'rgba(170,92,70,0.95)';
      ctx.fillRect(x + dx - s * 0.35, y + dy - s * 0.35, s * 0.7, s * 0.6);
    }
  } else if (t === 'bare') {
    ctx.fillStyle = 'rgba(150,120,80,0.55)';
    for (let j = 0; j < 10; j++) { const [dx, dy] = jit(i, j, r * 1.2); ctx.fillRect(x + dx, y + dy, Math.max(1, s * 0.18), Math.max(1, s * 0.18)); }
  } else if (t === 'lake') {
    ctx.strokeStyle = 'rgba(220,240,250,0.45)'; ctx.lineWidth = Math.max(1, r * 0.04);
    for (let j = 0; j < 3; j++) { const [dx, dy] = jit(i, j, r * 0.9); ctx.beginPath(); ctx.arc(x + dx, y + dy, s * 0.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
  }
}

// Relief on top of the ground: rounded hills or ridged mountains.
export function drawRelief(ctx, world, i, x, y, r) {
  const level = world.hexes.relief[i];
  if (!level) return;
  const e = world.hexes.elev[i];
  if (level === 1) {
    for (let j = 0; j < 2; j++) {
      const ox = (j ? 0.26 : -0.2) * r, oy = (j ? -0.02 : -0.18) * r, w = r * (0.36 + hash01(i, j + 60) * 0.1);
      ctx.fillStyle = 'rgba(104,86,52,0.78)';
      ctx.beginPath(); ctx.moveTo(x + ox - w, y + oy + w * 0.2); ctx.quadraticCurveTo(x + ox, y + oy - w * 0.9, x + ox + w, y + oy + w * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(240,226,180,0.28)';
      ctx.beginPath(); ctx.moveTo(x + ox - w, y + oy + w * 0.2); ctx.quadraticCurveTo(x + ox - w * 0.3, y + oy - w * 0.75, x + ox, y + oy - w * 0.35); ctx.quadraticCurveTo(x + ox - w * 0.2, y + oy, x + ox - w, y + oy + w * 0.2); ctx.fill();
    }
  } else {
    const peaks = [[-0.3, 0.05, 0.55], [0.28, 0.1, 0.5], [0, -0.12, 0.72]];
    for (const [ox, oy, hgt] of peaks) {
      const px = x + ox * r, py = y + oy * r, w = r * 0.42, ht = r * hgt * (0.9 + hash01(i, ox * 10 + 5) * 0.2);
      ctx.fillStyle = 'rgba(96,88,78,0.95)';
      ctx.beginPath(); ctx.moveTo(px - w, py + w * 0.35); ctx.lineTo(px, py - ht); ctx.lineTo(px + w, py + w * 0.35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(60,54,48,0.9)';
      ctx.beginPath(); ctx.moveTo(px, py - ht); ctx.lineTo(px + w, py + w * 0.35); ctx.lineTo(px + w * 0.15, py + w * 0.35); ctx.closePath(); ctx.fill();
      if (e > 1800) {
        ctx.fillStyle = 'rgba(232,230,220,0.9)';
        ctx.beginPath(); ctx.moveTo(px, py - ht); ctx.lineTo(px - w * 0.3, py - ht * 0.55); ctx.lineTo(px + w * 0.05, py - ht * 0.62); ctx.lineTo(px + w * 0.28, py - ht * 0.55); ctx.closePath(); ctx.fill();
      }
    }
  }
}

// Scattered roofs for well-settled countryside (Census 2024 density), so the map shows where people live.
export function drawSettlement(ctx, i, x, y, r, density) {
  const k = density > 3000 ? 6 : density > 1200 ? 4 : density > 500 ? 2 : 0;
  for (let j = 0; j < k; j++) {
    const [dx, dy] = jit(i, j + 300, r * 1.1);
    const s = r * 0.1;
    ctx.fillStyle = 'rgba(245,236,214,0.95)'; ctx.fillRect(x + dx - s, y + dy - s * 0.4, s * 2, s * 1.3);
    ctx.fillStyle = 'rgba(176,84,60,0.95)';
    ctx.beginPath(); ctx.moveTo(x + dx - s * 1.25, y + dy - s * 0.35); ctx.lineTo(x + dx, y + dy - s * 1.4); ctx.lineTo(x + dx + s * 1.25, y + dy - s * 0.35); ctx.closePath(); ctx.fill();
  }
}

// A city: a stone plinth with buildings, more of them the bigger the city.
export function drawCity(ctx, x, y, r, size, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(30,24,18,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 0.8, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8ccb4'; ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, r * 0.08);
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.3, r * 0.72, r * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const spots = [[0, -0.05, 1.25], [-0.36, 0.12, 0.85], [0.36, 0.1, 0.95], [-0.15, 0.3, 0.7], [0.18, 0.32, 0.75], [-0.5, 0.32, 0.55], [0.52, 0.32, 0.6]];
  const count = Math.min(spots.length, 2 + size);
  const order = [1, 2, 0, 3, 4, 5, 6].slice(0, count).sort((a, b) => spots[a][1] - spots[b][1]);
  for (const k of order) {
    const [ox, oy, hgt] = spots[k];
    const bx = x + ox * r, by = y + oy * r, w = r * 0.25, ht = r * 0.38 * hgt * (0.75 + size * 0.15);
    ctx.fillStyle = '#efe6d2'; ctx.fillRect(bx - w / 2, by - ht, w, ht);
    ctx.fillStyle = '#c9bb9c'; ctx.fillRect(bx + w * 0.1, by - ht, w * 0.4, ht);
    ctx.fillStyle = k === 0 && size >= 3 ? color : '#a8503c';
    ctx.beginPath(); ctx.moveTo(bx - w * 0.62, by - ht); ctx.lineTo(bx, by - ht - w * 0.65); ctx.lineTo(bx + w * 0.62, by - ht); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(60,50,40,0.55)';
    if (ht > r * 0.25) ctx.fillRect(bx - w * 0.2, by - ht * 0.55, w * 0.18, w * 0.18);
  }
  ctx.restore();
}

// Wonder medallion: a gold ring with a stupa (heritage) or a tree (national park).
export function drawWonder(ctx, x, y, s, kind) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,16,10,0.4)'; ctx.beginPath(); ctx.arc(x + s * 0.08, y + s * 0.1, s, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(x - s * 0.3, y - s * 0.3, s * 0.1, x, y, s);
  g.addColorStop(0, '#fff1c2'); g.addColorStop(1, '#c48a2c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kind === 'park' ? '#1f4f33' : '#5a3a1a';
  ctx.beginPath(); ctx.arc(x, y, s * 0.78, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6e7bf'; ctx.strokeStyle = '#f6e7bf'; ctx.lineWidth = Math.max(1, s * 0.08);
  if (kind === 'park') {
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.55); ctx.lineTo(x - s * 0.36, y + s * 0.05); ctx.lineTo(x - s * 0.16, y + s * 0.05); ctx.lineTo(x - s * 0.42, y + s * 0.38); ctx.lineTo(x + s * 0.42, y + s * 0.38); ctx.lineTo(x + s * 0.16, y + s * 0.05); ctx.lineTo(x + s * 0.36, y + s * 0.05); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - s * 0.06, y + s * 0.38, s * 0.12, s * 0.18);
  } else {
    ctx.beginPath(); ctx.moveTo(x - s * 0.5, y + s * 0.42); ctx.lineTo(x + s * 0.5, y + s * 0.42); ctx.lineTo(x + s * 0.44, y + s * 0.3); ctx.lineTo(x - s * 0.44, y + s * 0.3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + s * 0.3, s * 0.36, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - s * 0.1, y - s * 0.16, s * 0.2, s * 0.12);
    ctx.beginPath(); ctx.moveTo(x - s * 0.07, y - s * 0.16); ctx.lineTo(x, y - s * 0.6); ctx.lineTo(x + s * 0.07, y - s * 0.16); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// Resource badges.
export function drawResource(ctx, x, y, s, kind) {
  ctx.save();
  const bg = { rice: '#f3e7b0', falls: '#cfe8f3', industry: '#e3d6f0' }[kind];
  ctx.fillStyle = 'rgba(15,15,15,0.35)'; ctx.beginPath(); ctx.arc(x + s * 0.08, y + s * 0.1, s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = bg; ctx.strokeStyle = 'rgba(40,30,20,0.8)'; ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineCap = 'round';
  if (kind === 'rice') {
    ctx.strokeStyle = '#8a6a1c'; ctx.lineWidth = Math.max(1, s * 0.12);
    for (const a of [-0.45, 0, 0.45]) {
      ctx.beginPath(); ctx.moveTo(x, y + s * 0.6); ctx.quadraticCurveTo(x + a * s * 0.3, y, x + a * s * 0.9, y - s * 0.5); ctx.stroke();
      ctx.fillStyle = '#c9971f';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(x + a * s * (0.35 + k * 0.22), y - s * (0.0 + k * 0.18), s * 0.1, s * 0.16, a, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (kind === 'falls') {
    ctx.fillStyle = '#7a6a58'; ctx.fillRect(x - s * 0.6, y - s * 0.55, s * 1.2, s * 0.22);
    ctx.strokeStyle = '#2f7fb0'; ctx.lineWidth = Math.max(1, s * 0.16);
    for (const dx of [-0.28, 0, 0.28]) { ctx.beginPath(); ctx.moveTo(x + dx * s, y - s * 0.33); ctx.lineTo(x + dx * s, y + s * 0.4); ctx.stroke(); }
    ctx.strokeStyle = '#9ccfe6'; ctx.beginPath(); ctx.arc(x, y + s * 0.5, s * 0.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else if (kind === 'industry') {
    ctx.fillStyle = '#5b4a7a';
    ctx.beginPath(); ctx.moveTo(x - s * 0.6, y + s * 0.45); ctx.lineTo(x - s * 0.6, y - s * 0.05); ctx.lineTo(x - s * 0.25, y + s * 0.15); ctx.lineTo(x - s * 0.25, y - s * 0.05); ctx.lineTo(x + s * 0.1, y + s * 0.15); ctx.lineTo(x + s * 0.1, y - s * 0.55); ctx.lineTo(x + s * 0.35, y - s * 0.55); ctx.lineTo(x + s * 0.35, y + s * 0.0); ctx.lineTo(x + s * 0.6, y + s * 0.0); ctx.lineTo(x + s * 0.6, y + s * 0.45); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawAnchor(ctx, x, y, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(15,25,35,0.85)'; ctx.strokeStyle = '#e9d9a6'; ctx.lineWidth = Math.max(1, s * 0.1);
  ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#e9d9a6'; ctx.lineWidth = Math.max(1.2, s * 0.14); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y - s * 0.45, s * 0.14, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.3); ctx.lineTo(x, y + s * 0.55); ctx.moveTo(x - s * 0.3, y - s * 0.12); ctx.lineTo(x + s * 0.3, y - s * 0.12); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y + s * 0.1, s * 0.45, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.restore();
}

// A great work in progress: a tower crane over a half-built block, on an amber hex badge.
export function drawWork(ctx, x, y, s, done) {
  ctx.save();
  ctx.fillStyle = 'rgba(15,10,5,0.4)';
  hexBadge(ctx, x + s * 0.08, y + s * 0.1, s);
  ctx.fill();
  ctx.fillStyle = done ? '#7fb07a' : '#f0a63c'; ctx.strokeStyle = '#2a1a08'; ctx.lineWidth = Math.max(1, s * 0.1);
  hexBadge(ctx, x, y, s); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2a1a08';
  ctx.fillRect(x - s * 0.42, y + s * 0.12, s * 0.5, s * 0.36);
  ctx.fillStyle = 'rgba(42,26,8,0.45)'; ctx.fillRect(x - s * 0.42, y - s * 0.1, s * 0.5, s * 0.22);
  ctx.strokeStyle = '#2a1a08'; ctx.lineWidth = Math.max(1, s * 0.11); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + s * 0.3, y + s * 0.5); ctx.lineTo(x + s * 0.3, y - s * 0.55);
  ctx.moveTo(x - s * 0.55, y - s * 0.45); ctx.lineTo(x + s * 0.55, y - s * 0.45);
  ctx.moveTo(x - s * 0.3, y - s * 0.45); ctx.lineTo(x - s * 0.3, y - s * 0.2); ctx.stroke();
  ctx.restore();
}
function hexBadge(ctx, x, y, s) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k - Math.PI / 6; const px = x + s * Math.cos(a), py = y + s * Math.sin(a); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
  ctx.closePath();
}

// Company headquarters: a cluster of glass towers on a dark plinth, with the count on a tag.
export function drawHQ(ctx, x, y, s, count) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,10,20,0.4)'; ctx.beginPath(); ctx.ellipse(x + s * 0.1, y + s * 0.62, s * 0.95, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const towers = [[-0.5, 0.75, 0.32], [0, 1.25, 0.36], [0.48, 0.95, 0.32]];
  for (const [ox, h, w] of towers) {
    const bx = x + ox * s, top = y + s * 0.55 - h * s;
    ctx.fillStyle = '#5d7fa6'; ctx.fillRect(bx - w * s / 2, top, w * s, h * s);
    ctx.fillStyle = '#86a8cf'; ctx.fillRect(bx - w * s / 2, top, w * s * 0.45, h * s);
    ctx.fillStyle = 'rgba(255,240,190,0.85)';
    for (let k = 0.18; k < h - 0.1; k += 0.22) ctx.fillRect(bx - w * s * 0.3, top + k * s, w * s * 0.6, Math.max(1, s * 0.05));
    ctx.strokeStyle = '#1b2433'; ctx.lineWidth = Math.max(1, s * 0.06); ctx.strokeRect(bx - w * s / 2, top, w * s, h * s);
  }
  const label = String(count);
  ctx.font = `700 ${Math.max(9, s * 0.62)}px "IBM Plex Sans", sans-serif`;
  const tw = ctx.measureText(label).width + s * 0.5, th = Math.max(12, s * 0.8);
  ctx.fillStyle = '#1b2433'; ctx.strokeStyle = '#9cc3ee'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - tw / 2, y + s * 0.62, tw, th, th / 2) : ctx.rect(x - tw / 2, y + s * 0.62, tw, th); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e3f0ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + s * 0.62 + th / 2 + 0.5);
  ctx.restore();
}
