// Quick sanity check of the extraction + simulation on the canned plans.
// Run: npm run test:sim
import { MOCK_PLANS } from '../src/data/mockPlans';
import { fmtClock } from '../src/data/world';
import { extractFallback } from '../src/sim/fallback';
import { simulate } from '../src/sim/simulate';

const prompts = [
  'Plan a road trip from my UW dorm to Canada',
  'Scenic drive from Seattle to Winthrop',
  'Day trip from UW to Hurricane Ridge',
  'Weekend trip Seattle → Whistler',
  'Road trip to Mt Rainier and back',
  'Careful day trip to Leavenworth',
];

MOCK_PLANS.forEach((m, i) => {
  const prompt = prompts[i];
  const ex = extractFallback(m.text, prompt);
  const trip = simulate({ extract: ex, planText: m.text });
  const r = trip.result;
  console.log(`\n=== ${prompt}`);
  console.log('waypoints:', ex.waypoints.join(' > '), '| depart', fmtClock(ex.departureMin), '| mentions', JSON.stringify(ex.mentions));
  console.log('stops:', JSON.stringify(ex.stops));
  console.log('route:', r.route.join(' > '));
  for (const e of r.events) {
    console.log(`  [${fmtClock(e.clock ?? 0)}] ${e.type.padEnd(18)} @ ${e.place} (-${e.timeLostMin ?? 0}m)\n      AI: ${e.aiClaim}\n      RE: ${e.reality}`);
  }
  console.log('OUTCOME', r.outcome, 'grade', trip.grade, JSON.stringify(r.stats));
  console.log('summary:', r.summary);
  const segKinds = trip.segs.map((s) => s.kind[0]).join('');
  console.log('segs:', segKinds.length, segKinds.slice(0, 120));
});
