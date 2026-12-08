import '@fontsource/press-start-2p/400.css';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import './styles.css';

import { ApiError, modelLabel } from './api/openrouter';
import { DEFAULT_DEPARTURE_MIN, SS_TUTORIAL } from './config';
import { mockPlanFor } from './data/mockPlans';
import { NODE_BY_ID, fmtClock } from './data/world';
import { runJudge } from './llm/judge';
import { streamPlan } from './llm/planner';
import { TripPlayer } from './render/anim';
import { MapRenderer } from './render/renderer';
import { HOME, ROBOT, spriteURL } from './render/sprites';
import { extractFallback } from './sim/fallback';
import { normalizeWaypoints, simulate } from './sim/simulate';
import type { PlanExtract, Trip } from './types';
import { Chat } from './ui/chat';
import { showEndScreen } from './ui/endscreen';
import { hideEventCard, showEventCard } from './ui/eventcard';
import { Hud } from './ui/hud';
import { forgetKey, getKey, showKeyGate } from './ui/keygate';
import { escapeHtml, showError, toast } from './ui/overlay';
import * as sfx from './ui/sfx';
import { runTutorial } from './ui/tutorial';

type State = 'KEY' | 'TUTORIAL' | 'IDLE' | 'PLANNING' | 'JUDGING' | 'READY' | 'DRIVING' | 'END';

const SS_DEMO = 'bt.demo';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// --- Setup ------------------------------------------------------------------
const mapWrap = $('mapWrap');
const renderer = new MapRenderer($('map') as HTMLCanvasElement);
const hud = new Hud();
const chat = new Chat();
const speedBtns = [...document.querySelectorAll<HTMLButtonElement>('#speed button')];

($('brandIcon') as HTMLImageElement).src = spriteURL(HOME, 3);
document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = spriteURL(HOME, 4);
($('robotIcon') as HTMLImageElement).src = spriteURL(ROBOT, 3);

new ResizeObserver(() => renderer.resize(mapWrap.clientWidth, mapWrap.clientHeight)).observe(mapWrap);
renderer.resize(mapWrap.clientWidth, mapWrap.clientHeight);
const frame = (t: number) => { renderer.draw(t); requestAnimationFrame(frame); };
requestAnimationFrame(frame);

let state: State = 'KEY';
let mode: 'live' | 'demo' = new URLSearchParams(location.search).has('mock') || sessionStorage.getItem(SS_DEMO) === '1' ? 'demo' : 'live';
let player: TripPlayer | null = null;
let current: { trip: Trip; model: string; source: PlanExtract['source'] } | null = null;

function setState(s: State) {
  state = s;
  const driving = s === 'DRIVING';
  speedBtns.forEach((b) => (b.disabled = !driving));
  if (!driving) setSpeedUI(1);
}

function setSpeedUI(v: number) {
  speedBtns.forEach((b) => b.classList.toggle('on', b.dataset.speed === String(v)));
}

function updateSubtitle() {
  $('chatSub').textContent = mode === 'demo' ? 'Offline demo · canned AI answers' : 'Free AI model via OpenRouter';
  $('btnForget').textContent = mode === 'demo' ? 'Use a real key' : 'Forget key';
}

// --- Key gate + tutorial ---------------------------------------------------
async function gate() {
  setState('KEY');
  const k = await showKeyGate();
  if (k === 'demo') {
    mode = 'demo';
    sessionStorage.setItem(SS_DEMO, '1');
  } else {
    mode = 'live';
    sessionStorage.removeItem(SS_DEMO);
  }
  updateSubtitle();
}

async function tutorial() {
  const prev = state;
  setState('TUTORIAL');
  renderer.highlightHome = true;
  await runTutorial([
    { target: () => mapWrap.getBoundingClientRect(), text: 'This is the Pacific Northwest in mid-December.', pad: -6 },
    { target: () => renderer.carRect(), text: 'Meet your traveler. They will follow the AI\'s plan exactly. No questions asked.', pad: 4 },
    { target: () => $('hud').getBoundingClientRect(), text: 'Fuel, Food and Energy. Plans that ignore these have consequences.' },
    { target: () => $('chat').getBoundingClientRect(), text: 'This is a typical AI trip planner.', pad: -3 },
    { target: () => $('chatFoot').getBoundingClientRect(), text: 'Ask it to plan a trip, like you normally would.', pad: -3 },
    { target: () => $('speed').getBoundingClientRect(), text: 'Speed up or skip the drive.' },
  ]);
  renderer.highlightHome = false;
  sessionStorage.setItem(SS_TUTORIAL, '1');
  setState(prev === 'TUTORIAL' || prev === 'KEY' ? 'IDLE' : prev);
}

