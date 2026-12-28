import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { readFileSync } from 'node:fs';
import { nodeDb } from '../src/db.js'; import { migrate } from '../src/schema.js'; import { createApi } from '../src/api.js'; import { todayIST } from '../src/util.js'; import { loadDemo } from '../scripts/demo-data.js'; import { unzipSync, strFromU8 } from 'fflate';
export const add = (n) => new Date(Date.parse(todayIST() + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), today = todayIST();
export async function setup(demo = false) {
  const db = nodeDb(new DatabaseSync(':memory:')); migrate(db);
  const api = createApi({ db, config: { setupToken: 'tok', secureCookies: false }, getIp: () => '10.0.0.1' });
  const client = () => { let cookie = ''; const call = async (path, body, method, h = {}) => { const fd = body instanceof FormData || body instanceof Uint8Array; const r = await api.request('/api' + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { 'x-requested-with': 'cadre', cookie, ...h }, body: fd ? body : body && JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const ct = r.headers.get('content-type') ?? ''; return { s: r.status, h: r.headers, b: ct.includes('json') ? await r.json() : new Uint8Array(await r.arrayBuffer()) }; }; return call; };
  const admin = client(), PW = 'Shiyalo-2026-x'; let r = await admin('/setup', { token: 'tok', username: 'boss', name: 'B', password: PW }); assert.equal(r.s, 200, r.b.error);
  assert.equal((await admin('/login', { username: 'boss', password: PW })).s, 200);
  const as = async (role, un) => { const c = client(), x = (await admin('/users', { username: un, name: un, role })).b; await c('/login', { username: un, password: x.password }); assert.equal((await c('/officers')).s, 403, 'પાસવર્ડ બદલ્યા વગર પ્રવેશ નહીં'); assert.equal((await c('/password', { current: x.password, password: 'Navo-Pass-2026' })).s, 200); return c; };
  const out = { db, api, admin, client, as, op: await as('operator', 'op1'), ap: await as('approver', 'ap1'), vw: await as('viewer', 'vw1') }, uid = (u) => db.get('SELECT id FROM users WHERE username = ?', u).id;
  if (demo) loadDemo(db, { operator: uid('op1'), approver: uid('ap1') }); return out;
}
export async function base() {
  const x = await setup(), P = {}, F = {};
  for (const k of ['A', 'B', 'C', 'D']) P[k] = (await x.op('/positions', { code: k, designation: 'પદ' + k, office: 'કચેરી', place: 'સ્થળ' + k, district: 'જિલ્લો' })).b.id;
  for (const [k, p] of [['x', 'A'], ['y', 'B'], ['z', null]]) F[k] = (await x.op('/officers', { code: k, name: 'અધિકારી' + k, phone: '99999 00000', ...(p && { position_id: P[p], start_date: add(-100) }) })).b.id;
  const tpl = (await x.op('/templates')).b.rows[0].id; let n = 0;
  const mk = (items, o = {}) => x.op('/orders', { number: `N/${++n}`, order_date: add(-5), subject: 's', mode: 'effective_date', effective_date: today, template_id: tpl, items: items.map(([f, p]) => ({ officer_id: F[f], to_position_id: p && P[p] })), ...o });
  const checks = { names: true, postings: true, dates: true, document: true };
  const approve = async (id, who = x.ap) => who(`/orders/${id}/approve`, { checks, file_sha256: (await x.ap(`/orders/${id}`)).b.file_sha256 });
  const at = async (k) => (await x.op(`/positions/${P[k]}`)).b.officer_name, vac = async () => (await x.op('/positions?state=vacant')).b.rows.map((r) => r.code).sort().join('');
  return { ...x, P, F, tpl, mk, checks, approve, at, vac };
}
