import { AppError, bad, nowIso, todayIST, fmtDate, postLabel, isDate } from './util.js';
import { buildData, inspect, leftInGujarati } from './docs/fields.js';
import { fill, extractText } from './docs/engine.js';
import { textToDocx } from './docs/textdoc.js';
import { sha256 } from './auth.js';
import { RETIRE } from './reports.js';

// નિવૃત્ત અથવા સેવા છોડી ગયેલા અધિકારીની બાકી નોંધ હવે બાકી ન ગણાય
export const OPEN = `((CASE WHEN i.to_position_id IS NULL THEN i.relieved_on IS NULL ELSE i.joined_on IS NULL END) AND NOT EXISTS (SELECT 1 FROM officers gone WHERE gone.id = i.officer_id AND gone.status IN ('retired','left')))`;
const POS = 'id, code, designation, office, place, district, cadre, active';

export function saveFile(db, name, mime, bytes) {
  const fid = db.insert('INSERT INTO files (name,mime,size,sha256,created_at) VALUES (?,?,?,?,?)', name, mime, bytes.length, sha256(bytes), nowIso());
  for (let i = 0, s = 0; i < bytes.length; i += 1e6, s++) db.run('INSERT INTO file_chunks (file_id,seq,data) VALUES (?,?,?)', fid, s, bytes.slice(i, i + 1e6));
  return fid;
}
export function loadFile(db, fid) {
  const f = db.get('SELECT * FROM files WHERE id = ?', fid);
  if (!f) throw new AppError(404, 'ફાઇલ મળી નથી');
  const bytes = new Uint8Array(f.size); let p = 0;
  for (const c of db.all('SELECT data FROM file_chunks WHERE file_id = ? ORDER BY seq', fid)) { const d = new Uint8Array(c.data); bytes.set(d, p); p += d.length; }
  return { ...f, bytes };
}

export function getOrder(db, oid) {
  const o = db.get(`SELECT o.*, t.name AS template_name, t.kind AS template_kind, t.lang AS template_lang, c.name AS created_name, s.name AS submitted_name, r.name AS reviewed_name,
    f.name AS file_name, f.sha256 AS file_sha256 FROM orders o JOIN templates t ON t.id = o.template_id JOIN users c ON c.id = o.created_by
    LEFT JOIN users s ON s.id = o.submitted_by LEFT JOIN users r ON r.id = o.reviewed_by LEFT JOIN files f ON f.id = o.file_id WHERE o.id = ?`, oid);
  if (!o) throw new AppError(404, 'ઓર્ડર મળ્યો નથી');
  const pos = (pid) => (pid ? db.get(`SELECT ${POS} FROM positions WHERE id = ?`, pid) : null);
  o.items = db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY seq', oid).map((i) => ({
    ...i, officer: db.get('SELECT id, code, title, name, name_en, cadre, status FROM officers WHERE id = ?', i.officer_id), from: pos(i.from_position_id), to: pos(i.to_position_id),
    // જૂની જગ્યાએ ક્યારથી: આ ઓર્ડરથી પૂરી થયેલી પોસ્ટિંગ, નહીં તો ત્યાંની છેલ્લી પોસ્ટિંગ
    since: i.from_position_id ? db.get('SELECT start_date AS d FROM postings WHERE officer_id = ? AND position_id = ? ORDER BY end_order_id IS ? DESC, end_date IS NULL DESC, start_date DESC LIMIT 1', i.officer_id, i.from_position_id, oid)?.d ?? null : null,
  }));
  return o;
}
const current = (db, officerId) => db.get('SELECT * FROM postings WHERE officer_id = ? AND end_date IS NULL', officerId);
// ડ્રાફ્ટ દરમ્યાન "હાલની જગ્યા" હંમેશાં તાજી રાખો
export const syncFrom = (db, oid) => db.run(`UPDATE order_items SET from_position_id = (SELECT position_id FROM postings p WHERE p.officer_id = order_items.officer_id AND p.end_date IS NULL) WHERE order_id = ?`, oid);

