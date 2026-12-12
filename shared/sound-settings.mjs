// The sound settings and which file each sound is: plain data, no browser code, so Node tests can load it (the page's frontend/src/sound.js
// plays the files and draws the controls). The settings are kept in the browser only (a small piece of text), never sent to the database.
export const SOUND_KEY = 'overloaded.sound';
export const DEFAULT_SOUND = { on: true, volume: 1, mix: { game: 1, turn: 1, commander: 1 }, turnSound: 'random' }; // sound is on by default and the slider starts at 100% (Kevin, 2026-11-06)
// The sounds the pages know. The files are in frontend/public/sfx/ and served at /sfx/NAME.mp3 (credits.md there says where each came from).
export const SOUND_FILES = { draw: '/sfx/draw.mp3', shuffle: '/sfx/shuffle.mp3', tap: '/sfx/tap.wav', playerjoin: '/sfx/playerjoin.mp3', ding: '/sfx/ding.wav', tick: '/sfx/tick.wav', poke: '/sfx/negative.wav',
  'commander-boom': '/sfx/commander-play-impact-bass-boom.mp3', 'commander-piano': '/sfx/commander-play-piano-hit.mp3', 'commander-smash': '/sfx/commander-play-smash.mp3',
  yourturn1: '/sfx/yourturn1.mp3', yourturn2: '/sfx/yourturn2.mp3', yourturn3: '/sfx/yourturn3.mp3', victory1: '/sfx/victory1.mp3', victory2: '/sfx/victory2.mp3' };
// How loud each sound is at a slider of 100% (an audio element's volume, 0 to 1). The files differ a lot in loudness, so each has its own gain, chosen so that all
// four have the SAME average level, and quiet: about -51.6 dBFS at a slider of 100% (Kevin, 2026-11-06: even them out and lower them all, draw was still loud).
// Measured in a browser (average level of the whole file, dBFS) on 2026-11-06, after the last file swap (tap 17:42, draw 17:55, yourturn 17:57): draw -31.4, shuffle -31.2, tap -51.6, yourturn -24.9.
// The gain that gives -51.6 is 10 ^ ((-51.6 - average) / 20): draw 0.10, shuffle 0.095, tap 1, yourturn 0.047. A sound cannot have a gain above 1, so the quietest file
// (tap) sets the target; a louder tap file would allow a louder set. RE-MEASURE AND RECOMPUTE whenever a sound file is replaced.
// A short sharp click (draw) can still feel punchier than its average says. Change one number to tune one sound.
// The three commander sounds (Kevin added them 2026-11-26) measured the same way that day: boom -12.8, piano -15.8, smash -19.2 (and the four above measured again: unchanged),
// so they sit at the same level too: 0.0115, 0.0162, 0.024 (four digits: 0.011 put boom over half a dB off the rest).
// LOUDER (2026-11-26 feedback, measured 2026-11-27): the shared level is now -39.6 dBFS, 12 dB above -51.6, so every gain is 10 ^ ((-39.6 - average) / 20). Tap needs 3.98, above 1, so
// frontend/src/sound.js plays through a Web Audio gain node, not the audio element's volume. Peaks measured the same day (dBFS): draw -0.5, shuffle -5.7, tap -29.7, yourturn -4.1, boom -3,
// piano -0.1, smash -3.9; with these gains the loudest peak is draw at -8.7, so nothing clips.
// NEW TAP AND THE DING (Kevin, 2026-12-02; tap.wav replaces tap.mp3, ding.wav is the first-player win): measured in a browser the same way, tap -27.1 average and -6.1 peak, ding -35.3 and -8.8,
// so tap 10 ^ ((-39.6 + 27.1) / 20) = 0.237 and ding 0.610.
// THE TICK (2026-12-02): made by Claude for the who-goes-first spin (two sines with a fast decay), written at -39.6 average so its gain is 1; peak -23.6.
// poke (negative.wav, Kevin's file, log entry 427) measured 2026-12-05 the same way (average of the whole file): -24.8 dBFS, peak -3.1, so 0.181 (the same method gives ding 0.6107).
// YOUR TURN AND VICTORY (Kevin's files, 2026-12-09, log entry 485): yourturn.mp3 is now playerjoin.mp3 (the lobby's join sound, same file, same gain). Measured the same way (decoded in
// headless Chrome, which gave yourturn -24.9/-4.1, ding -35.3/-8.8 and negative -24.8/-3.1 again): yourturn1 -25.0 average and -6.9 peak, yourturn2 -19.8 and -3.5, yourturn3 -29.2 and -15.3,
// victory1 -19.6 and -5.1, victory2 -19.9 and -3.8, so 0.1862, 0.1023, 0.302, 0.1 and 0.1035.
export const SOUND_GAIN = { draw: 0.389, shuffle: 0.38, tap: 0.237, playerjoin: 0.184, ding: 0.61, tick: 1, poke: 0.181, 'commander-boom': 0.0457, 'commander-piano': 0.0646, 'commander-smash': 0.0955,
  yourturn1: 0.1862, yourturn2: 0.1023, yourturn3: 0.302, victory1: 0.1, victory2: 0.1035 };
export const SOUND_PEAK_DB = { draw: -0.5, shuffle: -5.7, tap: -6.1, playerjoin: -4.1, ding: -8.8, tick: -23.6, poke: -3.1, 'commander-boom': -3, 'commander-piano': -0.1, 'commander-smash': -3.9,
  yourturn1: -6.9, yourturn2: -3.5, yourturn3: -15.3, victory1: -5.1, victory2: -3.8 };
