import { bad, str, date, oneOf, todayIST, fmtDate } from './util.js';

// 58 વર્ષ પૂરાં થાય તે મહિનાનો છેલ્લો દિવસ; અલગ તારીખ લખી હોય તો તે
export const RETIRE = (f) => `COALESCE(date(CAST(SUBSTR(${f}.dob,1,4) + 58 AS TEXT) || SUBSTR(${f}.dob,5,3) || '-01', '+1 month', '-1 day'), ${f}.retire_on)`;
const full = (t) => `${t}.designation || CASE WHEN ${t}.office <> '' THEN ', ' || ${t}.office ELSE '' END || CASE WHEN ${t}.place <> '' AND INSTR(${t}.office, ${t}.place) = 0 THEN ', ' || ${t}.place ELSE '' END`;
const HOLDER = "COALESCE(g.name, h.holder)", charge = (x) => `(SELECT ${x} FROM charges h LEFT JOIN officers g ON g.id = h.officer_id WHERE h.position_id = p.id AND h.end_date IS NULL)`;

// રિપોર્ટનાં બધાં ફીલ્ડ અહીં છે. નવું ફીલ્ડ ઉમેરવા માત્ર એક લીટી ઉમેરો: [કી, નામ, પ્રકાર, SQL, પહેલેથી પસંદ].
// પ્રકાર: text, list (યાદીમાંથી), date, num
const STATUS = { active: 'સેવામાં સક્રિય', deputation: 'પ્રતિનિયુક્તિ પર', retired: 'નિવૃત્ત', left: 'સેવા સમાપ્ત' };
const pick = (col, map) => `CASE ${col} ${Object.entries(map).map(([k, v]) => `WHEN '${k}' THEN '${v}'`).join(' ')} END`;
const years = (col) => `CASE WHEN ${col} IS NOT NULL AND ${col} <= '@today' THEN CAST(SUBSTR('@today',1,4) AS INTEGER) - CAST(SUBSTR(${col},1,4) AS INTEGER) - (SUBSTR('@today',6) < SUBSTR(${col},6)) END`;
const HELD = 'LEFT JOIN postings c';
export const SOURCES = {
  officers: { label: 'અધિકારીઓ', order: 'f.name, f.id', from: () => `officers f ${HELD} ON c.officer_id = f.id AND c.end_date IS NULL LEFT JOIN positions p ON p.id = c.position_id`, fields: [
    ['code', 'અધિકારી કોડ', 'text', 'f.code', 1], ['title', 'સંબોધન', 'list', 'f.title'], ['name', 'નામ', 'text', 'f.name', 1], ['name_en', 'નામ (અંગ્રેજી)', 'text', 'f.name_en'], ['designation', 'પદ', 'list', 'p.designation', 1], ['office', 'કચેરી', 'list', 'p.office', 1], ['place', 'સ્થળ', 'list', 'p.place'], ['district', 'જિલ્લો', 'list', 'p.district', 1],
    ['post', 'પૂરું પદનામ', 'text', full('p')], ['department', 'વિભાગ', 'list', 'p.department'], ['position_code', 'જગ્યા કોડ', 'text', 'p.code'], ['since', 'હાલની જગ્યાએ ક્યારથી', 'date', 'c.start_date', 1], ['years_here', 'હાલની જગ્યાએ વર્ષ', 'num', years('c.start_date')], ['cadre', 'સંવર્ગ', 'list', 'f.cadre'], ['status', 'સ્થિતિ', 'list', pick('f.status', STATUS)],
    ['qualification', 'લાયકાત', 'text', 'f.qualification'], ['native', 'વતન', 'list', 'f.native'], ['scale_date', 'સ્કેલમાં નિમણૂકની તારીખ', 'date', 'f.scale_date'], ['deemed_date', 'માની લીધેલી તારીખ (Deemed)', 'date', 'f.deemed_date'], ['retire_on', 'નિવૃત્તિની તારીખ', 'date', RETIRE('f')], ['away_reason', 'પોસ્ટિંગ વગર હોવાનું કારણ', 'text', 'f.away_reason'], ['away_since', 'પોસ્ટિંગ વગર ક્યારથી', 'date', 'f.away_since'], ['charges', 'વધારાનો હવાલો', 'text', `(SELECT GROUP_CONCAT(${full('x')}, ' / ') FROM charges h JOIN positions x ON x.id = h.position_id WHERE h.officer_id = f.id AND h.end_date IS NULL)`],
    ['dob', 'જન્મ તારીખ', 'date', 'f.dob'], ['age', 'ઉંમર (વર્ષ)', 'num', years('f.dob')], ['joined_service', 'સેવામાં જોડાયા', 'date', 'f.joined_service'], ['service', 'સેવાનાં વર્ષ', 'num', years('f.joined_service')], ['deputation', 'ડેપ્યુટેશનની વિગત', 'text', 'f.deputation'], ['phone', 'અંગત મોબાઇલ નંબર', 'text', 'f.phone'], ['office_phone', 'ઓફિસ મોબાઇલ નંબર', 'text', 'f.office_phone'], ['email', 'અંગત ઇમેઇલ', 'text', 'f.email'], ['office_email', 'ઓફિસ ઇમેઇલ', 'text', 'f.office_email'], ['remarks', 'નોંધ', 'text', 'f.remarks'],
    ['moves', 'અત્યાર સુધીની પોસ્ટિંગ', 'num', '(SELECT COUNT(*) FROM postings x WHERE x.officer_id = f.id)']] },
  positions: { label: 'જગ્યાઓ', order: 'p.district, p.place, p.designation, p.id', from: () => `positions p ${HELD} ON c.position_id = p.id AND c.end_date IS NULL LEFT JOIN officers f ON f.id = c.officer_id`, fields: [
    ['code', 'જગ્યા કોડ', 'text', 'p.code', 1], ['designation', 'પદ', 'list', 'p.designation', 1], ['office', 'કચેરી', 'list', 'p.office', 1], ['place', 'સ્થળ', 'list', 'p.place'], ['district', 'જિલ્લો', 'list', 'p.district', 1], ['post', 'પૂરું પદનામ', 'text', full('p')], ['cadre', 'સંવર્ગ', 'list', 'p.cadre'], ['department', 'વિભાગ', 'list', 'p.department'], ['post_type', 'કેડર / એક્સ-કેડર', 'list', 'p.post_type'],
    ['state', 'જગ્યાની સ્થિતિ', 'list', "CASE WHEN p.active = 0 THEN 'બંધ' WHEN c.id IS NULL THEN 'ખાલી' ELSE 'ભરાયેલી' END", 1], ['officer', 'હાલના અધિકારી', 'text', 'f.name', 1], ['officer_code', 'અધિકારી કોડ', 'text', 'f.code'], ['phone', 'અધિકારીનો ફોન', 'text', 'f.phone'], ['since', 'અધિકારી ક્યારથી', 'date', 'c.start_date'],
    ['vacant_since', 'ખાલી ક્યારથી', 'date', 'CASE WHEN c.id IS NULL THEN (SELECT MAX(end_date) FROM postings x WHERE x.position_id = p.id) END'], ['last', 'છેલ્લા અધિકારી', 'text', '(SELECT g.name FROM postings x JOIN officers g ON g.id = x.officer_id WHERE x.position_id = p.id AND x.end_date IS NOT NULL ORDER BY x.end_date DESC, x.id DESC LIMIT 1)'], ['vacancy_reason', 'ખાલી રહેવાનું કારણ', 'text', 'p.vacancy_reason'], ['charge_needed', 'Charge arrangement needed', 'list', `CASE WHEN p.active = 1 AND c.id IS NULL AND ${charge('h.id')} IS NULL THEN 'હા' ELSE 'ના' END`], ['charge', 'વધારાનો હવાલો કોની પાસે', 'text', charge(HOLDER)], ['charge_order', 'હવાલાનો હુકમ', 'text', charge('h.order_ref')], ['charge_since', 'હવાલો ક્યારથી', 'date', charge('h.start_date')], ['remarks', 'નોંધ', 'text', 'p.remarks']] },
  charges: { label: 'વધારાનો હવાલો', order: 'h.end_date IS NOT NULL, h.start_date, h.id', from: () => 'charges h JOIN positions p ON p.id = h.position_id LEFT JOIN officers g ON g.id = h.officer_id LEFT JOIN postings c ON c.officer_id = g.id AND c.end_date IS NULL LEFT JOIN positions o ON o.id = c.position_id', fields: [
    ['holder', 'હવાલો સંભાળનાર', 'text', HOLDER, 1], ['own', 'મૂળ જગ્યા', 'text', full('o'), 1], ['post', 'વધારાના હવાલાની જગ્યા', 'text', full('p'), 1], ['designation', 'પદ', 'list', 'p.designation'], ['district', 'જિલ્લો', 'list', 'p.district', 1], ['department', 'વિભાગ', 'list', 'p.department'], ['order_ref', 'હવાલાનો હુકમ', 'text', 'h.order_ref', 1], ['start_date', 'હવાલો ક્યારથી', 'date', 'h.start_date', 1], ['months', 'કેટલા મહિનાથી', 'num', "CAST((julianday(COALESCE(h.end_date, '@today')) - julianday(h.start_date)) / 30.44 AS INTEGER)"], ['state', 'હવાલાની સ્થિતિ', 'list', "CASE WHEN h.end_date IS NULL THEN 'ચાલુ' ELSE 'પૂરો' END", 1], ['end_date', 'હવાલો પૂરો થયો તે તારીખ', 'date', 'h.end_date'], ['end_reason', 'કેમ છૂટ્યો', 'list', 'h.end_reason'], ['end_order', 'છોડ્યાનો હુકમ', 'text', "COALESCE((SELECT number FROM orders x WHERE x.id = h.end_order_id), h.end_ref)"]] },
  history: { label: 'બદલીનો ઇતિહાસ', order: 'COALESCE(i.joined_on, i.relieved_on, i.effective_date, i.order_date) DESC, i.seq DESC, i.id DESC', from: (mv) => mv, fields: [
    ['name', 'અધિકારી', 'text', 'f.name', 1], ['code', 'અધિકારી કોડ', 'text', 'f.code'], ['kind', 'પ્રકાર', 'list', "CASE i.mode WHEN 'direct' THEN 'સીધો ફેરફાર' ELSE 'ઓર્ડર' END", 1], ['number', 'ઓર્ડર નંબર', 'text', 'i.number', 1], ['order_date', 'ઓર્ડર તારીખ', 'date', 'i.order_date', 1],
    ['from_designation', 'જૂનું પદ', 'list', 'a.designation', 1], ['from_office', 'જૂની કચેરી', 'list', 'a.office'], ['from_place', 'જૂનું સ્થળ', 'list', 'a.place'], ['from_district', 'જૂનો જિલ્લો', 'list', 'a.district', 1],
    ['to_designation', 'નવું પદ', 'list', 'b.designation', 1], ['to_office', 'નવી કચેરી', 'list', 'b.office'], ['to_place', 'નવું સ્થળ', 'list', 'b.place'], ['to_district', 'નવો જિલ્લો', 'list', 'b.district', 1],
    ['relieved_on', 'છૂટા થયા', 'date', 'i.relieved_on'], ['joined_on', 'હાજર થયા', 'date', 'i.joined_on', 1], ['reason', 'કારણ', 'text', 'i.reason']] },
};
const LIST = [...Object.entries(SOURCES).map(([key, v]) => [key, v.label]), ['matrix', 'જિલ્લાવાર મુખ્ય જગ્યાઓ']];
const OPS = { text: ['has', 'eq'], list: ['eq', 'ne'], date: ['range'], num: ['range'] };
export function reports(db, moveFrom) {
  const src = (k) => { const s = SOURCES[oneOf(k, Object.keys(SOURCES), 'રિપોર્ટ')], today = todayIST(); return { ...s, sql: s.from(moveFrom), f: new Map(s.fields.map(([key, label, type, sql, on]) => [key, { key, label, type, sql: sql.replaceAll('@today', today), on: !!on }])) }; };
  const field = (s, k) => { const f = typeof k === 'string' && s.f.get(k); if (!f) throw bad('આ ફીલ્ડ રિપોર્ટમાં નથી'); return f; };
  const blank = (f) => `(${f.sql} IS NULL OR ${f.sql} = '')`;
  /** જિલ્લાવાર મુખ્ય જગ્યાઓ: દરેક જિલ્લો એક પંક્તિ, "દરેક જિલ્લામાં એક જ" પદ કૉલમમાં */
  function matrix() {
    const types = db.all("SELECT gu FROM terms WHERE kind = 'type' AND single = 1 AND active = 1 ORDER BY id").map((t) => t.gu), at = new Map(), sum = types.map(() => [0, 0]);
    for (const p of db.all(`SELECT p.designation, p.district, f.name, c.start_date, ${charge(HOLDER)} AS charge FROM positions p ${HELD} ON c.position_id = p.id AND c.end_date IS NULL LEFT JOIN officers f ON f.id = c.officer_id WHERE p.active = 1`)) at.set(`${p.district}|${p.designation}`, p);
    const rows = db.all("SELECT gu FROM terms WHERE kind = 'district' AND active = 1 ORDER BY en").map(({ gu }) => [gu, ...types.map((t, i) => { const p = at.get(`${gu}|${t}`); if (!p) return null; sum[i][p.name ? 0 : 1]++; return p.name ? `${p.name} (${fmtDate(p.start_date)})` : p.charge ? `ખાલી - હવાલો: ${p.charge}` : 'ખાલી'; })]);
    rows.push(['ભરાયેલી', ...sum.map((x) => x[0])], ['ખાલી', ...sum.map((x) => x[1])]);
    return { label: 'જિલ્લાવાર મુખ્ય જગ્યાઓ', total: rows.length - 2, cols: ['જિલ્લો', ...types].map((label, i) => ({ key: `c${i}`, label, type: 'text' })), rows };
  }
  /** દરેક ફીલ્ડ કેટલી નોંધમાં ભરેલું છે અને કેટલીમાં ખાલી */
  function fields(k) {
    if (k === 'matrix') return { source: k, sources: LIST, total: 0, fields: [] };
    const s = src(k), list = [...s.f.values()], total = db.get(`SELECT COUNT(*) n FROM ${s.sql}`).n, n = {};
    for (const f of list) n[f.key] = db.get(`SELECT COUNT(*) n FROM ${s.sql} WHERE NOT ${blank(f)}`).n;
    return { source: k, sources: LIST, total, fields: list.map(({ sql, ...f }) => ({ ...f, filled: n[f.key], options: f.type === 'list' ? db.all(`SELECT DISTINCT ${sql} AS v FROM ${s.sql} WHERE NOT ${blank({ sql })} ORDER BY 1 LIMIT 1000`).map((r) => r.v) : undefined })) };
  }
  function run(b, max = 100000) {
    if (b.source === 'matrix') return matrix();
    const s = src(b.source), w = [], p = [];
    if (!Array.isArray(b.filters ?? []) || (b.filters ?? []).length > 40) throw bad('ખોટી વિનંતી');
    for (const x of b.filters ?? []) {
      const f = field(s, x?.field), op = oneOf(x.op, ['filled', 'blank', ...OPS[f.type]], 'શરત');
      if (op === 'blank') w.push(blank(f)); else if (op === 'filled') w.push(`NOT ${blank(f)}`);
      else if (op === 'range') for (const [v, c] of [[x.from, '>='], [x.to, '<=']]) {
        if (v === undefined || v === null || v === '') continue;
        if (f.type === 'date') p.push(date(v, f.label)); else { if (!Number.isFinite(Number(v))) throw bad(`${f.label}: સંખ્યા લખો`); p.push(Number(v)); }
        w.push(`${f.sql} ${c} ?`);
      } else if (Array.isArray(x.value)) { const v = x.value.slice(0, 1000).map((y) => str(y, f.label, { max: 200 })).filter(Boolean); if (v.length) { w.push(op === 'ne' ? `(${f.sql} IS NULL OR ${f.sql} NOT IN (SELECT value FROM json_each(?)))` : `${f.sql} IN (SELECT value FROM json_each(?))`); p.push(JSON.stringify(v)); }
      } else { const v = str(x.value, f.label, { max: 200 }); if (!v) continue; if (op === 'has') { w.push(`${f.sql} LIKE ? ESCAPE '\\'`); p.push(`%${v.replace(/[\\%_]/g, '\\$&')}%`); } else if (op === 'eq') { w.push(`${f.sql} = ?`); p.push(v); } else { w.push(`(${f.sql} IS NULL OR ${f.sql} <> ?)`); p.push(v); } }
    }
    const where = w.length ? `WHERE ${w.join(' AND ')}` : '', total = db.get(`SELECT COUNT(*) n FROM ${s.sql} ${where}`, ...p).n;
    if (b.group) {
      const g = field(s, b.group), rows = db.all(`SELECT NULLIF(${g.sql}, '') AS v, COUNT(*) AS n FROM ${s.sql} ${where} GROUP BY 1 ORDER BY n DESC, 1`, ...p);
      return { label: s.label, total, cols: [{ key: g.key, label: g.label, type: g.type }, { key: 'n', label: 'સંખ્યા', type: 'num' }], rows: rows.slice(0, max).map((r) => [r.v, r.n]) };
    }
    if (!Array.isArray(b.columns) || !b.columns.length || b.columns.length > 40) throw bad('ઓછામાં ઓછું એક ફીલ્ડ પસંદ કરો');
    const cols = [...new Set(b.columns)].map((k) => field(s, k)), sort = b.sort ? `${field(s, b.sort).sql} ${b.desc ? 'DESC' : 'ASC'}, ` : '';
    const rows = db.all(`SELECT ${cols.map((f, i) => `${f.sql} AS c${i}`).join(', ')} FROM ${s.sql} ${where} ORDER BY ${sort}${s.order} LIMIT ?`, ...p, max);
    return { label: s.label, total, cols: cols.map(({ key, label, type }) => ({ key, label, type })), rows: rows.map((r) => cols.map((_, i) => r[`c${i}`] ?? null)) };
  }
  return { fields, run };
}
