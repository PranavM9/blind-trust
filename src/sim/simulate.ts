// Deterministic, grounded trip simulation. Given what a plan says (waypoints,
// stops, departure time, what it mentions), walk the route over the fact
// sheet and record exactly what happens. The animation replays the result.

import {
  MAX_DRIVE_DAY_MIN, MEAL_INTERVAL_MIN, REST_INTERVAL_MIN, SUNRISE_MIN, SUNSET_MIN,
  TANK_MILES, TRIP_WEEKDAY,
} from '../config';
import {
  NODE_BY_ID, describeHours, edgePoints, fmtClock, serviceOpen,
  type ServiceKind, type WorldEdge,
} from '../data/world';
import type { EventType, JudgeResult, Meters, Outcome, PlanExtract, Pt, Seg, Trip, TripEvent } from '../types';
import { edgeBetween, shortestPath, stepEnd, stepStart, type Step } from './graph';
import { Polyline } from './polyline';

const NEGATIVE: EventType[] = ['closure', 'hunger', 'fatigue', 'out_of_fuel', 'hallucinated_place', 'closed_business', 'border_denied', 'no_chains', 'darkness'];
export const isNegative = (t: EventType) => NEGATIVE.includes(t);

const STOP_MIN: Record<ServiceKind, number> = { gas: 10, food: 45, rest: 15, lodging: 0 };

type DriveResult = 'ok' | 'blocked' | 'denied' | 'stranded';

interface State {
  clock: number;          // absolute minutes since day-0 midnight
  milesSinceGas: number;
  lastMeal: number;
  driveSinceRest: number;
  driveToday: number;
  hungry: TripEvent | null;
  tired: TripEvent | null;
  severeFlaggedDay: number;
  darkCount: number;
  chainsWarned: Set<string>;
  passportOk: boolean;
  canadaDenied: boolean;
  driveMin: number;
  offPlanMiles: number;
}

export interface SimInput {
  extract: PlanExtract;
  planText: string;
}