// The tutorial's sounds (Kevin, 2026-12-12: "add sound effects to the tutorial in every possible scenario you can think of that would work well"): synthesized by
// scripts/make-tutorial-sfx.mjs at the shared average level (-39.6 dBFS over the whole file), so each has a gain of 1, like the tick; the peaks are what it printed. All are game sounds.
export const TUTORIAL_SOUNDS = { 'tut-lift': -30.5, 'tut-cast': -28.8, 'tut-resolve': -26.2, 'tut-fizzle': -26.0, 'tut-hit': -27.4, 'tut-die': -27.8, 'tut-heal': -29.9, 'tut-attack': -28.0, 'tut-block': -24.7, 'tut-land': -28.4 };
for (const [name, peak] of Object.entries(TUTORIAL_SOUNDS)) { SOUND_FILES[name] = `/sfx/${name}.wav`; SOUND_GAIN[name] = 1; SOUND_PEAK_DB[name] = peak; }

const cleanVolume = (value) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(1, Math.max(0, value)) * 100) / 100 : DEFAULT_SOUND.volume);

// Settings from the text kept in the browser, or from nothing: always a complete, valid { on, volume }. Anything damaged falls back to the default for
// that one field, and fields that are not settings are dropped.
export function readSoundSettings(text) {
  let raw = null;
  try { raw = typeof text === 'string' ? JSON.parse(text) : null; } catch { raw = null; }
  const object = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const mix = object.mix && typeof object.mix === 'object' && !Array.isArray(object.mix) ? object.mix : {};
  return { on: typeof object.on === 'boolean' ? object.on : DEFAULT_SOUND.on, volume: cleanVolume(object.volume), mix: Object.fromEntries(SOUND_GROUPS.map(([group]) => [group, typeof mix[group] === 'number' ? cleanVolume(mix[group]) : 1])),
    turnSound: typeof object.turnSound === 'string' && Object.hasOwn(TURN_SOUNDS, object.turnSound) ? object.turnSound : DEFAULT_SOUND.turnSound };
}

// The text to keep for a settings object (cleaned the same way it is read).
export function writeSoundSettings(settings) {
  const clean = readSoundSettings(JSON.stringify(settings ?? {}));
  return JSON.stringify({ on: clean.on, volume: clean.volume, mix: clean.mix, turnSound: clean.turnSound });
}

// How loud a sound plays: 0 when sound is off. At 0 the page plays nothing at all.
export const soundVolume = (settings) => (settings.on ? settings.volume : 0);

// The kinds of sound, each with its own slider under the main Volume (Kevin, 2026-11-29: "split the volume slider up into pieces"): [group, label].
export const SOUND_GROUPS = [['game', 'Game sounds'], ['turn', 'Your turn alert'], ['commander', 'Commander cast']]; // (Your turn and Commander until 2026-12-07)
// Which kind a sound is: the commander effects, the your-turn sounds and the first-player ding, and the rest (draw, shuffle, tap, the lobby's join sound, victory).
export const groupOf = (name) => (String(name).startsWith('commander-') ? 'commander' : /^yourturn[0-9]$/.test(String(name)) || name === 'ding' || name === 'tick' ? 'turn' : 'game');

// Which your-turn sound plays (Kevin, 2026-12-09: "The yourturn sfx choice is random but players can choose if they want a specific one to always play"): one of three at random, or one always.
export const TURN_SOUNDS = { random: 'Random', yourturn1: 'Sound 1', yourturn2: 'Sound 2', yourturn3: 'Sound 3' };
const TURN_PICKS = ['yourturn1', 'yourturn2', 'yourturn3'];
const pick = (list, random) => list[Math.min(list.length - 1, Math.max(0, Math.floor(random * list.length)))];
// The name of the sound to play when my turn begins. `random` is a number from 0 up to 1 (Math.random), passed in so tests can choose.
export const turnSoundFor = (settings, random = Math.random()) => { const choice = readSoundSettings(JSON.stringify(settings ?? {})).turnSound; return choice === 'random' ? pick(TURN_PICKS, random) : choice; };
// The game ended with a winner (Kevin, 2026-12-09: "Use the victory sfx i added that plays when a player wins, it is random"): one of the two at random.
export const VICTORY_SOUNDS = ['victory1', 'victory2'];
export const victorySoundFor = (random = Math.random()) => pick(VICTORY_SOUNDS, random);

// The lobby's join sound (Kevin, 2026-12-09: the old your-turn sound, renamed playerjoin, "plays whenever a new player joins during the lobby phase"): true when the members
// now hold someone who was not there before, other than me, while the table is in the lobby. The first look (before is null: the page has just loaded) plays nothing.
export function joinSoundDue(before, after, me, status) {
  if (status !== 'lobby' || !before || !after) return false;
  return Object.keys(after).some((uid) => uid !== me && !Object.hasOwn(before, uid));
}

// How loud a named sound plays: the main slider (or 0 when Sound is off) times the slider of its kind times that sound's own gain. 0 means play nothing.
export const soundLevel = (settings, name) => soundVolume(settings) * (settings.mix?.[groupOf(name)] ?? 1) * (Object.hasOwn(SOUND_GAIN, name) ? SOUND_GAIN[name] : 1);
