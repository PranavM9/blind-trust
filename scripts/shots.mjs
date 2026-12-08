// Dev helper: drive the app in offline-demo mode and take screenshots.
// Usage: node scripts/shots.mjs <url> <outdir> [chipIndex] [width] [height]
import puppeteer from 'puppeteer-core';

const [url, out, chip = '0', w = '1280', h = '800'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  defaultViewport: { width: +w, height: +h, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(url, { waitUntil: 'networkidle0' });
await wait(800);
await shot('01-start');
if (await page.$('.tut-layer')) {
  await page.click('#tutNext'); await wait(500); await page.click('#tutNext'); await wait(900);
  await shot('02-tutorial-car');
  await page.click('#tutNext'); await wait(500); await page.click('#tutNext'); await wait(900);
  await shot('03-tutorial-chat');
  await page.click('#tutSkip');
}
await wait(300);
const chips = await page.$$('.chip');
await chips[+chip].click();
await wait(2500);
await shot('04-streaming');
await page.waitForSelector('.start-card button', { timeout: 20000 });
await wait(400);
await shot('05-ready');
await page.click('.start-card button');
await wait(3000);
await shot('06-driving');
await page.waitForSelector('#eventCard:not([hidden])', { timeout: 60000 });
await wait(500);
await shot('07-event');
await page.click('#speed button[data-speed="4"]');
for (let i = 0; i < 6; i++) {
  await page.waitForSelector('#eventCard:not([hidden])', { timeout: 60000 }).catch(() => {});
  await wait(400);
  if (i === 2) await shot('08-event2');
  await page.click('.ec-next').catch(() => {});
  if (await page.$('.end')) break;
}
await page.click('#speed button[data-speed="skip"]').catch(() => {});
await page.waitForSelector('.end', { timeout: 60000 });
await wait(600);
await shot('09-end');
await page.evaluate(() => document.querySelector('.end')?.scrollTo(0, 9999));
await page.evaluate(() => document.querySelector('.backdrop')?.scrollTo(0, 9999));
await wait(200);
await shot('10-end-bottom');
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
