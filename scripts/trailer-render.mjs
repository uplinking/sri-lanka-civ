// Renders the launch trailer: drives headless Chrome over the DevTools protocol (no npm packages), seeks the
// trailer page to every frame, screenshots it, then muxes the frames with the score into an MP4 with ffmpeg.
//
//   node scripts/trailer-render.mjs [--from 0 --to 25] [--music path.mp3] → trailer/frames/*.jpg and trailer/sri-lanka-civ-trailer.mp4
//   node scripts/trailer-render.mjs --eval "expr"      → evaluate in the trailer page (debugging)
//   node scripts/trailer-render.mjs --stills 2,10,33   → trailer/stills/t<seconds>.jpg, one frame per time
//
// Needs Google Chrome and ffmpeg, and a local server for public/ on PORT (python3 -m http.server 8788 -d public).

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { FPS, DURATION, W, H, MUSIC } from '../public/js/trailer-timeline.js';
import { homedir } from 'node:os';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = arg('--port', '8788');
const FROM = Number(arg('--from', 0)), TO = Number(arg('--to', DURATION));
const EVAL = arg('--eval', null);
const STILLS = arg('--stills', null);
const MUSIC_FILE = arg('--music', `${homedir()}/Downloads/${MUSIC.file}`);
const OUT = new URL('../trailer/', import.meta.url).pathname;
const FRAMES = OUT + 'frames/';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${DBG}`, `--window-size=${W},${H}`, '--force-device-scale-factor=1',
  '--hide-scrollbars', '--disable-gpu', '--mute-audio', `--user-data-dir=/tmp/claude-501/trailer-chrome-${process.pid}`, 'about:blank',
], { stdio: 'ignore' });
process.on('exit', () => chrome.kill());

let ws, id = 0;
const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
        ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
        return;
      }
    } catch {}
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 800));
  return r.result?.result?.value;
};

await connect();
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?trailer` });
for (let i = 0; i < 100; i++) { if (await evaluate('!!(window.__trailer && window.__trailer.ready)').catch(() => false)) break; await sleep(200); }
await evaluate('document.fonts.ready.then(() => true)');
await sleep(500);

if (EVAL) {
  console.log(JSON.stringify(await evaluate(EVAL), null, 1));
  chrome.kill();
  process.exit(0);
}

if (STILLS) {
  mkdirSync(OUT + 'stills/', { recursive: true });
  for (const t of STILLS.split(',').map(Number)) {
    await evaluate(`window.__trailer.seek(${t}); new Promise((r) => requestAnimationFrame(() => r(1)))`);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    writeFileSync(`${OUT}stills/t${t}.jpg`, Buffer.from(shot.result.data, 'base64'));
  }
  chrome.kill();
  process.exit(0);
}

mkdirSync(FRAMES, { recursive: true });
const f0 = Math.round(FROM * FPS), f1 = Math.round(TO * FPS);
const t0 = Date.now();
for (let f = f0; f < f1; f++) {
  await evaluate(`window.__trailer.seek(${(f / FPS).toFixed(5)}); new Promise((r) => requestAnimationFrame(() => r(1)))`);
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 93, captureBeyondViewport: false });
  writeFileSync(`${FRAMES}${String(f).padStart(5, '0')}.jpg`, Buffer.from(shot.result.data, 'base64'));
  if (f % 30 === 0) process.stdout.write(`\r  frame ${f}/${f1} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
console.log(`\n  ${f1 - f0} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
chrome.kill();

if (FROM === 0 && TO === DURATION) {
  // The music file is not in the repository (Pixabay licence: use in a video, do not redistribute the track).
  // The video opens silent; the track comes in at MUSIC.start, from MUSIC.offset into the track.
  const audio = existsSync(MUSIC_FILE) ? ['-ss', String(MUSIC.offset), '-t', String(DURATION - MUSIC.start), '-i', MUSIC_FILE] : [];
  if (!audio.length) console.warn(`  no music at ${MUSIC_FILE}; rendering silent`);
  const ms = Math.round(MUSIC.start * 1000);
  const fade = `afade=t=in:st=0:d=0.02,adelay=${ms}|${ms},afade=t=out:st=${(DURATION - MUSIC.fadeOut).toFixed(2)}:d=${MUSIC.fadeOut}`;
  const args = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', FRAMES + '%05d.jpg', ...audio,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '14M', '-bufsize', '28M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    ...(audio.length ? ['-af', fade] : []),
    ...(audio.length ? ['-c:a', 'aac', '-b:a', '256k', '-t', String(DURATION)] : []), OUT + 'sri-lanka-civ-trailer.mp4'];
  await new Promise((r, j) => spawn('ffmpeg', args, { stdio: 'inherit' }).on('exit', (c) => (c ? j(new Error('ffmpeg failed')) : r())));
  console.log(`  wrote trailer/sri-lanka-civ-trailer.mp4`);
}
process.exit(0);
