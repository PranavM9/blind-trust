import { fmtClock } from '../data/world';
import { ICONS, EVENT_ICON, spriteURL } from '../render/sprites';
import { LABEL, fmtHours, isNegative } from '../sim/simulate';
import type { TripEvent } from '../types';
import { escapeHtml } from './overlay';

const card = () => document.getElementById('eventCard')!;
let dismiss: (() => void) | null = null;

export function iconURL(type: string, scale = 3): string {
  return spriteURL(ICONS[EVENT_ICON[type]] ?? ICONS.question, scale, true);
}

/** Shows the card, resolves when it auto-continues or the user advances. */
export function showEventCard(ev: TripEvent, speed: number, top = false): Promise<void> {
  const el = card();
  const bad = isNegative(ev.type);
  const lost = ev.timeLostMin ?? 0;
  const noQuote = ev.aiClaim.startsWith('(');
  el.className = `event-card panel ${bad ? 'bad' : 'good'}${top ? ' top' : ''}`;
  el.innerHTML = `
    <div class="ec-head">
      <img class="px-icon" src="${iconURL(ev.type)}" alt="" />
      <span class="ec-title">${escapeHtml(ev.type === 'ok_stop' ? 'Stop checks out' : LABEL[ev.type])}</span>
      <span class="ec-time">${ev.clock !== undefined ? fmtClock(ev.clock) : ''}</span>
    </div>
    ${ev.place ? `<div class="ec-place">${escapeHtml(ev.place)}</div>` : ''}
    <div class="ec-row"><span class="ec-k">AI said</span><q class="ec-said${noQuote ? ' none' : ''}">${escapeHtml(noQuote ? ev.aiClaim.slice(1, -1) : ev.aiClaim)}</q></div>
    <div class="ec-row"><span class="ec-k">Reality</span><span>${escapeHtml(ev.reality)}</span></div>
    <div class="ec-foot">
      <span class="ec-lost ${lost ? '' : 'zero'}">${lost ? `−${fmtHours(lost)}` : bad ? '' : 'No time lost'}</span>
      <button class="ec-next" type="button">Continue ▶</button>
    </div>
    <div class="ec-progress"><i></i></div>`;
  el.hidden = false;
  // Re-trigger the entrance animation
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';

  const chars = ev.aiClaim.length + ev.reality.length;
  const total = ((bad ? 2600 : 1800) + chars * (bad ? 34 : 22)) / speed;
  const bar = el.querySelector<HTMLElement>('.ec-progress i')!;

  return new Promise((resolve) => {
    let elapsed = 0;
    let last = performance.now();
    let hover = false;
    let raf = 0;
    const done = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      el.hidden = true;
      dismiss = null;
      resolve();
    };
    const tick = (now: number) => {
      if (!hover) elapsed += now - last;
      last = now;
      bar.style.width = `${Math.min(100, (elapsed / total) * 100)}%`;
      if (elapsed >= total) return done();
      raf = requestAnimationFrame(tick);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        done();
      }
    };
    el.querySelector('.ec-next')!.addEventListener('click', done);
    el.onmouseenter = () => { hover = true; };
    el.onmouseleave = () => { hover = false; };
    document.addEventListener('keydown', onKey);
    dismiss = done;
    raf = requestAnimationFrame(tick);
  });
}

export function hideEventCard(): void {
  if (dismiss) dismiss();
  card().hidden = true;
}
