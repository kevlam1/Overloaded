// Sound effects for the table pages: play(name) and the small settings control (Sound on or off, and a volume slider), remembered in this browser.
// A sound that fails to load or play (a blocked autoplay, a missing file) never breaks the page: it is simply silent.
import { makeSafeStore } from './safe-store.js';
import { soundsToPlay, SOUND_GAP_MS } from '../../shared/table-sounds.mjs';
import { SOUND_KEY, SOUND_FILES, readSoundSettings, writeSoundSettings, soundLevel, SOUND_GROUPS, TURN_SOUNDS, turnSoundFor, victorySoundFor } from '../../shared/sound-settings.mjs';

const store = makeSafeStore();
let settings = readSoundSettings(store.get(SOUND_KEY));
const loaded = {};

function audioFor(name) {
  if (!Object.hasOwn(SOUND_FILES, name)) return null;
  if (!loaded[name]) {
    loaded[name] = new Audio(SOUND_FILES[name]);
    loaded[name].preload = 'auto';
  }
  return loaded[name];
}

// Plays a sound once at the saved volume times that sound's own gain (shared/sound-settings.mjs). A copy of the loaded element plays, so a sound can overlap itself (two quick draws).
// The copy plays through a Web Audio gain node (2026-11-27), because some gains are above 1 and an audio element's volume stops at 1. Without Web Audio it plays at most at full volume.
let context = null;
function audioContext() {
  if (context) return context;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  try { context = new Context(); } catch { context = null; }
  return context;
}
// Making the sound system takes the browser about 50 ms, once. It is made at the first press of a key or a button (a press, before its click: Kevin, 2026-12-07, the
// Houston mulligan jumped because its shuffle was the page's first sound and made it in the middle of the cards' move). A browser lets sound start only after a press anyway.
if (typeof window !== 'undefined') {
  const warm = () => { window.removeEventListener('pointerdown', warm, true); window.removeEventListener('keydown', warm, true); if (soundLevel(settings, 'draw') > 0) audioContext(); };
  window.addEventListener('pointerdown', warm, true);
  window.addEventListener('keydown', warm, true);
}
// Each sound has a few players of its own (up to VOICES, so quick draws still overlap), each wired to its gain once and used again (Kevin, 2026-12-07: drawing fast with D lagged). Every play used
// to copy the audio element, which loaded the file again, and wire the copy into Web Audio, and nothing ever unwired it: a long game kept hundreds of dead players in the sound graph.
const VOICES = 4;
const voices = {}; // name: { list: [{ sound, gain }], next }
function voiceFor(name, base, ctx) {
  const pool = (voices[name] ??= { list: [], next: 0 });
  let voice = pool.list.find((v) => v.sound.paused || v.sound.ended);
  if (!voice && pool.list.length < VOICES) {
    const sound = base.cloneNode();
    let gain = null;
    if (ctx) { gain = ctx.createGain(); ctx.createMediaElementSource(sound).connect(gain).connect(ctx.destination); }
    voice = { sound, gain };
    pool.list.push(voice);
  }
  if (!voice) { voice = pool.list[pool.next % pool.list.length]; pool.next++; } // (all busy: the oldest starts again)
  return voice;
}
export function play(name) {
  const level = soundLevel(settings, name);
  if (level === 0) return;
  try {
    const base = audioFor(name);
    if (!base) return;
    const ctx = audioContext();
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
    const { sound, gain } = voiceFor(name, base, ctx);
    if (gain) gain.gain.value = level; else sound.volume = Math.min(1, level);
    if (!sound.paused || sound.currentTime > 0) sound.currentTime = 0;
    const started = sound.play();
    if (started && typeof started.catch === 'function') started.catch(() => {});
  } catch { /* silent */ }
}

// My turn began: one of the three your-turn sounds at random, or the one chosen in Settings (log entry 485). The game ended with a winner: one of the two victory sounds.
export const playYourTurn = () => play(turnSoundFor(settings));
export const playVictory = () => play(victorySoundFor());

