import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import * as A from './auth.js';
import * as O from './orders.js';
import { AppError, bad, nowIso, todayIST, fmtDate, str, date, id, optId, oneOf, postLabel } from './util.js';
import { FIELDS, lookup, sampleData } from './docs/fields.js';
import { extractText } from './docs/engine.js';
import { readUpload, MIME } from './docs/upload.js';
import { DEFAULT_TEMPLATE } from './docs/textdoc.js';
import { parseCsv, toCsv, IMPORT_COLUMNS } from './csv.js';
import { loadDemo } from './demo.js';
import { DISTRICTS, STANDARD } from './gujarat.js';

export const ROLES = ['admin', 'operator', 'approver', 'viewer'];
const EDIT = ['admin', 'operator'];
const MAX_FILE = 5 * 1024 * 1024;

export function createApi({ db, config, getIp }) {
  const app = new Hono().basePath('/api');
  const COOKIE = config.secureCookies ? '__Host-cadre' : 'cadre';
  const system = (action, entity, eid, summary, detail) => log({ username: 'system', role: 'system' }, '', action, entity, eid, summary, detail);
  function log(u, ip, action, entity, eid, summary, detail) {
    db.run('INSERT INTO audit_log (at,user_id,username,role,action,entity,entity_id,summary,detail,ip) VALUES (?,?,?,?,?,?,?,?,?,?)',
      nowIso(), u?.id ?? null, u?.username ?? '-', u?.role ?? '-', action, entity, eid ?? null, summary, detail ? JSON.stringify(detail) : '', ip);
  }
  const audit = (c, ...a) => log(c.get('user'), getIp(c), ...a);
  const role = (...r) => async (c, next) => { if (!r.includes(c.get('user').role)) throw new AppError(403, 'આ કામ માટે તમને પરવાનગી નથી'); await next(); };
  const body = async (c) => { let b; try { b = await c.req.json(); } catch { throw bad('ખોટી વિનંતી'); } if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('ખોટી વિનંતી'); return b; };
  const diff = (a, b) => Object.fromEntries(Object.keys(b).filter((k) => String(a[k] ?? '') !== String(b[k] ?? '')).map((k) => [k, [a[k] ?? '', b[k] ?? '']]));
  const download = (c, bytes, name, mime) => c.body(bytes, 200, {
    'content-type': mime, 'content-disposition': `attachment; filename="${name.replace(/[^\w.-]+/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  });

  app.onError((e, c) => {
    if (e instanceof AppError) return c.json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    if (/UNIQUE constraint failed: (officers|positions)\.code/.test(e.message)) return c.json({ error: 'આ કોડ પહેલેથી વપરાયો છે' }, 409);
    if (/UNIQUE constraint failed: users\.username/.test(e.message)) return c.json({ error: 'આ યુઝરનેમ પહેલેથી છે' }, 409);
    if (/UNIQUE constraint failed: postings/.test(e.message)) return c.json({ error: 'આ જગ્યા અથવા અધિકારીની પોસ્ટિંગ પહેલેથી ચાલુ છે' }, 409);
    console.error(e);
    return c.json({ error: 'સર્વરમાં ભૂલ થઈ. ફરી પ્રયત્ન કરો.' }, 500);
  });
  app.notFound((c) => c.json({ error: 'મળ્યું નથી' }, 404));
  app.use('*', async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); c.header('X-Content-Type-Options', 'nosniff'); });
  app.use('*', bodyLimit({ maxSize: MAX_FILE + 300_000, onError: () => { throw new AppError(413, 'ફાઇલ 5 MB થી નાની રાખો'); } }));
  // CSRF: કસ્ટમ હેડર + Origin + SameSite=Strict
  app.use('*', async (c, next) => {
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      if (c.req.header('x-requested-with') !== 'cadre') throw new AppError(403, 'અસુરક્ષિત વિનંતી');
      const og = c.req.header('origin');
      let host = null; try { host = og && new URL(og).host; } catch { host = 'invalid'; }
      if (og && host !== (c.req.header('host') ?? new URL(c.req.url).host)) throw new AppError(403, 'અસુરક્ષિત વિનંતી');
    }
    await next();
  });

  // ---------- જાહેર: સ્થિતિ, પ્રથમ સેટઅપ, લોગિન ----------
  const noUsers = () => !db.get('SELECT 1 FROM users LIMIT 1');
  const isDemo = () => !!db.get("SELECT 1 FROM settings WHERE key = 'demo'");
  app.get('/status', (c) => c.json({ needs_setup: noUsers(), demo: isDemo() }));
  app.post('/setup', async (c) => {
    const b = await body(c), ip = getIp(c);
    if (!noUsers()) throw new AppError(409, 'સેટઅપ થઈ ચૂક્યું છે');
    A.assertNotThrottled(db, '#setup', ip);
    if (!config.setupToken || typeof b.token !== 'string' || !A.safeEqual(b.token, config.setupToken)) { A.noteFailure(db, '#setup', ip); throw new AppError(403, 'સેટઅપ ટોકન ખોટું છે'); }
    const username = userName(b.username), name = str(b.name, 'નામ', { req: true, max: 100 });
    A.checkPasswordRules(b.password, username);
    const h = await A.hashPassword(b.password);
    const demoUsers = [];
    if (b.demo) for (const [un, nm, r] of [['operator', 'ડેમો ઓપરેટર', 'operator'], ['approver', 'ડેમો મંજૂરકર્તા', 'approver'], ['viewer', 'ડેમો દર્શક', 'viewer']]) {
      if (un === username.toLowerCase()) throw bad('એડમિન માટે બીજું યુઝરનેમ રાખો');
      const pw = A.randomPassword(); demoUsers.push({ username: un, name: nm, role: r, password: pw, hash: await A.hashPassword(pw) });
    }
    db.tx(() => {
      if (!noUsers()) throw new AppError(409, 'સેટઅપ થઈ ચૂક્યું છે');
      const add = (u, n, r, hash) => db.insert('INSERT INTO users (username,name,role,pw_hash,created_at) VALUES (?,?,?,?,?)', u, n, r, hash, nowIso());
      const adminId = add(username, name, 'admin', h);
      for (const u of demoUsers) u.id = add(u.username, u.name, u.role, u.hash);
      db.run('INSERT INTO templates (name,kind,body,created_at) VALUES (?,?,?,?)', 'સામાન્ય બદલી હુકમ (કોષ્ટક)', 'text', DEFAULT_TEMPLATE, nowIso());
      log({ id: adminId, username, role: 'admin' }, ip, 'setup', 'system', null, b.demo ? 'પોર્ટલ ડેમો માહિતી સાથે શરૂ કર્યું' : 'પોર્ટલ શરૂ કર્યું');
      if (b.demo) loadDemo(db, { operator: demoUsers[0].id, approver: demoUsers[1].id });
    });
    return c.json({ ok: true, demo_users: demoUsers.map(({ hash, id: _, ...u }) => u) });
  });
  const userName = (v) => { const s = str(v, 'યુઝરનેમ', { req: true, max: 40 }); if (!/^[A-Za-z0-9._-]{3,40}$/.test(s)) throw bad('યુઝરનેમમાં 3 થી 40 અંગ્રેજી અક્ષર, અંક અથવા . _ - વાપરો'); return s; };

  app.post('/login', async (c) => {
    const b = await body(c), ip = getIp(c);
    const un = typeof b.username === 'string' ? b.username.trim().slice(0, 60) : '', pw = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    A.assertNotThrottled(db, un, ip);
    A.noteFailure(db, un, ip); // પહેલેથી ગણો, જેથી એકસાથે ઘણી વિનંતી મોકલી મર્યાદા ન ટળે
    const u = db.get('SELECT * FROM users WHERE username = ?', un);
    const ok = await A.verifyPassword(pw, u?.active ? u.pw_hash : await A.dummyHash());
    if (!u?.active || !ok) { log({ id: u?.id, username: un || '-', role: '-' }, ip, 'login_failed', 'user', u?.id, 'લોગિન નિષ્ફળ'); throw new AppError(401, 'યુઝરનેમ અથવા પાસવર્ડ ખોટો છે'); }
    A.clearFailures(db, un, ip);
    const token = A.createSession(db, u.id);
    setCookie(c, COOKIE, token, { httpOnly: true, secure: config.secureCookies, sameSite: 'Strict', path: '/', maxAge: 9 * 3600 });
    log(u, ip, 'login', 'user', u.id, 'લોગિન');
    return c.json({ user: { id: u.id, username: u.username, name: u.name, role: u.role, must_change: u.must_change } });
  });

  const meta = () => {
    const col = (t, f) => db.all(`SELECT DISTINCT ${f} AS v FROM ${t} WHERE ${f} <> '' ORDER BY ${f}`).map((r) => r.v);
    return { designations: col('positions', 'designation'), offices: col('positions', 'office'), districts: col('positions', 'district'), places: col('positions', 'place'), cadres: [...new Set([...col('officers', 'cadre'), ...col('positions', 'cadre')])].sort(), fields: FIELDS,
      types: db.all("SELECT gu, en, single FROM terms WHERE kind = 'type' AND active = 1 ORDER BY single DESC, gu"), district_list: db.all("SELECT gu, en, tile FROM terms WHERE kind = 'district' AND active = 1 ORDER BY gu").map((d) => d.gu),
      en: Object.fromEntries([...db.all("SELECT name AS gu, name_en AS en FROM officers WHERE name_en <> '' ORDER BY id DESC"), ...db.all("SELECT gu, en FROM terms WHERE en <> ''")].map((r) => [r.gu, r.en])) };
  };
  // પોર્ટલ ખૂલતી વખતે જરૂરી બધું એક જ વિનંતીમાં, જેથી ધીમા નેટવર્ક પર રાહ ઓછી થાય
  app.get('/boot', (c) => {
    const needs_setup = noUsers(), u = needs_setup ? null : A.readSession(db, getCookie(c, COOKIE));
    return c.json({ needs_setup, demo: isDemo(), user: u ?? null, today: todayIST(), meta: u && !u.must_change ? meta() : null });
  });

  // ---------- અહીંથી આગળ લોગિન ફરજિયાત ----------
  app.use('*', async (c, next) => {
    const u = A.readSession(db, getCookie(c, COOKIE));
    if (!u) throw new AppError(401, 'ફરી લોગિન કરો');
    c.set('user', u);
    if (u.must_change && !['/api/me', '/api/password', '/api/logout'].includes(c.req.path)) throw new AppError(403, 'પહેલાં પાસવર્ડ બદલો', { must_change: true });
    O.applyDue(db, system);
    await next();
  });
  app.get('/me', (c) => c.json({ user: c.get('user'), today: todayIST() }));
  app.post('/logout', (c) => { db.run('DELETE FROM sessions WHERE token_hash = ?', A.sha256(getCookie(c, COOKIE))); audit(c, 'logout', 'user', c.get('user').id, 'લોગઆઉટ'); deleteCookie(c, COOKIE, { path: '/', secure: config.secureCookies }); return c.json({ ok: true }); });
  app.post('/password', async (c) => {
    const b = await body(c), u = c.get('user'), row = db.get('SELECT pw_hash FROM users WHERE id = ?', u.id), ip = getIp(c);
    A.assertNotThrottled(db, `pw:${u.username}`, ip);
    if (typeof b.current !== 'string' || !(await A.verifyPassword(b.current.slice(0, 200), row.pw_hash))) { A.noteFailure(db, `pw:${u.username}`, ip); throw bad('હાલનો પાસવર્ડ ખોટો છે'); }
    A.checkPasswordRules(b.password, u.username);
    if (b.password === b.current) throw bad('નવો પાસવર્ડ જૂના જેવો જ છે');
    const h = await A.hashPassword(b.password);
    db.tx(() => {
      db.run('UPDATE users SET pw_hash = ?, must_change = 0 WHERE id = ?', h, u.id);
      db.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', u.id, A.sha256(getCookie(c, COOKIE)));
      audit(c, 'password', 'user', u.id, 'પાસવર્ડ બદલ્યો');
    });
    return c.json({ ok: true });
  });

  // ---------- ડેશબોર્ડ ----------
  const PENDING = (col) => `(SELECT json_object('id', o.id, 'number', o.number, 'status', o.status, 'mode', o.mode, 'effective_date', o.effective_date, 'relieved_on', i.relieved_on, 'officer', pf.name, 'to_label', pt.designation || ', ' || pt.place)
      FROM order_items i JOIN orders o ON o.id = i.order_id JOIN officers pf ON pf.id = i.officer_id LEFT JOIN positions pt ON pt.id = i.to_position_id
      WHERE ${col} AND o.status IN ('submitted','approved') AND ${O.OPEN} LIMIT 1)`;
  const unpack = (r) => ({ ...r, pending: r.pending ? JSON.parse(r.pending) : null });
  const hideDraft = (c, r) => { if (c.get('user').role === 'viewer' && r.pending?.status === 'submitted') r.pending = null; return r; };
  app.get('/dashboard', (c) => {
    const n = (sql, ...p) => db.get(sql, ...p).n, u = c.get('user');
    const cur = 'LEFT JOIN postings c ON c.position_id = p.id AND c.end_date IS NULL';
    return c.json({
      officers: n("SELECT COUNT(*) n FROM officers WHERE status = 'active'"),
      positions: n('SELECT COUNT(*) n FROM positions WHERE active = 1'),
      filled: n('SELECT COUNT(*) n FROM postings WHERE end_date IS NULL'),
      waiting: n("SELECT COUNT(*) n FROM officers f WHERE status = 'active' AND NOT EXISTS (SELECT 1 FROM postings c WHERE c.officer_id = f.id AND c.end_date IS NULL)"),
      districts: db.all(`SELECT p.district, COUNT(*) AS total, COUNT(c.id) AS filled FROM positions p ${cur} WHERE p.active = 1 GROUP BY p.district ORDER BY COUNT(*) - COUNT(c.id) DESC, p.district`),
      designations: db.all(`SELECT p.designation, COUNT(*) AS total, COUNT(c.id) AS filled FROM positions p ${cur} WHERE p.active = 1 GROUP BY p.designation ORDER BY COUNT(*) DESC, p.designation`),
      vacancies: db.all(`SELECT p.id, p.designation, p.office, p.place, p.district, (SELECT MAX(end_date) FROM postings x WHERE x.position_id = p.id) AS since, ${PENDING('i.to_position_id = p.id')} AS pending
        FROM positions p ${cur} WHERE p.active = 1 AND c.id IS NULL ORDER BY since DESC LIMIT 6`).map((r) => hideDraft(c, unpack(r))),
      recent: moves('1', [], 6),
      to_review: u.role === 'viewer' ? [] : db.all("SELECT id, number, subject, submitted_at FROM orders WHERE status = 'submitted' ORDER BY submitted_at"),
      my_drafts: EDIT.includes(u.role) ? db.all("SELECT id, number, subject, status, review_note FROM orders WHERE status IN ('draft','returned') ORDER BY id DESC LIMIT 10") : [],
      to_relieve: db.all(`SELECT o.id, o.number, f.name, i.relieved_on, i.from_position_id IS NOT NULL AS has_from FROM order_items i JOIN orders o ON o.id = i.order_id JOIN officers f ON f.id = i.officer_id WHERE o.status = 'approved' AND o.mode = 'relieve_join' AND ${O.OPEN} ORDER BY o.id LIMIT 20`),
      upcoming: db.all("SELECT id, number, subject, effective_date, apply_error FROM orders WHERE status = 'approved' AND mode = 'effective_date' ORDER BY effective_date LIMIT 10"),
    });
  });
  app.get('/meta', (c) => c.json(meta()));

  // ---------- શોધ માટેનાં ફિલ્ટર ----------
  function filters(q, spec) {
    const w = [], p = [];
    const s = str(q.q, 'શોધ', { max: 100 });
    for (const word of s.split(/\s+/).filter(Boolean).slice(0, 6)) { w.push(`(${spec.search.map((x) => `${x} LIKE ? ESCAPE '\\'`).join(' OR ')})`); const like = `%${word.replace(/[\\%_]/g, '\\$&')}%`; spec.search.forEach(() => p.push(like)); }
    for (const [k, colm] of Object.entries(spec.eq ?? {})) if (q[k]) { w.push(`${colm} = ?`); p.push(str(q[k], k)); }
    return { w, p };
  }
  const page = (q) => { const size = Math.min(Math.max(parseInt(q.size) || 25, 1), 1000), n = Math.max(parseInt(q.page) || 1, 1); return { size, n, off: (n - 1) * size }; };
  const hidePii = (u, r) => { if (u.role === 'viewer') { r.phone = r.phone && '••••••'; r.email = r.email && '••••••'; r.dob = null; r.remarks = ''; r.private = true; } return r; };

  const EN = (kind, col) => `COALESCE((SELECT en FROM terms WHERE kind = '${kind}' AND gu = ${col}),'')`;
  const EN_POS = [EN('type', 'p.designation'), EN('district', 'p.district'), EN('place', 'p.place'), EN('office', 'p.office')];

  // ---------- અધિકારીઓ ----------
  const OFF_FROM = `FROM officers f LEFT JOIN postings c ON c.officer_id = f.id AND c.end_date IS NULL LEFT JOIN positions p ON p.id = c.position_id`;
  function officerList(q, pg) {
    const { w, p } = filters(q, { search: ['f.name', 'f.name_en', 'f.code', 'p.designation', 'p.office', 'p.place', 'p.district', ...EN_POS], eq: { designation: 'p.designation', district: 'p.district', place: 'p.place', cadre: 'f.cadre', status: 'f.status' } });
    if (q.posting === 'posted') w.push('c.id IS NOT NULL');
    if (q.posting === 'waiting') w.push("c.id IS NULL AND f.status = 'active'");
    const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
    return {
      total: db.get(`SELECT COUNT(*) n ${OFF_FROM} ${where}`, ...p).n,
      rows: db.all(`SELECT f.*, c.start_date AS since, p.id AS position_id, p.designation, p.office, p.place, p.district, ${PENDING('i.officer_id = f.id')} AS pending ${OFF_FROM} ${where} ORDER BY f.name, f.id LIMIT ? OFFSET ?`, ...p, pg.size, pg.off).map(unpack),
    };
  }
  app.get('/officers', (c) => { const q = c.req.query(), r = officerList(q, page(q)); r.rows.forEach((x) => hidePii(c.get('user'), hideDraft(c, x))); return c.json(r); });
  app.get('/officers.csv', role('admin', 'operator', 'approver'), (c) => {
    const rows = officerList(c.req.query(), { size: 100000, off: 0 }).rows;
    audit(c, 'export', 'officer', null, `અધિકારીઓની યાદી ડાઉનલોડ કરી (${rows.length})`);
    const b = toCsv(['કોડ', 'નામ', 'નામ (અંગ્રેજી)', 'સંવર્ગ', 'સ્થિતિ', 'પદ', 'કચેરી', 'સ્થળ', 'જિલ્લો', 'ક્યારથી', 'ફોન', 'ઇમેઇલ'], rows.map((r) => [r.code, r.name, r.name_en, r.cadre, r.status, r.designation, r.office, r.place, r.district, r.since, r.phone, r.email]));
    return download(c, b, `officers-${todayIST()}.csv`, 'text/csv; charset=utf-8');
  });
  const officerOf = (oid) => { const f = db.get('SELECT * FROM officers WHERE id = ?', oid); if (!f) throw new AppError(404, 'અધિકારી મળ્યા નથી'); return f; };
  app.get('/officers/:id', (c) => {
    const f = officerOf(id(c.req.param('id')));
    f.history = db.all(`SELECT c.*, p.designation, p.office, p.place, p.district, o.number AS order_number, e.number AS end_order_number FROM postings c JOIN positions p ON p.id = c.position_id
      LEFT JOIN orders o ON o.id = c.start_order_id LEFT JOIN orders e ON e.id = c.end_order_id WHERE c.officer_id = ? ORDER BY c.start_date DESC, c.id DESC`, f.id);
    f.current = f.history.find((h) => !h.end_date) ?? null;
    f.pending = unpack(db.get(`SELECT ${PENDING('i.officer_id = f.id')} AS pending FROM officers f WHERE f.id = ?`, f.id)).pending;
    return c.json(hidePii(c.get('user'), hideDraft(c, f)));
  });
  const officerInput = (b) => {
    const o = { code: str(b.code, 'અધિકારી કોડ', { req: true, max: 30 }), name: str(b.name, 'નામ', { req: true, max: 120 }), name_en: str(b.name_en, 'અંગ્રેજી નામ', { max: 120 }), cadre: str(b.cadre, 'સંવર્ગ', { max: 60 }),
      dob: date(b.dob, 'જન્મ તારીખ', { past: true }), joined_service: date(b.joined_service, 'સેવામાં જોડાયાની તારીખ', { past: true }), phone: str(b.phone, 'ફોન', { max: 20 }), email: str(b.email, 'ઇમેઇલ', { max: 120 }), remarks: str(b.remarks, 'નોંધ', { max: 1000, multi: true }) };
    if (o.phone && !/^[+\d][\d\s-]{5,19}$/.test(o.phone)) throw bad('ફોન નંબર સાચો નથી');
    if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) throw bad('ઇમેઇલ સાચો નથી');
    if (o.dob && o.joined_service && o.joined_service <= o.dob) throw bad('સેવામાં જોડાયાની તારીખ જન્મ તારીખ પછીની હોવી જોઈએ');
    return o;
  };
  function insertRow(t, o) { const k = Object.keys(o); return db.insert(`INSERT INTO ${t} (${k.join(',')},created_at) VALUES (${k.map(() => '?').join(',')},?)`, ...Object.values(o), nowIso()); }
  function updateRow(t, rid, o, version) {
    const k = Object.keys(o);
    if (db.get(`SELECT version FROM ${t} WHERE id = ?`, rid).version !== Number(version)) throw new AppError(409, 'આ માહિતી બીજા કોઈએ હમણાં બદલી છે. પાનું ફરી ખોલીને સુધારો.');
    db.run(`UPDATE ${t} SET ${k.map((x) => `${x} = ?`).join(',')}, version = version + 1 WHERE id = ?`, ...Object.values(o), rid);
  }
  // નવી જગ્યા કે અધિકારી સાથે આવેલું નવું લખાણ યાદીમાં આપમેળે ઉમેરાય; અંગ્રેજી નામ એડમિન આપે
  const keepTerms = (o) => { for (const [kind, k] of [['type', 'designation'], ['district', 'district'], ['office', 'office'], ['place', 'place'], ['cadre', 'cadre']]) if (o[k]) db.run('INSERT OR IGNORE INTO terms (kind,gu) VALUES (?,?)', kind, o[k]); };
  // "દરેક જિલ્લામાં એક જ" પદની બીજી ચાલુ જગ્યા ન બને
  function assertSingle(o, pid = 0) {
    if (o.active === 0 || !db.get("SELECT 1 FROM terms WHERE kind = 'type' AND gu = ? AND single = 1", o.designation)) return;
    if (db.get('SELECT 1 FROM positions WHERE designation = ? AND district = ? AND active = 1 AND id <> ?', o.designation, o.district, pid)) throw new AppError(409, `${o.district} જિલ્લામાં ${o.designation}ની જગ્યા પહેલેથી છે. આ પદની દરેક જિલ્લામાં એક જ જગ્યા હોય.`);
  }
  const newPosition = (o) => { assertSingle(o); keepTerms(o); return insertRow('positions', o); };
  const inOpenOrder = (col, v) => { const o = db.get(`SELECT o.number FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.${col} = ? AND o.status IN ('submitted','approved') AND ${O.OPEN}`, v); if (o) throw new AppError(409, `બાકી ઓર્ડર ${o.number} પૂરો અથવા રદ થાય પછી જ આ ફેરફાર થઈ શકે`); };
  function place(c, f, pid, start) {
    if (f.status !== 'active') throw new AppError(409, 'અધિકારી સેવામાં સક્રિય નથી');
    inOpenOrder('officer_id', f.id); inOpenOrder('to_position_id', pid);
    if (db.get('SELECT 1 FROM postings WHERE officer_id = ? AND end_date IS NULL', f.id)) throw new AppError(409, 'અધિકારીની પોસ્ટિંગ ચાલુ છે. બદલી માટે ટ્રાન્સફર ઓર્ડર બનાવો.');
    const last = db.get('SELECT MAX(end_date) AS d FROM postings WHERE officer_id = ?', f.id).d;
    if (last && start < last) throw bad('તારીખ છેલ્લી પોસ્ટિંગ પૂરી થયા પછીની હોવી જોઈએ');
    const p = O.assertVacant(db, pid, start);
    db.run('INSERT INTO postings (officer_id,position_id,start_date) VALUES (?,?,?)', f.id, pid, start);
    audit(c, 'post', 'officer', f.id, `${f.name}: સીધી પોસ્ટિંગ નોંધી, ${postLabel(p)}`, { position_id: pid, start });
  }
  // કોડ ન આપો તો આગળનો ક્રમાંક આપમેળે
  function nextCode(t, prefix) {
    const n = db.get(`SELECT COALESCE(MAX(CAST(SUBSTR(code, ${prefix.length + 1}) AS INTEGER)), 0) AS n FROM ${t} WHERE code GLOB '${prefix}[0-9]*' AND LENGTH(code) < 12`).n;
    for (let i = n + 1; ; i++) { const code = prefix + String(i).padStart(3, '0'); if (!db.get(`SELECT 1 FROM ${t} WHERE code = ?`, code)) return code; }
  }
  const withCode = (b, t, prefix) => (typeof b.code === 'string' && b.code.trim() ? b : { ...b, code: nextCode(t, prefix) });
  app.post('/officers', role(...EDIT), async (c) => {
    const b = withCode(await body(c), 'officers', 'O-'), o = officerInput(b), pid = optId(b.position_id, 'જગ્યા'), start = pid ? date(b.start_date, 'હાજર થયાની તારીખ', { req: true, past: true }) : null;
    const nid = db.tx(() => { const n = insertRow('officers', o); keepTerms(o); audit(c, 'create', 'officer', n, `અધિકારી ઉમેર્યા: ${o.name} (${o.code})`, o); if (pid) place(c, officerOf(n), pid, start); return n; });
    return c.json({ id: nid }, 201);
  });
  app.put('/officers/:id', role(...EDIT), async (c) => {
    const b = await body(c), f = officerOf(id(c.req.param('id'))), o = officerInput(b), d = diff(f, o);
    db.tx(() => { updateRow('officers', f.id, o, b.version); keepTerms(o); if (Object.keys(d).length) audit(c, 'update', 'officer', f.id, `અધિકારીની માહિતી સુધારી: ${o.name}`, d); });
    return c.json({ ok: true });
  });
  app.post('/officers/:id/posting', role(...EDIT), async (c) => {
    const b = await body(c), f = officerOf(id(c.req.param('id'))), pid = id(b.position_id, 'જગ્યા'), start = date(b.start_date, 'હાજર થયાની તારીખ', { req: true, past: true });
    db.tx(() => place(c, f, pid, start));
    return c.json({ ok: true });
  });
  const STATUS = { active: 'સેવામાં સક્રિય', deputation: 'પ્રતિનિયુક્તિ પર', retired: 'નિવૃત્ત', left: 'સેવા સમાપ્ત' };
  app.post('/officers/:id/status', role(...EDIT), async (c) => {
    const b = await body(c), f = officerOf(id(c.req.param('id'))), s = oneOf(b.status, Object.keys(STATUS), 'સ્થિતિ');
    if (s === f.status) throw bad('સ્થિતિ પહેલેથી એ જ છે');
    db.tx(() => {
      inOpenOrder('officer_id', f.id);
      const cur = db.get('SELECT * FROM postings WHERE officer_id = ? AND end_date IS NULL', f.id);
      let d = null;
      if (s !== 'active' && cur) {
        d = date(b.date, 'તારીખ', { req: true, past: true });
        if (d < cur.start_date) throw bad('તારીખ હાલની પોસ્ટિંગ શરૂ થયા પછીની હોવી જોઈએ');
        db.run('UPDATE postings SET end_date = ?, end_reason = ? WHERE id = ?', d, STATUS[s], cur.id);
      }
      db.run('UPDATE officers SET status = ?, version = version + 1 WHERE id = ?', s, f.id);
      audit(c, 'status', 'officer', f.id, `${f.name}: ${STATUS[f.status]} → ${STATUS[s]}`, { date: d });
    });
    return c.json({ ok: true });
  });

  // ---------- પદ / જગ્યા ----------
  const POS_FROM = `FROM positions p LEFT JOIN postings c ON c.position_id = p.id AND c.end_date IS NULL LEFT JOIN officers f ON f.id = c.officer_id`;
  const POS_COLS = `p.*, f.id AS officer_id, f.name AS officer_name, f.code AS officer_code, c.start_date AS since, (SELECT MAX(end_date) FROM postings x WHERE x.position_id = p.id) AS vacant_since,
    (SELECT g.name FROM postings x JOIN officers g ON g.id = x.officer_id WHERE x.position_id = p.id AND x.end_date IS NOT NULL ORDER BY x.end_date DESC, x.id DESC LIMIT 1) AS last_officer`;
  function positionList(q, pg) {
    const { w, p } = filters(q, { search: ['p.designation', 'p.office', 'p.place', 'p.district', 'p.code', "COALESCE(f.name,'')", "COALESCE(f.name_en,'')", ...EN_POS], eq: { designation: 'p.designation', district: 'p.district', place: 'p.place', cadre: 'p.cadre' } });
    w.push(q.state === 'closed' ? 'p.active = 0' : 'p.active = 1');
    if (q.state === 'vacant') w.push('c.id IS NULL');
    if (q.state === 'filled') w.push('c.id IS NOT NULL');
    const where = `WHERE ${w.join(' AND ')}`;
    return { total: db.get(`SELECT COUNT(*) n ${POS_FROM} ${where}`, ...p).n, rows: db.all(`SELECT ${POS_COLS}, ${PENDING('i.to_position_id = p.id')} AS pending ${POS_FROM} ${where} ORDER BY p.district, p.place, p.designation, p.id LIMIT ? OFFSET ?`, ...p, pg.size, pg.off).map(unpack) };
  }
  app.get('/positions', (c) => { const q = c.req.query(), r = positionList(q, page(q)); r.rows.forEach((x) => hideDraft(c, x)); return c.json(r); });
  app.get('/positions.csv', role('admin', 'operator', 'approver'), (c) => {
    const q = c.req.query(), rows = positionList(q, { size: 100000, off: 0 }).rows;
    audit(c, 'export', 'position', null, `${q.state === 'vacant' ? 'વેકન્સી' : 'જગ્યાઓની'} યાદી ડાઉનલોડ કરી (${rows.length})`);
    const b = toCsv(['જગ્યા કોડ', 'પદ', 'કચેરી', 'સ્થળ', 'જિલ્લો', 'સંવર્ગ', 'હાલના અધિકારી', 'ક્યારથી', 'ખાલી ક્યારથી', 'છેલ્લા અધિકારી'], rows.map((r) => [r.code, r.designation, r.office, r.place, r.district, r.cadre, r.officer_name ?? 'ખાલી', r.since, r.officer_name ? '' : r.vacant_since, r.last_officer]));
    return download(c, b, `${q.state === 'vacant' ? 'vacancies' : 'positions'}-${todayIST()}.csv`, 'text/csv; charset=utf-8');
  });
  const positionOf = (pid) => { const p = db.get(`SELECT ${POS_COLS}, ${PENDING('i.to_position_id = p.id')} AS pending ${POS_FROM} WHERE p.id = ?`, pid); if (!p) throw new AppError(404, 'જગ્યા મળી નથી'); return unpack(p); };
  app.get('/positions/:id', (c) => {
    const p = positionOf(id(c.req.param('id')));
    p.history = db.all(`SELECT c.*, f.name, f.code, o.number AS order_number FROM postings c JOIN officers f ON f.id = c.officer_id LEFT JOIN orders o ON o.id = c.start_order_id WHERE c.position_id = ? ORDER BY c.start_date DESC, c.id DESC`, p.id);
    return c.json(hideDraft(c, p));
  });
  const positionInput = (b) => ({ code: str(b.code, 'જગ્યા કોડ', { req: true, max: 30 }), designation: str(b.designation, 'પદ', { req: true, max: 120 }), office: str(b.office, 'કચેરી', { req: true, max: 150 }), place: str(b.place, 'સ્થળ', { req: true, max: 80 }), district: str(b.district, 'જિલ્લો', { req: true, max: 80 }), cadre: str(b.cadre, 'સંવર્ગ', { max: 60 }), remarks: str(b.remarks, 'નોંધ', { max: 1000, multi: true }) });
  app.post('/positions', role(...EDIT), async (c) => {
    const o = positionInput(withCode(await body(c), 'positions', 'P-'));
    return c.json({ id: db.tx(() => { const n = newPosition(o); audit(c, 'create', 'position', n, `જગ્યા ઉમેરી: ${postLabel(o)}`, o); return n; }) }, 201);
  });
  // એક અથવા બધા જિલ્લામાં એકસાથે જગ્યાઓ. "દરેક જિલ્લામાં એક" પદ જ્યાં પહેલેથી હોય ત્યાં છોડી દેવાય.
  app.post('/positions/bulk', role(...EDIT), async (c) => {
    const b = await body(c), all = db.all("SELECT gu FROM terms WHERE kind = 'district' AND active = 1 ORDER BY gu").map((d) => d.gu), one = str(b.district, 'જિલ્લો', { max: 80 });
    if (one && !all.includes(one)) throw bad('જિલ્લો યાદીમાં નથી');
    if (!Array.isArray(b.items) || b.items.length > 100) throw bad('ખોટી વિનંતી');
    const items = b.items.map((x) => {
      const count = Number(x?.count ?? 0); if (!Number.isInteger(count) || count < 0 || count > 50) throw bad('દરેક પદ માટે સંખ્યા 0 થી 50 રાખો');
      return count ? { count, designation: str(x.designation, 'પદ', { req: true, max: 120 }), en: str(x.en, 'અંગ્રેજી નામ', { max: 150 }), office: str(x.office, 'કચેરી', { req: true, max: 150 }) } : null;
    }).filter(Boolean), list = one ? [one] : all;
    if (!items.length) throw bad('ઓછામાં ઓછી એક જગ્યાની સંખ્યા લખો');
    if (items.reduce((n, x) => n + x.count, 0) * list.length > 2000) throw bad('એકસાથે 2000 થી વધુ જગ્યા ઉમેરી ન શકાય');
    const r = db.tx(() => {
      let added = 0, skipped = 0, n = Number(nextCode('positions', 'P-').slice(2));
      const name = (kind, gu, en) => { if (en) db.run("INSERT INTO terms (kind,gu,en) VALUES (?,?,?) ON CONFLICT (kind,gu) DO UPDATE SET en = excluded.en WHERE terms.en = ''", kind, gu, en); };
      for (const x of items) { name('type', x.designation, x.en); name('office', x.office, Object.values(STANDARD).find((s) => s[2] === x.office)?.[3]); }
      for (const d of list) {
        const hq = DISTRICTS.find((t) => t.gu === d), place = hq?.hq ?? d; name('place', place, hq?.hq_en);
        for (const x of items) for (let i = 0; i < x.count; i++) {
          if (db.get("SELECT 1 FROM terms WHERE kind = 'type' AND gu = ? AND single = 1", x.designation) && db.get('SELECT 1 FROM positions WHERE designation = ? AND district = ? AND active = 1', x.designation, d)) { skipped++; continue; }
          newPosition({ code: `P-${String(n++).padStart(3, '0')}`, designation: x.designation, office: x.office, place, district: d, cadre: '', remarks: '' }); added++;
        }
      }
      if (added) audit(c, 'create', 'position', null, `${one || 'બધા જિલ્લા'}: એકસાથે ${added} જગ્યા ઉમેરી`, { items });
      return { added, skipped };
    });
    return c.json(r, 201);
  });
  // ખાલી પોર્ટલમાં કલ્પિત માહિતી ભરો, અને પછી તે કાઢીને ફરી ખાલી કરો
  app.post('/demo', role('admin'), (c) => {
    db.tx(() => {
      if (['positions', 'officers', 'orders'].some((t) => db.get(`SELECT 1 FROM ${t} LIMIT 1`)) || isDemo()) throw new AppError(409, 'પોર્ટલમાં પહેલેથી માહિતી છે, તેથી કલ્પિત માહિતી ઉમેરી ન શકાય');
      const u = c.get('user').id; loadDemo(db, { operator: u, approver: u }); audit(c, 'setup', 'system', null, 'કલ્પિત માહિતી ભરી');
    });
    return c.json({ ok: true }, 201);
  });
  app.post('/demo/clear', role('admin'), async (c) => {
    const b = await body(c), u = c.get('user'), ip = getIp(c), key = `pw:${u.username}`;
    if (!isDemo()) throw new AppError(409, 'પોર્ટલમાં કલ્પિત માહિતી નથી');
    A.assertNotThrottled(db, key, ip);
    if (typeof b.password !== 'string' || !(await A.verifyPassword(b.password.slice(0, 200), db.get('SELECT pw_hash FROM users WHERE id = ?', u.id).pw_hash))) { A.noteFailure(db, key, ip); throw bad('પાસવર્ડ ખોટો છે'); }
    db.tx(() => {
      if (!isDemo()) throw new AppError(409, 'પોર્ટલમાં કલ્પિત માહિતી નથી');
      for (const t of ['order_items', 'direct_moves', 'postings', 'orders']) db.run(`DELETE FROM ${t}`);
      const keep = '(SELECT file_id FROM templates WHERE file_id IS NOT NULL)'; db.run(`DELETE FROM file_chunks WHERE file_id NOT IN ${keep}`); db.run(`DELETE FROM files WHERE id NOT IN ${keep}`);
      db.run('DELETE FROM positions'); db.run('DELETE FROM officers'); db.run("DELETE FROM terms WHERE kind IN ('office','place','cadre')"); db.run("DELETE FROM settings WHERE key = 'demo'");
      audit(c, 'delete', 'system', null, 'કલ્પિત માહિતી કાઢીને પોર્ટલ ખાલી કર્યું');
    });
    return c.json({ ok: true });
  });
  app.put('/positions/:id', role(...EDIT), async (c) => {
    const b = await body(c), p = positionOf(id(c.req.param('id'))), o = { ...positionInput(b), active: b.active === false || b.active === 0 ? 0 : 1 }, d = diff(p, o);
    db.tx(() => {
      if (p.active && !o.active) { if (p.officer_id) throw new AppError(409, `આ જગ્યાએ ${p.officer_name} છે, તેથી બંધ ન થઈ શકે`); inOpenOrder('to_position_id', p.id); }
      assertSingle(o, p.id); keepTerms(o);
      updateRow('positions', p.id, o, b.version);
      if (Object.keys(d).length) audit(c, 'update', 'position', p.id, `જગ્યાની માહિતી સુધારી: ${postLabel(o)}`, d);
    });
    return c.json({ ok: true });
  });

  // ---------- જિલ્લાવાર ચિત્ર ----------
  app.get('/districts', (c) => {
    const posts = positionList({}, { size: 100000, off: 0 }).rows.map((r) => hideDraft(c, r)), by = Map.groupBy(posts, (p) => p.district);
    return c.json({ rows: db.all("SELECT gu, tile FROM terms WHERE kind = 'district' AND active = 1 OR (kind = 'district' AND gu IN (SELECT district FROM positions WHERE active = 1)) ORDER BY gu").map((d) => {
      const list = (by.get(d.gu) ?? []).map(({ id, code, designation, office, place, district, officer_id, officer_name, officer_code, since, vacant_since, last_officer, pending }) => ({ id, code, designation, office, place, district, officer_id, officer_name, officer_code, since, vacant_since, last_officer, pending }));
      return { district: d.gu, tile: d.tile, total: list.length, filled: list.filter((p) => p.officer_id).length, posts: list };
    }) });
  });

  // ---------- સંચાલન (માત્ર એડમિન): યાદીઓ અને સીધો ફેરફાર ----------
  const KINDS = { type: ['positions', 'designation'], district: ['positions', 'district'], office: ['positions', 'office'], place: ['positions', 'place'], cadre: ['officers', 'cadre'] };
  const KIND_NAME = { type: 'પદ', district: 'જિલ્લો', office: 'કચેરી', place: 'સ્થળ', cadre: 'સંવર્ગ' };
  const termUsed = (t) => db.get(`SELECT COUNT(*) n FROM ${KINDS[t.kind][0]} WHERE ${KINDS[t.kind][1]} = ?`, t.gu).n + (t.kind === 'cadre' ? db.get('SELECT COUNT(*) n FROM positions WHERE cadre = ?', t.gu).n : 0);
  const termOf = (tid) => { const t = db.get('SELECT * FROM terms WHERE id = ?', tid); if (!t) throw new AppError(404, 'યાદીમાં આ નામ મળ્યું નથી'); return t; };
  const termInput = (b, kind) => ({ gu: str(b.gu, 'ગુજરાતી નામ', { req: true, max: kind === 'office' ? 150 : 80 }), en: str(b.en, 'અંગ્રેજી નામ', { req: true, max: 150 }), active: b.active === false || b.active === 0 ? 0 : 1, single: kind === 'type' && b.single ? 1 : 0 });
  const sameTerm = (kind, gu, tid = 0) => { if (db.get('SELECT 1 FROM terms WHERE kind = ? AND gu = ? AND id <> ?', kind, gu, tid)) throw new AppError(409, 'આ નામ યાદીમાં પહેલેથી છે'); };
  app.get('/terms/:kind', role('admin'), (c) => { const k = oneOf(c.req.param('kind'), Object.keys(KINDS), 'યાદી'); return c.json({ rows: db.all('SELECT * FROM terms WHERE kind = ? ORDER BY active DESC, single DESC, gu', k).map((t) => ({ ...t, used: termUsed(t), vacant: k === 'type' || k === 'district' ? db.get(`SELECT COUNT(*) n FROM positions p WHERE p.active = 1 AND p.${KINDS[k][1]} = ? AND NOT EXISTS (SELECT 1 FROM postings x WHERE x.position_id = p.id AND x.end_date IS NULL)`, t.gu).n : null })) }); });
  app.post('/terms/:kind', role('admin'), async (c) => {
    const k = oneOf(c.req.param('kind'), Object.keys(KINDS), 'યાદી'), o = termInput(await body(c), k);
    return c.json({ id: db.tx(() => { sameTerm(k, o.gu); const n = db.insert('INSERT INTO terms (kind,gu,en,active,single) VALUES (?,?,?,?,?)', k, o.gu, o.en, o.active, o.single); audit(c, 'create', 'term', n, `${KIND_NAME[k]} ઉમેર્યું: ${o.gu}`, o); return n; }) }, 201);
  });
  app.put('/terms/:id', role('admin'), async (c) => {
    const b = await body(c), t = termOf(id(c.req.param('id'))), o = termInput(b, t.kind), d = diff(t, o), [table, col] = KINDS[t.kind];
    db.tx(() => {
      sameTerm(t.kind, o.gu, t.id);
      if (o.single && !t.single) { const x = db.get('SELECT district FROM positions WHERE designation = ? AND active = 1 GROUP BY district HAVING COUNT(*) > 1', t.gu); if (x) throw new AppError(409, `${x.district} જિલ્લામાં આ પદની એકથી વધુ જગ્યા છે, તેથી આ નિયમ ચાલુ ન થઈ શકે`); }
      db.run('UPDATE terms SET gu = ?, en = ?, active = ?, single = ? WHERE id = ?', o.gu, o.en, o.active, o.single, t.id);
      if (o.gu !== t.gu) { db.run(`UPDATE ${table} SET ${col} = ?, version = version + 1 WHERE ${col} = ?`, o.gu, t.gu); if (t.kind === 'cadre') db.run('UPDATE positions SET cadre = ?, version = version + 1 WHERE cadre = ?', o.gu, t.gu); }
      if (Object.keys(d).length) audit(c, 'update', 'term', t.id, `${KIND_NAME[t.kind]} સુધાર્યું: ${o.gu}`, d);
    });
    return c.json({ ok: true });
  });
  app.delete('/terms/:id', role('admin'), (c) => {
    db.tx(() => { const t = termOf(id(c.req.param('id'))), n = termUsed(t); if (n) throw new AppError(409, `આ નામ ${n} જગ્યાએ વપરાય છે, તેથી કાઢી ન શકાય. તેને બંધ કરી શકો.`); db.run('DELETE FROM terms WHERE id = ?', t.id); audit(c, 'delete', 'term', t.id, `${KIND_NAME[t.kind]} યાદીમાંથી કાઢ્યું: ${t.gu}`, { en: t.en }); });
    return c.json({ ok: true });
  });
  // અધિકારીને સીધા બીજી જગ્યાએ મૂકો. ત્યાં બીજા અધિકારી હોય તો બંનેની અદલાબદલી થાય. to ખાલી હોય તો જગ્યા ખાલી થાય.
  app.post('/moves', role('admin'), async (c) => {
    const b = await body(c), f = officerOf(id(b.officer_id, 'અધિકારી')), to = optId(b.to_position_id, 'નવી જગ્યા'), d = date(b.date, 'તારીખ', { req: true, past: true }), reason = str(b.reason, 'કારણ', { req: true, max: 300 });
    const r = db.tx(() => {
      if (f.status !== 'active') throw new AppError(409, 'અધિકારી સેવામાં સક્રિય નથી');
      const open = (col, v) => db.get('SELECT x.*, g.name FROM postings x JOIN officers g ON g.id = x.officer_id WHERE x.' + col + ' = ? AND x.end_date IS NULL', v);
      const cur = open('officer_id', f.id), from = cur?.position_id ?? null, occ = to ? open('position_id', to) : null;
      if (from === to) throw bad(to ? 'અધિકારી પહેલેથી આ જગ્યાએ જ છે' : 'અધિકારીની હાલ કોઈ પોસ્ટિંગ નથી');
      // પાનું ખોલ્યા પછી સ્થિતિ બદલાઈ હોય તો અજાણતાં ખોટી અદલાબદલી ન થાય
      if ((b.from_position_id ?? null) !== from || (b.occupant_id ?? null) !== (occ?.officer_id ?? null)) throw new AppError(409, 'આ માહિતી બીજા કોઈએ હમણાં બદલી છે. પાનું ફરી ખોલીને સુધારો.');
      inOpenOrder('officer_id', f.id); if (occ) inOpenOrder('officer_id', occ.officer_id); for (const p of [from, to]) if (p) inOpenOrder('to_position_id', p);
      const items = [{ officer_id: f.id, name: f.name, from, to }]; if (occ) items.push({ officer_id: occ.officer_id, name: occ.name, from: to, to: from });
      for (const i of items) {
        const last = db.get('SELECT MAX(COALESCE(end_date, start_date)) AS d FROM postings WHERE officer_id = ?', i.officer_id).d;
        if (last && d < last) throw bad(`${i.name}: તારીખ છેલ્લી પોસ્ટિંગની તારીખ (${fmtDate(last)}) પહેલાંની ન હોઈ શકે`);
      }
      const grp = (db.get('SELECT COALESCE(MAX(grp), 0) AS n FROM direct_moves').n) + 1;
      for (const x of [cur, occ]) if (x) db.run("UPDATE postings SET end_date = ?, end_reason = 'એડમિનનો સીધો ફેરફાર' WHERE id = ?", d, x.id);
      for (const i of items) {
        if (i.to) { O.assertVacant(db, i.to, d); db.run('INSERT INTO postings (officer_id,position_id,start_date) VALUES (?,?,?)', i.officer_id, i.to, d); }
        db.run('INSERT INTO direct_moves (grp,officer_id,from_position_id,to_position_id,date,reason,user_id,created_at) VALUES (?,?,?,?,?,?,?,?)', grp, i.officer_id, i.from, i.to, d, reason, c.get('user').id, nowIso());
        const pl = (p) => (p ? postLabel(db.get('SELECT * FROM positions WHERE id = ?', p)) : 'પોસ્ટિંગની રાહમાં');
        audit(c, occ && from ? 'swap' : 'move', 'officer', i.officer_id, `${i.name}: ${pl(i.from)} → ${pl(i.to)}`, { reason, date: d });
      }
      return { swapped: !!(occ && from), displaced: occ && !from ? occ.name : null };
    });
    return c.json(r);
  });

  // ---------- CSV આયાત ----------
  app.get('/import/sample.csv', role(...EDIT), (c) => download(c, toCsv(IMPORT_COLUMNS.map((x) => x.label), [IMPORT_COLUMNS.map((x) => x.sample)]), 'officers-sample.csv', 'text/csv; charset=utf-8'));
  app.post('/import', role(...EDIT), async (c) => {
    const b = await body(c);
    if (typeof b.csv !== 'string' || !b.csv.trim()) throw bad('CSV ફાઇલ ખાલી છે');
    const { rows, missing } = parseCsv(b.csv);
    if (missing.length) throw bad(`CSV માં આ કૉલમ નથી: ${missing.join(', ')}`);
    if (rows.length > 1000) throw bad('એક વખતે 1000 થી ઓછી પંક્તિ આયાત કરો');
    const errors = []; let posts = 0;
    const DRY = Symbol('dry');
    try {
      db.tx(() => {
        rows.forEach((r, n) => {
          try {
            const o = officerInput(r), oid = insertRow('officers', o); keepTerms(o);
            if (r.position_code) {
              let p = db.get('SELECT id FROM positions WHERE code = ?', r.position_code);
              if (!p) { p = { id: newPosition(positionInput({ ...r, code: r.position_code, remarks: '' })) }; posts++; }
              place(c, officerOf(oid), p.id, date(r.start_date, 'હાજર થયાની તારીખ', { req: true, past: true }));
            }
          } catch (e) { errors.push({ row: n + 2, error: e instanceof AppError ? e.message : /UNIQUE/.test(e.message) ? 'અધિકારી કોડ પહેલેથી છે' : 'ખોટી માહિતી' }); }
        });
        if (errors.length || b.dry_run) throw DRY; // કંઈ સાચવ્યા વગર પાછા
        audit(c, 'import', 'officer', null, `CSV થી ${rows.length} અધિકારી અને ${posts} નવી જગ્યા ઉમેરી`);
      });
    } catch (e) { if (e !== DRY) throw e; }
    return c.json({ count: rows.length, new_positions: posts, errors: errors.slice(0, 50), saved: !errors.length && !b.dry_run });
  });

  // ---------- બદલીનો ઇતિહાસ ----------
  // ઓર્ડરની બદલી અને એડમિનના સીધા ફેરફાર એક જ યાદીમાં
  const MV = `(SELECT i.id, 'o' || o.id AS grp, i.created AS seq, o.id AS order_id, o.number, o.order_date, o.mode, o.effective_date, o.status, i.relieved_on, i.joined_on, i.officer_id, i.from_position_id, i.to_position_id, '' AS reason
      FROM (SELECT x.*, (SELECT created_at FROM orders y WHERE y.id = x.order_id) AS created FROM order_items x) i JOIN orders o ON o.id = i.order_id WHERE o.status IN ('approved','completed')
    UNION ALL SELECT -d.id, 'd' || d.grp, d.created_at, NULL, '', d.date, 'direct', d.date, 'completed', CASE WHEN d.from_position_id IS NOT NULL THEN d.date END, CASE WHEN d.to_position_id IS NOT NULL THEN d.date END, d.officer_id, d.from_position_id, d.to_position_id, d.reason FROM direct_moves d)`;
  const MOVE_FROM = `${MV} i JOIN officers f ON f.id = i.officer_id LEFT JOIN positions a ON a.id = i.from_position_id LEFT JOIN positions b ON b.id = i.to_position_id`;
  function moves(where, p, size, off = 0) {
    return db.all(`SELECT i.id, i.order_id, i.number, i.order_date, i.mode, i.effective_date, i.status, i.relieved_on, i.joined_on, i.reason, f.id AS officer_id, f.name, f.code,
      (SELECT g.name FROM ${MV} s JOIN officers g ON g.id = s.officer_id WHERE s.grp = i.grp AND s.from_position_id = i.to_position_id AND s.to_position_id = i.from_position_id) AS swap_with,
      a.designation AS from_designation, a.office AS from_office, a.place AS from_place, a.district AS from_district, b.designation AS to_designation, b.office AS to_office, b.place AS to_place, b.district AS to_district
      FROM ${MOVE_FROM}
      WHERE ${where} ORDER BY COALESCE(i.joined_on, i.relieved_on, i.effective_date, i.order_date) DESC, i.seq DESC, i.id DESC LIMIT ? OFFSET ?`, ...p, size, off);
  }
  function historyQuery(q) {
    const { w, p } = filters(q, { search: ['f.name', 'f.name_en', 'f.code', 'i.number', EN('district', 'a.district'), EN('district', 'b.district'), EN('type', 'a.designation'), EN('type', 'b.designation'), "COALESCE(a.designation,'')", "COALESCE(a.office,'')", "COALESCE(a.place,'')", "COALESCE(b.designation,'')", "COALESCE(b.office,'')", "COALESCE(b.place,'')"] });
    if (q.district) { w.push('(a.district = ? OR b.district = ?)'); p.push(q.district, q.district); }
    if (q.from) { w.push('i.order_date >= ?'); p.push(date(q.from, 'તારીખ')); }
    if (q.to) { w.push('i.order_date <= ?'); p.push(date(q.to, 'તારીખ')); }
    return [w.join(' AND ') || '1', p];
  }
  app.get('/history', (c) => {
    const q = c.req.query(), [w, p] = historyQuery(q), pg = page(q);
    return c.json({ total: db.get(`SELECT COUNT(*) n FROM ${MOVE_FROM} WHERE ${w}`, ...p).n, rows: moves(w, p, pg.size, pg.off).map((r) => (c.get('user').role === 'viewer' ? { ...r, reason: '' } : r)) }); // કારણમાં અંગત વિગત હોઈ શકે
  });
  app.get('/history.csv', role('admin', 'operator', 'approver'), (c) => {
    const [w, p] = historyQuery(c.req.query()), rows = moves(w, p, 100000), L = (r, s) => (r[`${s}_designation`] ? postLabel({ designation: r[`${s}_designation`], office: r[`${s}_office`], place: r[`${s}_place`], district: r[`${s}_district`] }) : '');
    audit(c, 'export', 'history', null, `બદલીનો ઇતિહાસ ડાઉનલોડ કર્યો (${rows.length})`);
    return download(c, toCsv(['ઓર્ડર નંબર', 'ઓર્ડર તારીખ', 'અધિકારી કોડ', 'અધિકારી', 'જૂની પોસ્ટિંગ', 'નવી પોસ્ટિંગ', 'છૂટા થયા', 'હાજર થયા'], rows.map((r) => [r.number || `સીધો ફેરફાર: ${r.reason}`, r.order_date, r.code, r.name, L(r, 'from'), L(r, 'to'), r.relieved_on, r.joined_on])), `transfer-history-${todayIST()}.csv`, 'text/csv; charset=utf-8');
  });

  // ---------- ઓર્ડર ફોર્મેટ ----------
  const templateOf = (tid) => { const t = db.get('SELECT * FROM templates WHERE id = ?', tid); if (!t) throw new AppError(404, 'ફોર્મેટ મળ્યો નથી'); return t; };
  const mapInput = (v) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > 60) throw bad('ફીલ્ડની ગોઠવણી સાચી નથી');
    return v.map((m) => { const f = lookup(String(m?.field ?? '')), find = typeof m?.find === 'string' ? m.find.trim() : ''; if (!f || !find || find.length > 300) throw bad('દરેક ગોઠવણીમાં લખાણ અને ફીલ્ડ બંને આપો'); return { find, field: f.key }; }).sort((a, b) => b.find.length - a.find.length);
  };
  app.get('/templates', (c) => c.json({ rows: db.all('SELECT t.id, t.name, t.kind, t.active, t.version, t.created_at, f.name AS file_name, (SELECT COUNT(*) FROM orders o WHERE o.template_id = t.id) AS used FROM templates t LEFT JOIN files f ON f.id = t.file_id ORDER BY t.active DESC, t.id DESC') }));
  app.get('/templates/:id', role(...EDIT, 'approver'), (c) => {
    const t = templateOf(id(c.req.param('id')));
    t.mappings = JSON.parse(t.mappings); t.file = t.file_id ? db.get('SELECT name, size, mime FROM files WHERE id = ?', t.file_id) : null;
    t.original_text = t.kind === 'text' ? t.body : extractText(O.loadFile(db, t.file_id).bytes, t.kind);
    t.check = O.checkTemplate(db, { ...t, mappings: JSON.stringify(t.mappings) });
    return c.json(t);
  });
  app.get('/templates/:id/file', role(...EDIT, 'approver'), (c) => { const t = templateOf(id(c.req.param('id'))); if (!t.file_id) throw new AppError(404, 'ફાઇલ નથી'); const f = O.loadFile(db, t.file_id); return download(c, f.bytes, f.name, f.mime); });
  app.post('/templates', role(...EDIT), async (c) => {
    const f = await c.req.formData().catch(() => { throw bad('ખોટી વિનંતી'); });
    const file = f.get('file'), extra = f.get('text');
    let t = { name: str(f.get('name'), 'ફોર્મેટનું નામ', { req: true, max: 120 }), kind: 'text', body: str(extra, 'લખાણ', { max: 100000, multi: true }) }, bytes, up;
    if (file && typeof file !== 'string' && file.size) {
      if (file.size > MAX_FILE) throw new AppError(413, 'ફાઇલ 5 MB થી નાની રાખો');
      bytes = new Uint8Array(await file.arrayBuffer());
      up = readUpload(file.name, bytes);
      t.kind = up.kind; t.body = up.kind === 'text' ? up.text || t.body : '';
    } else if (!t.body) throw bad('ફાઇલ પસંદ કરો અથવા લખાણ લખો');
    const nid = db.tx(() => {
      const fid = bytes ? O.saveFile(db, str(file.name, 'ફાઇલ નામ', { max: 200 }).replace(/[\\/]/g, '_'), MIME[up.ext], bytes) : null;
      const n = db.insert('INSERT INTO templates (name,kind,file_id,body,created_at) VALUES (?,?,?,?,?)', t.name, t.kind, fid, t.body, nowIso());
      audit(c, 'create', 'template', n, `ઓર્ડર ફોર્મેટ ઉમેર્યો: ${t.name}${bytes ? ` (${file.name})` : ''}`);
      return n;
    });
    return c.json({ id: nid, kind: t.kind, empty_text: t.kind === 'text' && !t.body }, 201);
  });
  app.put('/templates/:id', role(...EDIT), async (c) => {
    const b = await body(c), t = templateOf(id(c.req.param('id')));
    const o = { name: str(b.name, 'ફોર્મેટનું નામ', { req: true, max: 120 }), mappings: JSON.stringify(mapInput(b.mappings)), active: b.active === false || b.active === 0 ? 0 : 1 };
    if (t.kind === 'text') o.body = str(b.body, 'લખાણ', { req: true, max: 100000, multi: true });
    db.tx(() => { updateRow('templates', t.id, o, b.version); audit(c, 'update', 'template', t.id, `ઓર્ડર ફોર્મેટ સુધાર્યો: ${o.name}`, diff(t, o)); });
    return c.json({ ok: true });
  });
  const docResponse = (c, r, asText) => (asText ? c.json({ kind: r.kind, name: r.name, text: extractText(r.bytes, r.kind) }) : download(c, r.bytes, r.name, MIME[r.kind]));
  app.get('/templates/:id/preview', role(...EDIT, 'approver'), (c) => { const t = templateOf(id(c.req.param('id'))), k = O.outKind(t); return docResponse(c, { bytes: O.renderTemplate(db, t, sampleData()), kind: k, name: `sample.${k}` }, c.req.query('as') === 'text'); });

  // ---------- ટ્રાન્સફર ઓર્ડર ----------
  app.get('/orders', (c) => {
    const q = c.req.query(), pg = page(q);
    const { w, p } = filters(q, { search: ['o.number', 'o.subject', "(SELECT group_concat(f.name, ' ') FROM order_items i JOIN officers f ON f.id = i.officer_id WHERE i.order_id = o.id)"], eq: { status: 'o.status' } });
    if (c.get('user').role === 'viewer') w.push("o.status IN ('approved','completed')");
    const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
    return c.json({ total: db.get(`SELECT COUNT(*) n FROM orders o ${where}`, ...p).n, rows: db.all(`SELECT o.id, o.number, o.order_date, o.subject, o.mode, o.effective_date, o.status, o.apply_error, u.name AS created_name, (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS items FROM orders o JOIN users u ON u.id = o.created_by ${where} ORDER BY o.id DESC LIMIT ? OFFSET ?`, ...p, pg.size, pg.off) });
  });
  const editable = (o) => ['draft', 'returned'].includes(o.status);
  const visible = (c) => { const o = O.getOrder(db, id(c.req.param('id'))); if (c.get('user').role === 'viewer' && !['approved', 'completed'].includes(o.status)) throw new AppError(404, 'ઓર્ડર મળ્યો નથી'); return o; };
  function orderInput(b) {
    const mode = oneOf(b.mode, ['effective_date', 'relieve_join'], 'અમલની રીત');
    const o = { number: str(b.number, 'ઓર્ડર નંબર', { max: 80 }), order_date: date(b.order_date, 'ઓર્ડરની તારીખ', { req: true }), subject: str(b.subject, 'વિષય', { max: 300 }), note: str(b.note, 'નોંધ', { max: 2000, multi: true }), signatory_name: str(b.signatory_name, 'સહી કરનારનું નામ', { max: 120 }), signatory_post: str(b.signatory_post, 'સહી કરનારનો હોદ્દો', { max: 150 }), copies_to: str(b.copies_to, 'નકલ રવાના', { max: 2000, multi: true }), mode, effective_date: mode === 'effective_date' ? date(b.effective_date, 'અમલની તારીખ') : null, template_id: templateOf(id(b.template_id, 'ફોર્મેટ')).id };
    if (!Array.isArray(b.items) || b.items.length > 200) throw bad('અધિકારીઓની યાદી સાચી નથી');
    const seen = new Set();
    const items = b.items.map((i) => { const oid = officerOf(id(i?.officer_id, 'અધિકારી')).id; if (seen.has(oid)) throw bad('એક અધિકારી બે વાર ઉમેરાયા છે'); seen.add(oid); const to = optId(i.to_position_id, 'નવી જગ્યા'); if (to) positionOf(to); return { officer_id: oid, to_position_id: to, remarks: str(i.remarks, 'શેરો', { max: 300 }) }; });
    return { o, items };
  }
  function saveItems(oid, items) {
    db.run('DELETE FROM order_items WHERE order_id = ?', oid);
    items.forEach((i, n) => db.run('INSERT INTO order_items (order_id,seq,officer_id,to_position_id,remarks) VALUES (?,?,?,?,?)', oid, n + 1, i.officer_id, i.to_position_id, i.remarks));
    O.syncFrom(db, oid);
  }
  app.post('/orders', role(...EDIT), async (c) => {
    const { o, items } = orderInput(await body(c));
    return c.json({ id: db.tx(() => { const n = insertRow('orders', { ...o, created_by: c.get('user').id }); saveItems(n, items); audit(c, 'create', 'order', n, `ઓર્ડરનો ડ્રાફ્ટ બનાવ્યો (${items.length} અધિકારી)`); return n; }) }, 201);
  });
  app.put('/orders/:id', role(...EDIT), async (c) => {
    const b = await body(c), old = visible(c), { o, items } = orderInput(b);
    if (!editable(old)) throw new AppError(409, 'મોકલેલો ઓર્ડર સુધારી ન શકાય');
    const brief = (l) => l.map((i) => `${i.officer_id}→${i.to_position_id ?? '-'}`).join(', ');
    db.tx(() => { updateRow('orders', old.id, o, b.version); saveItems(old.id, items); audit(c, 'update', 'order', old.id, `ઓર્ડરનો ડ્રાફ્ટ સુધાર્યો ${o.number}`, { ...diff(old, o), ...diff({ items: brief(old.items) }, { items: brief(items) }) }); });
    return c.json({ ok: true });
  });
  app.get('/orders/:id', (c) => {
    let o = visible(c);
    if (editable(o)) { O.syncFrom(db, o.id); o = O.getOrder(db, o.id); }
    if (editable(o) || o.status === 'submitted') { o.check = O.checkOrder(db, o); if (editable(o)) o.check.errors.push(...O.checkTemplate(db, templateOf(o.template_id)).errors); }
    const u = c.get('user');
    o.can = {
      edit: editable(o) && EDIT.includes(u.role), submit: editable(o) && EDIT.includes(u.role),
      review: o.status === 'submitted' && u.role === 'approver' && u.id !== o.submitted_by && u.id !== o.created_by,
      cancel: (editable(o) && EDIT.includes(u.role)) || (o.status === 'approved' && u.role === 'approver' && !o.items.some((i) => i.relieved_on || i.joined_on)),
      movement: o.status === 'approved' && o.mode === 'relieve_join' && EDIT.includes(u.role),
    };
    if (u.role !== 'viewer') o.log = db.all("SELECT at, username, summary FROM audit_log WHERE entity = 'order' AND entity_id = ? AND action <> 'download' ORDER BY id", o.id);
    return c.json(o);
  });
  app.get('/orders/:id/document', (c) => {
    const o = visible(c), asText = c.req.query('as') === 'text', final = !!o.file_id && !editable(o);
    let r;
    if (final) { const f = O.loadFile(db, o.file_id); r = { bytes: f.bytes, kind: f.name.split('.').pop(), name: f.name }; } // મોકલતી વખતે સાચવેલી એ જ ફાઇલ
    else if (o.status === 'cancelled') throw new AppError(404, 'આ ઓર્ડરનો દસ્તાવેજ નથી');
    else r = O.renderOrder(db, o);
    if (c.req.query('download')) audit(c, 'download', 'order', o.id, `ઓર્ડર ${o.number || 'ડ્રાફ્ટ'} ડાઉનલોડ કર્યો`);
    return docResponse(c, r, asText);
  });
  app.post('/orders/:id/submit', role(...EDIT), (c) => {
    db.tx(() => {
      let o = visible(c);
      if (!editable(o)) throw new AppError(409, 'આ ઓર્ડર પહેલેથી મોકલાયો છે');
      O.syncFrom(db, o.id); o = O.getOrder(db, o.id);
      const errors = [...O.checkOrder(db, o).errors, ...O.checkTemplate(db, templateOf(o.template_id)).errors];
      if (errors.length) throw bad(errors[0], { errors });
      const r = O.renderOrder(db, o), fid = O.saveFile(db, r.name, MIME[r.kind], r.bytes);
      db.run("UPDATE orders SET status = 'submitted', file_id = ?, submitted_by = ?, submitted_at = ?, reviewed_by = NULL, reviewed_at = NULL, version = version + 1 WHERE id = ?", fid, c.get('user').id, nowIso(), o.id);
      audit(c, 'submit', 'order', o.id, `ઓર્ડર ${o.number} ચકાસણી માટે મોકલ્યો`);
    });
    return c.json({ ok: true });
  });
  const CHECKS = ['names', 'postings', 'dates', 'document'];
  app.post('/orders/:id/approve', role('approver'), async (c) => {
    const b = await body(c);
    db.tx(() => {
      const o = visible(c), u = c.get('user');
      if (o.status !== 'submitted') throw new AppError(409, 'આ ઓર્ડર ચકાસણીમાં નથી');
      if (u.id === o.submitted_by || u.id === o.created_by) throw new AppError(403, 'પોતે બનાવેલો ઓર્ડર પોતે મંજૂર ન કરી શકાય');
      if (b.file_sha256 !== o.file_sha256) throw new AppError(409, 'દસ્તાવેજ બદલાયો છે. પાનું ફરી ખોલીને ચકાસો.');
      if (!CHECKS.every((k) => b.checks?.[k] === true)) throw bad('ચકાસણીના બધા મુદ્દા તપાસીને ટિક કરો');
      const { errors } = O.checkOrder(db, o);
      if (errors.length) throw bad(errors[0], { errors });
      db.run("UPDATE orders SET status = 'approved', reviewed_by = ?, reviewed_at = ?, review_note = ?, version = version + 1 WHERE id = ?", u.id, nowIso(), str(b.note, 'નોંધ', { max: 1000, multi: true }), o.id);
      audit(c, 'approve', 'order', o.id, `ઓર્ડર ${o.number} મંજૂર કર્યો`, { sha256: o.file_sha256 });
    });
    O.applyDue(db, system);
    return c.json({ ok: true });
  });
  app.post('/orders/:id/return', role('approver'), async (c) => {
    const b = await body(c), note = str(b.note, 'કારણ', { req: true, max: 1000, multi: true });
    db.tx(() => {
      const o = visible(c); if (o.status !== 'submitted') throw new AppError(409, 'આ ઓર્ડર ચકાસણીમાં નથી');
      db.run("UPDATE orders SET status = 'returned', reviewed_by = ?, reviewed_at = ?, review_note = ?, version = version + 1 WHERE id = ?", c.get('user').id, nowIso(), note, o.id);
      audit(c, 'return', 'order', o.id, `ઓર્ડર ${o.number} સુધારા માટે પાછો મોકલ્યો: ${note}`);
    });
    return c.json({ ok: true });
  });
  app.post('/orders/:id/cancel', role(...EDIT, 'approver'), async (c) => {
    const b = await body(c), note = str(b.note, 'કારણ', { req: true, max: 1000, multi: true }), u = c.get('user');
    db.tx(() => {
      const o = visible(c);
      if (editable(o) ? !EDIT.includes(u.role) : o.status === 'approved' ? u.role !== 'approver' : true) throw new AppError(403, 'આ ઓર્ડર તમે રદ ન કરી શકો');
      if (o.items.some((i) => i.relieved_on || i.joined_on)) throw new AppError(409, 'અમલ શરૂ થઈ ગયો છે, તેથી રદ ન થઈ શકે');
      db.run("UPDATE orders SET status = 'cancelled', review_note = ?, version = version + 1 WHERE id = ?", note, o.id);
      audit(c, 'cancel', 'order', o.id, `ઓર્ડર ${o.number || '(ડ્રાફ્ટ)'} રદ કર્યો: ${note}`);
    });
    return c.json({ ok: true });
  });
  for (const [path, fn, word] of [['relieve', O.relieve, 'છૂટા થયા'], ['join', O.join, 'હાજર થયા']]) app.post(`/orders/:id/items/:item/${path}`, role(...EDIT), async (c) => {
    const b = await body(c), d = date(b.date, 'તારીખ', { req: true, past: true }), iid = id(c.req.param('item'));
    db.tx(() => {
      const o = visible(c), i = o.items.find((x) => x.id === iid); if (!i) throw new AppError(404, 'અધિકારી મળ્યા નથી');
      if (d < o.order_date) throw bad('તારીખ ઓર્ડરની તારીખ પહેલાંની ન હોઈ શકે');
      fn(db, o, i, d);
      audit(c, path, 'order', o.id, `${i.officer.name} ${word} (${d})`, { officer_id: i.officer_id });
    });
    return c.json({ ok: true });
  });

  // ---------- યુઝર અને ઓડિટ (માત્ર એડમિન) ----------
  app.get('/users', role('admin'), (c) => c.json({ rows: db.all('SELECT u.id, u.username, u.name, u.role, u.active, u.must_change, u.created_at, (SELECT MAX(at) FROM audit_log a WHERE a.action = \'login\' AND a.user_id = u.id) AS last_login FROM users u ORDER BY u.active DESC, u.name') }));
  app.post('/users', role('admin'), async (c) => {
    const b = await body(c), username = userName(b.username), name = str(b.name, 'નામ', { req: true, max: 100 }), r = oneOf(b.role, ROLES, 'ભૂમિકા'), pw = A.randomPassword(), h = await A.hashPassword(pw);
    const nid = db.tx(() => { const n = db.insert('INSERT INTO users (username,name,role,pw_hash,must_change,created_at) VALUES (?,?,?,?,1,?)', username, name, r, h, nowIso()); audit(c, 'create', 'user', n, `યુઝર ઉમેર્યો: ${username} (${r})`); return n; });
    return c.json({ id: nid, password: pw }, 201);
  });
  const otherAdmin = (uid) => { if (!db.get("SELECT 1 FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", uid)) throw new AppError(409, 'ઓછામાં ઓછો એક સક્રિય એડમિન રહેવો જોઈએ'); };
  const userOf = (uid) => { const x = db.get('SELECT * FROM users WHERE id = ?', uid); if (!x) throw new AppError(404, 'યુઝર મળ્યો નથી'); return x; };
  app.put('/users/:id', role('admin'), async (c) => {
    const b = await body(c), x = userOf(id(c.req.param('id'))), o = { name: str(b.name, 'નામ', { req: true, max: 100 }), role: oneOf(b.role, ROLES, 'ભૂમિકા'), active: b.active ? 1 : 0 };
    db.tx(() => {
      if (x.role === 'admin' && x.active && (o.role !== 'admin' || !o.active)) otherAdmin(x.id);
      db.run('UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?', o.name, o.role, o.active, x.id);
      if (!o.active || o.role !== x.role) db.run('DELETE FROM sessions WHERE user_id = ?', x.id);
      audit(c, 'update', 'user', x.id, `યુઝર સુધાર્યો: ${x.username}`, diff(x, o));
    });
    return c.json({ ok: true });
  });
  app.post('/users/:id/reset', role('admin'), async (c) => {
    const x = userOf(id(c.req.param('id'))), pw = A.randomPassword(), h = await A.hashPassword(pw);
    db.tx(() => { db.run('UPDATE users SET pw_hash = ?, must_change = 1 WHERE id = ?', h, x.id); db.run('DELETE FROM sessions WHERE user_id = ?', x.id); audit(c, 'password_reset', 'user', x.id, `પાસવર્ડ ફરી બનાવ્યો: ${x.username}`); });
    return c.json({ password: pw });
  });
  app.get('/audit', role('admin'), (c) => {
    const q = c.req.query(), pg = page(q), { w, p } = filters(q, { search: ['summary', 'username', 'ip'], eq: { action: 'action', entity: 'entity' } });
    if (q.from) { w.push('at >= ?'); p.push(new Date(date(q.from, 'તારીખ') + 'T00:00:00+05:30').toISOString()); }
    if (q.to) { w.push('at < ?'); p.push(new Date(+new Date(date(q.to, 'તારીખ') + 'T00:00:00+05:30') + 864e5).toISOString()); }
    const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
    return c.json({ total: db.get(`SELECT COUNT(*) n FROM audit_log ${where}`, ...p).n, rows: db.all(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...p, pg.size, pg.off) });
  });
  return Object.assign(app, { applyDue: () => O.applyDue(db, system) });
}
