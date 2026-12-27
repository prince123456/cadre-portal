// સાચા બ્રાઉઝરમાં ઝડપી ચકાસણી: સેટઅપ, દરેક પાનું બંને ભાષામાં, અને નેટવર્ક અટકે ત્યારે પોર્ટલ ન અટકે.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const dir = mkdtempSync(join(tmpdir(), 'cadre-')), PORT = process.env.PORT ?? '3190', BASE = `http://127.0.0.1:${PORT}`, PW = `Smoke-${Math.random().toString(36).slice(2)}-9x`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/node.js'], { env: { ...process.env, PORT, DB_FILE: join(dir, 'a.db'), SETUP_TOKEN: 'smoke' }, stdio: ['ignore', 'ignore', 'inherit'] });
let browser;
try {
  for (let i = 0; ; i++) { try { await fetch(`${BASE}/api/status`); break; } catch (e) { if (i > 50) throw e; await new Promise((f) => setTimeout(f, 100)); } }
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const ctx = await browser.newContext(), page = await ctx.newPage(), errors = [], boots = []; page.setDefaultTimeout(10000);
  await page.addInitScript(() => { window.__limits = { read: [700, 700], write: [6000] }; });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on('request', (r) => r.url().endsWith('/api/boot') && boots.push(1));
  await page.goto(BASE); for (const [k, v] of Object.entries({ token: 'smoke', name: 'Smoke', username: 'boss', password: PW })) await page.fill(`[name=${k}]`, v);
  await page.check('[name=demo]'); await page.click('[type=submit]'); await page.click('dialog [data-x]'); await page.waitForSelector('[name=token]', { state: 'detached' });
  await page.fill('[name=username]', 'boss'); await page.fill('[name=password]', PW); await page.click('[type=submit]'); await page.waitForSelector('.kpis');
  boots.length = 0; await page.reload(); await page.waitForSelector('.kpis'); assert.equal(boots.length, 1, 'boot વિનંતી એક જ હોવી જોઈએ');
  const open = async (h) => { await page.evaluate((x) => { document.querySelector('#main').dataset.old = 1; location.hash = `#/${x}`; }, h); await page.waitForSelector('#main:not([data-old]) h1'); };
  for (const lang of ['gu', 'en']) {
    for (const h of ['districts', 'officers', 'officer/1', 'positions', 'position/1', 'vacancies', 'orders', 'order/1', 'order-edit/new', 'history', 'templates', 'users', 'audit', 'manage/posts', 'manage/officers', 'manage/type', '']) { await open(h); assert.equal(await page.locator('#main .err:not(:empty)').count(), 0, h); }
    await page.click('.side [data-lang]'); await page.waitForSelector('.kpis');
  }
  // જવાબ જ ન આવે: તરત સંકેત, પછી ભૂલ અને ફરી પ્રયત્નનું બટન
  await page.route('**/api/orders*', () => {}); await page.evaluate(() => { location.hash = '#/orders'; });
  await page.waitForSelector('#main[aria-busy]'); await page.waitForSelector('#bar.on', { state: 'attached' }); await page.waitForSelector('[data-retry]');
  await page.unroute('**/api/orders*'); await page.click('[data-retry]'); await page.waitForSelector('#main table'); await page.waitForSelector('#bar:not(.on)', { state: 'attached' });
  // એક વાર નિષ્ફળ જાય તો આપમેળે ફરી
  let n = 0; await page.route('**/api/dashboard', (r) => (n++ ? r.continue() : r.fulfill({ status: 503, body: 'x' }))); await open(''); await page.waitForSelector('.kpis'); assert.equal(n, 2);
  // લખવાની વિનંતી કદી આપમેળે ફરી ન થાય
  let w = 0; await page.route('**/api/logout', () => { w++; }); await page.click('[data-out]'); await page.waitForSelector('#toast.bad, [name=username]'); await page.waitForTimeout(1200); assert.equal(w, 1);
  assert.deepEqual(errors, []); console.log('બ્રાઉઝર ચકાસણી પાસ');
} finally { await browser?.close(); srv.kill(); await new Promise((f) => srv.once('exit', f)); rmSync(dir, { recursive: true, force: true }); }
