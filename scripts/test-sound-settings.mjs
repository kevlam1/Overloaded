import { existsSync } from 'node:fs';
// Tests for shared/sound-settings.mjs: the defaults, reading damaged text, and what each setting means for the volume.
import { TUTORIAL_SOUNDS, SOUND_KEY, DEFAULT_SOUND, SOUND_FILES, SOUND_GAIN, SOUND_PEAK_DB, readSoundSettings, writeSoundSettings, soundVolume, soundLevel, SOUND_GROUPS, groupOf, TURN_SOUNDS, turnSoundFor, victorySoundFor, joinSoundDue } from '../shared/sound-settings.mjs';
// (the main switch and volume, apart from the levels of each kind of sound added on 2026-11-29)
const ov = (settings) => ({ on: settings.on, volume: settings.volume });
const ovw = (text) => JSON.stringify(ov(JSON.parse(text)));

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

same('the key', SOUND_KEY, 'overloaded.sound');
same('sound is on by default at a volume of 1', ov(DEFAULT_SOUND), { on: true, volume: 1 });
const older = (object) => Object.fromEntries(Object.entries(object).filter(([name]) => !Object.hasOwn(TUTORIAL_SOUNDS, name))); // (the tutorial's sounds are checked on their own, below)
same('the sounds and their files', older(SOUND_FILES), { draw: '/sfx/draw.mp3', shuffle: '/sfx/shuffle.mp3', tap: '/sfx/tap.wav', playerjoin: '/sfx/playerjoin.mp3', ding: '/sfx/ding.wav', tick: '/sfx/tick.wav', poke: '/sfx/negative.wav', 'commander-boom': '/sfx/commander-play-impact-bass-boom.mp3', 'commander-piano': '/sfx/commander-play-piano-hit.mp3', 'commander-smash': '/sfx/commander-play-smash.mp3', yourturn1: '/sfx/yourturn1.mp3', yourturn2: '/sfx/yourturn2.mp3', yourturn3: '/sfx/yourturn3.mp3', victory1: '/sfx/victory1.mp3', victory2: '/sfx/victory2.mp3' });
same('the gain of each sound (chosen so all have the same average level, see the note in sound-settings.mjs)', older(SOUND_GAIN), { draw: 0.389, shuffle: 0.38, tap: 0.237, playerjoin: 0.184, ding: 0.61, tick: 1, poke: 0.181, 'commander-boom': 0.0457, 'commander-piano': 0.0646, 'commander-smash': 0.0955, yourturn1: 0.1862, yourturn2: 0.1023, yourturn3: 0.302, victory1: 0.1, victory2: 0.1035 });
same('no sound clips at 100%: every peak stays under -3 dBFS', Object.keys(SOUND_PEAK_DB).every((name) => SOUND_PEAK_DB[name] + 20 * Math.log10(SOUND_GAIN[name]) < -3), true);
// the files' measured average levels in dBFS (decoded in a browser on 2026-11-06): with each gain the four come out within half a dB of each other
const AVERAGE_DB = { draw: -31.4, shuffle: -31.2, tap: -27.1, playerjoin: -24.9, ding: -35.3, tick: -39.6, 'commander-boom': -12.8, 'commander-piano': -15.8, 'commander-smash': -19.2, poke: -24.8,
  yourturn1: -25.0, yourturn2: -19.8, yourturn3: -29.2, victory1: -19.6, victory2: -19.9 }; // (the commander sounds measured 2026-11-26; the your-turn and victory sounds 2026-12-09)
// the tutorial's sounds (2026-12-12): each a .wav that scripts/make-tutorial-sfx.mjs writes at the shared level, so a gain of 1, a game sound, and no clipping
same('the tutorial has ten sounds of its own', Object.keys(TUTORIAL_SOUNDS).length, 10);
same('each tutorial sound is its .wav at a gain of 1, a game sound', Object.keys(TUTORIAL_SOUNDS).every((name) => SOUND_FILES[name] === `/sfx/${name}.wav` && SOUND_GAIN[name] === 1 && groupOf(name) === 'game'), true);
same('each tutorial sound file is there', Object.keys(TUTORIAL_SOUNDS).every((name) => existsSync(`frontend/public${SOUND_FILES[name]}`)), true);
const atFull = Object.keys(AVERAGE_DB).map((name) => AVERAGE_DB[name] + 20 * Math.log10(SOUND_GAIN[name]));
same('at a slider of 100% all four sounds have the same average level to within half a dB', Math.max(...atFull) - Math.min(...atFull) < 0.5, true);
same('...and that level is -39.6 dBFS, 12 dB louder than before', Math.abs(Math.max(...atFull) + 39.6) < 0.3, true);
same('every sound with a file has a gain and the other way round', Object.keys(SOUND_GAIN).sort(), Object.keys(SOUND_FILES).sort());

