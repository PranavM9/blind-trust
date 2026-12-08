import type { Pt } from '../types';

export class Polyline {
  readonly pts: Pt[];
  readonly cum: number[];
  readonly length: number;
  constructor(pts: Pt[]) {
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(bx - ax, by - ay));
    }
    this.length = this.cum[this.cum.length - 1] || 1e-6;
  }
  at(f: number): Pt {
    const d = Math.max(0, Math.min(1, f)) * this.length;
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < d) i++;
    const seg = this.cum[i] - this.cum[i - 1] || 1e-6;
    const k = (d - this.cum[i - 1]) / seg;
    const [ax, ay] = this.pts[i - 1], [bx, by] = this.pts[i];
    return [ax + (bx - ax) * k, ay + (by - ay) * k];
  }
  /** Sub-polyline between fractions f0 and f1 (f1 may be < f0 to go backwards). */
  slice(f0: number, f1: number): Pt[] {
    const rev = f1 < f0;
    const a = Math.min(f0, f1), b = Math.max(f0, f1);
    const out: Pt[] = [this.at(a)];
    const da = a * this.length, db = b * this.length;
    for (let i = 1; i < this.pts.length - 1; i++) {
      if (this.cum[i] > da && this.cum[i] < db) out.push(this.pts[i]);
    }
    out.push(this.at(b));
    return rev ? out.reverse() : out;
  }
}