export function checkOrder(db, o) {
  const errors = [], warnings = [], E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!o.number) E('ઓર્ડર નંબર લખો');
  else if (db.get("SELECT 1 FROM orders WHERE number = ? AND id <> ? AND status <> 'cancelled'", o.number, o.id)) E(`ઓર્ડર નંબર ${o.number} પહેલેથી વપરાયો છે`);
  if (!o.items.length) E('ઓછામાં ઓછો એક અધિકારી ઉમેરો');
  if (o.mode === 'effective_date' && !isDate(o.effective_date)) E('અમલની તારીખ લખો');
  const leaving = new Set(o.items.map((i) => i.officer_id)), targets = new Map();
  for (const i of o.items) {
    const n = i.officer.name, cur = current(db, i.officer_id);
    if (i.officer.status !== 'active') E(`${n} સેવામાં સક્રિય નથી`);
    if ((cur?.position_id ?? null) !== i.from_position_id) E(`${n}ની હાલની જગ્યા બદલાઈ ગઈ છે. ઓર્ડર પાછો મોકલી ફરી તૈયાર કરો.`);
    if (!cur && !i.to_position_id) E(`${n}: નવી જગ્યા પસંદ કરો`);
    if (cur && cur.position_id === i.to_position_id) E(`${n}ની જૂની અને નવી જગ્યા એક જ છે`);
    const other = db.get(`SELECT o.id, o.number FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.officer_id = ? AND o.id <> ? AND o.status IN ('submitted','approved') AND ${OPEN}`, i.officer_id, o.id);
    if (other) E(`${n} બીજા બાકી ઓર્ડર (${other.number}) માં પણ છે`);
    if (o.mode === 'effective_date' && isDate(o.effective_date)) {
      const last = cur?.start_date ?? db.get('SELECT MAX(end_date) AS d FROM postings WHERE officer_id = ?', i.officer_id).d;
      if (last && o.effective_date < last) E(`${n}: અમલની તારીખ હાલની પોસ્ટિંગની તારીખ (${fmtDate(last)}) પહેલાંની છે`);
    }
    if (!i.to_position_id) { W(`${n} આ ઓર્ડર પછી પોસ્ટિંગની રાહમાં રહેશે`); continue; }
    if (targets.has(i.to_position_id)) E(`${n} અને ${targets.get(i.to_position_id)} માટે એક જ નવી જગ્યા પસંદ થઈ છે`);
    targets.set(i.to_position_id, n);
    if (!i.to.active) E(`${postLabel(i.to)}: આ જગ્યા બંધ છે`);
    const clash = db.get(`SELECT o.number FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.to_position_id = ? AND o.id <> ? AND o.status IN ('submitted','approved') AND ${OPEN}`, i.to_position_id, o.id);
    if (clash) E(`${postLabel(i.to)}: આ જગ્યા બીજા બાકી ઓર્ડર (${clash.number}) માં અપાઈ છે`);
    const occ = db.get('SELECT p.officer_id, f.name FROM postings p JOIN officers f ON f.id = p.officer_id WHERE p.position_id = ? AND p.end_date IS NULL', i.to_position_id);
    if (occ && !leaving.has(occ.officer_id)) {
      const out = db.get(`SELECT o.number FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.officer_id = ? AND o.status = 'approved' AND ${OPEN}`, occ.officer_id);
      if (out) W(`${postLabel(i.to)} પર હાલ ${occ.name} છે. તેઓ ઓર્ડર ${out.number} મુજબ ખસે પછી જ ${n} ત્યાં મુકાશે.`);
      else E(`${postLabel(i.to)} પર હાલ ${occ.name} છે. તેમની બદલી પણ આ ઓર્ડરમાં ઉમેરો.`);
    }
    if (!occ && o.mode === 'effective_date' && isDate(o.effective_date)) {
      const d = db.get('SELECT MAX(end_date) AS d FROM postings WHERE position_id = ?', i.to_position_id).d;
      if (d && d > o.effective_date) E(`${postLabel(i.to)}: આ જગ્યા ${fmtDate(d)} સુધી ભરાયેલી હતી, અમલની તારીખ તે પછીની રાખો`);
    }
  }
  if (o.mode === 'effective_date' && isDate(o.effective_date)) {
    if (o.effective_date < o.order_date) W('અમલની તારીખ ઓર્ડરની તારીખ પહેલાંની છે');
    if (o.effective_date < todayIST()) W('અમલની તારીખ વીતી ગઈ છે. મંજૂરી મળતાં જ બદલી લાગુ થશે.');
  }
  if (o.template_lang === 'en') { const left = leftInGujarati(orderData(db, o, 'en')); if (left.length) W(`English ઓર્ડરમાં આ લખાણ ગુજરાતીમાં છે: ${left.slice(0, 5).join(' / ')}`); }
  for (const i of o.items) {
    const held = db.all('SELECT p.* FROM charges h JOIN positions p ON p.id = h.position_id WHERE h.officer_id = ? AND h.end_date IS NULL', i.officer_id);
    if (held.length && i.from) W(`${i.officer.name} પાસેનો વધારાનો હવાલો પણ આ બદલીથી પૂરો થશે: ${held.map(postLabel).join('; ')}`);
  }
  const vacated = o.items.filter((i) => i.from && !targets.has(i.from.id)).map((i) => ({ position: i.from, officer: i.officer.name }));
  const filled = o.items.filter((i) => i.from && targets.has(i.from.id)).map((i) => ({ position: i.from, officer: i.officer.name, by: targets.get(i.from.id) }));
  return { errors, warnings, vacated, filled };
}

