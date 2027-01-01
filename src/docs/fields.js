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
  { key: 'હાલની_જગ્યાએ_ક્યારથી', alias: 'old_since', label: 'હાલની જગ્યાએ ક્યારથી', item: true },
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

const GU = /[\u0A80-\u0AFF]/;
// Shri, Smt., Dr. નામમાં પહેલેથી હોય તો સંબોધન બીજી વાર ન લખાય
const withTitle = (f) => { const n = f.name_en || f.name; return f.title && !GU.test(n) && !/^(shri|smt|kum|miss|mrs?|ms|dr|lt)[.\s]/i.test(n) ? `${f.title} ${n}` : n; };
/** order + items (DB પંક્તિઓ) -> ફીલ્ડની કિંમતો. en = (ગુજરાતી) => English આપો તો પદ, કચેરી, સ્થળ અને નામ અંગ્રેજીમાં. */
export function buildData(order, items, en) {
  const byDate = order.mode === 'effective_date', t = en ?? ((v) => v), eff = fmtDate(order.effective_date);
  const post = (p) => (!en ? postLabel(p) : [...new Set([t(p.designation), t(p.office), t(p.place)].filter(Boolean)), p.district && p.district !== p.place && `Dist. ${t(p.district)}`].filter(Boolean).join(', '));
  const W = en ? { effect: byDate ? `from ${eff}` : 'from the date of joining the new post', joining: 'From the date of joining', wait: 'Awaiting posting', next: 'Services placed at the disposal of Government for further orders', vacant: 'Vacant' }
    : { effect: byDate ? `તા. ${eff} થી` : 'છૂટા થઈ નવી જગ્યાએ હાજર થયાની તારીખથી', joining: 'હાજર થયાની તારીખથી', wait: 'પોસ્ટિંગની રાહમાં', next: 'હવે પછીના હુકમની રાહમાં', vacant: 'ખાલી' };
  const g = {
    'ઓર્ડર_નંબર': order.number, 'ઓર્ડર_તારીખ': fmtDate(order.order_date), 'વિષય': order.subject, 'નોંધ': order.note, 'અમલ': W.effect, 'અમલ_તારીખ': byDate ? eff : W.joining,
    'સહી_નામ': order.signatory_name, 'સહી_હોદ્દો': order.signatory_post, 'નકલ_રવાના': order.copies_to, 'કુલ_અધિકારી': String(items.length),
  };
  const name = (f) => (en ? withTitle(f) : f.name), v = (x) => t(x) || '-';
  const rows = items.map((it, i) => {
    const repl = it.from && items.find((o) => o.to && o.to.id === it.from.id);
    return {
      'ક્રમ': String(i + 1), 'અધિકારી_નામ': name(it.officer), 'અધિકારી_નામ_અંગ્રેજી': it.officer.name_en, 'અધિકારી_કોડ': it.officer.code, 'સંવર્ગ': t(it.officer.cadre),
      'જૂની_પોસ્ટિંગ': it.from ? post(it.from) : W.wait, 'જૂનું_પદ': v(it.from?.designation), 'જૂની_કચેરી': v(it.from?.office),
      'જૂનું_સ્થળ': v(it.from?.place), 'જૂનો_જિલ્લો': v(it.from?.district), 'હાલની_જગ્યાએ_ક્યારથી': fmtDate(it.since) || '-',
      'નવી_પોસ્ટિંગ': it.to ? post(it.to) : W.next, 'નવું_પદ': v(it.to?.designation), 'નવી_કચેરી': v(it.to?.office),
      'નવું_સ્થળ': v(it.to?.place), 'નવો_જિલ્લો': v(it.to?.district),
      'જૂની_જગ્યાએ': !it.from ? '-' : repl ? name(repl.officer) : W.vacant, 'શેરો': it.remarks,
    };
  });
  return { g, rows };
}
// English ઓર્ડરમાં ગુજરાતીમાં રહી જતું લખાણ
export const leftInGujarati = ({ g, rows }) => [...new Set([g['વિષય'], g['નોંધ'], g['સહી_નામ'], g['સહી_હોદ્દો'], g['નકલ_રવાના'], ...rows.flatMap((r) => [r['અધિકારી_નામ'], r['જૂની_પોસ્ટિંગ'], r['નવી_પોસ્ટિંગ'], r['શેરો']])].filter((v) => GU.test(v ?? '')))];
export function sampleData(lang) {
  if (lang === 'en') {
    const Q = (d, place) => ({ id: place, designation: d, office: 'District Office', place, district: place });
    return buildData({ number: 'SAMPLE/1/2026', order_date: '2026-01-15', subject: 'Transfer of officers', note: 'Sample note', mode: 'effective_date', effective_date: '2026-01-20', signatory_name: 'Sample Signatory', signatory_post: 'Director', copies_to: 'Officers concerned\nSelect file' },
      [{ officer: { title: 'Mr.', name: 'Sample One', code: 'S-1', cadre: 'Class 1' }, from: Q('Deputy Director', 'Sampletown'), to: Q('Assistant Director', 'Exampleville'), since: '2023-06-01', remarks: '' }, { officer: { title: 'Mrs.', name: 'Sample Two', code: 'S-2', cadre: 'Class 1' }, from: Q('Executive Officer', 'Demopur'), to: Q('Deputy Director', 'Sampletown'), since: '2022-04-15', remarks: '' }], (x) => x);
  }
  const P = (n) => ({ id: n, designation: ['નાયબ નિયામક', 'મદદનીશ નિયામક', 'કાર્યપાલક અધિકારી'][n - 1], office: 'જિલ્લા કચેરી', place: ['નમૂનાપુર', 'ઉદાહરણગઢ', 'કલ્પનાનગર'][n - 1], district: ['નમૂનાપુર', 'ઉદાહરણગઢ', 'કલ્પનાનગર'][n - 1] });
  return buildData({ number: 'નમૂનો/1/2026', order_date: '2026-01-15', subject: 'અધિકારીઓની બદલી', note: 'નમૂનાની નોંધ', mode: 'effective_date', effective_date: '2026-01-20', signatory_name: 'નમૂના સહીકર્તા', signatory_post: 'નિયામક', copies_to: 'સંબંધિત અધિકારીઓ\nપસંદગી ફાઇલ' },
    [{ officer: { name: 'નમૂના અધિકારી એક', name_en: 'Sample One', code: 'S-1', cadre: 'વર્ગ-1' }, from: P(1), to: P(2), since: '2023-06-01', remarks: '' },
      { officer: { name: 'નમૂના અધિકારી બે', name_en: 'Sample Two', code: 'S-2', cadre: 'વર્ગ-1' }, from: P(3), to: P(1), since: '2022-04-15', remarks: '' }]);
}
