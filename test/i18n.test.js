import test from 'node:test';
import assert from 'node:assert/strict';
import { EN } from '../web/en.js';
import { keys } from '../scripts/i18n-keys.js';

test('દરેક ગુજરાતી લખાણનો અંગ્રેજી અનુવાદ છે', () => {
  // માહિતી, SQL, ફોર્મેટનાં ફીલ્ડ અને નમૂના અનુવાદમાં નથી આવતા
  const sample = /^(UPDATE |SELECT |INSERT |CASE |# |કેડર પોર્ટલનો બેકઅપ \/)|^ખાલી - હવાલો: $|^[^ ]*_[^ ]*$|^નમૂન(ો\/|ાપુર|ાની નોંધ$|ા )|વર્ગ-|પસંદગી ફાઇલ/, only = new Set(['ગુજરાતી', 'નાયબ નિયામક', 'મદદનીશ નિયામક', 'કાર્યપાલક અધિકારી', 'જિલ્લા કચેરી', 'ઉદાહરણગઢ', 'કલ્પનાનગર', 'અધિકારીઓની બદલી', 'નિયામક', ', જિ. {}', '{} થી {}{}']);
  assert.deepEqual([...keys().keys()].filter((k) => !EN[k] && !sample.test(k) && !only.has(k)), []);
});
test('અનુવાદમાં ખાલી જગ્યાઓની સંખ્યા સરખી છે', () => {
  const n = (s) => (s.match(/\{\d?\}/g) ?? []).length;
  for (const [k, v] of Object.entries(EN)) { assert.ok(v, k); assert.equal(n(k), n(v), k); }
});
