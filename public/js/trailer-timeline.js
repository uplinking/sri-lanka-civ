// The trailer's timeline, cut to the music. Times are video seconds.
//
// Music: "Retro Game" by the_mountain (Pixabay, Pixabay Content License), not stored in this repo. The track's drop
// grid starts at 17.30 s (its drop hit sounds at 17.47 s) and a strong kick falls every 1.237 s (97 bpm, two kicks a bar). The video starts the track
// at MUSIC.offset, so the grid starts at 8.0 s and every cut below sits on a kick: KICK(k) = 8.0 + 1.237·k.
export const FPS = 30;
export const W = 1920, H = 1080;
export const MUSIC = { offset: 9.30, fadeIn: 0.4, fadeOut: 2.6, file: 'the_mountain-retro-game-593063.mp3' };
const P = 1.237;
export const KICK = (k) => +(8.0 + P * k).toFixed(3);
// The track's drop hit sounds 0.17 s after the beat grid's downbeat (a pickup), so the slam waits for it.
export const DROP = 8.17;
export const DURATION = +(KICK(19) + 7.0).toFixed(3);

export const SHOTS = {
  cold: [0, 3.2], // black, a line of text (music intro)
  arrive: [3.2, 7.25], // from the open ocean down to the island
  hush: [7.25, DROP], // the track's silent beat before the drop: black, one line
  highlands: [DROP, KICK(4)], // DROP: the hill country
  lenses: [KICK(4), KICK(8)], // four lenses, one per kick
  capital: [KICK(8), KICK(11)],
  wonders: [KICK(11), KICK(14)],
  ledger: [KICK(14), KICK(17)],
  pullback: [KICK(17), KICK(19)],
  title: [KICK(19), DURATION],
};
export const LENS_CUTS = [
  [KICK(4), KICK(5), 'density', 'Population density'],
  [KICK(5), KICK(6), 'growth', 'Population change 2012–2024'],
  [KICK(6), KICK(7), 'poverty', 'Poverty, 2019'],
  [KICK(7), KICK(8), 'piped', 'Piped water, 2024'],
];
export const LEDGER_SWITCH = KICK(15.5);

// Visual hits (flash and shake) on the cuts.
export const HITS = [
  { t: 3.2, kind: 'soft' },
  { t: DROP, kind: 'drop' },
  ...[4, 5, 6, 7].map((k) => ({ t: KICK(k), kind: 'cut' })),
  { t: KICK(8), kind: 'big' },
  { t: KICK(11), kind: 'cut' },
  { t: KICK(14), kind: 'big' },
  { t: LEDGER_SWITCH, kind: 'soft' },
  { t: KICK(17), kind: 'cut' },
  { t: KICK(19), kind: 'final' },
];
