// The trailer's timeline, cut to the music. Times are video seconds.
//
// It opens silent: the dc mark alone, then "Sri Lanka's open data platform" full screen with gulls over a dusk sky. The music, "Retro Game" by the_mountain (Pixabay, Pixabay
// Content License, not stored in this repo), comes in at MUSIC.start from the track's drop (MUSIC.offset into the
// track), so its drop hit lands on the first map shot. The track's beat grid has a strong kick every 1.237 s
// (97 bpm); from MUSIC.start the kicks fall on KICK(k) = MUSIC.start + 1.237·k, and every cut is a hard cut on a
// kick (or a half kick for the fast lens run).
export const FPS = 30;
export const W = 1920, H = 1080;
export const MUSIC = { start: 3.9, offset: 17.30, fadeOut: 1.8, file: 'the_mountain-retro-game-593063.mp3' };
const P = 1.237;
export const KICK = (k) => +(MUSIC.start + P * k).toFixed(3);
export const DURATION = +(KICK(14) + 3.6).toFixed(3);

// [start, end, shot]. Shots are defined in trailer.js.
export const CUTS = [
  [0, 1.3, 'dc-logo'],
  [1.3, MUSIC.start, 'dc-head'],
  [KICK(0), KICK(2), 'logo'],
  [KICK(2), KICK(2.5), 'lens-density'],
  [KICK(2.5), KICK(3), 'lens-poverty'],
  [KICK(3), KICK(3.5), 'lens-piped'],
  [KICK(3.5), KICK(4), 'lens-growth'],
  [KICK(4), KICK(5), 'headquarters'],
  [KICK(5), KICK(6), 'port'],
  [KICK(6), KICK(7), 'wonders'],
  [KICK(7), KICK(8), 'harvest'],
  [KICK(8), KICK(9), 'treasury'],
  [KICK(9), KICK(10), 'trade'],
  [KICK(10), KICK(11), 'citizens'],
  [KICK(11), KICK(12), 'jaffna'],
  [KICK(12), KICK(13), 'galle'],
  [KICK(13), KICK(14), 'provinces'],
  [KICK(14), DURATION, 'end-card'],
];
