export const IMPORT_COLUMNS = [
  ['code', 'અધિકારી કોડ', 'OFF-0001'], ['title', 'સંબોધન', 'Mr.'], ['name', 'નામ', 'નમૂના અધિકારી'], ['name_en', 'નામ (અંગ્રેજી)', 'Sample Officer'], ['cadre', 'સંવર્ગ', 'ગુ.વ.સે. (સિનિયર સ્કેલ)'], ['dob', 'જન્મ તારીખ', '15/06/1980'], ['qualification', 'લાયકાત', 'B.A.'], ['native', 'વતન', ''],
  ['scale_date', 'સ્કેલમાં નિમણૂકની તારીખ', ''], ['deemed_date', 'માની લીધેલી તારીખ (Deemed)', ''], ['joined_service', 'સેવામાં જોડાયા', '01/07/2005'], ['retire_on', 'નિવૃત્તિની તારીખ', ''], ['status', 'સ્થિતિ', ''], ['away_reason', 'પોસ્ટિંગ વગર હોવાનું કારણ', ''], ['away_since', 'પોસ્ટિંગ વગર ક્યારથી', ''], ['phone', 'અંગત મોબાઇલ નંબર', ''], ['office_phone', 'ઓફિસ મોબાઇલ નંબર', ''], ['email', 'અંગત ઇમેઇલ', ''], ['office_email', 'ઓફિસ ઇમેઇલ', ''], ['deputation', 'ડેપ્યુટેશનની વિગત', ''], ['remarks', 'અધિકારીની નોંધ', ''],
  ['position_code', 'જગ્યા કોડ', 'POST-0001'], ['designation', 'પદ', 'મદદનીશ નિયામક'], ['office', 'કચેરી', 'જિલ્લા કચેરી'], ['place', 'સ્થળ', 'નમૂનાપુર'], ['district', 'જિલ્લો', 'નમૂનાપુર'], ['department', 'વિભાગ', ''], ['post_type', 'કેડર / એક્સ-કેડર', ''], ['start_date', 'હાજર થયાની તારીખ', '01/04/2024'],
  ['vacancy_reason', 'ખાલી રહેવાનું કારણ', ''], ['charge', 'વધારાનો હવાલો કોની પાસે', ''], ['charge_order', 'હવાલાનો હુકમ', ''], ['charge_since', 'હવાલો ક્યારથી', ''], ['post_remarks', 'જગ્યાની નોંધ', ''],
].map(([key, label, sample]) => ({ key, label, sample }));
const OLD = { phone: 'ફોન', email: 'ઇમેઇલ' }; // જૂની ફાઇલનાં મથાળાં
const DATES = ['dob', 'joined_service', 'start_date', 'scale_date', 'deemed_date', 'retire_on', 'away_since', 'charge_since'];
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sep = [',', '\t', ';'].sort((a, b) => text.split('\n')[0].split(b).length - text.split('\n')[0].split(a).length)[0];
  const grid = [[]]; let cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === sep) { grid.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { grid.at(-1).push(cell); cell = ''; grid.push([]); }
    else cell += c;
  }
  grid.at(-1).push(cell);
  const n = (s) => s.normalize('NFC').trim().toLowerCase(), head = grid.shift().map(n);
  const idx = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, head.findIndex((h) => h === n(c.label) || h === c.key || h === OLD[c.key])]));
  return {
    missing: idx.name < 0 && idx.designation < 0 ? ['નામ'] : [],
    rows: grid.filter((r) => r.some((v) => v.trim())).map((r) => Object.fromEntries(IMPORT_COLUMNS.map((c) => {
      let v = (r[idx[c.key]] ?? '').trim();
      if (/^'[=+\-@]/.test(v)) v = v.slice(1);
      if (DATES.includes(c.key)) { const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v); if (m) v = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
      return [c.key, v];
    }))),
  };
}
// Excel માં ફોર્મ્યુલા તરીકે ન ચાલે તે માટે = + - @ થી શરૂ થતી કિંમત આગળ ' મૂકાય છે. BOM ગુજરાતી સાચું દેખાય તે માટે.
export const toCsv = (head, rows) => '\uFEFF' + [head, ...rows].map((r) => r.map((v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
