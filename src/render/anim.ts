import { SUNRISE_MIN, SUNSET_MIN } from '../config';
import { Polyline } from '../sim/polyline';
import type { Meters, Pt, Seg, Trip, TripEvent } from '../types';
import type { MapRenderer } from './renderer';
import { EVENT_ICON } from './sprites';

export interface PlayerHooks {
  onTick: (clockAbs: number, m: Meters) => void;
  onEvent: (ev: TripEvent, speed: number) => Promise<void>;
  onEnd: () => void;
  onSfx?: (s: 'event' | 'closure' | 'good' | 'arrive' | 'fail') => void;
}

/** 0 = day, 1 = full night, with ~40 min of dusk/dawn. */
export function darknessAt(abs: number): number {
  const m = ((abs % 1440) + 1440) % 1440;
  const ramp = (v: number) => Math.max(0, Math.min(1, v));
  if (m >= SUNSET_MIN - 25) return ramp((m - (SUNSET_MIN - 25)) / 50);
  if (m < SUNRISE_MIN + 25) return ramp(((SUNRISE_MIN + 25) - m) / 50);
  return 0;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpM = (a: Meters, b: Meters, k: number): Meters => ({ fuel: lerp(a.fuel, b.fuel, k), food: lerp(a.food, b.food, k), energy: lerp(a.energy, b.energy, k) });

export class TripPlayer {
  private r: MapRenderer;
  private trip: Trip;
  private hooks: PlayerHooks;
  private idx = 0;
  private segElapsed = 0; // ms of real time in current seg
  private last = 0;
  private raf = 0;
  private waiting = false;
  private stopped = false;
  private lines = new Map<Seg, Polyline>();
  private trailDone: Pt[][] = [];
  speed = 1;
  /** sim minutes per real ms at 1x */
  private rate: number;

  constructor(r: MapRenderer, trip: Trip, hooks: PlayerHooks) {
    this.r = r;
    this.trip = trip;
    this.hooks = hooks;
    const drive = trip.segs.reduce((a, s) => a + (s.kind === 'drive' ? s.t1 - s.t0 : 0), 0);
    // A whole trip takes ~25-45 s of driving at 1x.
    this.rate = Math.max(8, Math.min(20, drive / 38)) / 1000;
  }

  start(): void {
    this.r.planned = this.trip.plannedPts;
    this.r.trail = [];
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
  }

  setSpeed(s: number): void { this.speed = s; }

  /** Jump to the end: everything revealed, no cards. */
  skip(): void {
    if (this.stopped) return;
    for (; this.idx < this.trip.segs.length; this.idx++) {
      const s = this.trip.segs[this.idx];
      if (s.kind === 'drive') this.trailDone.push(s.pts);
      if (s.kind === 'event') this.applyEventVisuals(s, performance.now() - 5000);
    }
    const lastSeg = [...this.trip.segs].reverse().find((s) => s.kind !== 'event') ?? this.trip.segs[this.trip.segs.length - 1];
    if (lastSeg) {
      const at = lastSeg.kind === 'drive' ? lastSeg.pts[lastSeg.pts.length - 1] : lastSeg.at;
      this.r.car.x = at[0];
      this.r.car.y = at[1];
      const t = lastSeg.kind === 'event' ? lastSeg.t : lastSeg.t1;
      const m = lastSeg.kind === 'event' ? lastSeg.m : lastSeg.m1;
      this.hooks.onTick(t, m);
      this.r.darkness = darknessAt(t);
    }
    this.r.trail = this.trailDone;
    this.r.car.moving = false;
    this.r.bubble = null;
    this.finish();
  }

  private finish() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.r.car.moving = false;
    const o = this.trip.result.outcome;
    this.hooks.onSfx?.(o === 'success' || o === 'partial' ? 'arrive' : 'fail');
    setTimeout(() => this.hooks.onEnd(), 700);
  }

  private applyEventVisuals(s: Extract<Seg, { kind: 'event' }>, born: number) {
    if (s.reveal && !this.r.reveals.some((x) => x.edgeId === s.reveal!.edgeId)) {
      this.r.reveals.push({ ...s.reveal, at: s.at, born });
    }
    if (s.hallucinationAt) this.r.lots.push({ at: s.hallucinationAt, born });
  }

  private line(s: Extract<Seg, { kind: 'drive' }>): Polyline {
    let l = this.lines.get(s);
    if (!l) { l = new Polyline(s.pts); this.lines.set(s, l); }
    return l;
  }

  private loop = (now: number) => {
    if (this.stopped) return;
    const dt = Math.min(64, now - this.last);
    this.last = now;
    if (!this.waiting) this.advance(dt * this.speed, now);
    this.raf = requestAnimationFrame(this.loop);
  };

  private advance(dt: number, now: number) {
    const s = this.trip.segs[this.idx];
    if (!s) { this.finish(); return; }
    this.segElapsed += dt;

    if (s.kind === 'drive') {
      const dur = Math.max(1, (s.t1 - s.t0) / this.rate);
      const k = Math.min(1, this.segElapsed / dur);
      const line = this.line(s);
      const [x, y] = line.at(k);
      const dx = x - this.r.car.x;
      if (Math.abs(dx) > 0.02) this.r.car.flip = dx < 0;
      this.r.car.x = x;
      this.r.car.y = y;
      this.r.car.moving = true;
      this.r.trail = [...this.trailDone, line.slice(0, k)];
      const clock = lerp(s.t0, s.t1, k);
      this.hooks.onTick(clock, lerpM(s.m0, s.m1, k));
      this.r.darkness = darknessAt(clock);
      if (k >= 1) this.next(() => this.trailDone.push(s.pts));
    } else if (s.kind === 'stop') {
      const overnight = s.t1 - s.t0 > 300;
      const dur = overnight ? 2600 : 1100;
      const k = Math.min(1, this.segElapsed / dur);
      this.r.car.moving = false;
      this.r.car.x = s.at[0];
      this.r.car.y = s.at[1];
      this.r.bubble = { icon: s.icon === 'bed' ? 'zzz' : s.icon === 'fuel' ? 'fuel' : s.icon, until: now + 200 };
      this.r.stopLabel = { text: s.label, until: now + 200 };
      const clock = lerp(s.t0, s.t1, k);
      this.hooks.onTick(clock, lerpM(s.m0, s.m1, k));
      this.r.darkness = darknessAt(clock);
      if (k >= 1) this.next();
    } else {
      // Event: stop, pop the bubble, then the card.
      this.r.car.moving = false;
      this.r.car.x = s.at[0];
      this.r.car.y = s.at[1];
      this.hooks.onTick(s.t, s.m);
      this.waiting = true;
      const ev = s.ev;
      this.r.bubble = { icon: EVENT_ICON[ev.type] ?? 'question', until: Infinity };
      this.applyEventVisuals(s, now);
      const bad = ev.type !== 'ok_stop' && ev.type !== 'arrived';
      this.hooks.onSfx?.(ev.type === 'closure' || ev.type === 'border_denied' ? 'closure' : bad ? 'event' : 'good');
      setTimeout(async () => {
        if (this.stopped) return;
        await this.hooks.onEvent(ev, this.speed);
        if (this.stopped) return;
        this.r.bubble = null;
        this.waiting = false;
        this.last = performance.now();
        this.next();
      }, 450 / Math.min(this.speed, 2));
    }
  }

  private next(before?: () => void) {
    before?.();
    this.idx++;
    this.segElapsed = 0;
    if (this.idx >= this.trip.segs.length) this.finish();
  }
}
