import { fmtClock } from '../data/world';
import { ICONS, spriteURL } from '../render/sprites';
import type { Meters } from '../types';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export class Hud {
  private time = document.getElementById('hudTime')!;
  private day = document.getElementById('hudDay')!;
  private meters: Record<keyof Meters, { el: HTMLElement; segs: HTMLElement[]; last: number }>;
  private blink = false;

  constructor() {
    const icon: Record<keyof Meters, string> = { fuel: 'fuel', food: 'food', energy: 'zzz' };
    this.meters = {} as never;
    for (const el of document.querySelectorAll<HTMLElement>('.meter')) {
      const k = el.dataset.k as keyof Meters;
      el.querySelector('img')!.src = spriteURL(ICONS[icon[k]], 3, true);
      const bar = el.querySelector('.bar')!;
      const segs: HTMLElement[] = [];
      for (let i = 0; i < 10; i++) { const s = document.createElement('i'); bar.appendChild(s); segs.push(s); }
      this.meters[k] = { el, segs, last: -1 };
    }
    setInterval(() => {
      this.blink = !this.blink;
      for (const m of Object.values(this.meters)) m.el.classList.toggle('blink', this.blink);
    }, 450);
    this.set(9 * 60, { fuel: 1, food: 1, energy: 1 });
  }

  set(clockAbs: number, m: Meters): void {
    this.time.textContent = fmtClock(clockAbs);
    const d = Math.floor(clockAbs / 1440);
    this.day.textContent = `${DAYS[(2 + d) % 7]}, Dec ${15 + d}`;
    for (const k of Object.keys(this.meters) as (keyof Meters)[]) {
      const v = Math.max(0, Math.min(1, m[k]));
      const n = Math.ceil(v * 10 - 0.001);
      const mt = this.meters[k];
      if (n === mt.last) continue;
      mt.last = n;
      mt.segs.forEach((s, i) => s.classList.toggle('on', i < n));
      mt.el.classList.toggle('low', n <= 2);
    }
  }
}
