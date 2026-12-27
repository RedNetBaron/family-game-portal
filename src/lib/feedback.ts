import { useEffect, useRef } from 'react';
import { getPrefs } from './prefs';

/**
 * Little sounds and phone vibrations for taps, timers and wins.
 * Sounds are made on the fly with Web Audio (no files to download), and both
 * can be turned off in Settings.
 */
export type Cue = 'tap' | 'good' | 'bad' | 'tick' | 'go' | 'timeUp' | 'win' | 'done';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  // On iPhone, "ambient" follows the silent switch and doesn't stop the person's music.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';
  ctx = new AC();
  return ctx;
}

/** Phones only allow sound after a tap, so wake the audio on the first one. */
function unlock() {
  const a = audio();
  if (a && a.state === 'suspended') a.resume().catch(() => undefined);
}

type Note = { f: number; at: number; len: number; type?: OscillatorType; vol?: number; slide?: number };

const SOUNDS: Record<Cue, Note[]> = {
  tap: [{ f: 880, at: 0, len: 0.035, type: 'triangle', vol: 0.12 }],
  good: [
    { f: 784, at: 0, len: 0.09, type: 'triangle' },
    { f: 1175, at: 0.08, len: 0.16, type: 'triangle' },
  ],
  bad: [{ f: 220, at: 0, len: 0.22, type: 'sawtooth', vol: 0.1, slide: 160 }],
  tick: [{ f: 1320, at: 0, len: 0.05, type: 'square', vol: 0.06 }],
  go: [{ f: 1047, at: 0, len: 0.28, type: 'triangle' }],
  timeUp: [
    { f: 523, at: 0, len: 0.16, type: 'square', vol: 0.08 },
    { f: 392, at: 0.16, len: 0.3, type: 'square', vol: 0.08 },
  ],
  done: [
    { f: 659, at: 0, len: 0.1, type: 'triangle' },
    { f: 880, at: 0.1, len: 0.22, type: 'triangle' },
  ],
  win: [
    { f: 523, at: 0, len: 0.12, type: 'triangle' },
    { f: 659, at: 0.12, len: 0.12, type: 'triangle' },
    { f: 784, at: 0.24, len: 0.12, type: 'triangle' },
    { f: 1047, at: 0.36, len: 0.45, type: 'triangle' },
    { f: 1319, at: 0.36, len: 0.45, type: 'sine', vol: 0.08 },
  ],
};

const BUZZ: Record<Cue, number | number[]> = {
  tap: 8,
  good: 25,
  bad: [40, 40, 40],
  tick: 15,
  go: 60,
  timeUp: [120, 60, 120],
  done: 40,
  win: [60, 50, 60, 50, 180],
};

/** Light Trail's four buttons, high to low. */
const PAD_NOTES = [659, 523, 392, 294];

/** The note of a Light Trail button, for as long as its light is on. */
export function padTone(pad: number, millis: number, tapped = false) {
  const p = getPrefs();
  try {
    if (p.sound) playNotes([{ f: PAD_NOTES[pad], at: 0, len: millis / 1000, type: 'triangle', vol: 0.18 }]);
    if (p.vibrate && tapped) buzz('tap');
  } catch {
    /* sound or vibration not available */
  }
}

const play = (cue: Cue) => playNotes(SOUNDS[cue]);

function playNotes(notes: Note[]) {
  const a = audio();
  if (!a) return;
  if (a.state === 'suspended') a.resume().catch(() => undefined);
  const t0 = a.currentTime + 0.01;
  for (const n of notes) {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.f, t0 + n.at);
    if (n.slide) osc.frequency.linearRampToValueAtTime(n.slide, t0 + n.at + n.len);
    const vol = n.vol ?? 0.14;
    gain.gain.setValueAtTime(0.0001, t0 + n.at);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + n.at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.len);
    osc.connect(gain).connect(a.destination);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.len + 0.02);
  }
}

/**
 * iPhones have no vibrate() for websites. Since iOS 18, tapping a "switch"
 * checkbox gives a small tick of haptic feedback, so use that when we can.
 */
let iosSwitch: HTMLLabelElement | null = null;
function iosHaptic() {
  if (!iosSwitch) {
    iosSwitch = document.createElement('label');
    iosSwitch.setAttribute('aria-hidden', 'true');
    iosSwitch.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    iosSwitch.appendChild(input);
    document.body.appendChild(iosSwitch);
  }
  iosSwitch.click();
}

function buzz(cue: Cue) {
  const pattern = BUZZ[cue];
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  else if (navigator.userActivation?.isActive) iosHaptic();
}

/** Plays a cue with whatever the person has turned on in Settings. */
export function cue(c: Cue) {
  const p = getPrefs();
  try {
    if (p.sound) play(c);
    if (p.vibrate) buzz(c);
  } catch {
    /* sound or vibration not available: never break the game over it */
  }
}

/** Taps on buttons inside the games make a soft click. Chat stays quiet. */
export function installTapFeedback() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      unlock();
      const el = e.target instanceof Element ? e.target : null;
      // Light Trail's buttons play their own notes.
      if (!el || !el.closest('.content') || el.closest('.chat, .lt-pad')) return;
      const hit = el.closest('button, a, [role="button"], .lg-tile, .dw-key');
      if (hit && !(hit as HTMLButtonElement).disabled) cue('tap');
    },
    { capture: true, passive: true },
  );
}

/** Ticks through the last few seconds of a timer, then sounds "time's up". */
export function useTimeCues(secondsLeft: number, running: boolean, from = 5) {
  const last = useRef<number | null>(null);
  const s = Math.ceil(secondsLeft);
  useEffect(() => {
    if (!running) {
      last.current = null;
      return;
    }
    if (last.current === null) {
      last.current = s;
      return;
    }
    if (s === last.current) return;
    last.current = s;
    if (s <= 0) cue('timeUp');
    else if (s <= from) cue('tick');
  }, [s, running, from]);
}
