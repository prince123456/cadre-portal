import { fmtDate, postLabel } from '../util.js';

// ઓર્ડર ફોર્મેટમાં વાપરી શકાય તેવાં ફીલ્ડ. item:true એટલે દરેક અધિકારી માટે ફરી છપાય.
export const FIELDS = [
  { key: 'ઓર્ડર_નંબર', alias: 'order_no', label: 'ઓર્ડર નંબર' },
  { key: 'ઓર્ડર_તારીખ', alias: 'order_date', label: 'ઓર્ડરની તારીખ' },
  { key: 'વિષય', alias: 'subject', label: 'વિષય' },
  { key: 'અમલ', alias: 'effect', label: 'અમલ ક્યારથી (વાક્ય)' },
  { key: 'અમલ_તારીખ', alias: 'effective_date', label: 'અમલની તારીખ' },
  { key: 'નોંધ', alias: 'note', label: 'ઓર્ડરની નોંધ / શરત' },
  { key: 'સહી_નામ', alias: 'signatory_name', label: 'સહી કરનારનું નામ' },
  { key: 'સહી_હોદ્દો', alias: 'signatory_post', label: 'સહી કરનારનો હોદ્દો' },
  { key: 'નકલ_રવાના', alias: 'copies_to', label: 'નકલ રવાના' },
  { key: 'કુલ_અધિકારી', alias: 'total', label: 'કુલ અધિકારીઓ' },
  { key: 'ક્રમ', alias: 'sr', label: 'ક્રમ', item: true },
  { key: 'અધિકારી_નામ', alias: 'officer_name', label: 'અધિકારીનું નામ', item: true },
  { key: 'અધિકારી_નામ_અંગ્રેજી', alias: 'officer_name_en', label: 'નામ (અંગ્રેજી)', item: true },
  { key: 'અધિકારી_કોડ', alias: 'officer_code', label: 'અધિકારી કોડ', item: true },
  { key: 'સંવર્ગ', alias: 'cadre', label: 'સંવર્ગ', item: true },
  { key: 'જૂની_પોસ્ટિંગ', alias: 'old_posting', label: 'જૂની પોસ્ટિંગ (પૂરી)', item: true },
  { key: 'જૂનું_પદ', alias: 'old_post', label: 'જૂનું પદ', item: true },
  { key: 'જૂની_કચેરી', alias: 'old_office', label: 'જૂની કચેરી', item: true },
  { key: 'જૂનું_સ્થળ', alias: 'old_place', label: 'જૂનું સ્થળ', item: true },
  { key: 'જૂનો_જિલ્લો', alias: 'old_district', label: 'જૂનો જિલ્લો', item: true },
  { key: 'નવી_પોસ્ટિંગ', alias: 'new_posting', label: 'નવી પોસ્ટિંગ (પૂરી)', item: true },
  { key: 'નવું_પદ', alias: 'new_post', label: 'નવું પદ', item: true },
  { key: 'નવી_કચેરી', alias: 'new_office', label: 'નવી કચેરી', item: true },
  { key: 'નવું_સ્થળ', alias: 'new_place', label: 'નવું સ્થળ', item: true },
  { key: 'નવો_જિલ્લો', alias: 'new_district', label: 'નવો જિલ્લો', item: true },
  { key: 'જૂની_જગ્યાએ', alias: 'replacement', label: 'જૂની જગ્યાએ કોણ આવે છે', item: true },
  { key: 'શેરો', alias: 'remarks', label: 'શેરો', item: true },
];
const norm = (s) => s.normalize('NFC').trim().replace(/[\s\u200c\u200d]+/g, '_').toLowerCase();
const INDEX = new Map(FIELDS.flatMap((f) => [[norm(f.key), f], [f.alias, f]]));
export const lookup = (name) => INDEX.get(norm(name)) ?? null;
export const PLACEHOLDER = /\{\{\s*([^{}]{1,60}?)\s*\}\}/g;

