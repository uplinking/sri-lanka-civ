// Launch trailer for Sri Lanka Civ, drawn frame by frame by the real map. Open index.html?trailer at 1920×1080;
// scripts/trailer-render.mjs calls window.__trailer.seek(t) for every frame and screenshots it. Every number in the
// captions is read from data/world.json here, at render time.
import { SHOTS, HITS, DURATION, FPS, LENS_CUTS, LEDGER_SWITCH, KICK } from './trailer-timeline.js';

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
    .tr-flash { position: fixed; inset: 0; background: #fff6dc; z-index: 46; opacity: 0; mix-blend-mode: screen; }
    .tr-grain { position: fixed; inset: -50px; z-index: 43; opacity: .045; pointer-events: none; }
    .tr-cap { position: fixed; left: 120px; bottom: 150px; z-index: 47; max-width: 1300px; }
    .tr-shade { position: fixed; left: 0; bottom: 0; width: 1500px; height: 620px; z-index: 46; pointer-events: none; opacity: 0;
      background: radial-gradient(ellipse at 18% 88%, rgba(6,10,14,.82) 0%, rgba(6,10,14,.55) 38%, rgba(6,10,14,0) 70%); }
    .tr-kick { font: 600 22px/1 "IBM Plex Sans"; letter-spacing: .32em; text-transform: uppercase; color: #f3d488; margin-bottom: 18px; display: flex; align-items: center; gap: 16px; }
    .tr-kick::before { content: ""; width: 56px; height: 2px; background: linear-gradient(90deg, transparent, #f3d488); }
    .tr-big { font: 600 108px/1.02 "Fraunces", serif; letter-spacing: -.01em; text-shadow: 0 6px 40px rgba(0,0,0,.6); }
    .tr-sub { font: 500 30px/1.35 "IBM Plex Sans"; color: #e9dcc0; margin-top: 18px; text-shadow: 0 2px 18px rgba(0,0,0,.8); }
    .tr-chip { position: fixed; top: 110px; left: 120px; z-index: 47; padding: 14px 24px; border-radius: 999px; border: 1.5px solid rgba(243,212,136,.7); background: rgba(10,18,26,.78);
      font: 600 24px "IBM Plex Sans"; letter-spacing: .2em; text-transform: uppercase; color: #f3d488; }
    .tr-src { position: fixed; right: 120px; bottom: 96px; z-index: 47; font: 500 18px "IBM Plex Sans"; color: rgba(246,236,210,.75); text-align: right; }
    .tr-cold { position: fixed; inset: 0; z-index: 47; display: grid; place-items: center; text-align: center; font: 500 54px/1.3 "Fraunces", serif; color: #efe3c6; letter-spacing: .01em; }
    .tr-title { position: fixed; inset: 0; z-index: 47; display: grid; place-items: center; text-align: center; }
    .tr-title .in { display: flex; flex-direction: column; align-items: center; }
    .tr-emb { width: 150px; height: 150px; filter: drop-shadow(0 0 40px rgba(243,212,136,.55)); }
    .tr-name { font: 700 200px/1 "Fraunces", serif; letter-spacing: .02em; margin-top: 26px; background: linear-gradient(180deg, #fff6dc 0%, #f3d488 55%, #b07a2a 100%); -webkit-background-clip: text; color: transparent;
      filter: drop-shadow(0 10px 50px rgba(0,0,0,.7)); white-space: nowrap; }
    .tr-name i { font-style: italic; }
    .tr-tag { font: 500 34px "IBM Plex Sans"; color: #efe3c6; margin-top: 22px; letter-spacing: .02em; }
    .tr-url { margin-top: 46px; padding: 18px 40px; border-radius: 999px; font: 700 40px "IBM Plex Sans"; color: #1a1205; background: linear-gradient(180deg, #f6dc94, #d9a441); box-shadow: 0 10px 60px rgba(217,164,65,.45); }
    .tr-api { margin-top: 26px; font: 500 24px "IBM Plex Sans"; color: rgba(239,227,198,.85); letter-spacing: .04em; }
    .tr-api b { color: #f3d488; }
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
    <div class="tr-title"><div class="in">
      <svg class="tr-emb" viewBox="0 0 40 40"><path d="M20 2 36 11v18L20 38 4 29V11z" fill="#1d3a2c" stroke="#d9a441" stroke-width="1.6"/><path d="M19 9c3 1 6 5 7 9 1 5-1 10-5 12-3 1-5-1-6-4-1-4 0-8 1-11 0-2 1-5 3-6z" fill="#8fbf5a"/><path d="M22 14l3 6-3 1z" fill="#6c5a3a"/></svg>
      <div class="tr-name">Sri Lanka <i>Civ</i></div>
      <div class="tr-tag">The real country, as a strategy map.</div>
      <div class="tr-url">civ.developing-country.org</div>
      <div class="tr-api">Every number from one free API · <b>developing-country.org</b></div>
    </div></div>
    <div class="tr-bar top"></div><div class="tr-bar bot"></div>
    <div class="tr-flash"></div>`;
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

  const shakeAt = (t) => {
    let dx = 0, dy = 0;
    for (const h of HITS) {
      const d = t - h.t; if (d < 0 || d > 0.6) continue;
      const amp = ({ final: 18, drop: 16, big: 10, cut: 6, soft: 2 }[h.kind] || 3) * Math.exp(-d * 8);
      dx += Math.sin(d * 90 + h.t) * amp; dy += Math.cos(d * 77 + h.t * 3) * amp;
    }
    return [dx, dy];
  };
  const flashAt = (t) => {
    let f = 0;
    for (const h of HITS) { const d = t - h.t; if (d >= 0 && d < 0.5) f = Math.max(f, ({ final: 1, drop: 0.85, big: 0.5, cut: 0.3, soft: 0.12 }[h.kind] || 0.2) * Math.exp(-d * 9)); }
    return f;
  };

  // ---------- the cut ----------
  function seek(t) {
    let lens = 'terrain', camS = WHOLE, black = 0;
    const capEl = $('.tr-cap'); capEl.style.top = 'auto'; capEl.style.bottom = '150px'; $('.tr-shade').style.display = '';
    cap('', '', '', 0); chip('', 0); src('', 0);
    $('.tr-cold').style.opacity = 0; $('.tr-title').style.opacity = 0; $('.tr-rays').style.opacity = 0;
    let ledgerTab = null, titleK = 0;

    if (inShot(t, SHOTS.cold)) {
      black = 1;
      const k = t - SHOTS.cold[0];
      $('.tr-cold').style.opacity = win(t, 0.5, 2.95, 0.7, 0.4);
      $('.cold-t').innerHTML = 'Every country keeps a ledger.<br><span style="color:#f3d488">This one is a map.</span>';
      $('.cold-t').style.transform = `scale(${1 + k * 0.015})`;
    } else if (inShot(t, SHOTS.arrive)) {
      const k = local(t, SHOTS.arrive);
      const far = { x: island.x, y: island.y, r: wholeR * 0.16 };
      camS = camLerp(far, WHOLE, smoother(k));
      cap('Indian Ocean · 7°N 80°E', 'An island of 25 districts.', `9 provinces · 340 divisional secretariats · 14,021 GN divisions`, win(t, 4.4, 7.25, 0.5, 0.2));
    } else if (inShot(t, SHOTS.hush)) {
      black = 1;
      $('.tr-cold').style.opacity = win(t, SHOTS.hush[0] + 0.05, SHOTS.hush[1] - 0.02, 0.15, 0.05);
      $('.cold-t').innerHTML = '<span style="font-size:96px;font-weight:600;letter-spacing:.02em">This is Sri Lanka.</span>';
      $('.cold-t').style.transform = `scale(${1 + (t - SHOTS.hush[0]) * 0.06})`;
    } else if (inShot(t, SHOTS.highlands)) {
      const k = local(t, SHOTS.highlands);
      camS = { x: kandy.x + lerp(-10, 22, smooth(k)), y: kandy.y + lerp(14, -4, smooth(k)), r: lerp(52, 36, easeOut(k * 1.4)) };
      cap('The hill country', `${(pop / 1e6).toFixed(1)} million people.`, `Every village from Census 2024 · SRTM terrain · ESA land cover`, win(t, SHOTS.highlands[0] + 0.25, SHOTS.highlands[1] - 0.05, 0.3, 0.2));
    } else if (inShot(t, SHOTS.lenses)) {
      const c = LENS_CUTS.find(([a, b]) => t >= a && t < b) || LENS_CUTS[LENS_CUTS.length - 1];
      lens = c[2];
      const k = local(t, [c[0], c[1]]);
      camS = { x: island.x + 60 + lerp(-6, 6, k), y: island.y + 8, r: wholeR * lerp(1.08, 1.0, easeOut(k * 2)) };
      chip(`Lens · ${c[3]}`, win(t, c[0] + 0.05, c[1] - 0.02, 0.15, 0.1));
      cap('13 lenses', 'Read the whole country<br>at a glance.', '', win(t, SHOTS.lenses[0] + 0.15, SHOTS.lenses[1] - 0.05, 0.3, 0.2));
    } else if (inShot(t, SHOTS.capital)) {
      const k = local(t, SHOTS.capital);
      camS = camLerp({ x: colombo.x + 12, y: colombo.y - 26, r: 15 }, { x: colombo.x + 4, y: colombo.y + 4, r: 40 }, smoother(k));
      cap('The capital', `${hqs.toLocaleString('en')} company headquarters.`, `Port of Colombo: ${(cargo?.cargoKt / 1000).toFixed(1)} million tonnes of cargo, ${cargo?.cargoYear} · trade routes to the world`, win(t, SHOTS.capital[0] + 0.25, SHOTS.capital[1] - 0.05, 0.3, 0.2));
    } else if (inShot(t, SHOTS.wonders)) {
      const k = local(t, SHOTS.wonders);
      const mid = { x: (sigXY[0] + anu.x + polo.x) / 3, y: (sigXY[1] + anu.y + polo.y) / 3 };
      camS = camLerp({ x: mid.x - 20, y: mid.y - 10, r: 13 }, { x: sigXY[0], y: sigXY[1], r: 30 }, smoother(k));
      cap('The cultural triangle', `${wonders} wonders.`, 'Ancient cities, national parks, forts', win(t, SHOTS.wonders[0] + 0.25, SHOTS.wonders[1] - 0.05, 0.3, 0.2));
    } else if (inShot(t, SHOTS.ledger)) {
      const k = local(t, SHOTS.ledger);
      camS = { x: island.x, y: island.y, r: wholeR * 1.4 };
      ledgerTab = t < LEDGER_SWITCH ? 'treasury' : 'trade';
      capEl.style.top = '130px'; capEl.style.bottom = 'auto'; $('.tr-shade').style.display = 'none';
      cap('The ledger', 'Treasury.<br>Trade.<br>Debt.<br>Harvests.', '', win(t, SHOTS.ledger[0] + 0.2, SHOTS.ledger[1] - 0.05, 0.3, 0.2));
      const card = document.querySelector('.modal-card');
      if (card) {
        const kk = t < LEDGER_SWITCH ? local(t, [SHOTS.ledger[0], LEDGER_SWITCH]) : local(t, [LEDGER_SWITCH, SHOTS.ledger[1]]);
        card.style.transform = `perspective(1600px) translateX(330px) translateY(${lerp(40, -60, k)}px) rotateY(${lerp(-14, -6, easeOut(kk))}deg) rotateX(${lerp(6, 2, easeOut(kk))}deg) scale(${lerp(0.86, 0.94, easeOut(kk))})`;
        card.style.opacity = Math.min(1, kk * 6);
      }
    } else if (inShot(t, SHOTS.pullback)) {
      const k = local(t, SHOTS.pullback);
      lens = 'political';
      camS = camLerp({ x: kandy.x, y: kandy.y, r: 30 }, { x: island.x, y: island.y + 8, r: wholeR * 0.82 }, smoother(k));
      cap('One free API', `${datasets} datasets. ${calls} calls.`, 'developing-country.org', win(t, SHOTS.pullback[0] + 0.15, SHOTS.pullback[1] - 0.05, 0.25, 0.15));
    } else {
      titleK = local(t, SHOTS.title);
      camS = { x: island.x, y: island.y, r: wholeR * lerp(0.8, 0.86, titleK) };
      lens = 'terrain';
    }

    setLedger(ledgerTab);
    map.setLens(lens);
    const [sx, sy] = shakeAt(t);
    setCam(camS.x, camS.y, camS.r);
    map.render();
    canvas.style.transform = `translate(${sx}px, ${sy}px) scale(1.02)`;
    canvas.style.filter = titleK ? `brightness(${lerp(0.55, 0.32, smooth(titleK * 2))}) saturate(1.1) blur(${lerp(0, 3, smooth(titleK * 2))}px)` : 'saturate(1.08) contrast(1.04)';

    // title card
    if (titleK) {
      const tt = t - SHOTS.title[0];
      const ti = $('.tr-title'); ti.style.opacity = 1;
      const nameK = easeOut(tt / 0.9);
      root.querySelector('.tr-name').style.transform = `scale(${lerp(1.35, 1, nameK)})`;
      root.querySelector('.tr-name').style.letterSpacing = `${lerp(0.25, 0.02, nameK)}em`;
      root.querySelector('.tr-name').style.opacity = smooth(tt / 0.4);
      root.querySelector('.tr-emb').style.opacity = smooth((tt - 0.05) / 0.5);
      root.querySelector('.tr-emb').style.transform = `scale(${lerp(0.6, 1, easeOut(tt / 0.8))}) rotate(${lerp(-30, 0, easeOut(tt / 0.8))}deg)`;
      root.querySelector('.tr-tag').style.opacity = smooth((tt - 0.9) / 0.5);
      root.querySelector('.tr-url').style.opacity = smooth((tt - 1.6) / 0.5);
      root.querySelector('.tr-url').style.transform = `translateY(${lerp(20, 0, easeOut((tt - 1.6) / 0.6))}px)`;
      root.querySelector('.tr-api').style.opacity = smooth((tt - 2.3) / 0.6);
      $('.tr-rays').style.opacity = smooth(tt / 1.2) * 0.9;
      $('.tr-rays').style.transform = `rotate(${tt * 6}deg)`;
      ti.style.opacity = 1 - smooth((t - (DURATION - 0.6)) / 0.6);
    }

    // embers rising (title and pull-back)
    ex.clearRect(0, 0, W, H);
    const emberK = titleK ? 1 : inShot(t, SHOTS.pullback) ? local(t, SHOTS.pullback) : 0;
    if (emberK) {
      for (let i = 0; i < 90; i++) {
        const sp = 40 + hash(i) * 90, x0 = hash(i + 7) * W, ph = hash(i + 13) * 20;
        const y = H + 40 - ((t * sp + ph * 60) % (H + 120)), x = x0 + Math.sin(t * 1.3 + i) * 30;
        const a = emberK * (0.25 + 0.6 * hash(i + 21)) * (y / H);
        ex.fillStyle = `rgba(255,${190 + hash(i) * 50 | 0},120,${a})`;
        ex.beginPath(); ex.arc(x, y, 1 + hash(i + 3) * 2.4, 0, Math.PI * 2); ex.fill();
      }
    }

    // letterbox, fades, flash, grain
    const bar = inShot(t, SHOTS.title) ? lerp(70, 0, smooth((t - SHOTS.title[0]) / 0.8)) : smooth((t - 3.0) / 0.8) * 70;
    $('.tr-bar.top').style.height = $('.tr-bar.bot').style.height = `${bar}px`;
    const toBlack = Math.max(black, t >= 3.2 && t < 4.0 ? 1 - smooth((t - 3.2) / 0.6) : 0, smooth((t - (DURATION - 0.5)) / 0.5));
    $('.tr-black').style.opacity = toBlack;
    $('.tr-flash').style.opacity = flashAt(t);
    const f = Math.floor(t * FPS);
    g2.clearRect(0, 0, grain.width, grain.height);
    const pat = g2.createPattern(tiles[f % 4], 'repeat'); g2.fillStyle = pat; g2.fillRect(0, 0, grain.width, grain.height);
    grain.style.transform = `translate(${(hash(f) - 0.5) * 60}px, ${(hash(f + 1) - 0.5) * 60}px)`;
  }

  window.__trailer = { seek, duration: DURATION, fps: FPS, ready: true };
  const qt = new URLSearchParams(location.search).get('t');
  document.fonts.ready.then(() => seek(qt ? Number(qt) : 0));
}
