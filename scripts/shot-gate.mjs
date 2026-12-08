// Dev helper: screenshot the key gate (with the how-to open) and a narrow layout.
import puppeteer from 'puppeteer-core';

const [url, out] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
await page.goto(url, { waitUntil: 'networkidle0' });
await wait(600);
await page.click('details.howto summary');
await page.type('#keyInput', 'sk-or-v1-not-a-real-key');
await page.click('#keySave');
await wait(2500);
await page.screenshot({ path: `${out}/gate.png` });
await page.click('#demoBtn');
await wait(500);
await page.click('#tutSkip').catch(() => {});
await page.setViewport({ width: 390, height: 844 });
await wait(800);
await page.screenshot({ path: `${out}/narrow.png`, fullPage: true });
await browser.close();