// nothing stored, or text that is not settings, gives the defaults
for (const [label, text] of [['nothing', undefined], ['null', null], ['empty text', ''], ['not JSON', 'hello'], ['broken JSON', '{"on":'], ['a number', '5'], ['an array', '[1,2]'], ['the word null', 'null'], ['a string', '"on"'], ['a number as text', 5]]) {
  same(`${label} gives the defaults`, ov(readSoundSettings(text)), { on: true, volume: 1 });
}
same('good settings are read', ov(readSoundSettings('{"on":false,"volume":0.3}')), { on: false, volume: 0.3 });
same('off stays off', ov(readSoundSettings('{"on":false}')), { on: false, volume: 1 });
same('a missing on is the default (on)', ov(readSoundSettings('{"volume":0.2}')), { on: true, volume: 0.2 });
same('on as text is damaged: the default', ov(readSoundSettings('{"on":"false","volume":0.4}')), { on: true, volume: 0.4 });
same('on as a number is damaged: the default', ov(readSoundSettings('{"on":0,"volume":0.4}')), { on: true, volume: 0.4 });
same('volume 0 is kept (a silent setting)', ov(readSoundSettings('{"on":true,"volume":0}')), { on: true, volume: 0 });
same('volume 1 is kept', ov(readSoundSettings('{"volume":1}')), { on: true, volume: 1 });
same('a volume over 1 is cut to 1', ov(readSoundSettings('{"volume":7}')), { on: true, volume: 1 });
same('a negative volume is cut to 0', ov(readSoundSettings('{"volume":-3}')), { on: true, volume: 0 });
same('a volume as text is damaged: the default', ov(readSoundSettings('{"volume":"0.2"}')), { on: true, volume: 1 });
same('a volume of null is damaged: the default', ov(readSoundSettings('{"volume":null}')), { on: true, volume: 1 });
same('a volume of true is damaged: the default', ov(readSoundSettings('{"volume":true}')), { on: true, volume: 1 });
same('a volume with many decimals is rounded to two', ov(readSoundSettings('{"volume":0.123456}')), { on: true, volume: 0.12 });
same('other fields are dropped', ov(readSoundSettings('{"on":true,"volume":0.5,"evil":"<img>","__proto__":{"on":false}}')), { on: true, volume: 0.5 });

// writing: cleaned the same way, and reading it back gives the same settings
same('writing good settings', ovw(writeSoundSettings({ on: false, volume: 0.35 })), '{"on":false,"volume":0.35}');
same('writing nothing writes the defaults', ovw(writeSoundSettings(undefined)), '{"on":true,"volume":1}');
same('writing a bad volume writes the default volume', ovw(writeSoundSettings({ on: true, volume: 'loud' })), '{"on":true,"volume":1}');
same('writing a volume over 1 writes 1', ovw(writeSoundSettings({ on: true, volume: 9 })), '{"on":true,"volume":1}');
same('writing extra fields drops them', ovw(writeSoundSettings({ on: true, volume: 0.5, extra: 1 })), '{"on":true,"volume":0.5}');
for (const settings of [{ on: true, volume: 0.7 }, { on: false, volume: 0 }, { on: true, volume: 1 }, { on: false, volume: 0.45 }]) {
  same(`written then read gives the same settings (${JSON.stringify(settings)})`, ov(readSoundSettings(writeSoundSettings(settings))), settings);
}

// what the settings mean for the volume
same('on at 0.7 plays at 0.7', soundVolume({ on: true, volume: 0.7 }), 0.7);
same('off plays at 0 whatever the volume', soundVolume({ on: false, volume: 1 }), 0);
same('on at volume 0 plays at 0', soundVolume({ on: true, volume: 0 }), 0);

