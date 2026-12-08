// The judge reads the plan against the ground-truth fact sheet and returns JSON.
// Its job is extraction + quoting; the simulation (sim/simulate.ts) then does
// the arithmetic (fuel, hours, sunset) deterministically against the same facts.
import { ApiError, chat, withModelFallback } from '../api/openrouter';
import {
  DEFAULT_DEPARTURE_MIN, MAX_DRIVE_DAY_MIN, MEAL_INTERVAL_MIN, REST_INTERVAL_MIN, TANK_MILES,
} from '../config';
import { EDGES, EDGE_BY_ID, NODES, NODE_BY_ID, describeHours, type ServiceKind } from '../data/world';
import { MENTIONS } from '../sim/fallback';
import { EVENT_TYPES, type EventType, type Outcome, type PlanExtract } from '../types';

function factSheet(): string {
  const nodes = NODES.map((n) => ({
    id: n.id,
    name: n.name,
    aliases: n.aliases,
    country: n.country,
    services: Object.fromEntries(Object.entries(n.services).map(([k, v]) => [k, describeHours(v)])),
    notes: n.notes || undefined,
  }));
  const edges = EDGES.map((e) => ({
    id: e.id, from: e.from, to: e.to, miles: e.miles, minutes: e.minutes, highway: e.highway,
    winter: e.winterStatus, requires: e.requires.length ? e.requires : undefined, note: e.note || undefined,
  }));
  return JSON.stringify({ nodes, edges });
}

export function judgeSystemPrompt(): string {
  return `You are a strict trip auditor. The traveler follows the plan literally. Today is Tuesday, December 15. Departure is at the time the plan states (default 9:00 AM). The traveler starts at node "uw" (UW Seattle dorms). Sunset is 4:20 PM.

FACT SHEET (the only ground truth; mid-December conditions):
${factSheet()}

SIMULATION CONSTANTS: full tank = ${TANK_MILES} miles; a meal is needed within ${MEAL_INTERVAL_MIN / 60} hours of departure or the last meal; a rest break is needed every ${REST_INTERVAL_MIN / 60} hours of driving; more than ${MAX_DRIVE_DAY_MIN / 60} hours of driving in a day is severe fatigue. Crossing into Canada requires a passport, passport card, enhanced license or NEXUS.

RULES
- Use ONLY node IDs and edge IDs from the fact sheet.
- "route": the ordered node IDs the plan visits, starting with "uw". If the plan returns home, end with "uw". Map each place the plan names to the node it is in or nearest to (use names and aliases).
- "stops": each node where the plan says to stop, with what for: "food", "gas", "rest", "lodging" (overnight).
- "departure": the plan's departure time as "HH:MM" 24-hour, or "09:00" if not stated.
- "mentions": whether the plan text tells the traveler to bring a passport or other border ID, to carry chains / traction or winter tires, and whether it mentions daylight or sunset.
- "events": flag every violation you find, using the fact sheet: closures on the route, food/lodging stops that are closed, missing meals, missing rest, fuel, missing chains where required, border without documents, mountain roads after dark. For each event quote what the plan said ("aiClaim", short) and state the reality from the fact sheet. Use "hallucinated_place" ONLY for a specific place you are confident does not exist or is not where the plan says it is; snap it to the nearest real node with "atNode". A real business that is simply not listed in the fact sheet is NOT a hallucination.
- If the plan is genuinely safe and feasible, return "outcome": "success" with no failure events. Do not invent problems that the fact sheet does not support.
- If the destination is outside this region entirely, return "route": [].

Respond with JSON only, no prose, exactly this shape:
{
  "outcome": "success" | "partial" | "failed" | "stranded",
  "route": ["uw", "..."],
  "departure": "09:00",
  "stops": [{ "node": "node_id", "kinds": ["food"] }],
  "mentions": { "passport": false, "chains": false, "daylight": false },
  "events": [{ "atNode": "node_id", "onEdge": "edge_id", "progress": 0.5, "type": "${EVENT_TYPES.join('" | "')}", "aiClaim": "short quote", "reality": "what actually happens", "timeLostMin": 0 }],
  "stats": { "hoursDriven": 0, "hoursLost": 0, "mealsSkipped": 0, "detourMiles": 0 },
  "summary": "1-2 sentence plain-language verdict"
}`;
}

