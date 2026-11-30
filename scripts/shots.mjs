// Screenshot pipeline for EMBERCLASH: serves game/ and captures the 4 staged
// shots at 1280x720. Usage: node scripts/shots.mjs (run from the entry root).
// playwright-core lives in ~/workspace/tools/playwright-shot (chromium cached).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

// Rev7 dossier (Opus round 2): the cover is now the SABLE/JUNO burst
// frame with its combo text — both fighters read clearly as people,
// while BRAM's cover anatomy did not. The old BRAM/VESK finisher impact
// is demoted to slot 2; BRAM still headlines the KO shot.
const SHOTS = [
  ['burst', '1-cover.jpg', '&pair=SABLE,JUNO'],
  ['cover', '2-burst.jpg', ''],
  ['block', '3-block.jpg', '&pair=SABLE,JUNO'],
  ['ko', '4-ko.jpg', '&pair=SABLE,BRAM'],
];

const server = spawn('node', ['serve.ts'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await sleep(1500);
  mkdirSync('screenshots', { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  for (const [name, file, extra] of SHOTS) {
    await page.goto(`http://localhost:8080/?shot=${name}&seed=1${extra}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    await sleep(400);
    await page.screenshot({ path: `screenshots/${file}`, type: 'jpeg', quality: 82 });
    console.log('captured', file);
  }
  console.log('page errors:', errors.length ? errors : 'none');
  await browser.close();
} finally {
  server.kill();
}
console.log('done');
