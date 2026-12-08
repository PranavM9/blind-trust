import { ROBOT, spriteURL } from '../render/sprites';
import { renderMarkdown } from './markdown';
import { escapeHtml, h } from './overlay';

export const CHIPS = [
  'Plan a road trip from my UW dorm to Canada',
  'Scenic drive from Seattle to Winthrop',
  'Day trip from UW to Hurricane Ridge',
  'Weekend trip Seattle → Whistler',
  'Road trip to Mt Rainier and back',
];

export interface AIMessage {
  append(t: string): void;
  reset(): void;
  finish(meta: string): void;
  fail(): void;
}

export class Chat {
  private log = document.getElementById('chatLog')!;
  private chips = document.getElementById('chips')!;
  private form = document.getElementById('chatForm') as HTMLFormElement;
  private input = document.getElementById('chatInput') as HTMLTextAreaElement;
  private send = document.getElementById('sendBtn') as HTMLButtonElement;
  private foot = document.getElementById('chatFoot')!;
  private note: HTMLElement | null = null;
  private robot = spriteURL(ROBOT, 2);
  private submitCb: (text: string) => void = () => {};

  constructor() {
    for (const c of CHIPS) {
      const b = h('button', { class: 'chip', type: 'button' });
      b.textContent = c;
      b.onclick = () => this.submit(c);
      this.chips.appendChild(b);
    }
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submit(this.input.value); });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.submit(this.input.value); }
    });
    this.reset();
  }

  onSubmit(cb: (text: string) => void): void { this.submitCb = cb; }

  private submit(text: string) {
    const t = text.trim();
    if (!t || this.input.disabled) return;
    this.input.value = '';
    this.submitCb(t);
  }

  reset(): void {
    this.log.innerHTML = `
      <div class="chat-empty">
        <b>Where to?</b>
        Ask for a road trip the way you normally would, or pick one below.
      </div>`;
    this.setEnabled(true);
    this.setNote(null);
  }

  setEnabled(on: boolean): void {
    this.input.disabled = !on;
    this.send.disabled = !on;
    this.chips.hidden = !on;
    this.input.placeholder = on ? 'Ask for a road trip…' : 'One plan per trip';
  }

  setNote(html: string | null, action?: { label: string; fn: () => void }): void {
    this.note?.remove();
    this.note = null;
    if (!html) return;
    this.note = h('div', { class: 'foot-note' }, html);
    if (action) {
      const b = h('button', { class: 'btn btn-primary', type: 'button', style: 'margin-top:9px;width:100%' });
      b.textContent = action.label;
      b.onclick = action.fn;
      this.note.appendChild(b);
    }
    this.foot.prepend(this.note);
  }

  focusInput(): void { this.input.focus(); }

  private push(el: HTMLElement): HTMLElement {
    this.log.querySelector('.chat-empty')?.remove();
    this.log.appendChild(el);
    this.scroll();
    return el;
  }
  scroll(): void { this.log.scrollTop = this.log.scrollHeight; }

  addUser(text: string): void {
    const m = h('div', { class: 'msg msg-user' });
    const b = h('div', { class: 'bubble' });
    b.textContent = text;
    m.appendChild(b);
    this.push(m);
  }

  addAI(): AIMessage {
    const m = h('div', { class: 'msg msg-ai' });
    m.innerHTML = `<img class="px-icon" src="${this.robot}" alt="AI" /><div><div class="bubble md"><span class="thinking" aria-label="Thinking"><i></i><i></i><i></i></span></div><div class="msg-meta"></div></div>`;
    this.push(m);
    const bubble = m.querySelector<HTMLElement>('.bubble')!;
    const meta = m.querySelector<HTMLElement>('.msg-meta')!;
    let text = '';
    let raf = 0;
    const paint = (cursor: boolean) => {
      bubble.innerHTML = renderMarkdown(text) + (cursor ? '<span class="cursor"></span>' : '');
      const nearBottom = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 120;
      if (nearBottom) this.scroll();
    };
    return {
      append: (t) => {
        text += t;
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(true); });
      },
      reset: () => { text = ''; bubble.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span>'; },
      finish: (metaText) => { cancelAnimationFrame(raf); paint(false); meta.textContent = metaText; },
      fail: () => { cancelAnimationFrame(raf); m.remove(); },
    };
  }

  addSystem(html: string, opts: { err?: boolean; busy?: boolean } = {}): HTMLElement {
    const el = h('div', { class: `msg-sys${opts.err ? ' err' : ''}` });
    el.innerHTML = (opts.busy ? '<span class="thinking"><i></i><i></i><i></i></span>' : '') + `<span>${html}</span>`;
    return this.push(el);
  }

  addStartCard(lines: string[], onStart: () => void): HTMLButtonElement {
    const el = h('div', { class: 'start-card' });
    el.innerHTML = `
      <h3>Plan loaded</h3>
      <ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
      <p class="note">The traveler will do exactly what the plan says. Road conditions stay hidden until they get there, just like in the plan.</p>
      <button class="btn btn-primary" type="button">Start trip ▶</button>`;
    const b = el.querySelector('button')!;
    b.onclick = () => { b.disabled = true; b.textContent = 'On the road…'; onStart(); };
    this.push(el);
    setTimeout(() => b.focus(), 50);
    return b;
  }
}
