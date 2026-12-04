// The trailer's timeline, cut to the music. Times are video seconds.
//
// Music: "Retro Game" by the_mountain (Pixabay, Pixabay Content License), not stored in this repo. The track's beat
// grid has a strong kick every 1.237 s (97 bpm, two kicks a bar); its drop hit sounds at 17.47 s. The video starts the
// track at MUSIC.offset, so the grid falls on KICK(k) = 8.0 + 1.237·k and every cut below is a hard cut on a kick
// (or on a half kick for the fast lens run).
export const FPS = 30;
export const W = 1920, H = 1080;
export const MUSIC = { offset: 9.30, fadeIn: 0.4, fadeOut: 2.2, file: 'the_mountain-retro-game-593063.mp3' };
const P = 1.237;
export const KICK = (k) => +(8.0 + P * k).toFixed(3);
// The drop hit sounds 0.17 s after the grid's downbeat (a pickup); the logo lands on it.
export const DROP = 8.17;
export const DURATION = +(KICK(19) + 7.0).toFixed(3);

// [start, end, shot]. Shots are defined in trailer.js.
export const CUTS = [
  [0, KICK(-5), 'every-district'],
  [KICK(-5), KICK(-4), 'every-town'],
  [KICK(-4), KICK(-3), 'every-hill'],
  [KICK(-3), KICK(-2), 'every-harbour'],
  [KICK(-2), KICK(-1), 'every-ruin'],
  [KICK(-1), DROP, 'introducing'],
  [DROP, KICK(3), 'logo'],
  [KICK(3), KICK(3.5), 'lens-density'],
  [KICK(3.5), KICK(4), 'lens-poverty'],
  [KICK(4), KICK(4.5), 'lens-piped'],
  [KICK(4.5), KICK(5), 'lens-growth'],
  [KICK(5), KICK(6), 'headquarters'],
  [KICK(6), KICK(7), 'port'],
  [KICK(7), KICK(8), 'works'],
  [KICK(8), KICK(9), 'wonders'],
  [KICK(9), KICK(10), 'ancient'],
  [KICK(10), KICK(11), 'parks'],
  [KICK(11), KICK(12), 'harvest'],
  [KICK(12), KICK(13), 'treasury'],
  [KICK(13), KICK(14), 'trade'],
  [KICK(14), KICK(15), 'citizens'],
  [KICK(15), KICK(16), 'jaffna'],
  [KICK(16), KICK(17), 'galle'],
  [KICK(17), KICK(18), 'provinces'],
  [KICK(18), KICK(19), 'your-turn'],
  [KICK(19), KICK(21.5), 'game-card'],
  [KICK(21.5), DURATION, 'dc-card'],
];
