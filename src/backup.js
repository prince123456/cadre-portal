import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate';
import { AppError, bad, nowIso, todayIST } from './util.js';
import { MIGRATIONS } from './schema.js';
import { ENGLISH_TEMPLATE, ENGLISH_NAME } from './docs/textdoc.js';
import { loadFile } from './orders.js';
import { sha256 } from './auth.js';
import { toXlsx } from './xlsx.js';

// ક્રમ મહત્વનો છે: જે કોષ્ટક પર બીજું આધાર રાખે તે પહેલાં. પાસવર્ડ, સેશન અને લોગિનની ભૂલો બેકઅપમાં જતી નથી.
const TABLES = ['terms', 'users', 'files', 'templates', 'positions', 'officers', 'orders', 'order_items', 'postings', 'charges', 'direct_moves', 'scans', 'scan_officers', 'audit_log'], LATER = ['scans', 'scan_officers']; // LATER: જૂના બેકઅપમાં આ કોષ્ટક નથી હોતાં
const setting = (db, k) => db.get('SELECT value FROM settings WHERE key = ?', k)?.value ?? null;
export const setSetting = (db, k, v) => db.run('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', k, String(v));
const missingFiles = (db) => db.all('SELECT id, name, size, sha256 FROM files f WHERE size > 0 AND NOT EXISTS (SELECT 1 FROM file_chunks c WHERE c.file_id = f.id) ORDER BY id');
export const hasData = (db) => ['positions', 'officers', 'orders', 'scans'].some((t) => db.get(`SELECT 1 FROM ${t} LIMIT 1`));
export const backupDue = (db) => hasData(db) && setting(db, 'backup_day') !== todayIST();
export const backupState = (db) => ({ last: setting(db, 'backup_at'), due: backupDue(db), empty: !hasData(db), missing_files: missingFiles(db) });
export const noteBackup = (db) => { setSetting(db, 'backup_day', todayIST()); setSetting(db, 'backup_at', nowIso()); };

const README = `કેડર પોર્ટલનો બેકઅપ / Cadre Portal backup

cadre-data.xlsx  : Excel માં ખોલીને જોવા માટે બધી માહિતી / all data, readable in Excel
restore/         : માહિતી પાછી ભરવા માટે / used to restore the portal

પાછું ભરવા: ખાલી પોર્ટલમાં "સંચાલન > બેકઅપ" માં આ ZIP ફાઇલ ખોલ્યા વગર પસંદ કરો.
To restore: in an empty portal, open Manage > Backup and choose this ZIP file as it is.

આમાં અધિકારીઓની અંગત માહિતી છે. સુરક્ષિત જગ્યાએ રાખો. / Contains personal data. Keep it safe.
`;
/** ZIP ધીમે ધીમે બને છે, તેથી ઘણી ફાઇલો હોય તો પણ સર્વરની મેમરી ભરાતી નથી. */
export function backupStream(db, sheets) {
  const data = JSON.stringify({ app: 'cadre-portal', schema: MIGRATIONS.length, at: nowIso(), tables: Object.fromEntries(TABLES.map((t) => [t, db.all(`SELECT * FROM ${t} ORDER BY id`).map((r) => { if (t === 'users') delete r.pw_hash; return r; })])) });
  const parts = [['README.txt', () => strToU8('\uFEFF' + README)], ['cadre-data.xlsx', () => toXlsx(sheets()), 1], ['restore/data.json', () => strToU8(data)],
    ...db.all('SELECT id FROM files ORDER BY id').map((f) => [`restore/files/${f.id}`, () => loadFile(db, f.id).bytes, 1])];
  let i = 0;
  return new ReadableStream({
    start(ctl) { this.zip = new Zip((e, chunk, last) => { if (e) return ctl.error(e); if (chunk.length) ctl.enqueue(chunk); if (last) ctl.close(); }); },
    pull() {
      if (i === parts.length) { i++; this.zip.end(); return; } if (i > parts.length) return;
      const [name, make, stored] = parts[i++], f = stored ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 6 });
      f.mtime = new Date(); this.zip.add(f); f.push(make(), true);
    },
  });
}

