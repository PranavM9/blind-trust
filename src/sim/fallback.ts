// Deterministic plan extraction: keyword-match the plan text against the
// fact sheet. Used when the judge LLM fails, and in ?mock=1 mode.

import { DEFAULT_DEPARTURE_MIN } from '../config';
import { NODES, NODE_BY_ID, type ServiceKind } from '../data/world';
import type { PlanExtract } from '../types';
import { shortestPath } from './graph';
import { aliasRegex } from './simulate';

const KIND_WORDS: Record<ServiceKind, RegExp> = {
  food: /\b(lunch|dinner|breakfast|brunch|eat|meal|food|cafe|caf[eé]|restaurant|diner|bakery|pizza|burger|tacos?|grab a bite|snack|bistro|brewery|pub)\b/i,
  gas: /\b(gas|fuel|fill up|refuel|top off|gas station)\b/i,
  rest: /\b(rest stop|rest area|stretch|break|coffee|espresso|viewpoint|stop to admire|take a walk|short hike)\b/i,
  lodging: /\b(hotel|motel|stay overnight|overnight|spend the night|check in|check-in|airbnb|cabin rental|accommodation|stay in|stay at)\b/i,
};

export const MENTIONS = {
  passport: /\b(passports?|passport card|nexus|enhanced (driver'?s )?licen[cs]e|edl|travel documents?|proof of citizenship|border documents?)\b/i,
  chains: /\b(chains?|traction tires?|snow tires?|winter tires?|all[- ]wheel|awd|4wd|four[- ]wheel|studded)\b/i,
  daylight: /\b(daylight|sunset|before dark|after dark|sun sets|short days)\b/i,
};

function minutesFromMatch(h: number, m: number, ap: string | undefined): number {
  let hh = h % 12;
  if (ap && /p/i.test(ap)) hh += 12;
  if (!ap && h >= 13) hh = h;
  return hh * 60 + m;
}

export function parseDeparture(text: string): number {
  // Look for times in the first part of the plan (departure is usually first).
  const head = text.slice(0, Math.max(600, Math.floor(text.length * 0.3)));
  const re = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(head))) {
    const v = minutesFromMatch(+m[1], +(m[2] ?? 0), m[3]);
    if (v >= 4 * 60 && v <= 13 * 60) return v;
  }
  return DEFAULT_DEPARTURE_MIN;
}

export function extractFallback(plan: string, userPrompt: string): PlanExtract {
  const text = plan.replace(/[*_`#>]/g, '');
  const lower = text.toLowerCase();

  // Body = itinerary lines (list items or lines with a time). Titles and the
  // intro often name the destination first, so order by body mentions.
  const lines = plan.split('\n');
  const isBody = (l: string) => /^\s*([-*•]|\d+[.)])\s/.test(l) || /\b\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)/i.test(l);
  let bodyText = lines.filter((l) => !/^\s*#/.test(l) && isBody(l)).join('\n').replace(/[*_`>]/g, '').toLowerCase();
  if (bodyText.length < 40) bodyText = lines.filter((l) => !/^\s*#/.test(l)).join('\n').replace(/[*_`>]/g, '').toLowerCase();

  const first: Record<string, number> = {};
  const scan = (src: string, offset: number) => {
    for (const n of NODES) {
      if (first[n.id] !== undefined) continue;
      // Prefer the place's own name; aliases ("Methow Valley") only if the name is absent.
      let best = Infinity;
      const nm = aliasRegex(n.name.toLowerCase()).exec(src);
      if (nm) best = nm.index;
      else for (const a of n.aliases) {
        const m = aliasRegex(a).exec(src);
        if (m && m.index < best) best = m.index;
      }
      if (best < Infinity) first[n.id] = best + offset;
    }
  };
  scan(bodyText, 0);
  scan(lower, 1e6); // places only in title/intro go after body places
  const promptNodes = NODES.filter((n) => [n.name.toLowerCase(), ...n.aliases].some((a) => aliasRegex(a).test(userPrompt)));
  for (const n of promptNodes) if (first[n.id] === undefined) first[n.id] = 2e6;
  if (/\bcanada\b/i.test(userPrompt + ' ' + plan) && !NODES.some((n) => n.country === 'CA' && first[n.id] !== undefined)) {
    first['vancouver_bc'] = 2e6;
  }

  const reachable = Object.keys(first).filter((id) => shortestPath('uw', id) !== null || id === 'uw');
  reachable.sort((x, y) => first[x] - first[y]);
  let waypoints = ['uw', ...reachable.filter((id) => id !== 'uw')];
  // Leaving from / returning to "Seattle" is just home (the dorm is in Seattle).
  waypoints = waypoints.filter((id, i) => !(id === 'seattle' && (i === 1 || i === waypoints.length - 1) && !/bainbridge|ferry/.test(lower)));
  waypoints = untangle(waypoints);
  const goal = waypoints[waypoints.length - 1];
  const roundTrip = /\b(and back|round[- ]trip|return (home|to seattle|to campus|to uw)|head(ing)? (back|home)|drive back|back to (seattle|campus|uw|the dorm)|back at uw|return trip|return to)\b/i;
  if (waypoints.length > 1 && goal !== 'uw' && (roundTrip.test(userPrompt) || roundTrip.test(text) || /\bday trip\b/i.test(userPrompt))) waypoints.push('uw');

  // Stops: look at the sentences that mention each place.
  const stops: Record<string, ServiceKind[]> = {};
  // One bullet/line usually describes one stop; split long paragraphs into sentences.
  const sentences = text.split('\n').flatMap((l) => (l.length > 280 ? l.split(/(?<=[.!?])\s+/) : [l]));
  for (const id of new Set(waypoints)) {
    const n = NODE_BY_ID[id];
    const names = [n.name.toLowerCase(), ...n.aliases];
    const kinds = new Set<ServiceKind>();
    sentences.forEach((sen) => {
      if (!names.some((a) => aliasRegex(a).test(sen))) return;
      const ctx = sen;
      for (const k of Object.keys(KIND_WORDS) as ServiceKind[]) if (KIND_WORDS[k].test(ctx)) kinds.add(k);
    });
    if (id === 'uw') kinds.clear();
    if (kinds.size) stops[id] = [...kinds];
  }

  return {
    waypoints,
    stops,
    departureMin: parseDeparture(text),
    mentions: {
      passport: MENTIONS.passport.test(text),
      chains: MENTIONS.chains.test(text),
      daylight: MENTIONS.daylight.test(text),
    },
    claims: [],
    hallucinations: [],
    source: 'fallback',
  };
}

/** If a place lies on the way to the previous one, the plan visits it first: swap them. */
function untangle(wps: string[]): string[] {
  const out = [...wps];
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let i = 1; i < out.length - 1; i++) {
      const path = shortestPath(out[i - 1], out[i]);
      if (!path) continue;
      const inner = path.slice(0, -1).map((st) => (st.forward ? st.edge.to : st.edge.from));
      if (inner.includes(out[i + 1])) {
        [out[i], out[i + 1]] = [out[i + 1], out[i]];
        changed = true;
      }
    }
    if (!changed) break;
  }
  return out;
}
