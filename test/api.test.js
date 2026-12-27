import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { readFileSync } from 'node:fs';
import { nodeDb } from '../src/db.js'; import { migrate } from '../src/schema.js'; import { createApi } from '../src/api.js'; import { todayIST } from '../src/util.js';
const add = (n) => new Date(Date.parse(todayIST() + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), today = todayIST();
async function setup(demo = false) {
  const db = nodeDb(new DatabaseSync(':memory:')); migrate(db);
  const api = createApi({ db, config: { setupToken: 'tok', secureCookies: false }, getIp: () => '10.0.0.1' });
  const client = () => { let cookie = ''; const call = async (path, body, method, h = {}) => { const fd = body instanceof FormData; const r = await api.request('/api' + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { 'x-requested-with': 'cadre', cookie, ...h }, body: fd ? body : body && JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const ct = r.headers.get('content-type') ?? ''; return { s: r.status, h: r.headers, b: ct.includes('json') ? await r.json() : new Uint8Array(await r.arrayBuffer()) }; }; return call; };
  const admin = client(), PW = 'Shiyalo-2026-x'; let r = await admin('/setup', { token: 'tok', username: 'boss', name: 'B', password: PW, demo }); assert.equal(r.s, 200, r.b.error);
  assert.equal((await admin('/login', { username: 'boss', password: PW })).s, 200);
  const as = async (role, un) => { const c = client(), x = (await admin('/users', { username: un, name: un, role })).b; await c('/login', { username: un, password: x.password }); assert.equal((await c('/officers')).s, 403, 'પાસવર્ડ બદલ્યા વગર પ્રવેશ નહીં'); assert.equal((await c('/password', { current: x.password, password: 'Navo-Pass-2026' })).s, 200); return c; };
  return { db, api, admin, client, as, op: await as('operator', 'op1'), ap: await as('approver', 'ap1'), vw: await as('viewer', 'vw1') };
}
async function base() {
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
test('બદલી: જૂની જગ્યાએ મૂકેલું નામ આપમેળે, નહીં તો વેકન્સી', async () => {
  const t = await base(); assert.equal(await t.vac(), 'CD');
  const id = (await t.mk([['x', 'C'], ['z', 'A']])).b.id; assert.equal((await t.op(`/orders/${id}/submit`, {})).s, 200);
  assert.equal(await t.at('A'), 'અધિકારીx', 'મંજૂરી પહેલાં કંઈ ન બદલાય'); assert.equal((await t.approve(id)).s, 200);
  assert.equal(await t.at('A'), 'અધિકારીz'); assert.equal(await t.at('C'), 'અધિકારીx'); assert.equal(await t.vac(), 'D');
  const id2 = (await t.mk([['y', 'D']])).b.id; await t.op(`/orders/${id2}/submit`, {}); await t.approve(id2); assert.equal(await t.vac(), 'B');
  const h = (await t.op(`/officers/${t.F.x}`)).b.history; assert.equal(h.length, 2); assert.equal(h[1].end_date, today); assert.equal((await t.vw('/history')).b.total, 3);
});
test('અદલાબદલી અને ભવિષ્યની તારીખ', async () => {
  const t = await base(), id = (await t.mk([['x', 'B'], ['y', 'A']], { effective_date: add(3) })).b.id; await t.op(`/orders/${id}/submit`, {}); assert.equal((await t.approve(id)).s, 200);
  assert.equal(await t.at('A'), 'અધિકારીx'); assert.equal((await t.op(`/orders/${id}`)).b.status, 'approved');
  t.db.run('UPDATE orders SET effective_date = ? WHERE id = ?', today, id); // તારીખ આવી ગઈ
  assert.equal(await t.at('A'), 'અધિકારીy'); assert.equal(await t.at('B'), 'અધિકારીx'); assert.equal((await t.op(`/orders/${id}`)).b.status, 'completed'); assert.equal(t.api.applyDue(), 0);
});
test('છૂટા / હાજર પદ્ધતિ', async () => {
  const t = await base(), id = (await t.mk([['x', 'B'], ['y', 'C']], { mode: 'relieve_join' })).b.id; await t.op(`/orders/${id}/submit`, {}); await t.approve(id);
  const [ix, iy] = (await t.op(`/orders/${id}`)).b.items, mv = (i, w, d = today) => t.op(`/orders/${id}/items/${i.id}/${w}`, { date: d });
  assert.equal(await t.vac(), 'CD'); assert.equal((await mv(ix, 'join')).s, 409); assert.equal((await mv(ix, 'relieve', add(1))).s, 400);
  assert.equal((await mv(ix, 'relieve', add(-1))).s, 200); assert.equal(await t.vac(), 'ACD'); assert.equal((await mv(ix, 'join')).s, 409, 'B હજી ભરાયેલી');
  assert.equal((await t.op(`/officers/${t.F.x}/posting`, { position_id: t.P.A, start_date: today })).s, 409, 'બાકી ઓર્ડર દરમ્યાન સીધી પોસ્ટિંગ નહીં');
  await mv(iy, 'relieve'); assert.equal((await mv(ix, 'join', add(-1))).s, 400, 'B ખાલી થયા પહેલાંની તારીખ'); assert.equal((await mv(ix, 'join')).s, 200); assert.equal(await t.at('B'), 'અધિકારીx');
  assert.equal((await t.op(`/orders/${id}`)).b.status, 'approved'); await mv(iy, 'join'); assert.equal((await t.op(`/orders/${id}`)).b.status, 'completed'); assert.equal(await t.vac(), 'AD');
});
test('ખોટા ઓર્ડર અટકે', async () => {
  const t = await base(), sub = async (...a) => t.op(`/orders/${(await t.mk(...a)).b.id}/submit`, {}), err = (r, re) => { assert.equal(r.s, 400); assert.match(r.b.errors.join(' '), re); };
  err(await sub([['x', 'B']]), /હાલ અધિકારીy છે/); err(await sub([['x', 'C'], ['z', 'C']]), /એક જ નવી જગ્યા/); err(await sub([['x', 'A']]), /એક જ છે/); err(await sub([['x', 'C']], { number: '' }), /નંબર/); err(await sub([]), /ઓછામાં ઓછો/); err(await sub([['x', 'C']], { effective_date: add(-200) }), /પહેલાંની/);
  assert.equal((await sub([['x', 'C']])).s, 200); err(await sub([['x', 'D']]), /બીજા બાકી ઓર્ડર/); err(await sub([['z', 'C']]), /બીજા બાકી ઓર્ડર/); err(await sub([['z', 'D']], { number: 'N/7' }), /પહેલેથી/);
  assert.equal((await t.mk([['x', 'C'], ['x', 'D']])).s, 400);
});
test('ચકાસણી: સાચવેલી એ જ ફાઇલ, બધી ટિક, પોતાનો ઓર્ડર નહીં', async () => {
  const t = await base(), id = (await t.mk([['x', 'C']])).b.id; await t.op(`/orders/${id}/submit`, {}); const o = (await t.ap(`/orders/${id}`)).b;
  assert.equal((await t.ap(`/orders/${id}/approve`, { checks: { ...t.checks, names: false }, file_sha256: o.file_sha256 })).s, 400); assert.equal((await t.ap(`/orders/${id}/approve`, { checks: t.checks, file_sha256: 'x' })).s, 409);
  assert.equal((await t.approve(id, t.op)).s, 403); assert.equal((await t.approve(id, t.admin)).s, 403);
  assert.equal((await t.op(`/orders/${id}`, { ...o, items: [] }, 'PUT')).s, 409, 'મોકલ્યા પછી સુધારો નહીં');
  const me = t.db.get("SELECT id FROM users WHERE username = 'ap1'").id; t.db.run('UPDATE orders SET created_by = ? WHERE id = ?', me, id); assert.equal((await t.approve(id)).s, 403); t.db.run('UPDATE orders SET created_by = submitted_by WHERE id = ?', id);
  assert.equal((await t.ap(`/orders/${id}/return`, {})).s, 400); assert.equal((await t.ap(`/orders/${id}/return`, { note: 'સુધારો' })).s, 200); assert.equal((await t.op(`/orders/${id}/submit`, {})).s, 200);
  const d1 = (await t.ap(`/orders/${id}/document`)).b; await t.approve(id); await t.op(`/officers/${t.F.x}`, { code: 'x', name: 'નવું નામ', version: 1 }, 'PUT'); assert.deepEqual((await t.ap(`/orders/${id}/document`)).b, d1, 'મંજૂર દસ્તાવેજ ન બદલાય');
});
test('મંજૂર ઓર્ડર રદ', async () => { const t = await base(), id = (await t.mk([['x', 'C']], { effective_date: add(9) })).b.id; await t.op(`/orders/${id}/submit`, {}); await t.approve(id); assert.equal((await t.op(`/orders/${id}/cancel`, { note: 'n' })).s, 403); assert.equal((await t.ap(`/orders/${id}/cancel`, { note: 'n' })).s, 200); assert.equal((await t.op(`/orders/${(await t.mk([['x', 'C']])).b.id}/submit`, {})).s, 200); });
test('નિવૃત્તિથી જગ્યા ખાલી', async () => { const t = await base(); assert.equal((await t.op(`/officers/${t.F.x}/status`, { status: 'retired', date: today })).s, 200); assert.equal(await t.vac(), 'ACD'); assert.equal((await t.op(`/positions/${t.P.B}`, { code: 'B', designation: 'd', office: 'o', place: 'p', district: 'd', active: false, version: 1 }, 'PUT')).s, 409); });
test('ભૂમિકા, અંગત માહિતી, CSRF, સત્ર', async () => {
  const t = await base(), anon = t.client();
  for (const p of ['/officers', '/orders', '/audit', '/dashboard', '/officers.csv', '/templates/1/file']) assert.equal((await anon(p)).s, 401, p);
  for (const [p, b, m] of [['/officers', {}], ['/positions', {}], ['/orders', {}], ['/import', { csv: 'a' }], ['/templates/1', {}, 'PUT'], ['/users', {}]]) { assert.equal((await t.vw(p, b, m)).s, 403, p); assert.equal((await t.ap(p, b, m)).s, 403, p); }
  for (const c of [t.op, t.ap, t.vw]) for (const p of ['/users', '/audit']) assert.equal((await c(p)).s, 403);
  assert.equal((await t.vw('/officers.csv')).s, 403); assert.equal((await t.vw(`/officers/${t.F.x}`)).b.phone, '••••••'); assert.equal((await t.vw('/officers')).b.rows[0].phone, '••••••'); assert.equal((await t.op(`/officers/${t.F.x}`)).b.phone, '99999 00000');
  const id = (await t.mk([['x', 'C']])).b.id; assert.equal((await t.vw(`/orders/${id}`)).s, 404); assert.equal((await t.vw(`/orders/${id}/document`)).s, 404); await t.op(`/orders/${id}/submit`, {}); assert.equal((await t.vw(`/officers/${t.F.x}`)).b.pending, null); assert.equal((await t.vw(`/positions?state=vacant`)).b.rows.some((r) => r.pending), false); assert.ok((await t.op(`/officers/${t.F.x}`)).b.pending);
  assert.deepEqual((await t.op('/officers')).b.rows.filter((r) => r.pending).map((r) => r.code), ['x'], 'બીજા અધિકારી બાકી ન દેખાય'); assert.equal((await t.op(`/officers/${t.F.y}`)).b.pending, null);
  assert.equal((await t.op('/officers', { code: 'q', name: 'q' }, 'POST', { 'x-requested-with': '' })).s, 403); assert.equal((await t.op('/officers', { code: 'q', name: 'q' }, 'POST', { origin: 'https://evil.example', host: 'localhost' })).s, 403);
  const uid = t.db.get("SELECT id FROM users WHERE username = 'op1'").id; await t.admin(`/users/${uid}`, { name: 'op1', role: 'operator', active: false }, 'PUT'); assert.equal((await t.op('/officers')).s, 401); assert.equal((await t.admin('/users/1', { name: 'B', role: 'viewer', active: true }, 'PUT')).s, 409);
});
test('લોગિન મર્યાદા, સેટઅપ એક જ વાર, કૂકી', async () => {
  const t = await setup(), c = t.client(); assert.equal((await c('/setup', { token: 'tok', username: 'zzz', name: 'z', password: 'abcdefghijk' })).s, 409);
  const rs = await Promise.all(Array.from({ length: 12 }, () => c('/login', { username: 'boss', password: 'wrong' }))); assert.ok(rs.filter((r) => r.s === 401).length <= 5); assert.equal((await c('/login', { username: 'boss', password: 'Shiyalo-2026-x' })).s, 429);
  t.db.run('DELETE FROM login_fails'); const r = await c('/login', { username: 'boss', password: 'Shiyalo-2026-x' }); assert.match(r.h.get('set-cookie'), /HttpOnly/); assert.match(r.h.get('set-cookie'), /SameSite=Strict/);
  assert.ok(!t.db.get('SELECT token_hash h FROM sessions LIMIT 1').h.includes(r.h.get('set-cookie').slice(6, 20)));
});
test('ઓડિટ લોગ બદલી કે કાઢી ન શકાય', async () => { const t = await base(); assert.throws(() => t.db.run("UPDATE audit_log SET summary = 'x'"), /append-only/); assert.throws(() => t.db.run('DELETE FROM audit_log'), /append-only/); const r = (await t.admin('/audit?entity=officer')).b; assert.equal(r.total, 5); assert.equal(r.rows[0].ip, '10.0.0.1'); });
test('એકસાથે સુધારા અને ખોટી માહિતી', async () => { const t = await base(), u = (b) => t.op(`/officers/${t.F.x}`, { code: 'x', name: 'n', version: 1, ...b }, 'PUT'); assert.equal((await u({ dob: '2020-02-31' })).s, 400); assert.equal((await u({ name: '' })).s, 400); assert.equal((await u({ code: 'y' })).s, 409); assert.equal((await u({})).s, 200); assert.equal((await u({})).s, 409); });
test('શોધ અને ફિલ્ટર', async () => { const t = await base(), n = async (q) => (await t.op(`/officers?${new URLSearchParams(q)}`)).b.total; assert.equal(await n({ q: 'અધિકારીx' }), 1); assert.equal(await n({ q: 'સ્થળB' }), 1); assert.equal(await n({ designation: 'પદA' }), 1); assert.equal(await n({ posting: 'waiting' }), 1); assert.equal(await n({ q: '%' }), 0); assert.equal(await n({ q: "' OR 1=1 --" }), 0); });
test('CSV: 100 અધિકારી, ભૂલ હોય તો કંઈ ન સચવાય', async () => {
  const t = await setup(), H = 'code,name,designation,office,place,district,position_code,start_date\n', L = (i) => `C${i},"નામ, ${i}",પદ,ક,સ,જ,P${i},01/04/2024`; const good = H + Array.from({ length: 100 }, (_, i) => L(i)).join('\n');
  let r = await t.op('/import', { csv: good + '\nC1,x,પદ,ક,સ,જ,P1,2024-04-01' }); assert.equal(r.b.saved, false); assert.equal(r.b.errors[0].row, 102); assert.equal((await t.op('/officers')).b.total, 0);
  r = await t.op('/import', { csv: good }); assert.equal(r.b.saved, true); assert.equal(r.b.new_positions, 100); assert.equal((await t.op('/officers?posting=posted')).b.total, 100);
  await t.op('/officers', { code: '=cmd', name: 'x' }); assert.match(new TextDecoder().decode((await t.op('/officers.csv')).b), /'=cmd/);
});
test('અપલોડ કરેલા ફોર્મેટથી ઓર્ડર', async () => {
  const t = await base(), fd = new FormData(); fd.set('name', 'જૂનો'); fd.set('file', new File([readFileSync(new URL('./fixtures/old-order.docx', import.meta.url))], 'old.docx')); const id = (await t.op('/templates', fd)).b.id;
  const o = (await t.mk([['x', 'C'], ['z', 'A']], { template_id: id })).b.id; assert.match((await t.op(`/orders/${o}/submit`, {})).b.errors.join(), /ફીલ્ડ નથી/);
  assert.equal((await t.op(`/templates/${id}`, { name: 'જૂનો', version: 1, active: true, mappings: [{ find: 'શ્રી જૂના અધિકારી', field: 'અધિકારી_નામ' }, { find: 'નવું સ્થળ પુર', field: 'નવું_સ્થળ' }, { find: 'ABC/12/2020', field: 'ઓર્ડર_નંબર' }] }, 'PUT')).s, 200);
  assert.equal((await t.op(`/orders/${o}/submit`, {})).s, 200); const x = (await t.ap(`/orders/${o}/document?as=text`)).b.text; assert.match(x, /અધિકારીx \| સ્થળC/); assert.match(x, /અધિકારીz \| સ્થળA/);
});
test('ડેમો: 100 અધિકારી અને સાચો હિસાબ', async () => { const t = await setup(true), d = (await t.admin('/dashboard')).b; assert.equal(d.officers, 100); assert.equal(d.positions, 100); assert.equal(d.filled, 96); assert.equal(d.waiting, 4); assert.equal((await t.op('/positions?state=vacant')).b.total, 4); assert.equal((await t.ap('/orders?status=submitted')).b.total, 1);
  const ds = (await t.vw('/districts')).b.rows; assert.equal(ds.length, 34); assert.ok(ds.every((x) => x.tile && x.posts.filter((p) => p.designation === 'અધિક કલેક્ટર').length === 1), 'દરેક જિલ્લામાં એક અધિક કલેક્ટર'); assert.equal(ds.reduce((n, x) => n + x.total, 0), 100); assert.equal(new Set(ds.map((x) => x.tile)).size, 34);
  assert.equal(new Set((await t.op('/officers?size=1000')).b.rows.map((f) => f.name)).size, 100, 'બધાં નામ અલગ'); assert.equal((await t.op('/positions?q=surat')).b.total, ds.find((x) => x.district === 'સુરત').total, 'અંગ્રેજીમાં શોધ');
  const en = (await t.vw('/meta')).b.en; for (const p of ds.flatMap((x) => x.posts)) for (const k of ['designation', 'office', 'place', 'district', 'officer_name']) assert.ok(!p[k] || en[p[k]], `${p[k]} નું અંગ્રેજી`); });
test('સીધો ફેરફાર: અદલાબદલી, ખાલી કરવું, માત્ર એડમિન', async () => {
  const t = await base(), mv = (f, to, from, occ, o = {}) => (o.by ?? t.admin)('/moves', { officer_id: t.F[f], to_position_id: to && t.P[to], from_position_id: from && t.P[from], occupant_id: occ && t.F[occ], date: today, reason: 'કારણ', ...o.x });
  for (const c of [t.op, t.ap, t.vw]) assert.equal((await mv('x', 'B', 'A', 'y', { by: c })).s, 403);
  assert.equal((await mv('x', 'B', 'A', null)).s, 409, 'ત્યાં કોઈ છે તે જાણ્યા વગર અદલાબદલી નહીં'); assert.equal((await mv('x', 'B', 'A', 'y', { x: { reason: '' } })).s, 400); assert.equal((await mv('x', 'B', 'A', 'y', { x: { date: add(1) } })).s, 400); assert.equal((await mv('x', 'B', 'A', 'y', { x: { date: add(-200) } })).s, 400); assert.equal((await mv('x', 'A', 'A', 'x')).s, 400);
  assert.equal(await t.at('A'), 'અધિકારીx'); const r = await mv('x', 'B', 'A', 'y'); assert.equal(r.s, 200); assert.equal(r.b.swapped, true); assert.equal(await t.at('A'), 'અધિકારીy'); assert.equal(await t.at('B'), 'અધિકારીx'); assert.equal(await t.vac(), 'CD');
  const h = (await t.vw('/history')).b; assert.equal(h.total, 2); assert.deepEqual(h.rows.map((i) => [i.name, i.swap_with]).sort(), [['અધિકારીx', 'અધિકારીy'], ['અધિકારીy', 'અધિકારીx']]); assert.equal(h.rows[0].reason, ''); assert.equal((await t.op('/history')).b.rows[0].reason, 'કારણ');
  const r2 = await mv('z', 'A', null, 'y'); assert.equal(r2.b.displaced, 'અધિકારીy'); assert.equal(await t.at('A'), 'અધિકારીz'); assert.equal((await mv('x', null, 'B', null)).s, 200); assert.equal(await t.vac(), 'BCD');
  assert.equal(t.db.get('SELECT COUNT(*) n FROM (SELECT position_id FROM postings WHERE end_date IS NULL GROUP BY position_id HAVING COUNT(*) > 1)').n, 0);
  await t.op(`/orders/${(await t.mk([['z', 'D']])).b.id}/submit`, {}); assert.equal((await mv('z', 'C', 'A', null)).s, 409, 'બાકી ઓર્ડર હોય તો નહીં'); assert.equal((await mv('y', 'D', null, null)).s, 409);
});
test('ઓર્ડરની અદલાબદલી ઇતિહાસમાં દેખાય', async () => { const t = await base(), id = (await t.mk([['x', 'B'], ['y', 'A']])).b.id; await t.op(`/orders/${id}/submit`, {}); await t.approve(id); assert.deepEqual((await t.vw('/history')).b.rows.map((i) => i.swap_with).sort(), ['અધિકારીx', 'અધિકારીy']); });
test('પદના પ્રકાર અને યાદીઓ', async () => {
  const t = await base(), P = (code, district, o = {}) => t.op('/positions', { code, designation: 'અધિક કલેક્ટર', office: 'ક', place: 'સ', district, ...o });
  for (const c of [t.op, t.ap, t.vw]) { assert.equal((await c('/terms/type')).s, 403); assert.equal((await c('/terms/type', { gu: 'અ', en: 'A' })).s, 403); }
  assert.equal((await P('s1', 'સુરત')).s, 201); assert.equal((await P('s2', 'સુરત')).s, 409, 'જિલ્લામાં બીજો અધિક કલેક્ટર નહીં'); assert.equal((await P('s3', 'તાપી')).s, 201);
  const rows = (await t.admin('/terms/type')).b.rows, main = rows.find((r) => r.gu === 'અધિક કલેક્ટર'), pa = rows.find((r) => r.gu === 'પદA'); assert.equal(main.used, 2); assert.equal(main.vacant, 2);
  assert.equal((await t.admin(`/terms/${main.id}`, undefined, 'DELETE')).s, 409); assert.equal((await t.admin(`/terms/${pa.id}`, { gu: 'નવું પદA', en: 'Post A' }, 'PUT')).s, 200);
  assert.equal((await t.op(`/positions/${t.P.A}`)).b.designation, 'નવું પદA'); assert.equal((await t.op('/meta')).b.en['નવું પદA'], 'Post A'); assert.equal((await t.admin('/terms/type', { gu: 'નવું પદA', en: 'x' })).s, 409); assert.equal((await t.admin('/terms/type', { gu: 'ક', en: '' })).s, 400); assert.equal((await t.admin('/terms/users', { gu: 'ક', en: 'k' })).s, 400);
  const n = (await t.admin('/terms/type', { gu: 'નવો પ્રકાર', en: 'New type' })).b.id; assert.ok((await t.op('/meta')).b.types.some((x) => x.en === 'New type')); assert.equal((await t.admin(`/terms/${n}`, undefined, 'DELETE')).s, 200);
});
test('જૂના ડેટાબેઝનું અપગ્રેડ', async () => {
  const { MIGRATIONS } = await import('../src/schema.js'), raw = new DatabaseSync(':memory:'), db = nodeDb(raw); db.exec(MIGRATIONS[0]); raw.exec('PRAGMA user_version = 1');
  db.run("INSERT INTO positions (code,designation,office,place,district,cadre,created_at) VALUES ('1','જૂનું પદ','કચેરી','ગામ','સુરત','વર્ગ','2026-01-01')"); assert.ok(db.get("SELECT 1 AS x FROM positions")); db.exec(MIGRATIONS[1]);
  assert.equal(db.get("SELECT COUNT(*) n FROM terms WHERE kind = 'district'").n, 34); assert.ok(db.get("SELECT 1 AS x FROM terms WHERE kind = 'type' AND gu = 'જૂનું પદ'")); assert.ok(db.get("SELECT 1 AS x FROM terms WHERE kind = 'cadre' AND gu = 'વર્ગ'"));
});
test('/boot: લોગિન વગર માત્ર સ્થિતિ, લોગિન પછી બધું એકસાથે', async () => {
  const t = await setup(true), out = (await t.client()('/boot')).b; assert.deepEqual([out.needs_setup, out.demo, out.user, out.meta], [false, true, null, null]);
  const b = (await t.vw('/boot')).b; assert.equal(b.user.role, 'viewer'); assert.equal(b.user.pw_hash, undefined); assert.equal(b.today, today); assert.deepEqual(b.meta, (await t.vw('/meta')).b);
  const x = (await t.admin('/users', { username: 'new1', name: 'n', role: 'viewer' })).b, c = t.client(); await c('/login', { username: 'new1', password: x.password }); const f = (await c('/boot')).b; assert.equal(!!f.user.must_change, true); assert.equal(f.meta, null);
});
test('એકસાથે જગ્યાઓ, આપમેળે કોડ', async () => {
  const t = await setup(), type = 'અધિક કલેક્ટર', items = [{ designation: type, office: 'કલેક્ટર કચેરી', count: 1 }];
  assert.equal((await t.vw('/positions/bulk', { items })).s, 403); assert.equal((await t.admin('/positions/bulk', { items: [{ ...items[0], count: 0 }] })).s, 400); assert.equal((await t.admin('/positions/bulk', { district: 'ક્યાંય નહીં', items })).s, 400); assert.equal((await t.admin('/positions/bulk', { items: [{ ...items[0], count: 51 }] })).s, 400);
  assert.deepEqual((await t.admin('/positions/bulk', { district: 'સુરત', items })).b, { added: 1, skipped: 0 }); assert.deepEqual((await t.admin('/positions/bulk', { items: [...items, { designation: 'નવું પદ', en: 'New type', office: 'નવી કચેરી', count: 2 }] })).b, { added: 101, skipped: 1 });
  const { rows } = (await t.admin('/districts')).b, s = rows.find((d) => d.district === 'ખેડા'); assert.equal(rows.length, 34); assert.ok(rows.every((d) => d.total === 3)); assert.equal(s.posts[0].place, 'નડિયાદ'); assert.equal((await t.admin('/meta')).b.en['નવું પદ'], 'New type');
  const f = (await t.admin('/officers', { name: 'ક', position_id: s.posts[0].id, start_date: today })).b.id; assert.equal((await t.admin(`/officers/${f}`)).b.code, 'O-001');
  const p = (await t.admin('/positions', { designation: 'x', office: 'y', place: 'z', district: 'સુરત' })).b.id; assert.equal((await t.admin(`/positions/${p}`)).b.code, 'P-103');
  assert.equal((await t.admin('/demo', {})).s, 409, 'માહિતી હોય તો ડેમો ન ભરાય'); assert.equal((await t.admin('/demo/clear', { password: 'Shiyalo-2026-x' })).s, 409, 'સાચી માહિતી કદી ન ભૂંસાય');
});
test('કલ્પિત માહિતી ભરવી અને કાઢવી', async () => {
  const t = await setup(); assert.equal((await t.op('/demo', {})).s, 403); assert.equal((await t.admin('/demo', {})).s, 201); assert.equal((await t.admin('/dashboard')).b.officers, 100); assert.equal((await t.admin('/demo', {})).s, 409);
  assert.equal((await t.op('/demo/clear', { password: 'x' })).s, 403); assert.equal((await t.admin('/demo/clear', { password: 'wrong' })).s, 400); assert.equal((await t.admin('/dashboard')).b.officers, 100);
  assert.equal((await t.admin('/demo/clear', { password: 'Shiyalo-2026-x' })).s, 200); const d = (await t.admin('/dashboard')).b; assert.deepEqual([d.officers, d.positions, d.filled, d.recent.length], [0, 0, 0, 0]);
  assert.equal((await t.admin('/boot')).b.demo, false); assert.equal((await t.admin('/templates')).b.rows.length, 1); assert.equal((await t.admin('/districts')).b.rows.length, 34); assert.ok((await t.admin('/audit')).b.total > 5); assert.equal((await t.admin('/demo', {})).s, 201);
});
