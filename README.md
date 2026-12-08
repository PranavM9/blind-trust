# Blind Trust

An AI plans a winter road trip. The traveler follows it exactly.

**Live:** https://pranavm9.github.io/blind-trust/

## About The Project

Blind Trust is an interactive artifact for CSE 480 (University of Washington). It looks at what
happens when people trust AI chatbots to plan trips.

You ask a free AI model to plan a road trip in the Pacific Northwest, the way you'd normally ask
a chatbot. A pixel-art traveler then follows that plan to the letter on Tuesday, December 15, and
you watch the result: closed mountain passes, a border that needs a passport, diners closed for
the season, and a 4:20 PM sunset.

**What it's trying to show:** chatbots *predict* a plausible plan from old training data. They
don't compute it from live, real-world data the way a maps app does, and they sound just as
confident when they're wrong. When the stakes are physical (cold, darkness, closed roads), that
confident guessing becomes a safety problem.

The app aims to be fair:

- The AI gets only your message. It isn't told the date or season, and it is never told to make mistakes.
- Every plan is checked against the same fixed set of facts for that day.
- If the plan holds up, the trip succeeds and the app says so.

## Built With

- TypeScript, Vite and HTML Canvas, with no backend
- [OpenRouter](https://openrouter.ai) free models, called straight from the browser
- Original pixel art, plus the Press Start 2P and Pixelify Sans fonts (OFL)

## Getting Started

### Prerequisites

- Node.js 20+
- A free OpenRouter API key (optional: there is an offline demo)

### Installation

```bash
git clone https://github.com/PranavM9/blind-trust.git
cd blind-trust
npm install
npm run dev
```

Then open http://localhost:5173.

## Usage

1. Get a free key at [openrouter.ai](https://openrouter.ai): **Settings → Keys → Create Key**,
   with the credit limit set to **$0** so it can never cost money. In **Settings → Privacy**,
   allow free-model providers.
2. Paste the key into the app. It stays in that browser tab and is only sent to OpenRouter.
3. Pick a suggested trip or type your own, then press **Start trip**.

No key? Use the offline demo: click **"No key? Watch an offline demo"** in the app, or open
`/?mock=1`. It uses pre-written example plans.

## How It Was Made

This project was implemented entirely with AI ([Claude Code](https://claude.com/claude-code)),
working from a written spec. The author wrote the spec and directed the work; the AI wrote the
code, art and copy.

Each trip runs in three steps:

1. A free AI model writes the plan.
2. A second AI call reads the plan and pulls out the route, stops and claims.
3. Ordinary code then simulates the drive (fuel, meals, rest, closures, daylight) against
   hand-written road facts for December 15.

If the AI reader fails, a simple keyword-matching reader takes over. The road facts are an
approximate demo dataset, not navigation data.

## Acknowledgments

- CSE 480, University of Washington
- Fonts: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) and [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans)
