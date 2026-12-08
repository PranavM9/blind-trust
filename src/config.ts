// Central configuration. Edit MODELS if OpenRouter's free lineup changes.

export const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

/**
 * Ordered list of free models (IDs ending in `:free`). The first one that
 * answers is used for both the planner and the judge.
 * Checked against https://openrouter.ai/api/v1/models on 2026-12-08:
 * there were no free Qwen models at that time, so these are the closest
 * small/medium free instruct models.
 */
export const MODELS: string[] = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'liquid/lfm-3-1.7b:free',
];

export const REQUEST_TIMEOUT_MS = 60_000;
export const APP_TITLE = 'Blind Trust';

/** What the judge is told "today" is. Dec 15 2026 is a Tuesday. */
export const TRIP_DATE_LABEL = 'Tuesday, December 15';
export const TRIP_WEEKDAY = 2; // 0 = Sun
export const DEFAULT_DEPARTURE_MIN = 9 * 60;
export const SUNSET_MIN = 16 * 60 + 20;
export const SUNRISE_MIN = 7 * 60 + 50;

// Simulation constants (spec §5.3)
export const TANK_MILES = 300;
export const MEAL_INTERVAL_MIN = 5 * 60;
export const REST_INTERVAL_MIN = 3 * 60;
export const MAX_DRIVE_DAY_MIN = 8 * 60;

export const SS_KEY = 'bt.key';
export const SS_TUTORIAL = 'bt.tutorialSeen';
export const SS_MUTED = 'bt.muted';