// પદ, કચેરી, સ્થળ વગેરેનાં અંગ્રેજી નામ "સંચાલન" ની યાદીઓમાંથી
const english = (db) => { const m = new Map(db.all("SELECT gu, en FROM terms WHERE en <> ''").map((r) => [r.gu, r.en])); return (v) => m.get(v) ?? v; };
const orderData = (db, o, lang) => buildData(o, o.items, lang === 'en' ? english(db) : undefined);
export const templateBytes = (db, t) => (t.kind === 'text' ? textToDocx(t.body) : loadFile(db, t.file_id).bytes);
export const outKind = (t) => (t.kind === 'text' ? 'docx' : t.kind);
export function renderTemplate(db, t, data) {
  return fill(templateBytes(db, t), outKind(t), JSON.parse(t.mappings), data);
}
export const templateText = (db, t) => (t.kind === 'text' ? JSON.parse(t.mappings).reduce((s, m) => s.split(m.find).join(`{{${m.field}}}`), t.body) : extractText(loadFile(db, t.file_id).bytes, t.kind, JSON.parse(t.mappings)));
export function checkTemplate(db, t) {
  const r = inspect(templateText(db, t)), errors = [];
  if (r.unknown.length) errors.push(`ફોર્મેટમાં અજાણ્યાં ફીલ્ડ છે: ${r.unknown.join(', ')}`);
  if (!r.known.some((k) => k.startsWith('અધિકારી_નામ'))) errors.push('ફોર્મેટમાં {{અધિકારી_નામ}} ફીલ્ડ નથી');
  if (!r.known.some((k) => /^નવ/.test(k))) errors.push('ફોર્મેટમાં નવી જગ્યાનું એક પણ ફીલ્ડ નથી, જેમ કે {{નવી_પોસ્ટિંગ}}');
  return { ...r, errors };
}
export function renderOrder(db, o) {
  const t = db.get('SELECT * FROM templates WHERE id = ?', o.template_id), kind = outKind(t);
  const safe = (o.number || `draft-${o.id}`).replace(/[^\p{L}\p{M}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '');
  return { bytes: renderTemplate(db, t, orderData(db, o, t.lang)), kind, name: `transfer-order-${safe}.${kind}` };
}

const complete = (db, oid) => {
  if (!db.get(`SELECT 1 FROM order_items i WHERE i.order_id = ? AND ${OPEN}`, oid)) db.run("UPDATE orders SET status = 'completed', apply_error = '' WHERE id = ?", oid);
};
// અમલની તારીખ આવી ગઈ હોય તેવા મંજૂર ઓર્ડર લાગુ કરે. ગમે તેટલી વાર ચલાવો, અસર એક જ વાર થાય.
export function applyDue(db, audit) {
  const n = applyOrders(db, audit); retireDue(db, audit); return n;
}
// નિવૃત્તિની તારીખ સુધી અધિકારી ફરજ પર; બીજા દિવસથી તેમની જગ્યા અને તેમની પાસેના વધારાના હવાલા આપમેળે ખાલી.
function retireDue(db, audit) {
  const R = RETIRE('f');
  for (const f of db.all(`SELECT f.id, f.name, ${R} AS d, c.id AS posting, c.position_id FROM officers f LEFT JOIN postings c ON c.officer_id = f.id AND c.end_date IS NULL
    WHERE f.status IN ('active','deputation') AND ${R} < ? AND f.retire_done IS NOT ${R} AND (c.id IS NULL OR c.start_date <= ${R})`, todayIST())) db.tx(() => {
    if (f.posting) db.run("UPDATE postings SET end_date = ?, end_reason = 'નિવૃત્ત' WHERE id = ?", f.d, f.posting);
    db.run("UPDATE charges SET end_date = MAX(?, COALESCE(start_date, '')), end_reason = 'નિવૃત્ત' WHERE officer_id = ? AND end_date IS NULL", f.d, f.id);
    db.run("UPDATE officers SET status = 'retired', retire_done = ?, version = version + 1 WHERE id = ?", f.d, f.id);
    for (const o of db.all("SELECT DISTINCT o.id FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.officer_id = ? AND o.status = 'approved' AND o.mode = 'relieve_join'", f.id)) complete(db, o.id);
    const p = f.position_id && db.get('SELECT * FROM positions WHERE id = ?', f.position_id);
    audit('status', 'officer', f.id, p ? `${f.name}: ${fmtDate(f.d)} ના રોજ નિવૃત્ત, જગ્યા આપમેળે ખાલી થઈ: ${postLabel(p)}` : `${f.name}: ${fmtDate(f.d)} ના રોજ નિવૃત્ત`, { date: f.d });
  });
}
function applyOrders(db, audit) {
  let n = 0;
  for (const o of db.all("SELECT * FROM orders WHERE status = 'approved' AND mode = 'effective_date' AND effective_date <= ? ORDER BY effective_date, id", todayIST())) {
    try {
      db.tx(() => {
        const items = db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY seq', o.id), d = o.effective_date;
        for (const i of items) {
          const cur = current(db, i.officer_id), f = db.get('SELECT name, status FROM officers WHERE id = ?', i.officer_id);
          if ((cur?.position_id ?? null) !== i.from_position_id || f.status !== 'active') throw new AppError(409, `${f.name}ની સ્થિતિ મંજૂરી પછી બદલાઈ છે`);
          if (cur) db.run("UPDATE postings SET end_date = ?, end_order_id = ?, end_reason = 'બદલી' WHERE id = ?", d, o.id, cur.id);
        }
        for (const i of items) {
          if (i.to_position_id) {
            assertVacant(db, i.to_position_id, d);
            db.run('INSERT INTO postings (officer_id,position_id,start_date,start_order_id) VALUES (?,?,?,?)', i.officer_id, i.to_position_id, d, o.id);
          }
          db.run('UPDATE order_items SET relieved_on = ?, joined_on = ? WHERE id = ?', d, i.to_position_id ? d : null, i.id);
        }
        complete(db, o.id);
        audit('apply', 'order', o.id, `ઓર્ડર ${o.number} અમલમાં આવ્યો (${items.length} અધિકારી)`);
      });
      n++;
    } catch (e) {
      const m = e instanceof AppError ? e.message : 'અમલ થઈ શક્યો નથી';
      if (!(e instanceof AppError)) console.error('applyDue', o.id, e);
      if (m !== o.apply_error) db.tx(() => { db.run('UPDATE orders SET apply_error = ? WHERE id = ?', m, o.id); audit('apply_failed', 'order', o.id, `ઓર્ડર ${o.number}: ${m}`); });
    }
  }
  return n;
}
export function assertVacant(db, pid, d) {
  const p = db.get('SELECT * FROM positions WHERE id = ?', pid);
  if (!p) throw new AppError(404, 'જગ્યા મળી નથી');
  if (!p.active) throw new AppError(409, `${postLabel(p)}: આ જગ્યા બંધ છે`);
  const occ = db.get('SELECT f.name FROM postings x JOIN officers f ON f.id = x.officer_id WHERE x.position_id = ? AND x.end_date IS NULL', pid);
  if (occ) throw new AppError(409, `${postLabel(p)} પર હજી ${occ.name} છે`);
  const last = db.get('SELECT MAX(end_date) AS d FROM postings WHERE position_id = ?', pid).d;
  if (last && d < last) throw bad(`આ જગ્યા ${fmtDate(last)} સુધી ભરાયેલી હતી. તે પછીની તારીખ લખો.`);
  return p;
}
export function relieve(db, o, i, d) {
  if (i.officer.status !== 'active') throw new AppError(409, `${i.officer.name} સેવામાં સક્રિય નથી`);
  if (o.status !== 'approved' || o.mode !== 'relieve_join') throw new AppError(409, 'આ ઓર્ડરમાં છૂટા થવાની નોંધ ન કરી શકાય');
  if (i.relieved_on) throw new AppError(409, 'છૂટા થવાની નોંધ થઈ ચૂકી છે');
  const cur = current(db, i.officer_id);
  if (!cur || cur.position_id !== i.from_position_id) throw new AppError(409, 'અધિકારીની હાલની જગ્યા ઓર્ડર સાથે મેળ ખાતી નથી');
  if (d < cur.start_date) throw bad(`છૂટા થવાની તારીખ ${fmtDate(cur.start_date)} પહેલાંની ન હોઈ શકે`);
  db.run("UPDATE postings SET end_date = ?, end_order_id = ?, end_reason = 'બદલી' WHERE id = ?", d, o.id, cur.id);
  db.run('UPDATE order_items SET relieved_on = ? WHERE id = ?', d, i.id);
  complete(db, o.id);
}
export function join(db, o, i, d) {
  if (i.officer.status !== 'active') throw new AppError(409, `${i.officer.name} સેવામાં સક્રિય નથી`);
  if (o.status !== 'approved' || o.mode !== 'relieve_join' || !i.to_position_id) throw new AppError(409, 'આ ઓર્ડરમાં હાજર થવાની નોંધ ન કરી શકાય');
  if (i.joined_on) throw new AppError(409, 'હાજર થવાની નોંધ થઈ ચૂકી છે');
  if (i.from_position_id && !i.relieved_on) throw new AppError(409, 'પહેલાં જૂની જગ્યાએથી છૂટા થવાની નોંધ કરો');
  const last = db.get('SELECT MAX(end_date) AS d FROM postings WHERE officer_id = ?', i.officer_id).d;
  if (last && d < last) throw bad(`હાજર થવાની તારીખ ${fmtDate(last)} પહેલાંની ન હોઈ શકે`);
  assertVacant(db, i.to_position_id, d);
  db.run('INSERT INTO postings (officer_id,position_id,start_date,start_order_id) VALUES (?,?,?,?)', i.officer_id, i.to_position_id, d, o.id);
  db.run('UPDATE order_items SET joined_on = ? WHERE id = ?', d, i.id);
  complete(db, o.id);
}