// --- Planning flow ------------------------------------------------------------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fakeStream(text: string, onToken: (t: string) => void) {
  await sleep(700);
  for (let i = 0; i < text.length; ) {
    const n = 2 + Math.floor(Math.random() * 5);
    onToken(text.slice(i, i + n));
    i += n;
    await sleep(14);
  }
}

async function handlePrompt(text: string, addUser = true) {
  if (state !== 'IDLE') return;
  setState('PLANNING');
  chat.setEnabled(false);
  if (addUser) chat.addUser(text);
  const msg = chat.addAI();

  let plan: string;
  let model: string;
  try {
    if (mode === 'demo') {
      plan = mockPlanFor(text);
      model = 'canned example';
      await fakeStream(plan, msg.append);
    } else {
      const key = getKey();
      if (!key) throw new ApiError('auth', 'No key');
      ({ text: plan, model } = await streamPlan(key, text, msg.append, () => msg.reset()));
    }
  } catch (e) {
    msg.fail();
    setState('IDLE');
    if (!(e instanceof ApiError)) throw e;
    chat.addSystem("Couldn't get a plan.", { err: true });
    showError(e, {
      retry: () => handlePrompt(text, false),
      toKeyGate: async () => { forgetKey(); await gate(); chat.setEnabled(true); },
      dismiss: () => chat.setEnabled(true),
    });
    return;
  }
  msg.finish(mode === 'demo' ? 'Canned example answer (offline demo)' : `Answered by ${modelLabel(model)}`);
  await judge(plan, text, model);
}

async function judge(plan: string, userPrompt: string, model: string) {
  setState('JUDGING');
  const sys = chat.addSystem('Checking the road ahead…', { busy: true });
  let extract: PlanExtract;
  let note = '';
  if (mode === 'demo') {
    await sleep(1100);
    extract = extractFallback(plan, userPrompt);
  } else {
    try {
      ({ extract } = await runJudge(getKey()!, model, plan, userPrompt));
      // A judge that maps nothing is less useful than the keyword checker.
      if (normalizeWaypoints(extract.waypoints).length < 2) {
        const fb = extractFallback(plan, userPrompt);
        if (normalizeWaypoints(fb.waypoints).length >= 2) extract = { ...fb, claims: extract.claims, hallucinations: extract.hallucinations };
      }
    } catch (e) {
      extract = extractFallback(plan, userPrompt);
      note = e instanceof ApiError && e.kind === 'rate'
        ? ' (AI auditor rate-limited, so the offline checker read the plan instead)'
        : ' (the AI auditor gave an unreadable answer, so the offline checker read the plan instead)';
    }
  }

  const wps = normalizeWaypoints(extract.waypoints);
  if (wps.length < 2) {
    sys.innerHTML = '<span>This plan goes somewhere outside our map (western Washington and southern BC). Try a trip in this region.</span>';
    sys.classList.add('err');
    setState('IDLE');
    chat.setEnabled(true);
    chat.focusInput();
    return;
  }

  const trip = simulate({ extract, planText: plan });
  current = { trip, model: mode === 'demo' ? 'a canned example answer' : modelLabel(model), source: extract.source };
  sys.innerHTML = `<span>Plan read. The traveler is ready${escapeHtml(note)}.</span>`;

  renderer.planned = trip.plannedPts;
  const names = wps.map((w) => NODE_BY_ID[w].name);
  const routeLine = names.length > 6 ? [...names.slice(0, 3), '…', ...names.slice(-2)] : names;
  const stopBits = Object.entries(extract.stops).map(([n, kinds]) => `${kinds.map((k) => (k === 'lodging' ? 'overnight' : k)).join(' + ')} in ${NODE_BY_ID[n].name}`);
  chat.addStartCard(
    [
      `Route: ${routeLine.join(' → ')}`,
      `Leaves at ${fmtClock(extract.departureMin)}${extract.departureMin === DEFAULT_DEPARTURE_MIN ? ' (no time given)' : ''}, Tue Dec 15`,
      `Planned stops: ${stopBits.length ? stopBits.slice(0, 4).join(', ') + (stopBits.length > 4 ? ', …' : '') : 'none'}`,
    ],
    startDrive,
  );
  hud.set(extract.departureMin, { fuel: 1, food: 1, energy: 1 });
  setState('READY');
}

