// Launch trailer for Sri Lanka Civ, drawn frame by frame by the real map. Open index.html?trailer at 1920×1080;
// scripts/trailer-render.mjs calls window.__trailer.seek(t) for every frame and screenshots it. Every number in the
// captions is read from data/world.json here, at render time.
import { SHOTS, DURATION, FPS, LENS_CUTS, LEDGER_SWITCH, DROP } from './trailer-timeline.js';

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
    .tr-xfade { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 1; pointer-events: none; opacity: 0; }
    .tr-grain { position: fixed; inset: -50px; z-index: 43; opacity: .045; pointer-events: none; }
    .tr-cap { position: fixed; left: 120px; bottom: 150px; z-index: 47; max-width: 1300px; }
    .tr-shade { position: fixed; left: 0; bottom: 0; width: 1500px; height: 620px; z-index: 46; pointer-events: none; opacity: 0;
      background: radial-gradient(ellipse at 18% 88%, rgba(6,10,14,.82) 0%, rgba(6,10,14,.55) 38%, rgba(6,10,14,0) 70%); }
    .tr-kick { font: 600 22px/1 "IBM Plex Sans"; letter-spacing: .32em; text-transform: uppercase; color: #f3d488; margin-bottom: 18px; display: flex; align-items: center; gap: 16px; }
    .tr-kick::before { content: ""; width: 56px; height: 2px; background: linear-gradient(90deg, transparent, #f3d488); }
    .tr-big { font: 900 104px/1.04 "Cinzel", serif; letter-spacing: .03em; text-transform: uppercase; color: #fff3d6;
      text-shadow: 0 3px 0 #6b4a17, 0 8px 40px rgba(0,0,0,.75); }
    .tr-sub { font: 500 30px/1.35 "IBM Plex Sans"; color: #e9dcc0; margin-top: 18px; text-shadow: 0 2px 18px rgba(0,0,0,.8); }
    .tr-cold .cold-t { font: 700 64px/1.25 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; color: #efe3c6; }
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
    .tr-urlx { font: 600 32px "IBM Plex Sans"; color: #f6ecd2; letter-spacing: .03em; text-shadow: 0 2px 18px rgba(0,0,0,.8); }
    .tr-end { position: fixed; inset: 0; z-index: 48; display: grid; place-items: center; text-align: center; opacity: 0; background: #05080b; }
    .tr-end .a { font: 600 26px "IBM Plex Sans"; letter-spacing: .42em; text-transform: uppercase; color: rgba(239,227,198,.8); }
    .tr-end .b { font: 600 84px/1.1 "Fraunces", serif; color: #f3d488; margin-top: 22px; }
    .tr-end .c { font: 500 28px "IBM Plex Sans"; color: rgba(239,227,198,.75); margin-top: 26px; }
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
    <canvas class="tr-xfade"></canvas><div class="tr-rays"></div><canvas class="tr-embers" width="${W}" height="${H}"></canvas>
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
      <div class="rule">A strategy game</div>
      <div class="tr-cta"><div class="tr-play">PLAY FREE</div><div class="tr-urlx">civ.developing-country.org</div></div>
    </div></div>
    <div class="tr-end"><div>
      <div class="a">Built on the</div>
      <div class="b">developing-country.org API</div>
      <div class="c">Every number in the game is real data.</div>
    </div></div>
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

  // ---------- shots: one slow, continuous camera move each ----------
  const mid = { x: (sigXY[0] + anu.x + polo.x) / 3, y: (sigXY[1] + anu.y + polo.y) / 3 };
  const lensAt = (t) => (LENS_CUTS.find(([a, b]) => t >= a && t < b) || LENS_CUTS[LENS_CUTS.length - 1]);
  const VIEW = {
    arrive: (k) => ({ lens: 'terrain', cam: camLerp({ x: island.x, y: island.y, r: wholeR * 0.3 }, WHOLE, smoother(k)) }),
    highlands: (k) => ({ lens: 'terrain', cam: { x: kandy.x + lerp(-16, 14, k), y: kandy.y + lerp(10, -6, k), r: lerp(38, 34, k) } }),
    lenses: (k, t) => ({ lens: lensAt(t)[2], cam: { x: island.x + 60 + lerp(-10, 10, k), y: island.y + 8, r: wholeR * lerp(1.04, 1.0, k) } }),
    capital: (k) => ({ lens: 'terrain', cam: camLerp({ x: colombo.x + 16, y: colombo.y - 16, r: 22 }, { x: colombo.x + 4, y: colombo.y + 2, r: 28 }, smooth(k)) }),
    wonders: (k) => ({ lens: 'terrain', cam: camLerp({ x: mid.x - 16, y: mid.y - 8, r: 15 }, { x: lerp(mid.x, sigXY[0], 0.5), y: lerp(mid.y, sigXY[1], 0.5), r: 18 }, smooth(k)) }),
    ledger: (k) => ({ lens: 'terrain', cam: { x: island.x + lerp(-8, 8, k), y: island.y, r: wholeR * 1.3 } }),
    pullback: (k) => ({ lens: 'terrain', cam: camLerp({ x: island.x, y: island.y, r: wholeR * 1.3 }, { x: island.x, y: island.y + 8, r: wholeR * 0.86 }, smoother(k)) }),
    title: (k) => ({ lens: 'terrain', cam: { x: island.x, y: island.y + 8, r: wholeR * lerp(0.86, 0.9, k) } }),
  };
  const ORDER = ['arrive', 'hush', 'highlands', 'lenses', 'capital', 'wonders', 'ledger', 'pullback', 'title'];
  const XF = 0.8; // dissolve length between shots and between lenses

  const xfade = $('.tr-xfade'), xx = xfade.getContext('2d');
  const draw = (v) => { map.setLens(v.lens); setCam(v.cam.x, v.cam.y, v.cam.r); map.render(); };
  // Renders `from` into the dissolve layer (fading out over the live frame), then `to` as the live frame.
  const dissolve = (from, to, o) => {
    if (o > 0.001) {
      draw(from);
      if (xfade.width !== canvas.width) { xfade.width = canvas.width; xfade.height = canvas.height; }
      xx.clearRect(0, 0, xfade.width, xfade.height); xx.drawImage(canvas, 0, 0);
    }
    xfade.style.opacity = o > 0.001 ? o : 0;
    draw(to);
  };

  // ---------- the cut ----------
  function seek(t) {
    let black = 0;
    const capEl = $('.tr-cap'); capEl.style.top = 'auto'; capEl.style.bottom = '150px'; $('.tr-shade').style.display = '';
    cap('', '', '', 0); chip('', 0); src('', 0);
    $('.tr-cold').style.opacity = 0; $('.tr-rays').style.opacity = 0; $('.tr-end').style.opacity = 0;
    const logo = $('.tr-logo'); logo.style.opacity = 0;
    let ledgerTab = null, dim = 0;

    const name = t < SHOTS.cold[1] ? 'cold' : ORDER.find((n) => inShot(t, SHOTS[n])) || 'title';
    const view = (n) => VIEW[n]?.(local(t, SHOTS[n]), t);

    if (name === 'cold') {
      black = 1;
      $('.tr-cold').style.opacity = win(t, 0.5, 2.95, 0.8, 0.5);
      $('.cold-t').innerHTML = 'Every empire begins<br>with <span style="color:#f3d488">one island.</span>';
      $('.cold-t').style.transform = `scale(${1 + t * 0.01})`;
    } else if (name === 'arrive') {
      cap('25 districts · 9 provinces', 'One island.', 'Real terrain. Real towns. Real numbers.', win(t, 4.3, 6.9, 0.6, 0.4));
      black = Math.max(t < 4.0 ? 1 - smooth((t - 3.2) / 0.8) : 0, smooth((t - 6.85) / 0.4));
    } else if (name === 'hush') {
      black = 1;
      $('.tr-cold').style.opacity = win(t, SHOTS.hush[0] + 0.05, SHOTS.hush[1] + 0.4, 0.3, 0.3);
      $('.cold-t').innerHTML = '<span style="letter-spacing:.4em">Introducing</span>';
      $('.cold-t').style.transform = 'none';
    } else if (name === 'highlands') {
      // the logo rises out of black over the hill country, then gives way to the land
      const tt = t - DROP;
      black = 1 - smooth(tt / 1.4);
      $('.tr-cold').style.opacity = 1 - smooth(tt / 0.5);
      $('.cold-t').innerHTML = '<span style="letter-spacing:.4em">Introducing</span>';
      const lo = win(t, DROP + 0.2, DROP + 3.1, 1.0, 0.7);
      logo.style.opacity = lo; dim = lo * 0.45;
      logo.querySelector('.in').style.transform = `scale(${lerp(1.035, 1, easeOut(tt / 3))})`;
      logo.querySelector('.rule').style.opacity = smooth((tt - 0.7) / 0.6);
      logo.querySelector('.tr-cta').style.display = 'none';
      cap('The hill country', `${(pop / 1e6).toFixed(1)} million citizens.`, 'Every town and village from the 2024 census.', win(t, DROP + 3.3, SHOTS.highlands[1] - 0.1, 0.6, 0.4));
    } else if (name === 'lenses') {
      const c = lensAt(t);
      chip(`Lens · ${c[3]}`, win(t, c[0] + 0.15, c[1] + 0.05, 0.4, 0.3));
      cap('13 lenses', 'See everything.', 'Density, poverty, water, schools, jobs.', win(t, SHOTS.lenses[0] + 0.5, SHOTS.lenses[1] - 0.15, 0.6, 0.4));
    } else if (name === 'capital') {
      cap('Colombo', 'Build an economy.', `${hqs.toLocaleString('en')} company headquarters · ${(cargo?.cargoKt / 1000).toFixed(1)} million tonnes through the port`, win(t, SHOTS.capital[0] + 0.5, SHOTS.capital[1] - 0.15, 0.6, 0.4));
    } else if (name === 'wonders') {
      cap('The cultural triangle', `Discover ${wonders} wonders.`, 'Ancient cities, national parks and forts.', win(t, SHOTS.wonders[0] + 0.5, SHOTS.wonders[1] - 0.15, 0.6, 0.4));
    } else if (name === 'ledger') {
      const k = local(t, SHOTS.ledger);
      ledgerTab = t < LEDGER_SWITCH ? 'treasury' : 'trade';
      capEl.style.top = '150px'; capEl.style.bottom = 'auto'; $('.tr-shade').style.display = 'none';
      cap('The ledger', 'Balance<br>the<br>books.', 'Treasury, trade, debt, harvests.', win(t, SHOTS.ledger[0] + 0.4, SHOTS.ledger[1] - 0.2, 0.6, 0.5));
      const card = document.querySelector('.modal-card');
      if (card) {
        const dip = 1 - 0.95 * (1 - smooth(Math.abs(t - LEDGER_SWITCH) / 0.3));
        card.style.transform = `perspective(1600px) translateX(330px) translateY(${lerp(24, -24, k)}px) rotateY(-8deg) rotateX(3deg) scale(${lerp(0.9, 0.93, k)})`;
        card.style.opacity = win(t, SHOTS.ledger[0] + 0.2, SHOTS.ledger[1] - 0.1, 0.7, 0.6) * dip;
        document.getElementById('modal').style.opacity = win(t, SHOTS.ledger[0], SHOTS.ledger[1], 0.7, 0.6);
      }
    } else if (name === 'pullback') {
      cap('Your turn', 'Rule the island.', '', win(t, SHOTS.pullback[0] + 0.5, SHOTS.pullback[1] - 0.1, 0.6, 0.4));
    }

    setLedger(ledgerTab);

    // camera and dissolves
    if (VIEW[name]) {
      const i = ORDER.indexOf(name), prev = ORDER[i - 1];
      const since = t - SHOTS[name][0];
      let from = null, o = 0;
      // similar framings dissolve; different framings dip briefly through dark
      const DISSOLVE = { pullback: 1, title: 1 }, DIP = 0.32;
      if (VIEW[prev] && DISSOLVE[name] && since < XF) { from = view(prev); o = 1 - smooth(since / XF); }
      if (!DISSOLVE[name] && name !== 'arrive' && name !== 'highlands') black = Math.max(black, 1 - smooth(since / DIP));
      const next = ORDER[i + 1], left = SHOTS[name][1] - t;
      if (next && !DISSOLVE[next] && next !== 'hush' && VIEW[next]) black = Math.max(black, 1 - smooth(left / DIP));
      if (name === 'lenses') {
        const c = lensAt(t), j = LENS_CUTS.indexOf(c);
        if (j > 0 && t - c[0] < XF) { from = { ...view('lenses'), lens: LENS_CUTS[j - 1][2] }; o = 1 - smooth((t - c[0]) / XF); }
      }
      dissolve(from, view(name), from ? o : 0);
    } else {
      xfade.style.opacity = 0;
    }

    // title card, then the credit
    const tt = t - SHOTS.title[0];
    if (name === 'title') {
      const endAt = DURATION - 2.9;
      dim = 0.6 * smooth(tt / 1.2);
      logo.style.opacity = smooth(tt / 1.1) * (1 - smooth((t - endAt) / 0.7));
      logo.querySelector('.in').style.transform = `scale(${lerp(1.03, 1, easeOut(tt / 3))})`;
      logo.querySelector('.rule').style.opacity = smooth((tt - 0.6) / 0.6);
      const cta = logo.querySelector('.tr-cta'); cta.style.display = '';
      cta.style.opacity = smooth((tt - 1.2) / 0.7);
      cta.style.transform = `translateY(${lerp(14, 0, easeOut((tt - 1.2) / 0.9))}px)`;
      $('.tr-rays').style.opacity = smooth(tt / 1.6) * 0.6;
      $('.tr-rays').style.transform = `rotate(${tt * 3}deg)`;
      const end = $('.tr-end');
      end.style.opacity = smooth((t - endAt) / 0.7);
      end.firstElementChild.style.opacity = 1 - smooth((t - (DURATION - 0.6)) / 0.6);
      end.firstElementChild.style.transform = `translateY(${lerp(10, 0, easeOut((t - endAt) / 1.2))}px)`;
      $('.tr-end .c').textContent = `${datasets} datasets, ${calls} calls. Every number in the game is real data.`;
    }
    const filt = `brightness(${1 - dim}) saturate(1.08) contrast(1.04)${name === 'title' ? ` blur(${lerp(0, 2.5, smooth(tt / 1.2))}px)` : ''}`;
    canvas.style.filter = filt; xfade.style.filter = filt;
    canvas.style.transform = 'none';

    // embers drifting up behind the title
    ex.clearRect(0, 0, W, H);
    if (name === 'title') {
      const ek = smooth(tt / 1.5);
      for (let i = 0; i < 70; i++) {
        const sp = 30 + hash(i) * 60, x0 = hash(i + 7) * W, ph = hash(i + 13) * 20;
        const y = H + 40 - ((t * sp + ph * 60) % (H + 120)), x = x0 + Math.sin(t * 0.9 + i) * 26;
        const a = ek * (0.2 + 0.5 * hash(i + 21)) * (y / H);
        ex.fillStyle = `rgba(255,${190 + hash(i) * 50 | 0},120,${a})`;
        ex.beginPath(); ex.arc(x, y, 1 + hash(i + 3) * 2.2, 0, Math.PI * 2); ex.fill();
      }
    }

    // letterbox, black, grain
    const bar = name === 'title' ? lerp(70, 0, smooth(tt / 1.2)) : smooth((t - 3.0) / 1.0) * 70;
    $('.tr-bar.top').style.height = $('.tr-bar.bot').style.height = `${bar}px`;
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