/** પહેલું પગલું: ખાલી પોર્ટલમાં બધાં કોષ્ટક ભરો. ફાઇલો પછી એક-એક કરીને putFile થી આવે છે. */
export function restoreTables(db, b, me) {
  if (b?.tables) for (const t of LATER) b.tables[t] ??= [];
  if (b?.app !== 'cadre-portal' || !b.tables || TABLES.some((t) => !Array.isArray(b.tables[t]))) throw bad('આ કેડર પોર્ટલની બેકઅપ ફાઇલ નથી');
  if (!(b.schema <= MIGRATIONS.length)) throw bad('આ બેકઅપ પોર્ટલના નવા સંસ્કરણનો છે');
  return db.tx(() => {
    if (hasData(db)) throw new AppError(409, 'પોર્ટલમાં પહેલેથી માહિતી છે. બેકઅપ માત્ર ખાલી પોર્ટલમાં ભરી શકાય.');
    const now = db.all('SELECT * FROM users'), hash = new Map(now.map((u) => [u.username.toLowerCase(), u])), meRow = now.find((u) => u.id === me.id);
    const seen = new Set(db.all('SELECT at, username, summary FROM audit_log').map((r) => `${r.at}|${r.username}|${r.summary}`));
    for (const t of ['sessions', 'file_chunks', 'templates', 'files', 'terms', 'users']) db.run(`DELETE FROM ${t}`);
    const n = {};
    for (const t of TABLES) {
      const cols = new Set(db.all(`SELECT name FROM pragma_table_info('${t}')`).map((c) => c.name)); n[t] = 0;
      for (let r of b.tables[t]) {
        if (!r || typeof r !== 'object') throw bad('આ કેડર પોર્ટલની બેકઅપ ફાઇલ નથી');
        r = Object.fromEntries(Object.entries(r).filter(([k, v]) => cols.has(k) && (v === null || ['string', 'number'].includes(typeof v))));
        if (t === 'users') { const old = hash.get(String(r.username).toLowerCase()); r.pw_hash = old?.pw_hash ?? '!'; r.must_change = old ? old.must_change : 1; if (old?.id === me.id) { r.role = 'admin'; r.active = 1; } }
        if (t === 'audit_log') { if (seen.has(`${r.at}|${r.username}|${r.summary}`)) continue; delete r.id; }
        const k = Object.keys(r); db.run(`INSERT INTO ${t} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, ...Object.values(r)); n[t]++;
      }
    }
    // English ફોર્મેટ આવ્યા પહેલાંના બેકઅપમાં તે ન હોય
    if (b.schema < 6) db.run("INSERT INTO templates (name,kind,lang,body,created_at) VALUES (?,'text','en',?,?)", ENGLISH_NAME, ENGLISH_TEMPLATE, nowIso());
    // હાલના એડમિન બેકઅપમાં ન હોય તો પણ તેમનો પ્રવેશ રહે
    if (!db.get('SELECT 1 FROM users WHERE username = ?', meRow.username)) db.run("INSERT INTO users (username,name,role,pw_hash,must_change,created_at) VALUES (?,?,'admin',?,0,?)", meRow.username, meRow.name, meRow.pw_hash, meRow.created_at);
    return { officers: n.officers, positions: n.positions, orders: n.orders, files: missingFiles(db) };
  });
}
export function putFile(db, fid, bytes) {
  const f = missingFiles(db).find((x) => x.id === fid); if (!f) throw new AppError(409, 'આ ફાઇલ પહેલેથી છે');
  if (bytes.length !== f.size || sha256(bytes) !== f.sha256) throw bad('બેકઅપની ફાઇલ બદલાયેલી અથવા તૂટેલી છે');
  db.tx(() => { for (let i = 0, s = 0; i < bytes.length; i += 1e6, s++) db.run('INSERT INTO file_chunks (file_id,seq,data) VALUES (?,?,?)', fid, s, bytes.slice(i, i + 1e6)); });
  return missingFiles(db).length;
}
/** અધિકારીઓ, જગ્યાઓ અને ઓર્ડર કાઢો. યુઝર, પદના પ્રકાર, જિલ્લા, ઓર્ડર ફોર્મેટ અને ઓડિટ લોગ રહે છે. */
export function clearData(db) {
  for (const t of ['scan_officers', 'scans', 'charges', 'order_items', 'direct_moves', 'postings', 'orders']) db.run(`DELETE FROM ${t}`);
  const keep = '(SELECT file_id FROM templates WHERE file_id IS NOT NULL)'; db.run(`DELETE FROM file_chunks WHERE file_id NOT IN ${keep}`); db.run(`DELETE FROM files WHERE id NOT IN ${keep}`);
  db.run('DELETE FROM positions'); db.run('DELETE FROM officers'); db.run("DELETE FROM terms WHERE kind IN ('office','place')");
}
