// Headless playtest: loads the game, starts a versus match via keyboard,
// plays scripted inputs for both players, and asserts the match progresses
// (a hit lands, Forge builds, a round can end). Fails loudly on page errors.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const server = spawn('node', ['serve.ts'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (label, cond) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}`);
  if (!cond) failures++;
};
try {
  await sleep(1500);
  const browser = await chromium.launch({
    executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:8080/', { waitUntil: 'load' });
  await sleep(800);
  check('menu visible (mode menu)', await page.evaluate(() => window.__emberclash?.mode === 'menu'));
  // Start 2-player versus: Enter selects first menu item.
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__emberclash?.match?.phase === 'fight', null, { timeout: 15000 });
  check('versus mode started', await page.evaluate(() => window.__emberclash?.mode === 'versus'));
  // Walk P1 right toward P2 until in light range, then attack.
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => {
    const f = window.__emberclash.match.fighters;
    return Math.abs(f[1].x - f[0].x) < 130;
  }, null, { timeout: 15000 });
  await page.keyboard.up('KeyD');
  const before = await page.evaluate(() => ({ hp2: window.__emberclash.match.fighters[1].hp, x1: window.__emberclash.match.fighters[0].x }));
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('KeyF');
    await sleep(120);
    await page.keyboard.down('KeyD');
    await sleep(60);
    await page.keyboard.up('KeyD');
  }
  const after = await page.evaluate(() => ({
    hp2: window.__emberclash.match.fighters[1].hp,
    forge1: window.__emberclash.match.fighters[0].forge,
    phase: window.__emberclash.match.phase,
  }));
  console.log('before', before, 'after', after);
  check('P2 took damage from P1 attacks', after.hp2 < before.hp2);
  check('P1 Forge built up', after.forge1 > 0);
  check('match in fight phase', after.phase === 'fight');
  // P2 attacks back with comma (light).
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Comma');
    await sleep(120);
  }
  const hp1 = await page.evaluate(() => window.__emberclash.match.fighters[0].hp);
  check('P1 took damage from P2 attacks', hp1 < 100);
  // Force a KO via direct state check through play: set P2 hp low, step P1
  // into heavy range, then hit.
  await page.evaluate(() => {
    const f = window.__emberclash.match.fighters;
    f[1].hp = 3;
    f[0].x = f[1].x - 60;
    f[0].facing = 1;
    f[1].facing = -1;
  });
  await page.keyboard.press('KeyG'); // heavy
  await sleep(1500);
  const end = await page.evaluate(() => ({
    phase: window.__emberclash.match.phase,
    roundsWon: window.__emberclash.match.fighters[0].roundsWon,
  }));
  console.log('end state', end);
  check('round ends after KO', ['ko', 'roundEnd', 'matchEnd'].includes(end.phase));
  check('no page errors', errors.length === 0);
  if (errors.length) console.log('errors:', errors);
  await browser.close();
} finally {
  server.kill();
}
console.log(failures === 0 ? 'PLAYTEST ALL PASS' : `PLAYTEST ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
