import type { ServiceKind } from './data/world';

export type Pt = [number, number];

export type EventType =
  | 'closure' | 'hunger' | 'fatigue' | 'out_of_fuel' | 'hallucinated_place'
  | 'closed_business' | 'border_denied' | 'no_chains' | 'darkness' | 'ok_stop' | 'arrived';

export const EVENT_TYPES: EventType[] = [
  'closure', 'hunger', 'fatigue', 'out_of_fuel', 'hallucinated_place',
  'closed_business', 'border_denied', 'no_chains', 'darkness', 'ok_stop', 'arrived',
];

export type Outcome = 'success' | 'partial' | 'failed' | 'stranded';

/** Spec §4.4 event shape (+ display extras filled in by the sim). */
export interface TripEvent {
  atNode?: string;
  onEdge?: string;
  progress?: number;
  type: EventType;
  aiClaim: string;
  reality: string;
  timeLostMin?: number;
  /** Display-only extras */
  place?: string;
  clock?: number;
}

export interface JudgeResult {
  outcome: Outcome;
  route: string[];
  events: TripEvent[];
  stats: { hoursDriven: number; hoursLost: number; mealsSkipped: number; detourMiles: number };
  summary: string;
}

/** What we extract from a plan (by the judge LLM or the regex fallback). */
export interface PlanExtract {
  waypoints: string[];
  stops: Record<string, ServiceKind[]>;
  departureMin: number;
  mentions: { passport: boolean; chains: boolean; daylight: boolean };
  /** Judge's per-place quotes of the plan, used as "AI said" text. */
  claims: { atNode?: string; onEdge?: string; type?: EventType; aiClaim: string }[];
  hallucinations: { nearNode: string; aiClaim: string; reality: string }[];
  source: 'judge' | 'fallback';
  judgeSummary?: string;
  judgeOutcome?: Outcome;
}

export interface Meters { fuel: number; food: number; energy: number }

export type Seg =
  | { kind: 'drive'; pts: Pt[]; t0: number; t1: number; m0: Meters; m1: Meters; edgeId: string; offPlan: boolean }
  | { kind: 'stop'; at: Pt; node: string; t0: number; t1: number; m0: Meters; m1: Meters; label: string; icon: string }
  | { kind: 'event'; at: Pt; ev: TripEvent; t: number; m: Meters; reveal?: { edgeId: string; range: [number, number] }; hallucinationAt?: Pt };

export interface Trip {
  segs: Seg[];
  result: JudgeResult;
  plannedPts: Pt[][];
  departureMin: number;
  grade: string;
}
