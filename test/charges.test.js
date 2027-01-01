import test from 'node:test'; import assert from 'node:assert/strict'; import { base, add, today } from './helper.js';
const give = (t, k, b) => t.op(`/positions/${t.P[k]}/charge`, b), list = async (t, q = '') => (await t.op(`/charges?${q}`)).b.rows;
test('Charge Arrangement: બદલીના ઓર્ડરથી હવાલો આપમેળે છૂટે, તારીખ હાથે સુધરે', async () => {
  const t = await base(); await give(t, 'C', { officer_id: t.F.x, order_ref: 'હ/1', start_date: add(-40) }); await give(t, 'D', { officer_id: t.F.y, start_date: add(-20) });
  let l = await list(t); assert.deepEqual(l.map((h) => [h.name, h.designation, h.start_date, h.end_date]), [['અધિકારીx', 'પદC', add(-40), null], ['અધિકારીy', 'પદD', add(-20), null]]); assert.match(l[0].own, /^પદA/);
  // x ની બદલી D પર: x નો C નો હવાલો છૂટે, અને D ભરાતાં y નો હવાલો છૂટે
  const id = (await t.mk([['x', 'D']])).b.id; assert.ok((await t.op(`/orders/${id}`)).b.check.warnings.some((w) => w.includes('પદC'))); await t.op(`/orders/${id}/submit`, {}); await t.approve(id);
  assert.equal((await list(t)).length, 0); l = await list(t, 'state=ended'); const C = l.find((h) => h.designation === 'પદC'), D = l.find((h) => h.designation === 'પદD');
  assert.deepEqual([C.end_date, C.end_reason, C.end_order_id, C.end_order_number], [today, 'બદલી', id, 'N/1']); assert.deepEqual([D.end_date, D.end_reason, D.end_order_id], [today, 'જગ્યા ભરાઈ', id]);
  assert.equal((await t.op(`/officers/${t.F.x}`)).b.past_charges.length, 1); assert.equal((await t.op(`/positions/${t.P.C}`)).b.past_charges[0].name, 'અધિકારીx');
  const put = (i, b, who = t.op) => who(`/charges/${i}`, b, 'PUT');
  assert.equal((await put(C.id, { start_date: add(-40), end_date: add(-2), order_ref: 'હ/1' })).s, 200); let h = (await list(t, 'state=ended')).find((r) => r.id === C.id); assert.deepEqual([h.end_date, h.end_reason, h.end_order_id], [add(-2), 'બદલી', id], 'હાથે તારીખ, ઓર્ડર એ જ');
  assert.equal((await put(C.id, { start_date: add(-40), end_date: add(-50) })).s, 400); assert.equal((await put(C.id, { end_date: add(1) })).s, 400); assert.equal((await put(C.id, {}, t.vw)).s, 403);
  assert.equal((await put(D.id, { start_date: add(-20), end_date: '' })).s, 409, 'ભરાયેલી જગ્યાનો હવાલો ફરી ચાલુ ન થાય'); assert.equal((await put(C.id, { start_date: add(-40), end_date: '' })).s, 200); h = (await list(t))[0]; assert.deepEqual([h.id, h.end_reason, h.end_order_id], [C.id, '', null]);
  assert.equal((await put(C.id, { start_date: add(-40), end_date: add(-1), end_ref: 'છ/9' })).s, 200); h = (await list(t, 'state=all&q=' + encodeURIComponent('છ/9')))[0]; assert.deepEqual([h.id, h.end_reason, h.end_ref], [C.id, 'હાથે નોંધ્યું', 'છ/9']);
  assert.equal((await t.vw('/charges')).s, 200); assert.equal((await t.vw('/charges.csv')).s, 403); assert.match(new TextDecoder().decode((await t.op('/charges.csv?state=all')).b), /છ\/9/);
});
test('બીજા હવાલાના હુકમથી પહેલો હવાલો એ જ તારીખે છૂટે; છૂટા થાય ત્યારે પણ', async () => {
  const t = await base(); await give(t, 'C', { officer_id: t.F.x, start_date: add(-40) }); await give(t, 'C', { officer_id: t.F.y, start_date: add(-10), order_ref: 'હ/2' });
  let h = (await list(t, 'state=ended'))[0]; assert.deepEqual([h.name, h.end_date, h.end_reason, h.end_ref], ['અધિકારીx', add(-10), 'હવાલો બીજાને સોંપાયો', 'હ/2']);
  const id = (await t.mk([['y', 'D']], { mode: 'relieve_join' })).b.id; await t.op(`/orders/${id}/submit`, {}); await t.approve(id); assert.equal((await list(t)).length, 1, 'છૂટા થયા પહેલાં હવાલો ચાલુ');
  const it = (await t.op(`/orders/${id}`)).b.items[0]; assert.equal((await t.op(`/orders/${id}/items/${it.id}/relieve`, { date: add(-1) })).s, 200); h = (await list(t, 'state=ended'))[0]; assert.deepEqual([h.name, h.end_date, h.end_order_id], ['અધિકારીy', add(-1), id]);
});
