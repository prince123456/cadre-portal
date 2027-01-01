import test from 'node:test'; import assert from 'node:assert/strict'; import { unzipSync, strFromU8 } from 'fflate'; import { base, setup, add } from './helper.js';
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 1, 2, 3), form = (o, bytes = PNG, name = 'સ્કેન.png') => { const f = new FormData(); for (const [k, v] of Object.entries({ kind: 'transfer', number: 'N/1', order_date: add(-5), officers: '[]', ...o })) f.set(k, v); f.set('file', new File([bytes], name)); return f; };
test('સ્કેન કરેલા ઓર્ડર: અપલોડ, શોધ, ઓર્ડર અને અધિકારીના પાના પર, કાઢવું', async () => {
  const t = await base(), oid = (await t.mk([['x', 'C']])).b.id, r = await t.op('/scans', form({ officers: JSON.stringify([t.F.x, t.F.y, t.F.x]), subject: 'બદલી' })); assert.equal(r.s, 201, r.b.error); const sid = r.b.id;
  let l = (await t.op('/scans?q=' + encodeURIComponent('અધિકારીy'))).b; assert.equal(l.total, 1); assert.deepEqual(l.rows[0].officers.map((f) => f.id), [t.F.x, t.F.y]); assert.equal((await t.op('/scans?kind=posting')).b.total, 0);
  assert.equal((await t.op(`/orders/${oid}`)).b.scans[0].id, sid); assert.equal((await t.op(`/officers/${t.F.x}`)).b.scans[0].number, 'N/1'); assert.equal((await t.op(`/officers/${t.F.z}`)).b.scans.length, 0);
  assert.deepEqual((await t.ap(`/scans/${sid}/file`)).b, PNG);
  for (const p of ['/scans', `/scans/${sid}/file`]) assert.equal((await t.vw(p)).s, 403); assert.equal((await t.vw(`/officers/${t.F.x}`)).b.scans, undefined); assert.equal((await t.ap('/scans', form({}))).s, 403);
  assert.equal((await t.op('/scans', form({}, PNG, 'a.pdf'))).s, 400, 'નામ અને પ્રકાર મેળ ન ખાય'); assert.equal((await t.op('/scans', form({}, PNG, 'a.exe'))).s, 400); assert.equal((await t.op('/scans', form({ number: '' }))).s, 400); assert.equal((await t.op('/scans', form({ officers: '[999]' }))).s, 404); assert.equal(t.db.get('SELECT COUNT(*) n FROM files').n, 1, 'ભૂલ થાય તો ફાઇલ ન રહે');
  assert.equal((await t.op(`/scans/${sid}`, { kind: 'posting', number: 'N/7', officers: [t.F.z] }, 'PUT')).s, 200); l = (await t.op('/scans')).b.rows[0]; assert.deepEqual([l.kind, l.number, l.officers[0].id], ['posting', 'N/7', t.F.z]);
  assert.equal((await t.admin(`/officers/${t.F.z}`, undefined, 'DELETE')).s, 200); assert.equal((await t.op('/scans')).b.rows[0].officers.length, 0);
  assert.equal((await t.op(`/scans/${sid}`, undefined, 'DELETE')).s, 403); assert.equal((await t.admin(`/scans/${sid}`, undefined, 'DELETE')).s, 200); assert.equal(t.db.get('SELECT COUNT(*) n FROM files').n, 0);
});
test('સ્કેન બેકઅપમાં જાય અને પાછા આવે; જૂનો બેકઅપ પણ ચાલે', async () => {
  const t = await base(), sid = (await t.op('/scans', form({ officers: `[${t.F.x}]` }))).b.id, zip = unzipSync((await t.admin('/backup.zip')).b), data = JSON.parse(strFromU8(zip['restore/data.json'])), password = 'Shiyalo-2026-x';
  const n = await setup(), r = await n.admin('/restore', { password, data: structuredClone(data) }); assert.equal(r.s, 200, r.b.error); for (const f of r.b.files) assert.equal((await n.admin(`/restore/files/${f.id}`, zip[`restore/files/${f.id}`])).s, 200);
  assert.deepEqual((await n.admin(`/scans/${sid}/file`)).b, PNG); assert.equal((await n.admin(`/officers/${t.F.x}`)).b.scans.length, 1);
  delete data.tables.scans; delete data.tables.scan_officers; data.schema = 5; data.tables.templates = data.tables.templates.filter((h) => h.lang === 'gu'); for (const h of data.tables.templates) delete h.lang; const o = await setup(), q = await o.admin('/restore', { password, data }); assert.equal(q.s, 200, q.b.error); assert.equal((await o.admin('/scans')).b.total, 0); assert.deepEqual((await o.admin('/templates')).b.rows.map((h) => h.lang).sort(), ['en', 'gu']);
  await t.admin('/backup/done', {}); await t.admin('/data/clear', { password }); assert.equal((await t.op('/scans')).b.total, 0);
});
