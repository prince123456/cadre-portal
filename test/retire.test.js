import test from 'node:test'; import assert from 'node:assert/strict';
import { base, setup, add, today } from './helper.js';
// 58 વર્ષ પૂરાં થાય તે મહિનાની છેલ્લી તારીખ ગઈ કાલ કે તે પહેલાં આવે તેવી જન્મ તારીખ
const monthEnd = (n) => { const [y, m] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 0)).toISOString().slice(0, 10); }, dobFor = (end) => `${+end.slice(0, 4) - 58}-${end.slice(5, 7)}-10`;
test('નિવૃત્તિ તારીખ પછી જગ્યા આપમેળે ખાલી', async () => {
  const t = await base(), last = monthEnd(0), set = (k, v, x) => t.db.run(`UPDATE officers SET ${k} = ? WHERE id = ?`, v, t.F[x]), off = async (k) => (await t.op(`/officers/${t.F[k]}`)).b;
  t.db.run('UPDATE postings SET start_date = ?', add(-400));
  assert.equal((await t.op(`/positions/${t.P.C}/charge`, { officer_id: t.F.x, start_date: add(-60) })).s, 200);
  set('dob', dobFor(last), 'x'); set('dob', dobFor(monthEnd(1)), 'y'); // x ગયા મહિને, y આ મહિનાના અંતે (આજે છેલ્લો દિવસ હોય તો પણ ફરજ પર)
  assert.equal(await t.vac(), 'ACD'); const x = await off('x'); assert.deepEqual([x.status, x.current, x.history[0].end_date, x.history[0].end_reason, x.charges.length], ['retired', null, last, 'નિવૃત્ત', 0]);
  assert.equal((await off('y')).status, 'active'); const p = (await t.op(`/positions/${t.P.A}`)).b; assert.equal(p.vacant_since, last); assert.equal(p.last_officer, 'અધિકારીx');
  const n = () => t.db.get("SELECT COUNT(*) n FROM audit_log WHERE username = 'system' AND entity = 'officer'").n; assert.equal(n(), 1); t.api.applyDue(); assert.equal(n(), 1, 'એક જ વાર');
  // મુદત વધારો: ફરી સક્રિય કરેલા અધિકારી ફરી નિવૃત્ત ન થાય
  assert.equal((await t.op(`/officers/${t.F.x}/status`, { status: 'active' })).s, 200); assert.equal((await off('x')).status, 'active'); assert.equal((await t.op(`/officers/${t.F.x}/posting`, { position_id: t.P.A, start_date: today })).s, 200); assert.equal((await off('x')).current.position_id, t.P.A);
});
test('જાતે નિવૃત્ત કરીને ફરી સક્રિય કરેલા અધિકારી', async () => {
  const t = await base(), st = (b) => t.op(`/officers/${t.F.z}/status`, b); assert.equal((await st({ status: 'retired' })).s, 200); t.db.run('UPDATE officers SET dob = ? WHERE id = ?', dobFor(monthEnd(0)), t.F.z); assert.equal((await st({ status: 'active' })).s, 200); assert.equal((await t.op(`/officers/${t.F.z}`)).b.status, 'active');
});
test('બાકી ઓર્ડર દરમ્યાન નિવૃત્તિ', async () => {
  const t = await base(), id = (await t.mk([['x', 'C'], ['z', 'D']], { mode: 'relieve_join' })).b.id; t.db.run('UPDATE postings SET start_date = ?', add(-400)); await t.op(`/orders/${id}/submit`, {}); await t.approve(id);
  const [ix, iz] = (await t.op(`/orders/${id}`)).b.items; t.db.run('UPDATE officers SET dob = ? WHERE id = ?', dobFor(monthEnd(0)), t.F.x);
  assert.equal(await t.vac(), 'ACD'); assert.equal((await t.op(`/orders/${id}/items/${ix.id}/relieve`, { date: today })).s, 409); assert.equal((await t.op(`/positions/${t.P.C}`)).b.pending, null, 'જગ્યા બીજા માટે ખુલ્લી');
  assert.equal((await t.op(`/orders/${id}/items/${iz.id}/join`, { date: today })).s, 200); assert.equal((await t.op(`/orders/${id}`)).b.status, 'completed');
});
test('ડેમો માહિતીમાં કોઈ આપમેળે નિવૃત્ત ન થાય', async () => { const t = await setup(true); await t.op('/officers'); assert.equal(t.db.get("SELECT COUNT(*) n FROM officers WHERE status <> 'active'").n, 0); });
