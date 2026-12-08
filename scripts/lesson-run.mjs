// Plays a whole lesson in a browser, the way a learner would, and fails if anything goes wrong on the way: an error
// on the page, a request the server fails, a slide it can't get past, or no end screen.
//
//   BASE_URL=https://… LESSON=blue-catfish node scripts/lesson-run.mjs
//
// Options (environment): LESSON (default blue-catfish; "all": every lesson on the Presentations page, one after another), MODE static|adaptive (default static: no AI questions, so a
// run costs nothing but the recorded voices), PHONE=1 (a phone held sideways), SHOTS=<folder> (a picture of each slide).
// Run by .github/workflows/preview-check.yml on every preview, after scripts/preview-check.mjs.
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = (process.env.BASE_URL || '').replace(/\/+$/, '');
const LESSON = process.env.LESSON || 'blue-catfish';
const MODE = process.env.MODE === 'adaptive' ? 'adaptive' : 'static';
const SHOTS = process.env.SHOTS || '';
const LIMIT_MIN = Number(process.env.LIMIT_MIN || 15);   // one lesson
const STUCK_MIN = 3;                                     // one slide
if (!/^https?:\/\/[^\s]+$/.test(BASE)) { console.error('Set BASE_URL to the site to check'); process.exit(2); }
if (LESSON !== 'all' && !/^[a-z0-9][a-z0-9-]{0,60}$/.test(LESSON)) { console.error('LESSON is not a lesson id'); process.exit(2); }
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const failed = [];
async function run(LESSON) {
const t0 = Date.now();
const log = (...a) => console.log(`[${LESSON}] ${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
const problems = [];
const fail = (why) => { problems.push(why); log('PROBLEM:', why); };
let ctx;
try {
  ctx = await browser.newContext(process.env.PHONE ? devices['iPhone 14 landscape'] : { viewport: { width: 1366, height: 768 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => fail(`error on the page: ${e.message.slice(0, 200)}`));
  p.on('response', (r) => {
    const u = new URL(r.url());
    if (u.origin === new URL(BASE).origin && u.pathname.startsWith('/api/') && r.status() >= 500) fail(`the server failed ${r.status()} ${u.pathname}`);
  });
  // (a test run isn't a learner: nothing is written to the learner data)
  await p.route('**/api/signals/**', (rt) => rt.fulfill({ json: {} }));

  await p.goto(`${BASE}/presentation?lesson=${LESSON}${MODE === 'static' ? '&mode=static' : ''}`, { timeout: 120_000 });
  // (buttons by their marks, not their words: a lesson in another language has its own)
  await p.waitForSelector('[data-got-it]', { timeout: 120_000 }).catch(() => fail('the lesson page never showed its first screen'));
  await p.click('[data-got-it]').catch(() => {});
  await p.waitForTimeout(1500);
  const start = await p.waitForSelector('[data-start]', { timeout: 60_000 }).catch(() => null);
  if (start) { await start.click().catch(() => {}); await p.waitForTimeout(1500); }

  let last = '', since = Date.now(), slides = 0, handsOn = 0;
  const until = t0 + LIMIT_MIN * 60_000;
  let ended = false;
  while (Date.now() < until && !problems.length) {
    if (await p.$('[data-end-screen]')) { ended = true; break; }
    const s = await p.evaluate(() => { const c = document.querySelector('[data-slide-at]'); return c ? `slide ${c.getAttribute('data-slide-at')} of ${c.getAttribute('data-slide-count')}` : ''; });
    if (s && s !== last) {
      log(s); last = s; since = Date.now(); slides++;
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${LESSON}-${s.replace(/\D+/g, '_')}.png` }).catch(() => {});
    }
    // a hands-on box: a wrong answer first (typed answers), then on (Show me, or Skip)
    const typed = await p.$('[data-type-answer]:not([data-practice]) input:not([disabled])');
    if (typed) {
      handsOn++;
      await typed.fill('12345'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
      await typed.fill('99999').catch(() => {}); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
      const show = await p.$('[data-type-answer] button:has-text("Show me")');
      if (show) { await show.click(); await p.waitForTimeout(2600); continue; }
    }
    const skip = await p.$('[data-skip]');
    if (skip && await skip.isVisible().catch(() => false)) { handsOn++; await skip.click().catch(() => {}); await p.waitForTimeout(800); continue; }
    // (an offer or a question on the slide: on with the lesson. By their marks, any language; the guide by its words)
    for (const sel of ['[data-run-on]', 'button:has-text("Back to the lesson")']) {
      for (const b of await p.$$(sel)) {
        if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await p.waitForTimeout(1000); break; }
      }
    }
    const next = await p.$('button[data-ctl="next"]:not([disabled])');
    if (next) await next.click().catch(() => {});
    if (Date.now() - since > STUCK_MIN * 60_000) {
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${LESSON}-stuck.png` }).catch(() => {});
      fail(`stuck on ${last || 'the first screen'} for ${STUCK_MIN} minutes`);
    }
    await p.waitForTimeout(1200);
  }
  if (!ended && !problems.length) fail(`no end screen after ${LIMIT_MIN} minutes (last: ${last || 'nothing'})`);
  if (!slides && !problems.length) fail('no slide was ever shown');
  if (ended) {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${LESSON}-end.png` }).catch(() => {});
    log(`END SCREEN after ${slides} slides and ${handsOn} hands-on boxes`);
  }
} finally {
  await ctx?.close().catch(() => {});
}
if (problems.length) { failed.push(LESSON); console.error(`FAILED: ${LESSON}\n- ${problems.join('\n- ')}`); }
else console.log(`PASSED: ${LESSON} played to the end in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
}
// The lessons to play: the one asked for, or every lesson on the Presentations page
// (a preview Vercel keeps behind its own login answers with its sign-in page, not the site: nothing to play, not a
// failure of the site. scripts/preview-check.mjs skips it the same way)
const probe = await fetch(`${BASE}/api/deck/info?lesson=blue-catfish`).catch(() => null);
if (probe?.ok && !/json/i.test(probe.headers.get('content-type') ?? '')) {
  console.log('SKIPPED: this preview is behind a Vercel login (deployment protection), so it can’t be played from outside.');
  await browser.close();
  process.exit(0);
}
const lessons = LESSON === 'all'
  ? await fetch(`${BASE}/api/lessons`).then((r) => r.json()).then((d) => (d.lessons ?? []).map((l) => l.id)).catch(() => [])
  : [LESSON];
if (!lessons.length) { console.error('No lessons to play (the Presentations page lists none)'); await browser.close(); process.exit(1); }
for (const id of lessons) await run(id);
await browser.close();
if (failed.length) { console.error(`${failed.length} of ${lessons.length} failed: ${failed.join(', ')}`); process.exit(1); }
console.log(`ALL ${lessons.length} PASSED`);
