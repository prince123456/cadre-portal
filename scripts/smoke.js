// સાચા બ્રાઉઝરમાં ઝડપી ચકાસણી: સેટઅપ, દરેક પાનું બંને ભાષામાં, અને નેટવર્ક અટકે ત્યારે પોર્ટલ ન અટકે.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { nodeDb } from '../src/db.js';
import { loadDemo } from './demo-data.js';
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
  await page.click('[type=submit]'); await page.waitForSelector('[name=token]', { state: 'detached' });
  await page.fill('[name=username]', 'boss'); await page.fill('[name=password]', PW); await page.click('[type=submit]'); await page.waitForSelector('.start');
  { const raw = new DatabaseSync(join(dir, 'a.db')), db = nodeDb(raw), { id } = db.get('SELECT id FROM users'); loadDemo(db, { operator: id, approver: id }); raw.close(); } // ચકાસણી માટે કલ્પિત માહિતી
  let zip; { const d = page.waitForEvent('download'); await page.reload(); const f = await d; assert.match(f.suggestedFilename(), /^cadre-backup-.*\.zip$/); zip = join(dir, 'b.zip'); await f.saveAs(zip); await page.waitForSelector('.kpis'); await page.waitForFunction(async () => !(await (await fetch('/api/boot', { headers: { 'x-requested-with': 'cadre' } })).json()).backup_due); } // દિવસનું પહેલું લોગિન: બેકઅપ આપમેળે
  let again = 0; const count = () => { again++; }; page.on('download', count);
  boots.length = 0; await page.reload(); await page.waitForSelector('.kpis'); assert.equal(boots.length, 1, 'boot વિનંતી એક જ હોવી જોઈએ');
  const open = async (h) => { await page.evaluate((x) => { document.querySelector('#main').dataset.old = 1; location.hash = `#/${x}`; }, h); await page.waitForSelector('#main:not([data-old]) h1'); };
  for (const lang of ['gu', 'en']) {
    for (const h of ['?d=suspension', 'districts', 'officers', 'officer/1', 'positions', 'positions?by=department', 'position/1', 'vacancies', 'charge-needed', 'charges?state=all', 'scans', 'orders', 'order/1', 'order-edit/new', 'history', 'templates', 'users', 'audit', 'manage/posts', 'manage/officers', 'manage/type', 'manage/cadre', 'manage/backup', 'reports', 'reports/positions', 'reports/charges', 'reports/history', 'reports/matrix', 'reports/officers?r=5', 'reports/lists', '']) { await open(h); assert.equal(await page.locator('#main .err:not(:empty)').count(), 0, h); }
    await page.click('.side [data-lang]'); await page.waitForSelector('.kpis');
  }
  // સાઇડ મેનુની દરેક લિંક સાચા ક્લિકથી, મોટી સ્ક્રીન અને મોબાઇલ બંને પર
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 }); const links = page.locator('.side nav a'), count = await links.count(); assert.equal(count, 15);
    for (let i = count - 1; i >= 0; i--) {
      if (width < 860) await page.click('[data-menu]');
      const key = await links.nth(i).getAttribute('data-n'); await page.evaluate(() => { document.querySelector('#main').dataset.old = 1; }); await links.nth(i).click();
      await page.waitForSelector('#main:not([data-old]) h1'); assert.equal(await page.locator('.side a[aria-current]').getAttribute('data-n'), key); assert.equal(await page.evaluate(() => document.body.classList.contains('nav-open')), false);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  // જિલ્લો ક્લિક કરતાં નેટવર્કની રાહ વગર ખૂલે
  await page.route('**/api/districts', () => {}); await page.click('.tile:has-text("ખેડા")'); await page.waitForSelector('.hop', { timeout: 500 }); await page.selectOption('.hop select', 'સુરત'); await page.waitForSelector('h1:has-text("સુરત")', { timeout: 500 }); await page.unroute('**/api/districts');
  // જવાબ જ ન આવે: તરત સંકેત, પછી ભૂલ અને ફરી પ્રયત્નનું બટન
  await page.route('**/api/orders*', () => {}); await page.evaluate(() => { location.hash = '#/orders'; });
  await page.waitForSelector('#main[aria-busy]'); await page.waitForSelector('#bar.on', { state: 'attached' }); await page.waitForSelector('[data-retry]');
  await page.unroute('**/api/orders*'); await page.click('[data-retry]'); await page.waitForSelector('#main table'); await page.waitForSelector('#bar:not(.on)', { state: 'attached' });
  // એક વાર નિષ્ફળ જાય તો આપમેળે ફરી
  await open(''); let n = 0; await page.route('**/api/dashboard', (r) => (n++ ? r.continue() : r.fulfill({ status: 503, body: 'x' }))); await page.reload(); await page.waitForSelector('.kpis'); assert.equal(n, 2); await page.unroute('**/api/dashboard');
  // રિપોર્ટ: એક ક્લિકથી ખાલી ફીલ્ડવાળી યાદી, અને Excel
  assert.equal(again, 0, 'દિવસમાં બેકઅપ એક જ વાર'); page.off('download', count);
  await open('reports'); const total = await page.locator('.out > p').first().innerText(); await page.click('.rf[data-k=email] [data-q=blank]'); await page.waitForFunction((x) => document.querySelector('.out > p, .out .empty').innerText !== x, total); { const d = page.waitForEvent('download'); await page.click('[data-x=xlsx]'); assert.match((await d).suggestedFilename(), /\.xlsx$/); }
  // બધું કાઢો, બેકઅપમાંથી પાછું ભરો, ફરી કાઢો, પછી ખાલી પોર્ટલ પર એડમિનનું આખું કામ: જગ્યાઓ, નવા અધિકારી, અદલાબદલી
  const ok = async () => { await page.click('dialog [type=submit]'); await page.waitForSelector('dialog', { state: 'detached' }); };
  const wipe = async () => { await open('manage/backup'); await page.click('[data-wipe]'); await page.fill('dialog [name=password]', PW); await ok(); await page.waitForSelector('[data-wipe][disabled]'); };
  await wipe(); await page.click('[data-rs]'); await page.setInputFiles('dialog [type=file]', zip); await page.fill('dialog [name=password]', PW); await ok(); await page.waitForSelector('[data-rs][disabled]'); await open(''); assert.match(await page.locator('.kpis a').first().innerText(), /^100/); await wipe();
  await open(`district/${encodeURIComponent('ખેડા')}`); await page.click('.empty [data-bulk]'); await page.fill('dialog tr[data-i="1"] [data-f=count]', '1'); await page.fill('dialog tr[data-i="0"] [data-f=count]', '1'); await ok(); await page.waitForSelector('.person.is-v');
  assert.equal(await page.locator('.person.is-v').count(), 2);
  for (const n of ['પહેલા અધિકારી', 'બીજા અધિકારી']) { await page.click('.person.is-v [data-chg]'); if (n[0] === 'બ') await page.click('dialog [data-new-off]'); await page.fill('dialog [name=name]', n); await ok(); await page.waitForSelector(`.person:has-text("${n}")`); }
  const names = () => page.locator('.person .main').allInnerTexts(), before = await names(); await page.click('.person [data-chg]'); await page.click('dialog .combo input'); await page.click('dialog .combo li'); await page.waitForSelector('dialog .v-swap'); await page.fill('dialog [name=reason]', 'test'); await ok();
  await page.waitForFunction((x) => document.querySelector('.person .main').innerText !== x, before[0]); assert.deepEqual(await names(), before.reverse());
  // લખવાની વિનંતી કદી આપમેળે ફરી ન થાય
  let w = 0; await page.route('**/api/logout', () => { w++; }); await page.click('[data-out]'); await page.waitForSelector('#toast.bad, [name=username]'); await page.waitForTimeout(1200); assert.equal(w, 1);
  assert.deepEqual(errors, []); console.log('બ્રાઉઝર ચકાસણી પાસ');
} finally { await browser?.close(); srv.kill(); await new Promise((f) => srv.once('exit', f)); rmSync(dir, { recursive: true, force: true }); }
