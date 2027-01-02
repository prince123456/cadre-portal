import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate'; import { nodeDb } from '../src/db.js'; import { createApi } from '../src/api.js';
import { setup, base, add, today } from './helper.js';
test('પદના પ્રકાર અને યાદીઓ', async () => {
  const t = await base(), P = (code, district, o = {}) => t.op('/positions', { code, designation: 'નિવાસી અધિક કલેક્ટર', office: 'ક', place: 'સ', district, ...o });
  for (const c of [t.op, t.ap, t.vw]) { assert.equal((await c('/terms/type')).s, 403); assert.equal((await c('/terms/type', { gu: 'અ', en: 'A' })).s, 403); }
  assert.equal((await P('s1', 'સુરત')).s, 201); assert.equal((await P('s2', 'સુરત')).s, 409, 'જિલ્લામાં બીજો અધિક કલેક્ટર નહીં'); assert.equal((await P('s3', 'તાપી')).s, 201);
  const rows = (await t.admin('/terms/type')).b.rows, main = rows.find((r) => r.gu === 'નિવાસી અધિક કલેક્ટર'), pa = rows.find((r) => r.gu === 'પદA'); assert.equal(main.used, 2); assert.equal(main.vacant, 2);
  assert.equal((await t.admin(`/terms/${main.id}`, undefined, 'DELETE')).s, 409); assert.equal((await t.admin(`/terms/${pa.id}`, { gu: 'નવું પદA', en: 'Post A' }, 'PUT')).s, 200);
  assert.equal((await t.op(`/positions/${t.P.A}`)).b.designation, 'નવું પદA'); assert.equal((await t.op('/meta')).b.en['નવું પદA'], 'Post A'); assert.equal((await t.admin('/terms/type', { gu: 'નવું પદA', en: 'x' })).s, 409); assert.equal((await t.admin('/terms/type', { gu: 'ક', en: '' })).s, 400); assert.equal((await t.admin('/terms/users', { gu: 'ક', en: 'k' })).s, 400);
  const n = (await t.admin('/terms/type', { gu: 'નવો પ્રકાર', en: 'New type' })).b.id; assert.ok((await t.op('/meta')).b.types.some((x) => x.en === 'New type')); assert.equal((await t.admin(`/terms/${n}`, undefined, 'DELETE')).s, 200);
});
test('જૂના ડેટાબેઝનું અપગ્રેડ', async () => {
  const { MIGRATIONS } = await import('../src/schema.js'), raw = new DatabaseSync(':memory:'), db = nodeDb(raw); db.exec(MIGRATIONS[0]); raw.exec('PRAGMA user_version = 1');
  db.run("INSERT INTO positions (code,designation,office,place,district,cadre,created_at) VALUES ('1','જૂનું પદ','કચેરી','ગામ','સુરત','વર્ગ','2026-01-01')"); assert.ok(db.get("SELECT 1 AS x FROM positions")); db.exec(MIGRATIONS[1]);
  assert.equal(db.get("SELECT COUNT(*) n FROM terms WHERE kind = 'district'").n, 34); assert.ok(db.get("SELECT 1 AS x FROM terms WHERE kind = 'type' AND gu = 'જૂનું પદ'")); assert.ok(db.get("SELECT 1 AS x FROM terms WHERE kind = 'cadre' AND gu = 'વર્ગ'"));
  db.exec(MIGRATIONS[2]); assert.equal(db.get('SELECT office FROM positions').office, 'કચેરી', 'જૂની માહિતી રહે'); assert.equal(db.get("SELECT single FROM terms WHERE kind = 'type' AND gu = 'અધિક કલેક્ટર'").single, 0); assert.ok(db.get("SELECT COUNT(*) n FROM terms WHERE kind = 'type' AND single = 1").n >= 3);
  for (const [i, n, s] of [[1, 'Shri A', 'deputation'], [2, 'Smt. B', 'active'], [3, 'Kum. C', 'active'], [4, 'Dr. D', 'active']]) db.run('INSERT INTO officers (code,name,status,away_reason,created_at) VALUES (?,?,?,?,?)', i, n, s, 'કારણ', 'x'); db.exec(MIGRATIONS[3]); assert.deepEqual(db.all('SELECT title, deputation FROM officers ORDER BY code').map((r) => [r.title, r.deputation]), [['Mr.', 'કારણ'], ['Mrs.', ''], ['Ms.', ''], ['', '']]);
  const { DEFAULT_TEMPLATE } = await import('../src/docs/textdoc.js'), old = DEFAULT_TEMPLATE.replace('| ક્યારથી ', '').replace('{{હાલની_જગ્યાએ_ક્યારથી}} | ', ''); db.run("INSERT INTO users (username,name,role,pw_hash,created_at) VALUES ('a','a','admin','!','x')"); db.run("INSERT INTO templates (name,kind,body,created_at) VALUES ('t','text',?,'x')", old); for (const m of MIGRATIONS.slice(4)) db.exec(m);
  assert.deepEqual(db.all('SELECT lang, body FROM templates ORDER BY id').map((r) => [r.lang, r.body === DEFAULT_TEMPLATE]), [['gu', true], ['en', false]]);
});
test('/boot: લોગિન વગર માત્ર સ્થિતિ, લોગિન પછી બધું એકસાથે', async () => {
  const t = await setup(true), out = (await t.client()('/boot')).b; assert.deepEqual([out.needs_setup, out.backup_due, out.user, out.meta], [false, false, null, null]);
  const b = (await t.vw('/boot')).b; assert.equal(b.user.role, 'viewer'); assert.equal(b.user.pw_hash, undefined); assert.equal(b.today, today); assert.deepEqual(b.meta, (await t.vw('/meta')).b);
  const x = (await t.admin('/users', { username: 'new1', name: 'n', role: 'viewer' })).b, c = t.client(); await c('/login', { username: 'new1', password: x.password }); const f = (await c('/boot')).b; assert.equal(!!f.user.must_change, true); assert.equal(f.meta, null);
});
test('એકસાથે જગ્યાઓ, આપમેળે કોડ', async () => {
  const t = await setup(), type = 'નિવાસી અધિક કલેક્ટર', items = [{ designation: type, office: 'કલેક્ટર કચેરી', count: 1 }];
  assert.equal((await t.vw('/positions/bulk', { items })).s, 403); assert.equal((await t.admin('/positions/bulk', { items: [{ ...items[0], count: 0 }] })).s, 400); assert.equal((await t.admin('/positions/bulk', { district: 'ક્યાંય નહીં', items })).s, 400); assert.equal((await t.admin('/positions/bulk', { items: [{ ...items[0], count: 51 }] })).s, 400);
  assert.deepEqual((await t.admin('/positions/bulk', { district: 'સુરત', items })).b, { added: 1, skipped: 0 }); assert.deepEqual((await t.admin('/positions/bulk', { items: [...items, { designation: 'નવું પદ', en: 'New type', office: 'નવી કચેરી', count: 2 }] })).b, { added: 101, skipped: 1 });
  const { rows } = (await t.admin('/districts')).b, s = rows.find((d) => d.district === 'ખેડા'); assert.equal(rows.length, 34); assert.ok(rows.every((d) => d.total === 3)); assert.equal(s.posts[0].place, 'નડિયાદ'); assert.equal((await t.admin('/meta')).b.en['નવું પદ'], 'New type');
  const f = (await t.admin('/officers', { name: 'ક', position_id: s.posts[0].id, start_date: today })).b.id; assert.equal((await t.admin(`/officers/${f}`)).b.code, 'O-001');
  const p = (await t.admin('/positions', { designation: 'x', office: 'y', place: 'z', district: 'સુરત' })).b.id; assert.equal((await t.admin(`/positions/${p}`)).b.code, 'P-103');
});
test('રોજનો બેકઅપ, ખાલી કરવું અને પાછું ભરવું', async () => {
  const PW = 'Shiyalo-2026-x', e = await setup(); assert.equal((await e.admin('/boot')).b.backup_due, false, 'ખાલી પોર્ટલનો બેકઅપ ન લેવાય');
  const t = await setup(true); assert.equal((await t.admin('/boot')).b.backup_due, true); for (const c of [t.op, t.ap, t.vw]) { assert.equal((await c('/boot')).b.backup_due, false); assert.equal((await c('/backup.zip')).s, 403); assert.equal((await c('/data/clear', { password: PW })).s, 403); }
  assert.notEqual((await t.admin('/data/clear', { password: PW })).s, 200, 'બેકઅપ વગર ન ભૂંસાય');
  const zip = new Uint8Array((await t.admin('/backup.zip')).b); await t.admin('/backup/done', {}); assert.equal((await t.admin('/boot')).b.backup_due, false, 'દિવસમાં એક જ વાર');
  const z = unzipSync(zip), data = JSON.parse(strFromU8(z['restore/data.json'])); assert.ok(z['cadre-data.xlsx'] && z['README.txt']); assert.ok(!/pw_hash|scrypt|pbkdf2/i.test(strFromU8(z['restore/data.json'])));
  const T = ['officers', 'positions', 'postings', 'orders', 'order_items', 'files', 'templates', 'charges'], snap = (d) => Object.fromEntries(T.map((k) => [k, d.all(`SELECT * FROM ${k} ORDER BY id`)])), before = snap(t.db);
  assert.equal((await t.admin('/restore', { password: PW, data })).s, 409, 'માહિતી ઉપર ન ભરાય'); assert.equal((await t.admin('/data/clear', { password: 'wrong' })).s, 400);
  assert.equal((await t.admin('/data/clear', { password: PW })).s, 200); const d = (await t.admin('/dashboard')).b; assert.deepEqual([d.officers, d.positions], [0, 0]); assert.equal((await t.admin('/districts')).b.rows.length, 34);
  // એ જ બેકઅપ તદ્દન નવા પોર્ટલમાં પણ ભરાય
  for (const n of [t, e]) { const r = await n.admin('/restore', { password: PW, data }); assert.equal(r.s, 200, r.b.error); for (const f of r.b.files) { assert.equal((await n.admin(`/restore/files/${f.id}`, z[`restore/files/${f.id}`], 'POST')).s, 200); } assert.deepEqual(snap(n.db), before); assert.equal((await n.admin('/boot')).b.user.username, 'boss'); }
});
test('Charge arrangement needed', async () => {
  const t = await base(), need = async () => (await t.vw('/positions?state=charge')).b.rows.map((r) => r.code).sort().join(''), rep = async () => (await t.op('/reports', { source: 'positions', columns: ['code'], filters: [{ field: 'charge_needed', op: 'eq', value: ['હા'] }] })).b.total;
  assert.equal(await need(), 'CD'); assert.equal(await rep(), 2); await t.op(`/positions/${t.P.C}/charge`, { officer_id: t.F.x }); assert.equal(await need(), 'D'); assert.equal(await rep(), 1);
  await t.op(`/officers/${t.F.x}/status`, { status: 'retired', date: today }); assert.equal(await need(), 'ACD', 'નિવૃત્ત થતાં પોતાની જગ્યા અને હવાલાની જગ્યા બંને આવે'); assert.equal((await t.op('/positions?state=charge')).b.rows.find((r) => r.code === 'A').last_reason, 'નિવૃત્ત');
  const r = await t.op('/positions.csv?state=charge'); assert.match(r.h.get('content-disposition'), /charge-arrangement-needed/); await t.op(`/positions/${t.P.D}/charge`, { holder: 'બહારના' }); assert.equal(await need(), 'AC');
});
test('ડેશબોર્ડ અને વિભાગ પ્રમાણે જગ્યાઓ', async () => {
  const t = await base(), D = 'મહેસૂલ વિભાગ', d = async () => (await t.vw('/dashboard')).b; await t.op(`/positions/${t.P.C}/charge`, { officer_id: t.F.x });
  let x = await d(); assert.deepEqual([x.positions, x.filled, x.waiting, x.charges, x.charge_needed], [4, 2, 1, 1, 1]); assert.deepEqual(x.districts, [{ name: 'જિલ્લો', total: 4, filled: 2, charge: 1 }]); assert.deepEqual(x.departments, [{ name: '', total: 4, filled: 2, charge: 1 }]);
  assert.equal((await t.vw('/positions/department', { department: D })).s, 403); assert.equal((await t.op('/positions/department', { department: 'નથી' })).s, 400); assert.equal((await t.op('/positions/department', { department: D, filters: { q: 'પદA' } })).b.updated, 1); assert.equal((await t.op('/positions/department', { department: D, filters: { state: 'vacant' } })).b.updated, 2);
  x = await d(); assert.deepEqual(x.departments, [{ name: D, total: 3, filled: 1, charge: 1 }, { name: '', total: 1, filled: 1, charge: 0 }]); const n = async (q) => (await t.vw(`/positions?${new URLSearchParams(q)}`)).b.rows.map((r) => r.code).join('');
  assert.equal(await n({ department: '-' }), 'B'); assert.equal(await n({ department: D, state: 'incharge' }), 'C'); assert.equal(await n({ by: 'department' }), 'ACDB');
});
test('વધારાનો હવાલો', async () => {
  const t = await base(); assert.equal((await t.vw(`/positions/${t.P.C}/charge`, { holder: 'x' })).s, 403); assert.equal((await t.op(`/positions/${t.P.A}/charge`, { officer_id: t.F.y })).s, 409, 'ભરાયેલી જગ્યાનો હવાલો નહીં');
  assert.equal((await t.op(`/positions/${t.P.C}/charge`, { officer_id: t.F.x, order_ref: 'હ/1', start_date: add(-40) })).s, 200); assert.equal((await t.op(`/positions/${t.P.C}`)).b.charge.name, 'અધિકારીx'); assert.equal((await t.op(`/officers/${t.F.x}`)).b.charges.length, 1);
  assert.equal((await t.op(`/positions/${t.P.C}/charge`, { holder: 'બહારના અધિકારી' })).s, 200); assert.equal((await t.op(`/positions/${t.P.C}`)).b.charge.name, 'બહારના અધિકારી'); assert.equal(t.db.get('SELECT COUNT(*) n FROM charges WHERE end_date IS NULL').n, 1);
  await t.admin('/moves', { officer_id: t.F.z, to_position_id: t.P.C, date: today, reason: 'ક' }); assert.equal(t.db.get('SELECT COUNT(*) n FROM charges WHERE end_date IS NULL').n, 0, 'જગ્યા ભરાય એટલે હવાલો પૂરો');
});
test('રિપોર્ટ: દરેક ફીલ્ડ, ભરેલું અને ખાલી', async () => {
  const t = await setup(true); assert.equal((await t.vw('/reports/officers')).s, 403);
  for (const s of ['officers', 'positions', 'charges', 'history']) {
    const f = (await t.op(`/reports/${s}`)).b, run = async (x) => { const r = await t.op('/reports', { source: s, ...x }); assert.equal(r.s, 200, `${s} ${JSON.stringify(x)} ${r.b.error}`); return r.b; };
    for (const { key, filled } of f.fields) { assert.equal((await run({ columns: [key], filters: [{ field: key, op: 'filled' }] })).total, filled, key); assert.equal((await run({ columns: [key], filters: [{ field: key, op: 'blank' }] })).total, f.total - filled, key); assert.equal((await run({ columns: [key], group: key })).rows.reduce((n, r) => n + r.at(-1), 0), f.total, key); }
  }
  const q = (filters) => t.op('/reports', { source: 'positions', columns: ['district', 'state'], filters }); assert.equal((await q([{ field: 'state', op: 'eq', value: ['ખાલી'] }])).b.total, 4); assert.equal((await q([{ field: 'district', op: 'eq', value: ['સુરત', 'ખેડા'] }])).b.rows.every((r) => ['સુરત', 'ખેડા'].includes(r[0])), true);
  assert.equal((await t.op('/reports', { source: 'positions', columns: ["code'; DROP TABLE officers--"] })).s, 400); assert.equal((await t.op('/reports', { source: 'matrix', columns: [] })).b.rows.length >= 34, true);
  const x = unzipSync(new Uint8Array((await t.op('/reports/export', { source: 'officers', columns: ['name', 'dob'], format: 'xlsx', lang: 'en' })).b)); assert.match(strFromU8(x['xl/worksheets/sheet1.xml']), /Date of birth/i);
});
test('આયાત: ખાલી જગ્યા, હવાલો, મંજૂર સંખ્યા; કાઢવાના નિયમ', async () => {
  const t = await setup(), H = 'name,cadre,dob,designation,office,place,district,start_date,vacancy_reason,charge,charge_order\n';
  const r = await t.op('/import', { csv: `${H}Sample One,GAS (Senior Scale),01/02/1980,Director (DRDA),Office,Himatnagar,Sabarkantha,01/04/2024,,,\n,,,Resident Additional Collector,Office,Palanpur,Banaskantha,,Retired,Sample One,X/1\nSample Two,,03/02/1980,,,,,,,,`, cadres: [{ name: 'GAS (Senior Scale)', sanctioned: 5 }] });
  assert.deepEqual([r.b.saved, r.b.count, r.b.new_positions, r.b.charges], [true, 2, 2, 1], JSON.stringify(r.b.errors)); const ps = (await t.op('/positions')).b.rows; assert.deepEqual(ps.map((p) => p.district).sort(), ['બનાસકાંઠા', 'સાબરકાંઠા'].sort()); assert.equal(ps.find((p) => !p.officer_id).charge.name, 'Sample One');
  const np = await t.op('/positions', { designation: 'કચેરી વગરનું પદ', place: 'સુરત', district: 'સુરત' }); assert.equal(np.s, 201, 'કચેરી વૈકલ્પિક'); const rp = await t.op('/reports', { source: 'positions', columns: ['post'], filters: [{ field: 'office', op: 'blank' }] }); assert.deepEqual(rp.b.rows, [['કચેરી વગરનું પદ, સુરત']]);
  assert.deepEqual((await t.admin('/dashboard')).b.scales.map((x) => [x.sanctioned, x.filled]), [[5, 1]]); assert.equal((await t.op('/import', { csv: `${H}Sample One,,01/02/1980,,,,,,,,` })).b.saved, false, 'એ જ અધિકારી બીજી વાર નહીં');
  const o = (await t.op('/officers')).b.rows, one = o.find((x) => x.name === 'Sample One').id, two = o.find((x) => x.name === 'Sample Two').id; assert.equal((await t.op(`/officers/${two}`, undefined, 'DELETE')).s, 403); assert.equal((await t.admin(`/officers/${two}`, undefined, 'DELETE')).s, 200); assert.equal((await t.admin(`/officers/${one}`)).s, 200);
});
test('અધિકારીની વિગતનું ફોર્મ', async () => {
  const t = await base(), f = { title: 'Mrs.', name: 'નમૂના', cadre: 'ગુ.વ.સે. (સિનિયર સ્કેલ)', dob: '1980-02-01', deputation: 'નમૂના વિગત', phone: '9000000001', office_phone: '9000000002', email: 'a@example.com', office_email: 'b@example.com', position_id: t.P.C, start_date: add(-30) };
  const id = (await t.op('/officers', f)).b.id, get = async (c = t.op) => (await c(`/officers/${id}`)).b, put = async (o) => t.op(`/officers/${id}`, { ...o, version: (await get()).version }, 'PUT'), x = await get();
  assert.equal(x.retire, '2038-02-28', 'જન્મના મહિનાની છેલ્લી તારીખ'); for (const k of ['title', 'deputation', 'office_phone', 'office_email']) assert.equal(x[k], f[k]);
  const v = await get(t.vw); assert.deepEqual([v.phone, v.email, v.dob, v.retire], ['••••••', '••••••', null, null]);
  for (const bad of [{ title: 'Sir' }, { office_phone: 'abc' }, { office_email: 'abc' }, { since: add(5) }, { since: '' }]) assert.equal((await put(bad)).s, 400, JSON.stringify(bad));
  assert.equal((await put({ since: add(-20) })).s, 200); const y = await get(); assert.equal(y.current.start_date, add(-20)); assert.equal(y.deputation, f.deputation, 'ન મોકલેલું ખાનું જળવાય');
  for (const [status, date] of [['deputation', add(-10)], ['active']]) assert.equal((await t.op(`/officers/${id}/status`, { status, date })).s, 200); assert.equal((await get()).current, null);
  assert.equal((await put({ position_id: t.P.C, start_date: add(-15) })).s, 400); assert.equal((await put({ position_id: t.P.C, start_date: add(-5) })).s, 200); assert.equal((await put({ since: add(-15) })).s, 400, 'આગલી પોસ્ટિંગ પહેલાં નહીં');
  assert.equal((await t.vw(`/officers/${id}`, {}, 'PUT')).s, 403);
  const csv = 'નામ,જન્મ તારીખ,ફોન\nSmt. Sample Three,05/04/1970,9000000003'; assert.equal((await t.op('/import', { csv })).b.saved, true); const o = t.db.get("SELECT * FROM officers WHERE name = 'Smt. Sample Three'"); assert.deepEqual([o.title, o.phone], ['Mrs.', '9000000003']);
});
test('ડેશબોર્ડ: અંડર સસ્પેન્શન', async () => {
  const t = await base(), set = (k, r, d = null) => t.db.run('UPDATE officers SET away_reason = ?, away_since = ? WHERE id = ?', r, d, t.F[k]), l = async () => (await t.vw('/dashboard')).b.suspended.map((f) => f.name);
  assert.deepEqual(await l(), []); set('z', 'Under Suspension W.E.F. 12/10/2023', '2023-10-12'); assert.deepEqual(await l(), ['અધિકારીz']); assert.equal((await t.op('/dashboard')).b.waiting, 0);
  set('z', 'ફરજ મોકૂફી હેઠળ'); assert.equal((await l()).length, 1); set('z', 'લાંબી રજા'); assert.equal((await l()).length, 0); set('z', 'Suspension revoked'); assert.equal((await l()).length, 0);
  const note = (k, c, v) => t.db.run(`UPDATE officers SET ${c} = ? WHERE id = ?`, v, t.F[k]); note('x', 'remarks', 'તા. 05/03/2025 થી ફરજ મોકૂફ'); assert.equal((await l()).length, 0, 'અન્ય વિગતો viewer ને ન જણાય'); let o = (await t.op('/dashboard')).b.suspended; assert.deepEqual([o.length, o[0].name, o[0].detail, o[0].remarks], [1, 'અધિકારીx', 'તા. 05/03/2025 થી ફરજ મોકૂફ', undefined]); note('x', 'remarks', 'Suspended 2015, reinstated'); assert.equal((await t.op('/dashboard')).b.suspended.length, 0);
  note('x', 'deputation', 'Under Suspension'); assert.deepEqual(await l(), ['અધિકારીx']); note('x', 'deputation', ''); t.db.run("UPDATE positions SET remarks = 'Under Suspension' WHERE id = ?", t.P.B); assert.deepEqual(await l(), ['અધિકારીy']); t.db.run("UPDATE positions SET remarks = '' WHERE id = ?", t.P.B);
  set('z', 'UNDER SUSPENSION'); await t.admin('/moves', { officer_id: t.F.z, to_position_id: t.P.C, date: today, reason: 'ક' }); assert.equal((await l()).length, 0, 'ફરી પોસ્ટિંગ મળે એટલે યાદીમાંથી નીકળે');
});
