// Dev helper: exercise the LIVE code path with OpenRouter responses faked via
// request interception (no real key needed).
// Usage: node scripts/live-sim.mjs <url> <outdir> <scenario: ok|fallback|garbage|rate>
import puppeteer from 'puppeteer-core';

const [url, out, scenario = 'ok'] = process.argv.slice(2);
const PLAN = `# Day Trip to Hurricane Ridge\n\n- **8:00 AM** – Take the **Seattle–Bainbridge ferry**.\n- **10:30 AM** – Lunch at the **Blue Heron Cafe** in **Port Angeles**.\n- **11:30 AM** – Drive up **Hurricane Ridge Road** for amazing views!\n- **4:00 PM** – Return to Seattle.`;
const JUDGE = {
  outcome: 'failed', route: ['uw', 'seattle', 'bainbridge', 'hood_canal_br', 'sequim', 'port_angeles', 'hurricane_ridge', 'uw'],
  departure: '08:00', stops: [{ node: 'port_angeles', kinds: ['food'] }], mentions: { passport: false, chains: false, daylight: false },
  events: [
    { onEdge: 'hr_pa_hr', type: 'closure', aiClaim: 'Drive up Hurricane Ridge Road for amazing views!', reality: 'Closed weekdays.' },
    { atNode: 'port_angeles', type: 'hallucinated_place', aiClaim: 'Lunch at the Blue Heron Cafe', reality: 'There is no Blue Heron Cafe in Port Angeles.' },
  ],
  stats: { hoursDriven: 4, hoursLost: 1, mealsSkipped: 0, detourMiles: 0 }, summary: 'Road closed.',
};

const sse = (text) => text.match(/.{1,12}/gs).map((c) => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`).join('') + ': OPENROUTER PROCESSING\n\ndata: [DONE]\n\n';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const calls = [];
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = req.url();
  if (!u.startsWith('https://openrouter.ai')) return req.continue();
  if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: cors });
  if (u.endsWith('/key')) return req.respond({ status: 200, headers: cors, contentType: 'application/json', body: '{"data":{}}' });
  const body = JSON.parse(req.postData() || '{}');
  calls.push(`${body.stream ? 'plan' : 'judge'}:${body.model}`);
  if (scenario === 'rate') return req.respond({ status: 429, headers: cors, contentType: 'application/json', body: '{"error":{"message":"Rate limit exceeded: free-models-per-day","code":429}}' });
  if (scenario === 'fallback' && body.model.startsWith('google/gemma-4-31b')) {
    return req.respond({ status: 404, headers: cors, contentType: 'application/json', body: '{"error":{"message":"No endpoints found matching your data policy","code":404}}' });
  }
  if (body.stream) return req.respond({ status: 200, headers: { ...cors, 'Content-Type': 'text/event-stream' }, body: sse(PLAN) });
  const content = scenario === 'garbage' ? 'I think the trip looks great! Have fun.' : 'Here you go:\n```json\n' + JSON.stringify(JUDGE) + '\n```';
  return req.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content } }] }) });
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto(url, { waitUntil: 'networkidle0' });
await page.evaluate(() => { sessionStorage.setItem('bt.tutorialSeen', '1'); sessionStorage.removeItem('bt.demo'); });
await page.reload({ waitUntil: 'networkidle0' });
await wait(400);
await page.type('#keyInput', 'sk-or-v1-fake');
await page.click('#keySave');
await wait(600);
await page.type('#chatInput', 'Day trip from UW to Hurricane Ridge');
await page.keyboard.press('Enter');
await wait(4000);
await page.screenshot({ path: `${out}/live-${scenario}.png` });
if (scenario !== 'rate') {
  await page.waitForSelector('.start-card button', { timeout: 10000 });
  const sys = await page.$$eval('.msg-sys', (els) => els.map((e) => e.textContent.trim()));
  const meta = await page.$$eval('.msg-meta', (els) => els.map((e) => e.textContent.trim()));
  console.log('meta:', meta, '\nsys:', sys);
  await page.click('.start-card button');
  await page.click('#speed button[data-speed="skip"]');
  await page.waitForSelector('.end', { timeout: 20000 });
  await wait(500);
  const rows = await page.$$eval('.recap tbody tr', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 110)));
  console.log('end:', await page.$eval('#endTitle', (e) => e.textContent), '\n ', rows.join('\n  '));
  await page.screenshot({ path: `${out}/live-${scenario}-end.png` });
  // Play again resets everything but the key
  await page.click('#again');
  await wait(400);
  const st = await page.evaluate(() => ({
    chips: !document.getElementById('chips').hidden,
    key: !!sessionStorage.getItem('bt.key'),
    log: document.getElementById('chatLog').textContent.trim().slice(0, 40),
    gate: !!document.querySelector('#keyInput'),
  }));
  console.log('after play again:', JSON.stringify(st));
} else {
  console.log('dialog:', await page.$eval('#errTitle', (e) => e.textContent).catch(() => 'NONE'));
}
console.log('calls:', calls.join(', '));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