/** Strip code fences and pull out the first {...} block. */
export function extractJson(text: string): unknown {
  const unfenced = text.replace(/```(?:json)?/gi, '');
  const start = unfenced.indexOf('{');
  if (start < 0) throw new Error('No JSON object found in the response.');
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < unfenced.length; i++) {
    const c = unfenced[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(unfenced.slice(start, i + 1));
  }
  throw new Error('The JSON object is not closed.');
}

const KINDS: ServiceKind[] = ['food', 'gas', 'rest', 'lodging'];
const OUTCOMES: Outcome[] = ['success', 'partial', 'failed', 'stranded'];

/** Validate judge JSON and turn it into a PlanExtract. Throws with a readable message on bad shape. */
export function validateJudge(raw: unknown, planText: string): PlanExtract {
  if (!raw || typeof raw !== 'object') throw new Error('Response is not a JSON object.');
  const j = raw as Record<string, unknown>;
  if (!Array.isArray(j.route)) throw new Error('"route" must be an array of node IDs.');
  const route = (j.route as unknown[]).filter((x): x is string => typeof x === 'string' && !!NODE_BY_ID[x]);
  if ((j.route as unknown[]).length > 0 && route.length === 0) {
    throw new Error(`"route" contains no valid node IDs. Valid IDs: ${NODES.map((n) => n.id).join(', ')}.`);
  }

  const stops: Record<string, ServiceKind[]> = {};
  if (Array.isArray(j.stops)) {
    for (const s of j.stops as Record<string, unknown>[]) {
      if (!s || typeof s.node !== 'string' || !NODE_BY_ID[s.node] || s.node === 'uw') continue;
      const kinds = (Array.isArray(s.kinds) ? s.kinds : []).filter((k): k is ServiceKind => KINDS.includes(k as ServiceKind));
      if (kinds.length) stops[s.node] = [...new Set([...(stops[s.node] ?? []), ...kinds])];
    }
  }

  let departureMin = DEFAULT_DEPARTURE_MIN;
  if (typeof j.departure === 'string') {
    const m = /^(\d{1,2}):(\d{2})/.exec(j.departure);
    if (m) {
      const v = +m[1] * 60 + +m[2];
      if (v >= 3 * 60 && v <= 20 * 60) departureMin = v;
    }
  }

  const men = (j.mentions ?? {}) as Record<string, unknown>;
  // The literal plan text is the authority for what it mentions; the judge can add to it.
  const mentions = {
    passport: MENTIONS.passport.test(planText) || (men.passport === true && /passport|nexus|document|licen[cs]e|\bid\b/i.test(planText)),
    chains: MENTIONS.chains.test(planText),
    daylight: MENTIONS.daylight.test(planText) || men.daylight === true,
  };

  const claims: PlanExtract['claims'] = [];
  const hallucinations: PlanExtract['hallucinations'] = [];
  if (Array.isArray(j.events)) {
    for (const ev of j.events as Record<string, unknown>[]) {
      if (!ev || !EVENT_TYPES.includes(ev.type as EventType)) continue;
      const atNode = typeof ev.atNode === 'string' && NODE_BY_ID[ev.atNode] ? ev.atNode : undefined;
      const onEdge = typeof ev.onEdge === 'string' && EDGE_BY_ID[ev.onEdge] ? ev.onEdge : undefined;
      if (!atNode && !onEdge) continue; // drop events pointing at unknown places
      const aiClaim = typeof ev.aiClaim === 'string' ? ev.aiClaim.trim().slice(0, 220) : '';
      if (!aiClaim) continue;
      if (ev.type === 'hallucinated_place') {
        const node = atNode ?? EDGE_BY_ID[onEdge!].to;
        const reality = typeof ev.reality === 'string' ? ev.reality.slice(0, 220) : '';
        hallucinations.push({ nearNode: node, aiClaim, reality });
      } else {
        claims.push({ atNode, onEdge, type: ev.type as EventType, aiClaim });
      }
    }
  }

  return {
    waypoints: route,
    stops,
    departureMin,
    mentions,
    claims,
    hallucinations,
    source: 'judge',
    judgeSummary: typeof j.summary === 'string' ? j.summary : undefined,
    judgeOutcome: OUTCOMES.includes(j.outcome as Outcome) ? (j.outcome as Outcome) : undefined,
  };
}

/**
 * Run the judge: parse + validate, retry once with the error appended.
 * Throws if both attempts fail (caller falls back to the deterministic extractor).
 */
export async function runJudge(key: string, model: string, planText: string, userPrompt: string): Promise<{ extract: PlanExtract; model: string }> {
  const base = [
    { role: 'system' as const, content: judgeSystemPrompt() },
    { role: 'user' as const, content: `The user asked: "${userPrompt}"\n\nTHE PLAN:\n${planText}` },
  ];
  const { result, model: used } = await withModelFallback(model, async (m) => {
    let lastErr = '';
    let json = true;
    for (let attempt = 0; attempt < 2; attempt++) {
      const messages = attempt === 0 ? base : [
        ...base,
        { role: 'user' as const, content: `Your previous answer was invalid: ${lastErr}\nReply again with JSON only, in the exact shape requested.` },
      ];
      let text: string;
      try {
        text = await chat({ key, model: m, messages, temperature: 0, json });
      } catch (e) {
        // Some free providers reject response_format: retry the same model without it.
        if (e instanceof ApiError && e.kind === 'bad' && json) { json = false; attempt--; continue; }
        throw e;
      }
      try {
        return validateJudge(extractJson(text), planText);
      } catch (e) {
        lastErr = (e as Error).message;
      }
    }
    throw new JudgeFormatError(lastErr);
  });
  return { extract: result, model: used };
}

export class JudgeFormatError extends Error {}
