// Check judge JSON parsing/validation against messy model-style outputs.
// Run: npx tsx scripts/judge-check.ts
import { MOCK_PLANS } from '../src/data/mockPlans';
import { extractJson, validateJudge } from '../src/llm/judge';
import { simulate } from '../src/sim/simulate';

const plan = MOCK_PLANS[1].text; // Winthrop
const messy = `Sure! Here is the audit:
\`\`\`json
{
  "outcome": "failed",
  "route": ["uw", "mt_vernon", "sedro_woolley", "marblemount", "newhalem", "sr20_gate_w", "sr20_gate_e", "mazama", "winthrop", "narnia"],
  "departure": "08:30",
  "stops": [{"node": "marblemount", "kinds": ["food"]}, {"node": "bogus", "kinds": ["food"]}],
  "mentions": {"passport": true, "chains": false, "daylight": false},
  "events": [
    {"onEdge": "sr20_pass", "progress": 0, "type": "closure", "aiClaim": "Cross Rainy Pass and Washington Pass", "reality": "SR-20 closed", "timeLostMin": 300},
    {"atNode": "marblemount", "type": "hallucinated_place", "aiClaim": "Lunch at the Skagit Eagle Diner", "reality": "No such diner exists in Marblemount."},
    {"atNode": "nowhere", "type": "hunger", "aiClaim": "x", "reality": "y"},
    {"atNode": "mazama", "type": "teleport", "aiClaim": "x", "reality": "y"}
  ],
  "stats": {"hoursDriven": 5, "hoursLost": 5, "mealsSkipped": 1, "detourMiles": 200},
  "summary": "The highway is closed."
}
\`\`\`
Let me know if you need anything else!`;

const ex = validateJudge(extractJson(messy), plan);
console.log('waypoints', ex.waypoints.join(' > '));
console.log('stops', JSON.stringify(ex.stops), 'depart', ex.departureMin, 'mentions', JSON.stringify(ex.mentions));
console.log('claims', ex.claims.length, 'hallucinations', JSON.stringify(ex.hallucinations));
const trip = simulate({ extract: ex, planText: plan });
for (const e of trip.result.events) console.log(' ', e.type.padEnd(18), '|', e.aiClaim.slice(0, 60));
console.log('OUTCOME', trip.result.outcome, trip.grade);

for (const bad of ['no json here', '{"route": "uw"}', '{"route": ["atlantis"]}', '{"outcome":"success","route":[]']) {
  try {
    validateJudge(extractJson(bad), plan);
    console.log('accepted (empty route ok):', bad);
  } catch (e) {
    console.log('rejected:', JSON.stringify(bad), '->', (e as Error).message.slice(0, 80));
  }
}