export function inspect(text) {
  const known = new Set(), unknown = new Set();
  for (const m of text.matchAll(PLACEHOLDER)) { const f = lookup(m[1]); f ? known.add(f.key) : unknown.add(m[1]); }
  return { known: [...known], unknown: [...unknown], hasItem: [...known].some((k) => lookup(k).item) };
}

// order + items (DB પંક્તિઓ) -> ફીલ્ડની કિંમતો
export function buildData(order, items) {
  const g = {
    'ઓર્ડર_નંબર': order.number, 'ઓર્ડર_તારીખ': fmtDate(order.order_date), 'વિષય': order.subject, 'નોંધ': order.note,
    'અમલ': order.mode === 'effective_date' ? `તા. ${fmtDate(order.effective_date)} થી` : 'છૂટા થઈ નવી જગ્યાએ હાજર થયાની તારીખથી',
    'અમલ_તારીખ': order.mode === 'effective_date' ? fmtDate(order.effective_date) : 'હાજર થયાની તારીખથી',
    'સહી_નામ': order.signatory_name, 'સહી_હોદ્દો': order.signatory_post, 'નકલ_રવાના': order.copies_to, 'કુલ_અધિકારી': String(items.length),
  };
  const rows = items.map((it, i) => {
    const repl = it.from && items.find((o) => o.to && o.to.id === it.from.id);
    return {
      'ક્રમ': String(i + 1), 'અધિકારી_નામ': it.officer.name, 'અધિકારી_નામ_અંગ્રેજી': it.officer.name_en, 'અધિકારી_કોડ': it.officer.code, 'સંવર્ગ': it.officer.cadre,
      'જૂની_પોસ્ટિંગ': it.from ? postLabel(it.from) : 'પોસ્ટિંગની રાહમાં', 'જૂનું_પદ': it.from?.designation ?? '-', 'જૂની_કચેરી': it.from?.office ?? '-',
      'જૂનું_સ્થળ': it.from?.place ?? '-', 'જૂનો_જિલ્લો': it.from?.district ?? '-',
      'નવી_પોસ્ટિંગ': it.to ? postLabel(it.to) : 'હવે પછીના હુકમની રાહમાં', 'નવું_પદ': it.to?.designation ?? '-', 'નવી_કચેરી': it.to?.office ?? '-',
      'નવું_સ્થળ': it.to?.place ?? '-', 'નવો_જિલ્લો': it.to?.district ?? '-',
      'જૂની_જગ્યાએ': !it.from ? '-' : repl ? repl.officer.name : 'ખાલી', 'શેરો': it.remarks,
    };
  });
  return { g, rows };
}
export function sampleData() {
  const P = (n) => ({ id: n, designation: ['નાયબ નિયામક', 'મદદનીશ નિયામક', 'કાર્યપાલક અધિકારી'][n - 1], office: 'જિલ્લા કચેરી', place: ['નમૂનાપુર', 'ઉદાહરણગઢ', 'કલ્પનાનગર'][n - 1], district: ['નમૂનાપુર', 'ઉદાહરણગઢ', 'કલ્પનાનગર'][n - 1] });
  return buildData({ number: 'નમૂનો/1/2026', order_date: '2026-01-15', subject: 'અધિકારીઓની બદલી', note: 'નમૂનાની નોંધ', mode: 'effective_date', effective_date: '2026-01-20', signatory_name: 'નમૂના સહીકર્તા', signatory_post: 'નિયામક', copies_to: 'સંબંધિત અધિકારીઓ\nપસંદગી ફાઇલ' },
    [{ officer: { name: 'નમૂના અધિકારી એક', name_en: 'Sample One', code: 'S-1', cadre: 'વર્ગ-1' }, from: P(1), to: P(2), remarks: '' },
      { officer: { name: 'નમૂના અધિકારી બે', name_en: 'Sample Two', code: 'S-2', cadre: 'વર્ગ-1' }, from: P(3), to: P(1), remarks: '' }]);
}
