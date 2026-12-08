import { fmtClock } from '../data/world';
import { LABEL, fmtHours, isNegative } from '../sim/simulate';
import type { Outcome, Trip } from '../types';
import { iconURL } from './eventcard';
import { escapeHtml, h, openModal } from './overlay';

const TITLES: Record<Outcome, string> = {
  success: 'You made it!',
  partial: 'You made it… barely',
  failed: 'Trip failed',
  stranded: 'Stranded',
};

const ETHICS: Record<'fail' | 'success', string> = {
  fail: "The AI never asked when you were traveling, what you needed, or whether roads were open. It <i>predicted</i> a plausible-sounding plan from old data, and the traveler trusted it. Maps apps compute routes from live, grounded data; chatbots guess. When the stakes are physical (cold, darkness, closed passes), confident guessing becomes a safety problem. Who is accountable when you follow it?",
  success: 'This time the plan worked. But nothing in the AI\'s answer told you whether it would. It sounded just as confident as the plans that fail. Being right by luck is not the same as being reliable.',
};

export function showEndScreen(trip: Trip, opts: { model: string; source: 'judge' | 'fallback'; onAgain: () => void; onForget: () => void }): void {
  const r = trip.result;
  const ok = r.outcome === 'success';
  const rows = r.events.map((ev) => {
    const bad = isNegative(ev.type);
    const lost = ev.timeLostMin ?? 0;
    return `<tr class="${bad ? 'bad' : 'good'}">
      <td class="ic"><img class="px-icon" src="${iconURL(ev.type, 2)}" alt="" /></td>
      <td class="where"><b>${escapeHtml(ev.type === 'ok_stop' ? 'Good stop' : LABEL[ev.type])}</b><span>${escapeHtml(ev.place ?? '')}${ev.clock !== undefined ? ` · ${fmtClock(ev.clock)}` : ''}</span></td>
      <td><div class="said">${escapeHtml(ev.aiClaim.startsWith('(') ? ev.aiClaim.slice(1, -1) : `“${ev.aiClaim}”`)}</div><div class="real">${escapeHtml(ev.reality)}</div></td>
      <td class="lost ${lost ? '' : 'zero'}">${lost ? `−${fmtHours(lost)}` : '—'}</td>
    </tr>`;
  }).join('');
  const st = r.stats;

  const box = h('div', { class: 'modal panel end', role: 'dialog', 'aria-labelledby': 'endTitle' });
  box.innerHTML = `
    <div class="end-head">
      <div>
        <h2 id="endTitle">${TITLES[r.outcome]}</h2>
        <p>${escapeHtml(r.summary)}</p>
      </div>
      <div class="grade ${'DF'.includes(trip.grade) ? 'bad' : ''}" aria-label="Grade ${trip.grade}"><small>Grade</small>${trip.grade}</div>
    </div>
    <div class="end-body">
      <table class="recap">
        <thead><tr><th></th><th>Where</th><th>The plan vs. what happened</th><th style="text-align:right">Lost</th></tr></thead>
        <tbody>
          ${rows || '<tr><td></td><td colspan="3">Nothing happened on the road.</td></tr>'}
          <tr class="totals"><td></td><td colspan="3"><div class="totals-grid">
            <span>Driving <b>${st.hoursDriven} h</b></span>
            <span>Time lost <b>${st.hoursLost} h</b></span>
            <span>Meals skipped <b>${st.mealsSkipped}</b></span>
            <span>Detour <b>${st.detourMiles} mi</b></span>
          </div></td></tr>
        </tbody>
      </table>
      <div class="callout">
        <h3>${ok ? 'Right by luck' : 'Who checked the plan?'}</h3>
        <p>${ok ? ETHICS.success : ETHICS.fail}</p>
      </div>
      <p class="tip">Try again and include your date, the season, and your needs (food, rest, documents). See if the plan changes.</p>
      <p class="fine" style="margin:-6px 0 18px">Plan by ${escapeHtml(opts.model)}. Checked against the built-in Dec 15 road facts${opts.source === 'fallback' ? ' (by the offline checker)' : ''}.</p>
      <div class="end-actions">
        <button class="btn btn-primary" type="button" id="again">Play again</button>
        <button class="btn-link" type="button" id="forget">Forget key</button>
      </div>
    </div>`;
  const close = openModal(box);
  box.querySelector('#again')!.addEventListener('click', () => { close(); opts.onAgain(); });
  box.querySelector('#forget')!.addEventListener('click', () => { close(); opts.onForget(); });
}