function startDrive() {
  if (!current || state !== 'READY') return;
  setState('DRIVING');
  sfx.play('start');
  chat.setNote('The traveler is following the plan. Watch the map.');
  player = new TripPlayer(renderer, current.trip, {
    onTick: (clock, m) => hud.set(clock, m),
    onEvent: (ev, speed) => {
      // Dock the card on the side away from the car so the action stays visible.
      const [, cy] = renderer.toScreen(renderer.car.x, renderer.car.y);
      return showEventCard(ev, speed, cy > mapWrap.clientHeight * 0.55);
    },
    onSfx: (s) => sfx.play(s),
    onEnd: () => {
      setState('END');
      showResults();
    },
  });
  player.setSpeed(1);
  player.start();
}

function showResults() {
  if (!current) return;
  chat.setNote('Trip over.', { label: 'Play again', fn: playAgain });
  const res = $('chatFoot').querySelector('.foot-note')!;
  const link = document.createElement('button');
  link.className = 'btn-link';
  link.type = 'button';
  link.textContent = 'Show results';
  link.onclick = showResults;
  res.appendChild(link);
  showEndScreen(current.trip, {
    model: current.model,
    source: current.source,
    onAgain: playAgain,
    onForget: forget,
  });
}

function resetWorld() {
  player?.stop();
  player = null;
  current = null;
  hideEventCard();
  renderer.planned = [];
  renderer.trail = [];
  renderer.reveals = [];
  renderer.lots = [];
  renderer.bubble = null;
  renderer.stopLabel = null;
  renderer.darkness = 0;
  const home = NODE_BY_ID.uw;
  renderer.car = { x: home.x, y: home.y, flip: false, moving: false };
  hud.set(DEFAULT_DEPARTURE_MIN, { fuel: 1, food: 1, energy: 1 });
  chat.reset();
}

function playAgain() {
  resetWorld();
  setState('IDLE');
  chat.focusInput();
}

async function forget() {
  forgetKey();
  sessionStorage.removeItem(SS_DEMO);
  resetWorld();
  await gate();
  setState('IDLE');
}

// --- Controls -----------------------------------------------------------------
chat.onSubmit((t) => void handlePrompt(t));

speedBtns.forEach((b) =>
  b.addEventListener('click', () => {
    if (!player || state !== 'DRIVING') return;
    const v = b.dataset.speed!;
    if (v === 'skip') {
      hideEventCard();
      player.skip();
      return;
    }
    player.setSpeed(+v);
    setSpeedUI(+v);
  }),
);

$('btnHelp').addEventListener('click', () => {
  if (state === 'DRIVING' || state === 'PLANNING' || state === 'JUDGING') { toast('Finish or skip this trip first, then replay the tutorial.'); return; }
  if (state === 'TUTORIAL' || state === 'KEY') return;
  void tutorial();
});
$('btnForget').addEventListener('click', () => void forget());

const soundBtn = $('btnSound');
const paintSound = () => {
  soundBtn.textContent = `Sound: ${sfx.isMuted() ? 'off' : 'on'}`;
  soundBtn.setAttribute('aria-pressed', String(!sfx.isMuted()));
};
soundBtn.addEventListener('click', () => { sfx.setMuted(!sfx.isMuted()); paintSound(); if (!sfx.isMuted()) sfx.play('good'); });
paintSound();

// --- Boot ---------------------------------------------------------------------
async function boot() {
  updateSubtitle();
  chat.setEnabled(false);
  await document.fonts.ready;
  if (mode === 'live' && !getKey()) await gate();
  if (!sessionStorage.getItem(SS_TUTORIAL)) await tutorial();
  setState('IDLE');
  chat.setEnabled(true);
}
void boot();
