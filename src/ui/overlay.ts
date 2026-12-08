// Small helpers for modals, toasts and error dialogs.
import type { ApiError } from '../api/openrouter';

export const root = () => document.getElementById('overlayRoot')!;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Record<string, string> = {}, html = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  if (html) el.innerHTML = html;
  return el;
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function openModal(content: HTMLElement, opts: { onEscape?: () => void } = {}): () => void {
  const back = h('div', { class: 'backdrop' });
  back.appendChild(content);
  root().appendChild(back);
  const prevFocus = document.activeElement as HTMLElement | null;
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && opts.onEscape) opts.onEscape(); };
  document.addEventListener('keydown', onKey);
  const first = content.querySelector<HTMLElement>('input, button.btn-primary, button, [href]');
  setTimeout(() => { first?.focus({ preventScroll: true }); content.scrollTop = 0; }, 30);
  return () => {
    document.removeEventListener('keydown', onKey);
    back.remove();
    prevFocus?.focus?.();
  };
}

let toastTimer = 0;
export function toast(text: string, ms = 3200): void {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast panel', role: 'status' });
  t.textContent = text;
  root().appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), ms);
}

export interface ErrorActions {
  retry?: () => void;
  toKeyGate?: () => void;
  dismiss?: () => void;
}

const HOWTO_PRIVACY = 'https://openrouter.ai/settings/privacy';

export function errorCopy(err: ApiError): { title: string; body: string } {
  switch (err.kind) {
    case 'auth': return { title: "Your API key isn't working.", body: 'OpenRouter rejected the key. It may be mistyped, deleted, or disabled.' };
    case 'credit': return { title: 'Key has no credit for this model.', body: "This shouldn't happen with free models. Check that your key's limit allows free models." };
    case 'rate': return { title: 'Free tier rate limit hit.', body: 'Free keys get a limited number of requests per minute and per day. Wait a minute and try again.' };
    case 'nomodel': return {
      title: 'No free model available right now.',
      body: `Every free model in the list was unavailable. Check that your OpenRouter privacy settings allow free-model providers: <a href="${HOWTO_PRIVACY}" target="_blank" rel="noopener">openrouter.ai/settings/privacy</a>.`,
    };
    case 'timeout': return { title: 'The AI took too long to answer.', body: 'Free models are sometimes overloaded. Try again in a moment.' };
    case 'network': return { title: "Can't reach OpenRouter.", body: 'Check your internet connection (or an ad blocker) and try again.' };
    default: return { title: 'Something went wrong.', body: escapeHtml(err.message.slice(0, 240)) };
  }
}

export function showError(err: ApiError, actions: ErrorActions): void {
  const { title, body } = errorCopy(err);
  const box = h('div', { class: 'modal panel err-dialog', role: 'alertdialog', 'aria-labelledby': 'errTitle' });
  box.innerHTML = `<h2 id="errTitle">${escapeHtml(title)}</h2><p>${body}</p><div class="err-actions"></div>`;
  const row = box.querySelector('.err-actions')!;
  let close = () => {};
  const add = (label: string, cls: string, fn: () => void) => {
    const b = h('button', { class: cls, type: 'button' });
    b.textContent = label;
    b.onclick = () => { close(); fn(); };
    row.appendChild(b);
  };
  if (err.kind === 'auth' || err.kind === 'credit') {
    if (actions.toKeyGate) add('Enter a key', 'btn btn-primary', actions.toKeyGate);
    if (actions.retry && err.kind === 'credit') add('Retry', 'btn', actions.retry);
  } else if (actions.retry) {
    add(err.kind === 'rate' ? 'Try again' : 'Retry', 'btn btn-primary', actions.retry);
  }
  add('Close', 'btn-link', actions.dismiss ?? (() => {}));
  close = openModal(box, { onEscape: () => { close(); actions.dismiss?.(); } });
}
