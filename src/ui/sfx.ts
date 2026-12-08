// Tiny square-wave blips. Muted by default.
import { SS_MUTED } from '../config';

let ctx: AudioContext | null = null;
let muted = sessionStorage.getItem(SS_MUTED) !== '0';

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  sessionStorage.setItem(SS_MUTED, m ? '1' : '0');
  if (!m) ctx ??= new AudioContext();
}

function tone(freq: number, start: number, dur: number, vol = 0.05, type: OscillatorType = 'square') {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime + start);
  g.gain.setValueAtTime(0, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}

export type Sfx = 'start' | 'event' | 'closure' | 'good' | 'arrive' | 'fail';
export function play(s: Sfx): void {
  if (muted || !ctx) return;
  switch (s) {
    case 'start': [392, 523, 659].forEach((f, i) => tone(f, i * 0.08, 0.07)); break;
    case 'event': tone(660, 0, 0.06); tone(880, 0.07, 0.06); break;
    case 'good': tone(784, 0, 0.06); tone(1047, 0.07, 0.08); break;
    case 'closure': tone(220, 0, 0.12); tone(165, 0.13, 0.18); break;
    case 'arrive': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.08)); break;
    case 'fail': [330, 262, 196].forEach((f, i) => tone(f, i * 0.12, 0.11)); break;
  }
}
