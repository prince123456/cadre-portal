export const IMPORT_COLUMNS = [
  { key: 'code', label: 'અધિકારી કોડ', sample: 'OFF-0001', req: true }, { key: 'name', label: 'નામ', sample: 'નમૂના અધિકારી', req: true }, { key: 'name_en', label: 'નામ (અંગ્રેજી)', sample: 'Sample Officer' },
  { key: 'cadre', label: 'સંવર્ગ', sample: 'વર્ગ-2' }, { key: 'dob', label: 'જન્મ તારીખ', sample: '15/06/1980' }, { key: 'joined_service', label: 'સેવામાં જોડાયા', sample: '01/07/2005' }, { key: 'phone', label: 'ફોન', sample: '' }, { key: 'email', label: 'ઇમેઇલ', sample: '' },
  { key: 'position_code', label: 'જગ્યા કોડ', sample: 'POST-0001' }, { key: 'designation', label: 'પદ', sample: 'મદદનીશ નિયામક' }, { key: 'office', label: 'કચેરી', sample: 'જિલ્લા કચેરી' }, { key: 'place', label: 'સ્થળ', sample: 'નમૂનાપુર' }, { key: 'district', label: 'જિલ્લો', sample: 'નમૂનાપુર' }, { key: 'start_date', label: 'હાજર થયાની તારીખ', sample: '01/04/2024' },
];
const DATES = ['dob', 'joined_service', 'start_date'];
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
  const idx = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, head.findIndex((h) => h === n(c.label) || h === c.key)]));
  return {
    missing: IMPORT_COLUMNS.filter((c) => c.req && idx[c.key] < 0).map((c) => c.label),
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
