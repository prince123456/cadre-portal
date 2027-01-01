import test from 'node:test'; import assert from 'node:assert/strict'; import { base, add } from './helper.js';
test('English ફોર્મેટ: યાદીનાં અંગ્રેજી નામ અને જૂની જગ્યાએ ક્યારથી', async () => {
  const t = await base(), en = (await t.op('/templates')).b.rows.find((r) => r.lang === 'en'); assert.ok(en);
  for (const [k, gu, e] of [['type', 'પદA', 'Post A'], ['type', 'પદC', 'Post C'], ['office', 'કચેરી', 'Office'], ['place', 'સ્થળA', 'Place A'], ['place', 'સ્થળC', 'Place C'], ['district', 'જિલ્લો', 'District']]) t.db.run('UPDATE terms SET en = ? WHERE kind = ? AND gu = ?', e, k, gu);
  const id = (await t.mk([['x', 'C']], { template_id: en.id, subject: 'Transfer' })).b.id, text = async () => (await t.op(`/orders/${id}/document?as=text`)).b.text; let o = (await t.op(`/orders/${id}`)).b; assert.equal(o.items[0].since, add(-100)); assert.ok(o.check.warnings.some((w) => w.includes('અધિકારીx')), 'અંગ્રેજી નામ બાકી');
  t.db.run("UPDATE officers SET name_en = 'Officer X', title = 'Mr.' WHERE id = ?", t.F.x); o = (await t.op(`/orders/${id}`)).b; assert.ok(!o.check.warnings.some((w) => w.startsWith('English')));
  const d = add(-100).split('-').reverse().join('/'), tx = await text(); assert.ok(tx.includes(`Mr. Officer X | Post A, Office, Place A, Dist. District | ${d} | Post C, Office, Place C, Dist. District`), tx); assert.doesNotMatch(tx, /[\u0A80-\u0AFF]/);
  await t.op(`/orders/${id}/submit`, {}); await t.approve(id); assert.equal((await t.op(`/orders/${id}`)).b.items[0].since, add(-100), 'અમલ પછી પણ એ જ તારીખ');
});
