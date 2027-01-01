import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { readUpload } from '../src/docs/upload.js'; import { fill, extractText } from '../src/docs/engine.js'; import { textToDocx, DEFAULT_TEMPLATE, ENGLISH_TEMPLATE } from '../src/docs/textdoc.js'; import { sampleData, inspect } from '../src/docs/fields.js';
const fx = (n) => new Uint8Array(readFileSync(new URL(`./fixtures/${n}`, import.meta.url)));
const A = 'નમૂના અધિકારી એક', B = 'નમૂના અધિકારી બે';
for (const k of ['docx', 'odt', 'pptx', 'odp', 'xlsx', 'ods']) test(`મૂળ લેઆઉટ: .${k} માં બંને અધિકારી ભરાય`, () => {
  const b = fx(`template.${k}`), up = readUpload(`t.${k}`, b); assert.equal(up.kind, k); assert.deepEqual(inspect(up.text).unknown, []);
  const t = extractText(fill(b, k, [], sampleData()), k);
  assert.ok(t.includes(A) && t.includes(B), t); assert.ok(t.includes('નમૂનો/1/2026')); assert.ok(!t.includes('{{'), t);
});
test('docx: કોષ્ટકની પંક્તિ અને ફકરો દરેક અધિકારી માટે ફરી છપાય', () => {
  const t = extractText(fill(fx('template.docx'), 'docx', [], sampleData()), 'docx');
  assert.match(t, /1 \| નમૂના અધિકારી એક \| .*નમૂનાપુર.* \| .*ઉદાહરણગઢ/); assert.match(t, /2 \| નમૂના અધિકારી બે/);
  assert.equal(t.match(/ની બદલી\./g).length, 2); assert.match(t, /તારીખ: 15\/01\/2026/);
});
test('ફીલ્ડ વગરનો જૂનો ઓર્ડર: લખાણ જોડીને ભરાય', () => {
  const t = extractText(fill(fx('old-order.docx'), 'docx', [{ find: 'ABC/12/2020', field: 'ઓર્ડર_નંબર' }, { find: 'શ્રી જૂના અધિકારી', field: 'અધિકારી_નામ' }, { find: 'નવું સ્થળ પુર', field: 'નવી_પોસ્ટિંગ' }], sampleData()), 'docx');
  assert.ok(t.includes(A) && t.includes(B) && t.includes('નમૂનો/1/2026') && !t.includes('જૂના અધિકારી'), t);
});
for (const k of ['doc', 'ppt', 'rtf', 'txt', 'html']) test(`લખાણ કાઢો: .${k}`, () => {
  const up = readUpload(`t.${k}`, fx(`template.${k}`)); assert.equal(up.kind, 'text'); const r = inspect(up.text);
  assert.deepEqual(r.unknown, [], up.text); assert.ok(r.known.includes('અધિકારી_નામ') && r.known.includes('નવી_પોસ્ટિંગ'), up.text); assert.ok(!up.text.includes('alert'));
  assert.ok(extractText(fill(textToDocx(up.text), 'docx', [], sampleData()), 'docx').includes(B));
});
test('મૂળ ફોર્મેટમાં ખાસ અક્ષરો સુરક્ષિત', () => {
  const d = sampleData(); d.g['વિષય'] = '<b>&"x"</b> {{ક્રમ}}'; const t = extractText(fill(textToDocx(DEFAULT_TEMPLATE), 'docx', [], d), 'docx'); assert.ok(t.includes('<b>&"x"</b> {{ક્રમ}}'));
});
test('ખોટી અને જોખમી ફાઇલ નકારાય', () => {
  assert.throws(() => readUpload('a.exe', new Uint8Array(9)), /સ્વીકારાતો નથી/); assert.throws(() => readUpload('a.pdf', strToU8('hello')), /મેળ ખાતો નથી/); assert.throws(() => readUpload('a.docx', strToU8('PK')), /મેળ/);
  assert.throws(() => readUpload('a.docx', zipSync({ 'word/document.xml': strToU8('<!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>') })), /અસુરક્ષિત/);
  assert.throws(() => readUpload('a.docx', zipSync({ 'word/document.xml': strToU8('<x/>'), 'word/vbaProject.bin': strToU8('x') })), /મેક્રો/);
  assert.throws(() => readUpload('a.docx', zipSync({ 'word/document.xml': new Uint8Array(41e6) })), /બહુ મોટી/);
});
test('English ઓર્ડર: કોષ્ટક, ક્યારથી, અને ક્યાંય ગુજરાતી નહીં', () => {
  assert.deepEqual(inspect(ENGLISH_TEMPLATE).unknown, []); const t = extractText(fill(textToDocx(ENGLISH_TEMPLATE), 'docx', [], sampleData('en')), 'docx');
  assert.match(t, /1 \| Mr\. Sample One \| Deputy Director, District Office, Sampletown \| 01\/06\/2023 \| Assistant Director, District Office, Exampleville/); assert.ok(t.includes('Mrs. Sample Two')); assert.doesNotMatch(t, /[\u0A80-\u0AFF{}]/);
});