// how loud a named sound plays: the slider times the sound's own gain
same('at the default slider (100%) a sound plays at its gain', soundLevel(DEFAULT_SOUND, 'draw'), 0.389);
same('every sound plays at its own gain at the default', Object.keys(older(SOUND_FILES)).map((name) => soundLevel(DEFAULT_SOUND, name)), [0.389, 0.38, 0.237, 0.184, 0.61, 1, 0.181, 0.0457, 0.0646, 0.0955, 0.1862, 0.1023, 0.302, 0.1, 0.1035]);
same('a slider at 50% plays a sound at half its gain', soundLevel({ on: true, volume: 0.5 }, 'tap'), 0.1185);
same('a slider at 0 plays nothing', soundLevel({ on: true, volume: 0 }, 'tap'), 0);
same('Sound off plays nothing at any slider', soundLevel({ on: false, volume: 1 }, 'yourturn1'), 0);
same('an unknown sound name has no gain of its own: the slider as it is', soundLevel({ on: true, volume: 0.4 }, 'nothing'), 0.4);
same('a name from the prototype is not a gain', soundLevel({ on: true, volume: 1 }, 'toString'), 1);
same('a slider at 50% plays draw at half its gain', soundLevel({ on: true, volume: 0.5 }, 'draw'), 0.1945);

// the level of each kind of sound (Kevin, 2026-11-29)
same('three kinds of sound, each at 100% by default', [SOUND_GROUPS.map(([g]) => g), readSoundSettings(null).mix], [['game', 'turn', 'commander'], { game: 1, turn: 1, commander: 1 }]);
same('each sound belongs to one kind', ['draw', 'shuffle', 'tap', 'yourturn1', 'yourturn3', 'ding', 'tick', 'commander-boom', 'playerjoin', 'victory2'].map(groupOf), ['game', 'game', 'game', 'turn', 'turn', 'turn', 'turn', 'commander', 'game', 'game']);
same('a kind at 50% halves its sounds and leaves the others', [soundLevel({ on: true, volume: 1, mix: { game: 0.5, turn: 1, commander: 1 } }, 'draw'), soundLevel({ on: true, volume: 1, mix: { game: 0.5, turn: 1, commander: 1 } }, 'yourturn2')], [SOUND_GAIN.draw * 0.5, SOUND_GAIN.yourturn2]);
same('the main volume still applies over every kind', soundLevel({ on: true, volume: 0.5, mix: { game: 1, turn: 1, commander: 0.5 } }, 'commander-boom'), SOUND_GAIN['commander-boom'] * 0.25);
same('levels are kept and read back, damaged ones fall back to 100%', readSoundSettings(writeSoundSettings({ on: true, volume: 1, mix: { game: 0.3, turn: 'loud', commander: 7 } })).mix, { game: 0.3, turn: 1, commander: 1 });
same('settings kept before the levels existed read with every kind at 100%', readSoundSettings('{"on":true,"volume":0.4}').mix, { game: 1, turn: 1, commander: 1 });
// which your-turn sound plays (Kevin, 2026-12-09): one of three at random unless one is chosen; victory is one of two at random
same('the your-turn choice: Random or one of three sounds, Random by default', [Object.keys(TURN_SOUNDS), readSoundSettings(null).turnSound], [['random', 'yourturn1', 'yourturn2', 'yourturn3'], 'random']);
same('Random picks each of the three across the range', [0, 0.34, 0.67, 0.999].map((r) => turnSoundFor({}, r)), ['yourturn1', 'yourturn2', 'yourturn3', 'yourturn3']);
same('a chosen sound always plays, whatever the random number', [0, 0.5, 0.99].map((r) => turnSoundFor({ turnSound: 'yourturn2' }, r)), ['yourturn2', 'yourturn2', 'yourturn2']);
same('the choice is kept and read back; an unknown one is Random', [readSoundSettings(writeSoundSettings({ turnSound: 'yourturn3' })).turnSound, readSoundSettings('{"turnSound":"yourturn"}').turnSound, readSoundSettings('{"turnSound":"toString"}').turnSound], ['yourturn3', 'random', 'random']);
same('victory is one of the two at random', [0, 0.49, 0.5, 0.999].map(victorySoundFor), ['victory1', 'victory1', 'victory2', 'victory2']);
// the lobby's join sound: someone new, not me, in the lobby; never on the first look
same('a new player in the lobby plays the join sound', joinSoundDue({ a: 1 }, { a: 1, b: 1 }, 'a', 'lobby'), true);
same('...not when I am the one who joined', joinSoundDue({ b: 1 }, { a: 1, b: 1 }, 'a', 'lobby'), false);
same('...not on the first look, a player leaving, or once the match is playing', [joinSoundDue(null, { a: 1, b: 1 }, 'a', 'lobby'), joinSoundDue({ a: 1, b: 1 }, { a: 1 }, 'a', 'lobby'), joinSoundDue({ a: 1 }, { a: 1, b: 1 }, 'a', 'playing')], [false, false, false]);
console.log(`All ${checks} sound settings checks passed.`);