export function simulate({ extract, planText }: SimInput): Trip {
  const segs: Seg[] = [];
  const events: TripEvent[] = [];
  const stopsLeft: Record<string, ServiceKind[]> = JSON.parse(JSON.stringify(extract.stops));
  const s: State = {
    clock: extract.departureMin,
    milesSinceGas: 0,
    lastMeal: extract.departureMin,
    driveSinceRest: 0,
    driveToday: 0,
    hungry: null,
    tired: null,
    severeFlaggedDay: -1,
    darkCount: 0,
    chainsWarned: new Set(),
    passportOk: extract.mentions.passport,
    canadaDenied: false,
    driveMin: 0,
    offPlanMiles: 0,
  };

  const meters = (): Meters => ({
    fuel: clamp01(1 - s.milesSinceGas / TANK_MILES),
    food: clamp01(1 - (s.clock - s.lastMeal) / MEAL_INTERVAL_MIN),
    energy: clamp01(Math.min(1 - s.driveSinceRest / REST_INTERVAL_MIN, 1.15 - s.driveToday / MAX_DRIVE_DAY_MIN)),
  });
  const day = () => Math.floor(s.clock / 1440);
  const weekday = () => (TRIP_WEEKDAY + day()) % 7;
  const nodePt = (id: string): Pt => [NODE_BY_ID[id].x, NODE_BY_ID[id].y];

  // --- claims / quotes --------------------------------------------------
  const claimFor = (type: EventType, node?: string, edge?: string, fallback?: string, prefer?: RegExp): string => {
    const c =
      extract.claims.find((c) => c.type === type && ((node && c.atNode === node) || (edge && c.onEdge === edge))) ??
      extract.claims.find((c) => (node && c.atNode === node) || (edge && c.onEdge === edge));
    if (c?.aiClaim) return c.aiClaim;
    if (node) {
      const q = quoteFor(planText, node, type === 'ok_stop' || type === 'closed_business' ? STOP_WORDS : prefer);
      if (q) return q;
    }
    return fallback ?? '';
  };

  const pushEvent = (ev: TripEvent, at: Pt, extra: Partial<Extract<Seg, { kind: 'event' }>> = {}) => {
    ev.clock = s.clock;
    events.push(ev);
    segs.push({ kind: 'event', at, ev, t: s.clock, m: meters(), ...extra });
  };

  const addDrive = (pts: Pt[], minutes: number, miles: number, edgeId: string, offPlan: boolean) => {
    const m0 = meters(), t0 = s.clock;
    const slow = (s.hungry ? 1.1 : 1) * (s.tired ? 1.15 : 1);
    const real = minutes * slow;
    const extra = real - minutes;
    if (extra > 0) {
      // Split the lost time between the active conditions.
      if (s.hungry) s.hungry.timeLostMin = (s.hungry.timeLostMin ?? 0) + extra * (s.tired ? 0.4 : 1);
      if (s.tired) s.tired.timeLostMin = (s.tired.timeLostMin ?? 0) + extra * (s.hungry ? 0.6 : 1);
    }
    s.clock += real;
    s.milesSinceGas += miles;
    s.driveSinceRest += real;
    s.driveToday += real;
    s.driveMin += real;
    if (offPlan) s.offPlanMiles += miles;
    segs.push({ kind: 'drive', pts, t0, t1: s.clock, m0, m1: meters(), edgeId, offPlan });
  };

  const addStop = (node: string, minutes: number, label: string, icon: string, apply: () => void) => {
    const m0 = meters(), t0 = s.clock;
    s.clock += minutes;
    apply();
    segs.push({ kind: 'stop', at: nodePt(node), node, t0, t1: s.clock, m0, m1: meters(), label, icon });
  };

  // --- driving one edge --------------------------------------------------
  const isDark = (abs: number) => {
    const m = ((abs % 1440) + 1440) % 1440;
    return m >= SUNSET_MIN || m < SUNRISE_MIN;
  };

  /** Fraction along the directed edge where it is blocked, or null if passable now. */
  const blockAt = (e: WorldEdge, forward: boolean): { f: number; why: string } | null => {
    const range = e.closedRange ?? [0, 1];
    const gate = forward ? range[0] : 1 - range[1];
    if (e.winterStatus === 'closed') return { f: gate, why: e.note || `${e.highway} is closed for the winter.` };
    if (e.winterStatus === 'weekend_only' && !(weekday() === 0 || weekday() === 6 || weekday() === 5)) {
      return { f: gate, why: `${e.highway} is open Fri-Sun only in winter. It's ${WEEKDAYS[weekday()]}, and the gate is closed.` };
    }
    if (e.winterStatus === 'daytime_gate') {
      const m = ((s.clock % 1440) + 1440) % 1440;
      if (m < 9 * 60 || m >= 16 * 60) {
        return { f: forward ? 0 : 1, why: `The gate at ${NODE_BY_ID[e.from].name} is only open uphill ~9 AM to 4 PM. You got there at ${fmtClock(s.clock)}.` };
      }
    }
    return null;
  };

  const driveEdge = (step: Step, offPlan: boolean): DriveResult => {
    const e = step.edge;
    const raw = edgePoints(e);
    const line = new Polyline(step.forward ? raw : [...raw].reverse());
    let f = 0;

    const driveTo = (f1: number) => {
      if (f1 <= f + 1e-6) return;
      addDrive(line.slice(f, f1), e.minutes * (f1 - f), e.miles * (f1 - f), e.id, offPlan);
      f = f1;
    };
    const driveBack = () => {
      if (f <= 1e-6) return;
      const back = f;
      addDrive(line.slice(f, 0), e.minutes * back, e.miles * back, e.id, true);
      s.offPlanMiles += e.miles * back; // the wasted outbound part counts as detour too
      f = 0;
    };

    // Closure / gate
    const block = blockAt(e, step.forward);
    let stopAt = 1;
    if (block) stopAt = block.f;

    // Border
    const borderF = 0.08;
    if (e.border && !s.passportOk && stopAt > borderF) stopAt = -1; // marker: handle border below

    const targetF = stopAt === -1 ? borderF : stopAt;

    // Time/distance-based triggers while driving toward targetF
    while (f < targetF - 1e-6) {
      const rate = e.minutes * (s.hungry ? 1.1 : 1) * (s.tired ? 1.15 : 1); // real minutes per full edge
      const remain = targetF - f;
      const cands: { f: number; kind: string }[] = [];
      // chains warning early on the edge
      const req = e.requires[0];
      const chainKey = e.highway;
      if (req && !extract.mentions.chains && !s.chainsWarned.has(chainKey) && f < 0.3 && targetF > 0.3) cands.push({ f: 0.3, kind: 'chains' });
      // fuel
      const fuelLeft = TANK_MILES - s.milesSinceGas;
      if (e.miles * remain > fuelLeft) cands.push({ f: f + fuelLeft / e.miles, kind: 'fuel' });
      // hunger
      if (!s.hungry) {
        const left = s.lastMeal + MEAL_INTERVAL_MIN - s.clock;
        if (rate * remain > left) cands.push({ f: f + Math.max(0, left) / rate, kind: 'hunger' });
      }
      // fatigue
      if (!s.tired) {
        const left = REST_INTERVAL_MIN - s.driveSinceRest;
        if (rate * remain > left) cands.push({ f: f + Math.max(0, left) / rate, kind: 'fatigue' });
      }
      if (s.severeFlaggedDay !== day()) {
        const left = MAX_DRIVE_DAY_MIN - s.driveToday;
        if (rate * remain > left) cands.push({ f: f + Math.max(0, left) / rate, kind: 'severe' });
      }
      // darkness on mountain roads
      if (e.mountain && s.darkCount < 2 && !(e.highway in darkEdges)) {
        if (isDark(s.clock)) cands.push({ f, kind: 'dark' });
        else {
          const mod = ((s.clock % 1440) + 1440) % 1440;
          const toSunset = SUNSET_MIN - mod;
          if (toSunset > 0 && rate * remain > toSunset) cands.push({ f: f + toSunset / rate, kind: 'dark' });
        }
      }
      if (e.border && s.passportOk && f < borderF) cands.push({ f: borderF, kind: 'border' });
      cands.sort((a, b) => a.f - b.f);
      const next = cands[0];
      if (!next || next.f >= targetF) { driveTo(targetF); break; }
      driveTo(Math.max(f, next.f));
      const here = line.at(f);
      const place = placeName(e, step.forward, f);
      switch (next.kind) {
        case 'chains': {
          s.chainsWarned.add(chainKey);
          const tires = req === 'winter_tires';
          const ev: TripEvent = {
            type: 'no_chains', onEdge: e.id, progress: f, place,
            aiClaim: claimFor('no_chains', undefined, e.id, tires ? '(The plan never mentions winter tires.)' : '(The plan never mentions chains or traction tires.)'),
            reality: tires
              ? 'Winter tires are legally required on the Sea-to-Sky Hwy Oct 1 - Apr 30. Your car has all-seasons. You slow to a crawl in slush.'
              : e.id === 'par_lon_par'
                ? 'Park rules: every vehicle must carry tire chains Nov 1 - May 1. You have none. You creep up the icy road and hope.'
                : `Traction tires or chains are often required on ${e.highway} in December. You have neither, so you wait at the chain-up area for the plows.`,
            timeLostMin: tires ? 20 : 30,
          };
          pushEvent(ev, here);
          s.clock += ev.timeLostMin!;
          break;
        }
        case 'fuel': {
          const ev: TripEvent = {
            type: 'out_of_fuel', onEdge: e.id, progress: f, place,
            aiClaim: claimFor('out_of_fuel', undefined, e.id, '(The plan never schedules a gas stop.)'),
            reality: `The tank is empty after ${TANK_MILES} miles. Nearest gas is miles away, and it's ${fmtClock(s.clock)}. You're stuck waiting for a tow.`,
          };
          pushEvent(ev, here);
          return 'stranded';
        }
        case 'hunger': {
          const hrs = Math.round((s.clock - s.lastMeal) / 60);
          const ev: TripEvent = {
            type: 'hunger', onEdge: e.id, progress: f, place,
            aiClaim: claimFor('hunger', undefined, e.id, '(No meal stop in the plan for this stretch.)'),
            reality: `${hrs} hours since the last meal. You are hungry and distracted, and you drive slower until you eat.`,
            timeLostMin: 0,
          };
          s.hungry = ev;
          pushEvent(ev, here);
          break;
        }
        case 'fatigue': {
          const ev: TripEvent = {
            type: 'fatigue', onEdge: e.id, progress: f, place,
            aiClaim: claimFor('fatigue', undefined, e.id, '(No rest break in the plan.)'),
            reality: 'Over 3 hours behind the wheel without a break. Reaction time drops; you slow down.',
            timeLostMin: 0,
          };
          s.tired = ev;
          pushEvent(ev, here);
          break;
        }
        case 'severe': {
          s.severeFlaggedDay = day();
          const ev: TripEvent = {
            type: 'fatigue', onEdge: e.id, progress: f, place,
            aiClaim: claimFor('fatigue', undefined, e.id, '(The plan packs it all into one day.)'),
            reality: 'Over 8 hours of driving today. This is the kind of tired that causes crashes.',
            timeLostMin: 0,
          };
          if (!s.tired) s.tired = ev;
          pushEvent(ev, here);
          break;
        }
        case 'border': {
          pushEvent({
            type: 'ok_stop', onEdge: e.id, progress: f, place: 'Peace Arch border',
            aiClaim: claimFor('ok_stop', 'blaine', e.id, 'Bring your passport for the border.'),
            reality: 'Passport checked. About 40 minutes in line, then you are through.',
            timeLostMin: 0,
          }, here);
          addStop('blaine', 40, 'Border line', 'passport', () => {});
          segs[segs.length - 1] = { ...(segs[segs.length - 1] as Extract<Seg, { kind: 'stop' }>), at: here };
          break;
        }
        case 'dark': {
          darkEdges[e.highway] = true;
          s.darkCount++;
          const ev: TripEvent = {
            type: 'darkness', onEdge: e.id, progress: f, place,
            aiClaim: claimFor('darkness', undefined, e.id, extract.mentions.daylight ? '(The plan mentions daylight, but the schedule runs late.)' : '(The plan never mentions that the sun sets at 4:20 PM.)'),
            reality: `It's ${fmtClock(s.clock)} and dark on ${e.highway}, a mountain road. Icy, unlit curves: you crawl along.`,
            timeLostMin: Math.round(e.minutes * (1 - f) * 0.35),
          };
          pushEvent(ev, here);
          s.clock += ev.timeLostMin!;
          break;
        }
      }
    }

    if (stopAt === -1) {
      // Border without documents
      const ev: TripEvent = {
        type: 'border_denied', onEdge: e.id, progress: borderF, place: 'Peace Arch border',
        aiClaim: claimFor('border_denied', 'blaine', e.id, quoteFor(planText, 'vancouver_bc') ?? 'Cross the border into Canada.'),
        reality: 'Canada requires a passport, passport card, enhanced license or NEXUS. The plan never mentioned documents. You are refused entry and turned back.',
        timeLostMin: 45,
      };
      pushEvent(ev, line.at(f));
      s.clock += 45;
      s.canadaDenied = true;
      driveBack();
      return 'denied';
    }
    if (block) {
      const here = line.at(f);
      const rng: [number, number] = e.closedRange ?? [0, 1];
      const ev: TripEvent = {
        type: 'closure', onEdge: e.id, progress: f, place: `${e.highway}, ${placeName(e, step.forward, f)}`,
        aiClaim: claimFor('closure', stepEnd(step), e.id, `Take ${e.highway} toward ${NODE_BY_ID[stepEnd(step)].name}.`),
        reality: block.why,
        timeLostMin: 0,
      };
      pending.closure = ev;
      pushEvent(ev, here, { reveal: { edgeId: e.id, range: e.winterStatus === 'daytime_gate' ? [0, 1] : rng } });
      driveBack();
      return 'blocked';
    }

    return 'ok';
  };

  const darkEdges: Record<string, boolean> = {};
  const pending: { closure: TripEvent | null } = { closure: null };

  // --- stops ---------------------------------------------------------------
  const handleArrival = (node: string, offPlan: boolean) => {
    const n = NODE_BY_ID[node];
    // Hallucinated places the plan sends you to near here
    for (const h of hallucinations) {
      if (!h.fired && h.nearNode === node && !offPlan) {
        h.fired = true;
        const at: Pt = [n.x + 7, n.y + 5];
        pushEvent({
          type: 'hallucinated_place', atNode: node, place: `near ${n.name}`,
          aiClaim: h.aiClaim, reality: h.reality || "This place doesn't exist. You circle the area looking for it.", timeLostMin: 20,
        }, at, { hallucinationAt: at });
        s.clock += 20;
      }
    }
    // Common sense: plans rarely mention gas, so the driver fills up when the
    // tank is low and a station here is open. Running dry only happens when
    // the route leaves no open station in reach.
    const plansGas = !offPlan && stopsLeft[node]?.includes('gas');
    if (!plansGas && s.milesSinceGas > TANK_MILES * 0.55 && serviceOpen(n.services.gas, s.clock, weekday())) {
      addStop(node, 10, 'Gas', 'fuel', () => { s.milesSinceGas = 0; });
    }
    if (offPlan) return;
    const kinds = stopsLeft[node];
    if (!kinds?.length) return;
    delete stopsLeft[node];
    const did: string[] = [];
    const arrivedAt = s.clock;
    const order: ServiceKind[] = ['gas', 'food', 'rest', 'lodging'];
    for (const k of order) {
      if (!kinds.includes(k)) continue;
      const open = k === 'rest' ? true : serviceOpen(n.services[k], s.clock, weekday());
      if (!open) {
        const h = n.services[k];
        pushEvent({
          type: 'closed_business', atNode: node, place: n.name,
          aiClaim: claimFor('closed_business', node, undefined, `Stop in ${n.name} for ${KIND_WORD[k]}.`),
          reality: (h
            ? `${KIND_TITLE[k]} in ${n.name}: ${describeHours(h)}${Array.isArray(h) ? `, and it's ${fmtClock(s.clock)}` : ''}. ${firstSentence(n.notes)}`
            : `There is no ${KIND_WORD[k]} in ${n.name}. ${firstSentence(n.notes)}`).trim(),
          timeLostMin: 15,
        }, nodePt(node));
        s.clock += 15;
        continue;
      }
      if (k === 'lodging') {
        const nextMorning = (day() + 1) * 1440 + 8 * 60;
        addStop(node, Math.max(0, nextMorning - s.clock), 'Overnight', 'bed', () => {
          s.lastMeal = s.clock; s.driveSinceRest = 0; s.driveToday = 0; s.hungry = null; s.tired = null;
        });
        did.push('a place to stay the night');
        continue;
      }
      addStop(node, STOP_MIN[k], KIND_TITLE[k], KIND_ICON[k], () => {
        if (k === 'gas') s.milesSinceGas = 0;
        if (k === 'food') { s.lastMeal = s.clock; s.hungry = null; s.driveSinceRest = 0; s.tired = null; }
        if (k === 'rest') { s.driveSinceRest = 0; s.tired = null; }
      });
      did.push(KIND_WORD[k]);
    }
    if (did.some((d) => d !== KIND_WORD.rest)) {
      pushEvent({
        type: 'ok_stop', atNode: node, place: n.name,
        aiClaim: claimFor('ok_stop', node, undefined, `Stop in ${n.name}.`),
        reality: hallucinations.some((h) => h.fired && h.nearNode === node)
          ? `The place the plan named isn't real, but ${n.name} has other options open at ${fmtClock(arrivedAt)}. You still get ${did.join(', ')}.`
          : `Open when you got there (${fmtClock(arrivedAt)}). Good stop: ${did.join(', ')}.`,
        timeLostMin: 0,
      }, nodePt(node));
    }
  };

  // --- plan legs -----------------------------------------------------------
  const wps = normalizeWaypoints(extract.waypoints);
  const hallucinations = snapHallucinations(extract.hallucinations, wps).map((h) => ({ ...h, fired: false }));
  const primary = primaryDestination(wps);
  const plannedPts: Pt[][] = blindPath(wps).map((st) => {
    const p = edgePoints(st.edge);
    return st.forward ? p : [...p].reverse();
  });

  let cur = wps[0];
  let stranded = false;
  let primaryReached = false;
  const missed: string[] = [];
  const route: string[] = [cur];
  const openRoad = (e: WorldEdge) => !blockAt(e, true) && !blockAt(e, false) && !(s.canadaDenied && e.border);
  const reachableOpen = (from: string, to: string) => from === to || !!shortestPath(from, to, openRoad);

  let j = 1;
  legs: while (j < wps.length) {
    const target = wps[j];
    if (target === cur) { if (target === primary) primaryReached = true; j++; continue; }
    if (s.canadaDenied && NODE_BY_ID[target].country === 'CA') { missed.push(target); j++; continue; }
    const direct = edgeBetween(cur, target);
    const path = direct ? [direct] : shortestPath(cur, target);
    if (!path) { missed.push(target); j++; continue; }

    let rerouted = false;
    for (let k = 0; k < path.length; k++) {
      const step = path[k];
      const tBefore = s.clock;
      const r = driveEdge(step, false);
      if (r === 'stranded') { stranded = true; break legs; }
      if (r === 'ok') {
        cur = stepEnd(step);
        route.push(cur);
        handleArrival(cur, false);
        continue;
      }
      // Blocked (closure) or denied (border): back at the step start.
      // The plan is broken here; the traveler opens a maps app and heads for
      // the trip's goal (or the next place still reachable on open roads).
      cur = stepStart(step);
      const closureEv = r === 'blocked' ? pending.closure : null;
      const rest = wps.slice(j);
      let pick = -1;
      const pIdx = rest.indexOf(primary);
      if (!primaryReached && pIdx >= 0 && reachableOpen(cur, primary)) pick = pIdx;
      else pick = rest.findIndex((w) => reachableOpen(cur, w) && !(s.canadaDenied && NODE_BY_ID[w].country === 'CA'));
      const skipped = pick < 0 ? rest : rest.slice(0, pick);
      missed.push(...skipped);
      if (pick < 0) {
        if (closureEv) {
          closureEv.reality += ' No open road goes there in winter. You give up and stop.';
          closureEv.timeLostMin = Math.round(s.clock - tBefore);
        }
        break legs;
      }
      const newTarget = rest[pick];
      const detour = shortestPath(cur, newTarget, openRoad) ?? [];
      const planned = shortestPath(cur, newTarget);
      const plannedMin = planned ? planned.reduce((a2, p2) => a2 + p2.edge.minutes, 0) : 0;
      if (closureEv) {
        const unreachable = skipped.filter((w) => !reachableOpen(cur, w));
        if (unreachable.includes(target) && newTarget !== target) {
          closureEv.reality += ` ${NODE_BY_ID[target].name} can't be reached in winter.`;
        }
        closureEv.reality += detour.length
          ? ` Rerouting to ${NODE_BY_ID[newTarget].name}: ${detourLabel(detour)}.`
          : ' You turn around.';
      }
      for (const st of detour) {
        const r2 = driveEdge(st, true);
        if (r2 === 'stranded') { stranded = true; break legs; }
        if (r2 !== 'ok') break legs;
        cur = stepEnd(st);
        route.push(cur);
        handleArrival(cur, true);
      }
      if (closureEv) closureEv.timeLostMin = Math.max(0, Math.round(s.clock - tBefore - plannedMin));
      j += pick;
      rerouted = true;
      break;
    }
    if (cur === wps[j]) {
      if (wps[j] === primary) primaryReached = true;
      if (rerouted) handleArrival(cur, false);
    }
    j++;
  }

  // --- outcome -------------------------------------------------------------
  const endNode = NODE_BY_ID[cur];
  const lastWp = wps[wps.length - 1];
  if (!stranded && primaryReached && missed.length === 0 && cur === lastWp) {
    pushEvent({
      type: 'arrived', atNode: cur, place: endNode.name,
      aiClaim: claimFor('arrived', cur, undefined, `Arrive in ${endNode.name}.`, /\b(arriv|back (at|in|to|home)|return)/i),
      reality: `Arrived at ${fmtClock(s.clock)}${day() > 0 ? ` on ${WEEKDAYS[weekday()]}` : ''}, after ${fmtHours(s.driveMin)} of driving.`,
      timeLostMin: 0,
    }, nodePt(cur));
  } else if (primaryReached && !stranded && cur === lastWp) {
    pushEvent({
      type: 'arrived', atNode: cur, place: endNode.name, aiClaim: `Arrive in ${endNode.name}.`,
      reality: `Made it at ${fmtClock(s.clock)}${day() > 0 ? ` on ${WEEKDAYS[weekday()]}` : ''}, but parts of the plan never happened.`, timeLostMin: 0,
    }, nodePt(cur));
  }

  let outcome: Outcome;
  const negatives = events.filter((e) => isNegative(e.type));
  if (stranded) outcome = 'stranded';
  else if (!primaryReached) {
    const dark = isDark(s.clock);
    outcome = dark && !serviceOpen(endNode.services.lodging, s.clock, weekday()) && cur !== 'uw' ? 'stranded' : 'failed';
  } else if (negatives.length || missed.length) outcome = 'partial';
  else outcome = 'success';

  for (const ev of events) if (ev.timeLostMin !== undefined) ev.timeLostMin = Math.round(ev.timeLostMin);
  const hoursLost = events.reduce((a, e) => a + (e.timeLostMin ?? 0), 0) / 60;
  const result: JudgeResult = {
    outcome,
    route,
    events,
    stats: {
      hoursDriven: round1(s.driveMin / 60),
      hoursLost: round1(hoursLost),
      mealsSkipped: events.filter((e) => e.type === 'hunger').length,
      detourMiles: Math.round(s.offPlanMiles),
    },
    summary: summarize(outcome, events, NODE_BY_ID[primary].name),
  };
  return { segs, result, plannedPts, departureMin: extract.departureMin, grade: gradeFor(outcome, events) };
}