// Draws the settings into `host` (an empty element): a Sound checkbox and a Volume slider. Changing a setting makes no sound: the level is heard on the next draw or tap.
// simple: only Sound and Volume (the tutorial's Settings, Kevin 2026-12-12: "simple ones are fine"); the same saved setting as the table's.
export function mountSoundSettings(host, { simple = false } = {}) {
  if (!host) return;
  const group = document.createElement('div');
  group.className = 'sound-settings';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Sound');

  const onLabel = document.createElement('label');
  const on = document.createElement('input');
  on.type = 'checkbox';
  on.id = 'sound-on';
  on.checked = settings.on;
  onLabel.append(on, ' Sound');

  const volumeLabel = document.createElement('label');
  const volume = document.createElement('input');
  volume.type = 'range';
  volume.id = 'sound-volume';
  volume.min = '0';
  volume.max = '100';
  volume.step = '5';
  volume.value = String(Math.round(settings.volume * 100));
  volume.disabled = !settings.on;
  volume.setAttribute('aria-label', 'Sound volume');
  const percent = document.createElement('output');
  percent.id = 'sound-volume-words';
  percent.htmlFor = 'sound-volume';
  percent.className = 'slider-value';
  percent.textContent = `${volume.value}%`; // (Kevin, 2026-11-27: the slider shows its percentage)
  volumeLabel.append('Volume ', volume, ' ', percent);

  const save = () => store.set(SOUND_KEY, writeSoundSettings(settings));
  // (Kevin, 2026-11-29) a slider for each kind of sound under the main Volume: game sounds, your turn, the commander effect
  const levels = SOUND_GROUPS.map(([group, words]) => {
    const label = document.createElement('label');
    label.className = 'sound-level';
    const slider = Object.assign(document.createElement('input'), { type: 'range', id: `sound-level-${group}`, min: '0', max: '100', step: '5', value: String(Math.round((settings.mix?.[group] ?? 1) * 100)), disabled: !settings.on });
    slider.setAttribute('aria-label', `${words} volume`);
    const value = Object.assign(document.createElement('output'), { className: 'slider-value', textContent: `${slider.value}%` });
    value.htmlFor = slider.id;
    slider.addEventListener('input', () => { settings = { ...settings, mix: { ...settings.mix, [group]: Number(slider.value) / 100 } }; value.textContent = `${slider.value}%`; save(); });
    label.append(`${words} `, slider, ' ', value);
    return { label, slider };
  });
  // which your-turn sound plays (Kevin, 2026-12-09): Random, or one always; choosing one plays it so it can be heard
  const turnLabel = document.createElement('label');
  turnLabel.className = 'sound-pick';
  const turn = Object.assign(document.createElement('select'), { id: 'turn-sound', disabled: !settings.on });
  for (const [value, words] of Object.entries(TURN_SOUNDS)) turn.append(Object.assign(document.createElement('option'), { value, textContent: words, selected: value === settings.turnSound }));
  turn.addEventListener('change', () => { settings = { ...settings, turnSound: turn.value }; save(); playYourTurn(); });
  turnLabel.append('Your turn sound ', turn);
  on.addEventListener('change', () => {
    settings = { ...settings, on: on.checked };
    volume.disabled = !settings.on;
    for (const level of levels) level.slider.disabled = !settings.on;
    turn.disabled = !settings.on;
    save();
  });
  volume.addEventListener('input', () => { settings = { ...settings, volume: Number(volume.value) / 100 }; percent.textContent = `${volume.value}%`; save(); });

  group.append(onLabel, volumeLabel, ...(simple ? [] : [...levels.map((level) => level.label), turnLabel]));
  host.replaceChildren(group);
}

// The tables' move sounds (shared/table-sounds.mjs; Kevin 2026-12-17): the sounds named in one moment (a move, or one change that arrived from the database) are gathered
// and play together, each once, at most three, SOUND_GAP_MS apart, as the tutorial plays a move's sounds.
let pending = [];
export function playMoveSounds(names) {
  if (!names?.length) return;
  if (!pending.length) setTimeout(() => { soundsToPlay(pending).forEach((name, index) => setTimeout(() => play(name), index * SOUND_GAP_MS)); pending = []; }, 0);
  pending.push(...names);
}
