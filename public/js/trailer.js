// Launch trailer for Sri Lanka Civ, drawn frame by frame by the real map. Open index.html?trailer at 1920×1080;
// scripts/trailer-render.mjs calls window.__trailer.seek(t) for every frame and screenshots it. Every number in the
// captions is read from data/world.json here, at render time.
import { CUTS, DURATION, FPS } from './trailer-timeline.js';

const clamp01 = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
const smoother = (k) => { k = clamp01(k); return k * k * k * (k * (6 * k - 15) + 10); };
const easeOut = (k) => 1 - (1 - clamp01(k)) ** 3;
const lerp = (a, b, k) => a + (b - a) * k;
const local = (t, [a, b]) => clamp01((t - a) / (b - a));
const inShot = (t, [a, b]) => t >= a && t < b;
const win = (t, a, b, fi = 0.35, fo = 0.35) => Math.min(smooth((t - a) / fi), smooth((b - t) / fo));

function hash(n) { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export function start(map) {
  const { cam, world, grid } = map;
  const R = grid.R;
  const W = innerWidth, H = innerHeight;

  // ---------- facts, from the data ----------
  const pop = world.hexes.pop.reduce((a, b) => a + b, 0);
  const gnCount = 14021; // GN divisions in the Census 2024 index (counted at build time)
  const city = (n) => world.cities.find((c) => c.name === n);
  const at = (hex) => ({ x: grid.cx(hex), y: grid.cy(hex) });
  const kandy = at(city('Kandy').hex), colombo = at(city('Colombo').hex);
  const anu = at(city('Anuradhapura').hex), polo = at(city('Polonnaruwa').hex);
  const sig = world.wonders.find((w) => /sigiriya/i.test(w.name));
  const sigXY = sig ? map.proj(sig.lng, sig.lat) : [anu.x, anu.y];
  const P = world.projection;
  const island = { x: world.grid.worldW / 2, y: world.grid.worldH / 2 };
  const hqs = world.companies?.placed ?? 0;
  const wonders = world.wonders.length;
  const calls = world.calls.length;
  const datasets = world.sources.length;
  const cargo = world.ports.find((p) => p.name === 'Colombo');

  // ---------- overlay DOM ----------
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@700;900&display=block';
  document.head.appendChild(font);
  const css = document.createElement('style');
  css.textContent = `
    body.trailer #topbar, body.trailer #lens-card, body.trailer #legend, body.trailer #zoom, body.trailer #credit,
    body.trailer #lens-toggle, body.trailer #api-mobile, body.trailer #panel, body.trailer #tip { display: none !important; }
    body.trailer #modal { background: rgba(4,8,12,.55); backdrop-filter: none; }
    body.trailer .modal-card { transform-origin: 50% 50%; }
    body.trailer .modal-card .x { display: none; }
    .tr { position: fixed; inset: 0; pointer-events: none; z-index: 40; font-family: "IBM Plex Sans", sans-serif; color: #f6ecd2; }
    .tr-vig { position: fixed; inset: 0; z-index: 41; pointer-events: none; background: radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(0,0,0,.55) 100%); }
    .tr-bar { position: fixed; left: 0; right: 0; height: 0; background: #000; z-index: 45; }
    .tr-bar.top { top: 0 } .tr-bar.bot { bottom: 0 }
    .tr-black { position: fixed; inset: 0; background: #000; z-index: 44; opacity: 0; }
    .tr-grain { position: fixed; inset: -50px; z-index: 43; opacity: .045; pointer-events: none; }
    .tr-cap { position: fixed; left: 120px; bottom: 150px; z-index: 47; max-width: 1300px; }
    .tr-shade { position: fixed; left: 0; bottom: 0; width: 1500px; height: 620px; z-index: 46; pointer-events: none; opacity: 0;
      background: radial-gradient(ellipse at 18% 88%, rgba(6,10,14,.82) 0%, rgba(6,10,14,.55) 38%, rgba(6,10,14,0) 70%); }
    .tr-kick { font: 600 22px/1 "IBM Plex Sans"; letter-spacing: .32em; text-transform: uppercase; color: #f3d488; margin-bottom: 18px; display: flex; align-items: center; gap: 16px; }
    .tr-kick::before { content: ""; width: 56px; height: 2px; background: linear-gradient(90deg, transparent, #f3d488); }
    .tr-big { font: 900 104px/1.04 "Cinzel", serif; letter-spacing: .03em; text-transform: uppercase; color: #fff3d6;
      text-shadow: 0 3px 0 #6b4a17, 0 8px 40px rgba(0,0,0,.75); }
    .tr-sub { font: 500 30px/1.35 "IBM Plex Sans"; color: #e9dcc0; margin-top: 18px; text-shadow: 0 2px 18px rgba(0,0,0,.8); }
    .tr-cold .cold-t { font: 700 96px/1.2 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; color: #efe3c6; }
    .tr-logo { position: fixed; inset: 0; z-index: 47; display: grid; place-items: center; text-align: center; opacity: 0; }
    .tr-logo .in { display: flex; flex-direction: column; align-items: center; }
    .tr-logo .emb { width: 132px; height: 132px; filter: drop-shadow(0 0 40px rgba(243,212,136,.6)); }
    .tr-logo .pre { font: 700 58px/1 "Cinzel", serif; letter-spacing: .52em; margin: 22px 0 0 .52em; color: #f6ecd2; text-shadow: 0 4px 30px rgba(0,0,0,.8); }
    .tr-logo .civ { font: 900 290px/.9 "Cinzel", serif; letter-spacing: .06em; margin-left: .06em;
      background: linear-gradient(180deg, #fffaf0 0%, #f6dc94 38%, #d9a441 62%, #8a5a1c 100%); -webkit-background-clip: text; color: transparent;
      filter: drop-shadow(0 4px 0 #4a3210) drop-shadow(0 14px 50px rgba(0,0,0,.8)); }
    .tr-logo .rule { display: flex; align-items: center; gap: 22px; margin-top: 18px; color: #f3d488; font: 600 22px "IBM Plex Sans"; letter-spacing: .4em; text-transform: uppercase; }
    .tr-logo .rule::before, .tr-logo .rule::after { content: ""; width: 150px; height: 2px; background: linear-gradient(90deg, transparent, #f3d488); }
    .tr-logo .rule::after { transform: scaleX(-1); }
    .tr-cta { margin-top: 44px; display: flex; flex-direction: column; align-items: center; gap: 18px; }
    .tr-play { padding: 20px 56px; border-radius: 14px; font: 900 44px "Cinzel", serif; letter-spacing: .14em; color: #1a1205;
      background: linear-gradient(180deg, #fbe7a8, #d9a441 60%, #b07a2a); border: 2px solid #fff1c4; box-shadow: 0 0 0 4px rgba(26,18,5,.6), 0 12px 70px rgba(217,164,65,.55); }
    .tr-built { font: 500 26px "IBM Plex Sans"; color: rgba(246,236,210,.75); }
    .tr-built b { color: #f3d488; font-weight: 600; }
    .tr-urlx { font: 600 32px "IBM Plex Sans"; color: #f6ecd2; letter-spacing: .03em; text-shadow: 0 2px 18px rgba(0,0,0,.8); }
    .tr-end { position: fixed; inset: 0; z-index: 48; display: grid; place-items: center; text-align: center; opacity: 0; background: #0b0a10; }
    .tr-end .in { display: flex; flex-direction: column; align-items: center; }
    .tr-end .dc { width: 220px; height: 220px; border-radius: 40px; overflow: hidden; box-shadow: 0 20px 80px rgba(238,229,250,.18); }
    .tr-sky { position: fixed; inset: 0; z-index: 48; opacity: 0; overflow: hidden;
      background: linear-gradient(180deg, #1c1638 0%, #3b2a63 30%, #8a5a9a 58%, #e39aae 80%, #f7c99a 100%); }
    .tr-sky .sun { position: absolute; left: 50%; bottom: -260px; width: 1400px; height: 700px; margin-left: -700px; border-radius: 50%;
      background: radial-gradient(ellipse at 50% 50%, rgba(255,226,180,.85) 0%, rgba(255,196,160,.35) 35%, rgba(255,180,160,0) 70%); }
    .tr-sky canvas { position: absolute; inset: 0; }
    .tr-sky .head { position: absolute; inset: 0; display: grid; place-items: center; text-align: center;
      font: 800 168px/.98 "IBM Plex Sans"; letter-spacing: -.02em; color: #fbf6ff; text-transform: uppercase;
      text-shadow: 0 6px 60px rgba(40,20,70,.45); }
    .tr-chip { position: fixed; top: 110px; left: 120px; z-index: 47; padding: 14px 24px; border-radius: 999px; border: 1.5px solid rgba(243,212,136,.7); background: rgba(10,18,26,.78);
      font: 600 24px "IBM Plex Sans"; letter-spacing: .2em; text-transform: uppercase; color: #f3d488; }
    .tr-src { position: fixed; right: 120px; bottom: 96px; z-index: 47; font: 500 18px "IBM Plex Sans"; color: rgba(246,236,210,.75); text-align: right; }
    .tr-cold { position: fixed; inset: 0; z-index: 47; display: grid; place-items: center; text-align: center; font: 500 54px/1.3 "Fraunces", serif; color: #efe3c6; letter-spacing: .01em; }
    .tr-rays { position: fixed; inset: -20%; z-index: 42; pointer-events: none; opacity: 0;
      background: conic-gradient(from 0deg at 50% 50%, rgba(243,212,136,.0) 0deg, rgba(243,212,136,.14) 8deg, rgba(243,212,136,0) 16deg, rgba(243,212,136,0) 30deg, rgba(243,212,136,.10) 38deg, rgba(243,212,136,0) 46deg,
        rgba(243,212,136,0) 60deg, rgba(243,212,136,.12) 68deg, rgba(243,212,136,0) 76deg, rgba(243,212,136,0) 90deg, rgba(243,212,136,.10) 98deg, rgba(243,212,136,0) 106deg, rgba(243,212,136,0) 120deg,
        rgba(243,212,136,.12) 128deg, rgba(243,212,136,0) 136deg, rgba(243,212,136,0) 150deg, rgba(243,212,136,.1) 158deg, rgba(243,212,136,0) 166deg, rgba(243,212,136,0) 180deg, rgba(243,212,136,.12) 188deg, rgba(243,212,136,0) 196deg,
        rgba(243,212,136,0) 210deg, rgba(243,212,136,.1) 218deg, rgba(243,212,136,0) 226deg, rgba(243,212,136,0) 240deg, rgba(243,212,136,.12) 248deg, rgba(243,212,136,0) 256deg, rgba(243,212,136,0) 270deg, rgba(243,212,136,.1) 278deg,
        rgba(243,212,136,0) 286deg, rgba(243,212,136,0) 300deg, rgba(243,212,136,.12) 308deg, rgba(243,212,136,0) 316deg, rgba(243,212,136,0) 330deg, rgba(243,212,136,.1) 338deg, rgba(243,212,136,0) 346deg, rgba(243,212,136,0) 360deg); }
    .tr-embers { position: fixed; inset: 0; z-index: 42; pointer-events: none; }
  `;
  document.head.appendChild(css);
  const root = document.createElement('div');
  root.className = 'tr';
  root.innerHTML = `
    <div class="tr-rays"></div><canvas class="tr-embers" width="${W}" height="${H}"></canvas>
    <div class="tr-vig"></div><canvas class="tr-grain" width="${W + 100}" height="${H + 100}"></canvas>
    <div class="tr-black"></div>
    <div class="tr-cold"><div class="cold-t"></div></div>
    <div class="tr-chip"></div>
    <div class="tr-shade"></div><div class="tr-cap"><div class="tr-kick"></div><div class="tr-big"></div><div class="tr-sub"></div></div>
    <div class="tr-src"></div>
    <div class="tr-logo"><div class="in">
      <svg class="emb" viewBox="0 0 40 40"><path d="M20 2 36 11v18L20 38 4 29V11z" fill="#1d3a2c" stroke="#d9a441" stroke-width="1.6"/><path d="M19 9c3 1 6 5 7 9 1 5-1 10-5 12-3 1-5-1-6-4-1-4 0-8 1-11 0-2 1-5 3-6z" fill="#8fbf5a"/><path d="M22 14l3 6-3 1z" fill="#6c5a3a"/></svg>
      <div class="pre">SRI LANKA</div>
      <div class="civ">CIV</div>
      <div class="rule">A technical demo</div>
      <div class="tr-cta"><div class="tr-urlx">civ.developing-country.org</div><div class="tr-built">Built on the <b>developing-country.org</b> API</div></div>
    </div></div>
    <div class="tr-end"><div class="in">
      <svg class="dc" viewBox="0 0 64 64"><rect width="64" height="64" fill="#eee5fa"/><path fill="#0a0b0b" transform="translate(5.404 50.070) scale(0.02545 -0.02545)" d="M523 -24Q326 -24 214.0 118.0Q102 260 102 512Q102 672 155.0 792.0Q208 912 303.5 979.0Q399 1046 526 1046Q662 1046 749 946V1331L998 1444V0H749V84Q675 -24 523 -24ZM564 215Q628 215 673.0 237.5Q718 260 749 305V718Q718 760 668.5 784.0Q619 808 564 808Q463 808 408.0 731.5Q353 655 353 512Q353 418 378.0 351.5Q403 285 450.0 250.0Q497 215 564 215ZM1565.0 -24Q1424.0 -24 1321.0 41.0Q1218.0 106 1162.0 225.5Q1106.0 345 1106.0 510Q1106.0 675 1162.5 795.0Q1219.0 915 1323.0 980.5Q1427.0 1046 1568.0 1046Q1727.0 1046 1832.5 972.5Q1938.0 899 1985.0 755L1748.0 675Q1724.0 739 1678.0 773.5Q1632.0 808 1572.0 808Q1475.0 808 1417.5 728.0Q1360.0 648 1360.0 510Q1360.0 374 1416.0 294.0Q1472.0 214 1567.0 214Q1634.0 214 1681.5 252.0Q1729.0 290 1752.0 363L1988.0 292Q1943.0 135 1835.5 55.5Q1728.0 -24 1565.0 -24Z"/></svg>
    </div></div>
    <div class="tr-sky"><div class="sun"></div><canvas class="gulls-back" width="${W}" height="${H}"></canvas>
      <div class="head"><div>Sri Lanka’s<br>open data<br>platform</div></div>
      <canvas class="gulls-front" width="${W}" height="${H}"></canvas></div>
    <div class="tr-bar top"></div><div class="tr-bar bot"></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const canvas = document.getElementById('map');

  // grain tiles
  const grain = $('.tr-grain'), g2 = grain.getContext('2d');
  const tiles = [0, 1, 2, 3].map((n) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const x = c.getContext('2d'), img = x.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const v = hash(i + n * 999991) * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0); return c;
  });
  const embers = $('.tr-embers'), ex = embers.getContext('2d');

  // ---------- gulls over the headline: silhouettes against the dusk, flapping, then gliding ----------
  const gb = $('.gulls-back').getContext('2d'), gf = $('.gulls-front').getContext('2d');
  const GULLS = Array.from({ length: 11 }, (_, n) => {
    const z = n < 2 ? 0.9 + 0.1 * hash(n + 40) : 0.12 + 0.55 * hash(n + 41); // two close ones cross in front of the type
    return { z, y: n === 0 ? 300 : n === 1 ? 760 : 110 + hash(n + 42) * (H - 380),
      x0: n === 0 ? -700 : n === 1 ? -1900 : -200 + hash(n + 43) * (W + 100),
      vx: 90 + z * 900, vy: (hash(n + 44) - 0.6) * 50 * z, rate: 6 + hash(n + 45) * 3, ph: hash(n + 46) * 6.28 };
  });
  // A gull seen from behind: two tapered wings with the shallow M of a gull, folding with the flap.
  const gull = (g, s, flap) => {
    const elbow = (flap > 0 ? lerp(-0.12, -0.36, flap) : lerp(-0.12, 0.06, -flap)) * s;
    const tip = (flap > 0 ? lerp(0.0, -0.62, flap) : lerp(0.0, 0.34, -flap)) * s;
    const yAt = (u) => (u < 0.42 ? lerp(0, elbow, Math.sin((u / 0.42) * Math.PI / 2)) : lerp(elbow, tip, ((u - 0.42) / 0.58) ** 1.4));
    g.beginPath();
    for (const side of [-1, 1]) {
      const N = 14;
      for (let i = 0; i <= N; i++) { const u = i / N; const x = side * u * s * (1 - 0.08 * u * u), y = yAt(u); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      for (let i = N; i >= 0; i--) { const u = i / N; const x = side * u * s * (1 - 0.08 * u * u) - side * 0.05 * s * u, y = yAt(u) + s * (0.15 * (1 - u) ** 0.8 + 0.012); g.lineTo(x, y); }
      g.closePath();
    }
    g.fill();
    g.beginPath(); g.ellipse(0, 0.07 * s, 0.07 * s, 0.13 * s, 0, 0, Math.PI * 2); g.fill(); // body
    g.beginPath(); g.arc(0, -0.04 * s, 0.05 * s, 0, Math.PI * 2); g.fill();                // head
  };
  const paintGulls = (since) => {
    gb.clearRect(0, 0, W, H); gf.clearRect(0, 0, W, H);
    for (const b of GULLS) {
      const x = b.x0 + b.vx * since, y = b.y + b.vy * since + Math.sin(since * 2 + b.ph) * 8 * b.z;
      if (x < -300 || x > W + 300) continue;
      const s = 22 + b.z * 200;
      const cyc = (since * b.rate + b.ph) % 12.56; // flap for a while, then hold the wings out and glide
      const flap = cyc < 7 ? Math.sin(cyc * 1.6) : 0.1;
      const g = b.z > 0.8 ? gf : gb;
      const tone = Math.round(lerp(120, 18, b.z)); // far birds fade into the haze
      g.save(); g.translate(x, y); g.rotate(Math.sin(since * 1.3 + b.ph) * 0.07);
      g.filter = b.z > 0.85 ? 'blur(1.5px)' : 'none';
      g.fillStyle = `rgba(${tone + 14},${tone},${tone + 30},${lerp(0.6, 0.97, b.z)})`;
      gull(g, s, flap); g.restore();
    }
  };

  // ---------- camera ----------
  const setCam = (x, y, r) => { cam.stop(); cam.x = x; cam.y = y; cam.scale = r / R; };
  const camLerp = (a, b, k) => {
    const r = Math.exp(lerp(Math.log(a.r), Math.log(b.r), k));
    // keep the ground steady while zooming: position follows 1/zoom
    const u = Math.abs(1 / b.r - 1 / a.r) < 1e-9 ? k : (1 / r - 1 / a.r) / (1 / b.r - 1 / a.r);
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), r };
  };
  const wholeR = Math.min((H - 150) / ((world.grid.worldH - 2 * P.pad) / R), (W - 300) / ((world.grid.worldW - 2 * P.pad) / R));
  const WHOLE = { x: island.x, y: island.y + 8, r: wholeR };

  // ---------- caption helpers ----------
  const cap = (kick, big, sub, o, dy = 0) => {
    const el = $('.tr-cap');
    $('.tr-shade').style.opacity = o;
    el.style.opacity = o; el.style.transform = `translateY(${(1 - o) * 30 + dy}px)`;
    $('.tr-kick').textContent = kick; $('.tr-big').innerHTML = big; $('.tr-sub').textContent = sub;
  };
  const chip = (text, o) => { const el = $('.tr-chip'); el.textContent = text; el.style.opacity = o; el.style.transform = `translateX(${(1 - o) * -40}px)`; };
  const src = (text, o) => { const el = $('.tr-src'); el.textContent = text; el.style.opacity = o * 0.9; };

  let ledgerOpen = null;
  const setLedger = (tab) => {
    if (tab === ledgerOpen) return;
    const modal = document.getElementById('modal');
    if (!tab) { modal.hidden = true; ledgerOpen = null; return; }
    if (!ledgerOpen) document.getElementById('btn-ledger').click();
    const b = document.querySelector(`[data-ledger="${tab}"]`);
    if (b) b.click();
    ledgerOpen = tab;
  };

  // ---------- shots: one line of text each, hard cuts on the beat, a quick drift inside each ----------
  const ll = (lng, lat) => { const [x, y] = map.proj(lng, lat); return { x, y }; };
  const wonder = (re) => world.wonders.find((w) => re.test(w.name));
  const cityAt = (n, fb) => (city(n) ? at(city(n).hex) : fb);
  const yala = wonder(/yala/i), works0 = world.developments[0];
  const riceHexes = world.resources.filter((r) => r.kind === 'rice' && /Polonnaruwa|Anuradhapura/.test(r.district)).map((r) => at(r.hex));
  const rice = riceHexes.length ? { x: riceHexes.reduce((a, p) => a + p.x, 0) / riceHexes.length, y: riceHexes.reduce((a, p) => a + p.y, 0) / riceHexes.length } : polo;
  const lens = (id, label) => ({ lens: id, chip: `Lens · ${label}`, at: { x: island.x + 60, y: island.y + 8 }, r: wholeR * 1.02, d: [-14, 0], z: 1.05,
    kick: '13 lenses', big: 'Read the country.' });
  const SHOT = {
    'dc-logo': { dc: true },
    'dc-head': { sky: true },
    'end-card': { at: { x: island.x, y: island.y + 8 }, r: wholeR * 0.9, d: [0, 0], z: 1.03, logo: true, cta: true, dim: 0.62, blur: 2.5 },
    logo: { at: kandy, r: 36, d: [30, -10], z: 1.06, logo: true, dim: 0.45 },
    'lens-density': lens('density', 'Population density'),
    'lens-poverty': lens('poverty', 'Poverty'),
    'lens-piped': lens('piped', 'Piped water'),
    'lens-growth': lens('growth', 'Population change'),
    headquarters: { at: { x: colombo.x + 6, y: colombo.y - 4 }, r: 34, d: [-16, -10], z: 1.08, kick: 'Colombo', big: `${hqs.toLocaleString('en')} headquarters.` },
    port: { at: { x: colombo.x - 40, y: colombo.y }, r: 11, d: [18, 0], z: 1.1, kick: `Port of Colombo · ${cargo?.cargoYear}`, big: `${(cargo?.cargoKt / 1000).toFixed(1)} million tonnes<br>of cargo.` },
    wonders: { at: { x: sigXY[0], y: sigXY[1] }, r: 52, d: [-18, 8], z: 1.08, kick: 'Sigiriya', big: `${wonders} wonders.` },
    harvest: { at: rice, r: 26, d: [18, 10], z: 1.08, kick: 'The dry zone', big: 'The rice harvest.' },
    treasury: { at: island, r: wholeR * 1.3, d: [-10, 0], z: 1.02, ledger: 'treasury', kick: 'The ledger', big: 'The<br>treasury.', top: true },
    trade: { at: island, r: wholeR * 1.3, d: [10, 0], z: 1.02, ledger: 'trade', kick: 'The ledger', big: 'Trade and<br>debt.', top: true },
    citizens: { at: cityAt('Gampola', kandy), r: 32, d: [-22, -10], z: 1.08, kick: 'The hill country', big: `${(pop / 1e6).toFixed(1)} million people.` },
    jaffna: { at: cityAt('Jaffna', island), r: 28, d: [22, 6], z: 1.08, kick: 'The north', big: 'From Jaffna…' },
    galle: { at: cityAt('Galle', island), r: 28, d: [-22, -6], z: 1.08, kick: 'The south', big: '…to Galle.' },
    provinces: { lens: 'political', at: { x: island.x + 60, y: island.y + 8 }, r: wholeR * 0.98, d: [0, -12], z: 1.05, kick: 'Sri Lanka', big: '25 districts.<br>9 provinces.' },
  };

  // ---------- the cut ----------
  function seek(t) {
    const capEl = $('.tr-cap');
    cap('', '', '', 0); chip('', 0); src('', 0);
    $('.tr-cold').style.opacity = 0; $('.tr-rays').style.opacity = 0; $('.tr-end').style.opacity = 0; $('.tr-sky').style.opacity = 0;
    const logo = $('.tr-logo'); logo.style.opacity = 0;

    const i = Math.max(0, CUTS.findIndex(([a, b]) => t >= a && t < b));
    const [a, b, id] = i >= 0 && t < DURATION ? CUTS[i] : CUTS[CUTS.length - 1];
    const s = SHOT[id], k = local(t, [a, b]), since = t - a;
    // a caption that carries on from the previous shot does not re-animate
    let capStart = a;
    for (let j = i - 1; j >= 0 && SHOT[CUTS[j][2]].big === s.big; j--) capStart = CUTS[j][0];
    const rise = easeOut((t - capStart) / 0.18);

    let black = s.black ? 1 : 0;
    if (s.fadeIn) black = Math.max(black, 1 - smooth(since / s.fadeIn));

    if (s.at) {
      map.setLens(s.lens || 'terrain');
      const cx = s.at.x + s.d[0] * (k - 0.5), cy = s.at.y + s.d[1] * (k - 0.5);
      setCam(cx, cy, s.r * lerp(1, s.z, k));
      map.render();
    }
    setLedger(s.ledger || null);
    if (s.ledger) {
      const card = document.querySelector('.modal-card');
      document.getElementById('modal').style.opacity = 1;
      if (card) {
        card.style.opacity = 1;
        card.style.transform = `perspective(1600px) translateX(330px) translateY(${lerp(16, -16, k)}px) rotateY(-8deg) rotateX(3deg) scale(${lerp(0.9, 0.93, k)})`;
      }
    }

    if (s.center) {
      $('.tr-cold').style.opacity = rise;
      $('.cold-t').innerHTML = s.center;
      $('.cold-t').style.transform = `scale(${lerp(1.04, 1, rise) + k * 0.02})`;
    }
    if (s.big) {
      capEl.style.top = s.top ? '150px' : 'auto'; capEl.style.bottom = s.top ? 'auto' : '150px';
      $('.tr-shade').style.display = s.top ? 'none' : '';
      cap(s.kick || '', s.big, s.sub || '', rise);
      capEl.style.transform = `translateY(${(1 - rise) * 16}px)`;
    }
    if (s.chip) chip(s.chip, 1);

    if (s.logo) {
      logo.style.opacity = id === 'logo' ? 1 : smooth(since / 0.3) * (1 - smooth((t - (DURATION - 0.6)) / 0.6));
      logo.querySelector('.in').style.transform = `scale(${lerp(1, 0.97, k)})`;
      logo.querySelector('.rule').style.opacity = 1;
      const cta = logo.querySelector('.tr-cta');
      cta.style.display = s.cta ? '' : 'none';
      cta.style.opacity = s.cta ? smooth((since - 0.4) / 0.3) : 0;
      cta.style.transform = 'none';
      if (s.cta) { $('.tr-rays').style.opacity = 0.5; $('.tr-rays').style.transform = `rotate(${since * 4}deg)`; }
    }
    if (s.dc) {
      const end = $('.tr-end');
      end.style.opacity = 1;
      end.firstElementChild.style.opacity = 1;
      end.firstElementChild.style.transform = `scale(${1 - k * 0.015})`;
      const mark = end.querySelector('.dc');
      mark.style.opacity = since > 0.25 ? 1 : 0;
      mark.style.transform = `scale(${lerp(1.12, 1, easeOut((since - 0.25) / 0.25))})`;
      mark.style.filter = `drop-shadow(0 0 ${lerp(110, 0, smooth((since - 0.25) / 0.55))}px rgba(238,229,250,.9))`;
    }
    if (s.sky) {
      const sky = $('.tr-sky');
      sky.style.opacity = 1;
      const head = sky.querySelector('.head');
      head.style.opacity = smooth((since - 0.1) / 0.25);
      head.style.transform = `translateY(${lerp(20, 0, easeOut((since - 0.1) / 0.45))}px) scale(${1 + k * 0.025})`;
      sky.querySelector('.sun').style.transform = `translateY(${lerp(30, 0, k)}px)`;
      paintGulls(since);
    }

    const filt = `brightness(${1 - (s.dim || 0)}) saturate(1.08) contrast(1.04)${s.blur ? ` blur(${s.blur}px)` : ''}`;
    canvas.style.filter = filt;
    canvas.style.transform = 'none';

    // embers behind the game card
    ex.clearRect(0, 0, W, H);
    if (s.cta) {
      for (let n = 0; n < 70; n++) {
        const sp = 30 + hash(n) * 60, x0 = hash(n + 7) * W, ph = hash(n + 13) * 20;
        const y = H + 40 - ((t * sp + ph * 60) % (H + 120)), x = x0 + Math.sin(t * 0.9 + n) * 26;
        ex.fillStyle = `rgba(255,${190 + hash(n) * 50 | 0},120,${(0.2 + 0.5 * hash(n + 21)) * (y / H)})`;
        ex.beginPath(); ex.arc(x, y, 1 + hash(n + 3) * 2.2, 0, Math.PI * 2); ex.fill();
      }
    }

    // letterbox on the gameplay shots, off for the cards; black; grain
    const cards = s.cta || s.dc || s.sky;
    $('.tr-bar.top').style.height = $('.tr-bar.bot').style.height = `${cards ? 0 : 70}px`;
    $('.tr-black').style.opacity = black;
    const f = Math.floor(t * FPS);
    g2.clearRect(0, 0, grain.width, grain.height);
    const pat = g2.createPattern(tiles[f % 4], 'repeat'); g2.fillStyle = pat; g2.fillRect(0, 0, grain.width, grain.height);
    grain.style.transform = `translate(${(hash(f) - 0.5) * 60}px, ${(hash(f + 1) - 0.5) * 60}px)`;
  }

  const qt = new URLSearchParams(location.search).get('t');
  const fontsIn = new Promise((r) => (font.sheet ? r() : (font.onload = font.onerror = r)))
    .then(() => Promise.all(['700 60px Cinzel', '900 100px Cinzel'].map((f) => document.fonts.load(f))));
  fontsIn.then(() => document.fonts.ready).then(() => {
    window.__trailer = { seek, duration: DURATION, fps: FPS, ready: true };
    seek(qt ? Number(qt) : 0);
  });
}
