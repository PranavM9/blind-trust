// Video-game style spotlight tutorial.
import { h, root } from './overlay';

export interface TutStep { target: () => DOMRect | null; text: string; pad?: number }

export function runTutorial(steps: TutStep[]): Promise<void> {
  return new Promise((resolve) => {
    const layer = h('div', { class: 'tut-layer', role: 'dialog', 'aria-label': 'Tutorial' });
    const spot = h('div', { class: 'tut-spot' });
    const box = h('div', { class: 'tut-box panel' });
    box.innerHTML = `
      <div class="tut-step"><span id="tutCount"></span><span>Tutorial</span></div>
      <div class="tut-text" id="tutText" aria-live="polite"></div>
      <div class="tut-actions">
        <button class="btn-link" type="button" id="tutSkip">Skip</button>
        <button class="btn btn-primary" type="button" id="tutNext">Next ▶</button>
      </div>`;
    layer.append(spot, box);
    root().appendChild(layer);
    const textEl = box.querySelector<HTMLElement>('#tutText')!;
    const countEl = box.querySelector<HTMLElement>('#tutCount')!;
    const next = box.querySelector<HTMLButtonElement>('#tutNext')!;
    let i = 0;
    let typing = 0;
    let full = '';

    const finish = () => {
      clearInterval(typing);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      layer.remove();
      resolve();
    };
    const place = () => {
      const st = steps[i];
      const r = st.target();
      const pad = st.pad ?? 6;
      const vw = window.innerWidth, vh = window.innerHeight;
      if (r) {
        spot.style.left = `${r.left - pad}px`;
        spot.style.top = `${r.top - pad}px`;
        spot.style.width = `${r.width + pad * 2}px`;
        spot.style.height = `${r.height + pad * 2}px`;
      }
      // Put the box beside the target, wherever there is room.
      const bw = 330, bh = box.offsetHeight || 170, gap = 18;
      let x: number, y: number;
      if (!r) { x = (vw - bw) / 2; y = (vh - bh) / 2; }
      else if (r.right + gap + bw < vw - 10) { x = r.right + gap; y = r.top; }
      else if (r.left - gap - bw > 10) { x = r.left - gap - bw; y = r.top; }
      else if (r.bottom + gap + bh < vh - 10) { x = r.left; y = r.bottom + gap; }
      else { x = r.left; y = r.top - gap - bh; }
      x = Math.max(10, Math.min(vw - bw - 10, x));
      y = Math.max(10, Math.min(vh - bh - 10, y));
      box.style.left = `${Math.round(x)}px`;
      box.style.top = `${Math.round(y)}px`;
    };
    const show = () => {
      countEl.textContent = `${i + 1} / ${steps.length}`;
      next.textContent = i === steps.length - 1 ? "Let's go ▶" : 'Next ▶';
      full = steps[i].text;
      textEl.textContent = '';
      let n = 0;
      clearInterval(typing);
      typing = window.setInterval(() => {
        n += 2;
        textEl.textContent = full.slice(0, n);
        if (n >= full.length) clearInterval(typing);
      }, 22);
      place();
      next.focus();
    };
    const advance = () => {
      if (textEl.textContent!.length < full.length) { clearInterval(typing); textEl.textContent = full; return; }
      if (++i >= steps.length) finish();
      else show();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') advance();
    };
    next.addEventListener('click', advance);
    box.querySelector('#tutSkip')!.addEventListener('click', finish);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    show();
  });
}
