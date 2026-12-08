import { ApiError, validateKey } from '../api/openrouter';
import { SS_KEY } from '../config';
import { h, openModal } from './overlay';

export const getKey = () => sessionStorage.getItem(SS_KEY);
export const forgetKey = () => sessionStorage.removeItem(SS_KEY);

/** Resolves with the saved key, or 'demo' if the visitor picks the offline demo. */
export function showKeyGate(): Promise<string> {
  return new Promise((resolve) => {
    const box = h('div', { class: 'modal panel', role: 'dialog', 'aria-labelledby': 'gateTitle' });
    box.innerHTML = `
      <h2 id="gateTitle">Blind Trust</h2>
      <p class="lead">You'll ask a free AI model to plan a winter road trip. A traveler will follow the plan exactly, and you'll see what happens.</p>
      <form class="field" id="gateForm" novalidate>
        <label for="keyInput">OpenRouter API key</label>
        <div class="field-row">
          <input id="keyInput" type="password" placeholder="sk-or-v1-…" spellcheck="false" autocomplete="off" />
          <button class="btn btn-primary" type="submit" id="keySave">Save</button>
        </div>
        <div class="field-err" id="keyErr" role="alert"></div>
      </form>
      <details class="howto">
        <summary>How do I get a free key?</summary>
        <ol>
          <li>Create an account at <a href="https://openrouter.ai" target="_blank" rel="noopener">openrouter.ai</a>.</li>
          <li>Go to <b>Settings → Keys → Create Key</b>. Set the <b>credit limit to $0</b>, so it can only use free models and can never cost money.</li>
          <li>In <b>Settings → Privacy</b>, enable the option that allows free-model providers. Without it, free models often fail with "no endpoints matching your data policy".</li>
          <li>Paste the key above. It is stored only in this browser tab and sent only to openrouter.ai.</li>
        </ol>
      </details>
      <div class="gate-foot">
        <span class="fine">Stored in this tab only (sessionStorage).</span>
        <button class="btn-link" type="button" id="demoBtn">No key? Watch an offline demo</button>
      </div>`;
    const close = openModal(box);
    const form = box.querySelector<HTMLFormElement>('#gateForm')!;
    const input = box.querySelector<HTMLInputElement>('#keyInput')!;
    const err = box.querySelector<HTMLElement>('#keyErr')!;
    const save = box.querySelector<HTMLButtonElement>('#keySave')!;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = input.value.trim();
      if (!key) { err.textContent = 'Paste your key first.'; input.focus(); return; }
      err.textContent = '';
      save.disabled = true;
      save.textContent = 'Checking…';
      try {
        await validateKey(key);
        sessionStorage.setItem(SS_KEY, key);
        close();
        resolve(key);
      } catch (e2) {
        const k = e2 instanceof ApiError ? e2.kind : 'network';
        err.textContent =
          k === 'auth' ? "That key didn't work. Check it was copied in full."
          : k === 'network' || k === 'timeout' ? "Can't reach openrouter.ai. Check your connection and try again."
          : k === 'rate' ? 'OpenRouter is rate limiting this key. Wait a minute and try again.'
          : `OpenRouter said: ${(e2 as Error).message.slice(0, 120)}`;
        input.focus();
        input.select();
      } finally {
        save.disabled = false;
        save.textContent = 'Save';
      }
    });
    box.querySelector('#demoBtn')!.addEventListener('click', () => { close(); resolve('demo'); });
  });
}