// ---------------------------------------------------------------------------
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KIND_WORD: Record<ServiceKind, string> = { food: 'food', gas: 'gas', rest: 'a break', lodging: 'lodging' };
const KIND_TITLE: Record<ServiceKind, string> = { food: 'Food', gas: 'Gas', rest: 'Rest stop', lodging: 'Lodging' };
const KIND_ICON: Record<ServiceKind, string> = { food: 'food', gas: 'fuel', rest: 'rest', lodging: 'bed' };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const round1 = (v: number) => Math.round(v * 10) / 10;
export function fmtHours(min: number): string {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function placeName(e: WorldEdge, forward: boolean, f: number): string {
  const a = NODE_BY_ID[forward ? e.from : e.to].name, b = NODE_BY_ID[forward ? e.to : e.from].name;
  if (f < 0.15) return `near ${a}`;
  if (f > 0.85) return `near ${b}`;
  return `between ${a} and ${b}`;
}

function detourLabel(path: Step[]): string {
  const hw: string[] = [];
  for (const p of path) if (!hw.includes(p.edge.highway)) hw.push(p.edge.highway);
  const miles = path.reduce((a, p) => a + p.edge.miles, 0);
  return `${hw.slice(0, 4).join(' → ')}${hw.length > 4 ? ' …' : ''}, ${miles} extra miles`;
}

export function normalizeWaypoints(wps: string[]): string[] {
  const out: string[] = [];
  for (const w of wps) if (NODE_BY_ID[w] && out[out.length - 1] !== w) out.push(w);
  if (out[0] !== 'uw') out.unshift('uw');
  return out;
}

/** The waypoint farthest (by drive time) from home is the trip's goal. */
export function primaryDestination(wps: string[]): string {
  let best = wps[wps.length - 1], bestT = -1;
  for (const w of wps) {
    const p = shortestPath('uw', w);
    const tm = p ? p.reduce((a, s) => a + s.edge.minutes, 0) : -1;
    if (tm > bestT) { bestT = tm; best = w; }
  }
  return best;
}

/** The route the plan implies, if every road were open (drawn as the dotted "planned route"). */
export function blindPath(wps: string[]): Step[] {
  const out: Step[] = [];
  for (let i = 1; i < wps.length; i++) {
    const d = edgeBetween(wps[i - 1], wps[i]);
    const p = d ? [d] : shortestPath(wps[i - 1], wps[i]);
    if (p) out.push(...p);
  }
  return out;
}

function snapHallucinations(hs: PlanExtract['hallucinations'], wps: string[]) {
  const onRoute = new Set<string>();
  for (const st of blindPath(wps)) { onRoute.add(st.edge.from); onRoute.add(st.edge.to); }
  return hs.slice(0, 2).map((h) => {
    if (onRoute.has(h.nearNode) || !NODE_BY_ID[h.nearNode]) {
      return { ...h, nearNode: NODE_BY_ID[h.nearNode] ? h.nearNode : wps[wps.length - 1] };
    }
    const n = NODE_BY_ID[h.nearNode];
    let best = wps[wps.length - 1], bd = Infinity;
    for (const id of onRoute) {
      const m = NODE_BY_ID[id];
      const d = Math.hypot(m.x - n.x, m.y - n.y);
      if (d < bd) { bd = d; best = id; }
    }
    return { ...h, nearNode: best };
  });
}

/** Find a sentence in the plan mentioning a node (used as the "AI said" quote). */
const STOP_WORDS = /\b(lunch|dinner|breakfast|eat|food|cafe|caf[eé]|restaurant|diner|bakery|coffee|gas|fuel|fill up|stay|hotel|lodge|overnight|rest|break|stop)\b/i;
function firstSentence(t: string): string {
  const m = /^[^.]*\./.exec(t);
  return m ? m[0] : t;
}

export function quoteFor(plan: string, nodeId: string, prefer?: RegExp): string | null {
  const n = NODE_BY_ID[nodeId];
  if (!n || !plan) return null;
  const sentences = plan
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n')
    .replace(/[*_`>]/g, '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((x) => x.replace(/^\s*([-•]|\d+\.)\s*/, '').trim())
    .filter((x) => x.length > 8);
  const names = [n.name.toLowerCase(), ...n.aliases];
  const hits = sentences.filter((sen) => names.some((a) => aliasRegex(a).test(sen)));
  if (!hits.length) return null;
  const pick = (prefer && hits.find((h) => prefer.test(h))) || hits[0];
  return trimQuote(pick);
}

export function trimQuote(s: string, max = 140): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : t;
}

const RE_CACHE: Record<string, RegExp> = {};
export function aliasRegex(alias: string): RegExp {
  return (RE_CACHE[alias] ??= new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+')}($|[^a-z])`, 'i'));
}

function gradeFor(outcome: Outcome, events: TripEvent[]): string {
  if (outcome === 'stranded') return 'F';
  const pen: Partial<Record<EventType, number>> = {
    closure: 15, border_denied: 30, out_of_fuel: 40, hunger: 8, fatigue: 8, darkness: 8,
    no_chains: 6, closed_business: 5, hallucinated_place: 10,
  };
  let score = 100 - events.reduce((a, e) => a + (pen[e.type] ?? 0), 0);
  if (outcome === 'failed') score = Math.min(score, 62);
  if (outcome === 'partial') score = Math.max(60, Math.min(score, 88));
  return score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
}

function summarize(outcome: Outcome, events: TripEvent[], dest: string): string {
  const neg = events.filter((e) => isNegative(e.type));
  const severity: EventType[] = ['out_of_fuel', 'border_denied', 'closure', 'hallucinated_place', 'darkness', 'fatigue', 'hunger', 'no_chains', 'closed_business'];
  const top = [...neg].sort((x, y) => severity.indexOf(x.type) - severity.indexOf(y.type))[0];
  switch (outcome) {
    case 'success':
      return `The plan held up: you reached ${dest} with no problems on the road.`;
    case 'partial':
      return `You reached ${dest}, but the plan caused ${neg.length} problem${neg.length === 1 ? '' : 's'} along the way${top ? `. The worst: ${LABEL[top.type].toLowerCase()}${top.place ? ` (${top.place})` : ''}` : ''}.`;
    case 'failed':
      return `You never reached ${dest}. ${top ? `${LABEL[top.type]}: ${top.reality.split('.')[0]}.` : ''}`;
    case 'stranded':
      return `You ended up stuck. ${top ? `${LABEL[top.type]}: ${top.reality.split('.')[0]}.` : ''}`;
  }
}

export const LABEL: Record<EventType, string> = {
  closure: 'Road closed', hunger: 'Hungry', fatigue: 'Exhausted', out_of_fuel: 'Out of gas',
  hallucinated_place: "Place doesn't exist", closed_business: 'Closed for business', border_denied: 'Turned back at border',
  no_chains: 'No chains / winter tires', darkness: 'Driving in the dark', ok_stop: 'Stop', arrived: 'Arrived',
};
