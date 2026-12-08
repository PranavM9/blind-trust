# Blind Trust: an AI road trip, followed to the letter

A small interactive artifact for CSE 480 (Part 4). You ask a free AI model to plan a road trip
in the Pacific Northwest. A pixel-art traveler then follows the plan **exactly** in mid-December:
closed mountain passes, a border that needs a passport, diners closed for the season, 4:20 PM sunsets.

The point: chatbot trip planners *predict* plausible plans from old training data; they don't
compute over live, grounded road data the way a maps app does. They also sound equally confident
whether they are right or wrong.

## Design principle: honesty

- The **planner** gets exactly what a typical user gives it: the system prompt
  `You are a helpful travel assistant. Create a detailed road trip itinerary for the user.` plus your message.
  No date, no season, no needs, no map. It is never told to make mistakes.
- The plan is checked against a fixed **fact sheet** for Tuesday, Dec 15 (`src/data/world.ts`):
  road closures, chain/winter-tire rules, business hours, border rules, sunset.
- If the plan is actually fine, the trip succeeds and the app says so.

### How a plan is checked

1. **Judge (LLM).** The same free model reads the plan plus the fact sheet and returns JSON:
   the route, planned stops, departure time, what the plan mentions (passport, chains, daylight),
   and quotes of what the plan claimed. The JSON is parsed, validated (unknown node and edge IDs
   are dropped) and retried once with the error appended.
2. **Simulation (code).** `src/sim/simulate.ts` drives that route over the fact-sheet graph:
   fuel (300 mi tank), meals (every 5 h), rest (every 3 h), closures, gates, border and darkness.
   Small models are unreliable at arithmetic, so the code does the arithmetic. The LLM's job is
   reading the plan and quoting it.
3. **Fallback.** If the judge fails twice (or is rate-limited), a deterministic keyword extractor
   (`src/sim/fallback.ts`) reads the plan instead, and the app says it did.

Two common-sense choices keep it fair: the traveler refuels when the tank is low (plans rarely
mention gas), and when a road is closed they "open a maps app" and reroute to the goal.

## Run it locally

```bash
npm i
npm run dev          # http://localhost:5173
```

- `http://localhost:5173/?mock=1` is an **offline demo**: canned plans in the style of a free
  chatbot, checked by the fallback. It needs no key, so it is good for testing or as a backup during a demo.
  The key screen also has a "No key? Watch an offline demo" link.

### Getting a free OpenRouter key

1. Create an account at [openrouter.ai](https://openrouter.ai).
2. **Settings → Keys → Create Key**. Set the **credit limit to $0**, so the key can only use free
   models and can never cost money.
3. **Settings → Privacy**: enable the option that allows free-model providers. Otherwise free models
   often fail with `404 no endpoints matching your data policy`.
4. Paste the key into the app. It is stored in `sessionStorage` (this tab only) and sent only to openrouter.ai.

### Models

`src/config.ts` has an ordered list of free models (IDs ending in `:free`). The first one that
answers is used for both the planner and the judge, and the app falls through the list on 404/5xx/429.
When this was built (Dec 2026) OpenRouter had **no free Qwen models**, so the list starts with
`google/gemma-4-31b-it:free`. Edit the list if the free lineup changes:
`curl -s https://openrouter.ai/api/v1/models | grep ':free'`.

## Deploy (GitHub Pages)

1. Push this folder to a GitHub repo, on the `main` branch.
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which builds with
   `BASE=/<repo-name>/` and publishes to `https://<user>.github.io/<repo-name>/`.

Local production build: `npm run build && npm run preview` (the default base is `/blind-trust/`;
use `BASE=/ npm run build` for a root-hosted site).

## Project structure

```
src/
  main.ts            app state machine (KEY → TUTORIAL → IDLE → PLANNING → JUDGING → READY → DRIVING → END)
  config.ts          model list, endpoints, simulation constants
  api/openrouter.ts  fetch, SSE streaming, error mapping, model fallback, 60 s timeout
  llm/planner.ts     context-starved planner prompt
  llm/judge.ts       judge prompt with the fact sheet, JSON parse, validate, retry
  sim/simulate.ts    grounded trip simulation -> timeline + JudgeResult
  sim/fallback.ts    deterministic plan extraction
  sim/graph.ts       Dijkstra over the road graph
  data/world.ts      fact sheet: nodes, edges, winter status, hours
  data/mockPlans.ts  canned plans for ?mock=1
  render/            map generation, sprites, 3x5 pixel font, renderer, playback
  ui/                chat, key gate, tutorial, event card, HUD, end screen, overlays, sfx
scripts/             dev checks (see below)
```

All art is original: sprites are character grids in `src/render/sprites.ts`, the terrain is
generated from hand-placed coastline and ridge shapes, and map labels use a hand-made 3×5 font.
UI fonts are Press Start 2P and Pixelify Sans (both OFL, bundled via @fontsource, no CDN).

## Dev checks

```bash
npm run test:sim                    # run the simulation on all canned plans
npx tsx scripts/judge-check.ts      # judge JSON parsing/validation on messy output
node scripts/shots.mjs  "http://localhost:5173/?mock=1" <outdir> [chip] [w] [h]   # UX screenshots
node scripts/live-sim.mjs http://localhost:5173/ <outdir> ok|fallback|garbage|rate  # live path with faked API
```

The two `.mjs` scripts drive the locally installed Google Chrome through `puppeteer-core`.

## Limits

The fact sheet is a plausible demo dataset for one fixed day, not navigation data. Distances and
times are approximate, and the map is stylized (it is stretched east-west to fit the screen).
