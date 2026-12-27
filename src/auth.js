import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { AppError, bad } from './util.js';

const N = 2 ** 15, r = 8, p = 3, LEN = 32;
const derive = (pw, salt, o) => new Promise((ok, no) =>
  scrypt(pw.normalize('NFKC'), salt, LEN, { ...o, maxmem: 128 * o.N * o.r * 2 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const k = await derive(pw, salt, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${k.toString('base64')}`;
}
export async function verifyPassword(pw, stored) {
  const [, n, rr, pp, salt, key] = stored.split('$');
  const k = await derive(pw, Buffer.from(salt, 'base64'), { N: +n, r: +rr, p: +pp });
  return timingSafeEqual(k, Buffer.from(key, 'base64'));
}
let dummy;
export const dummyHash = () => (dummy ??= hashPassword(randomBytes(12).toString('hex'))); // username છે કે નહીં તે સમયથી ન પકડાય

export function checkPasswordRules(pw, username = '') {
  if (typeof pw !== 'string' || pw.length < 10) throw bad('પાસવર્ડ ઓછામાં ઓછા 10 અક્ષરનો રાખો');
  if (pw.length > 200) throw bad('પાસવર્ડ બહુ લાંબો છે');
  if (username && pw.toLowerCase().includes(username.toLowerCase())) throw bad('પાસવર્ડમાં યુઝરનેમ ન વાપરો');
  if (new Set(pw).size < 5) throw bad('પાસવર્ડ બહુ સરળ છે');
}
const ABC = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomPassword = () => {
  let s = '';
  while (s.length < 14) for (const b of randomBytes(20)) if (b < 256 - (256 % ABC.length) && s.length < 14) s += ABC[b % ABC.length];
  return s.replace(/(.{5})(.{4})/, '$1-$2-');
};
export const sha256 = (x) => createHash('sha256').update(x).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const safeEqual = (a, b) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

const IDLE = 30 * 60e3, MAX = 9 * 3600e3, WINDOW = 15 * 60e3;
export function createSession(db, userId) {
  const token = newToken(), now = Date.now();
  db.run('DELETE FROM sessions WHERE last_seen < ? OR created_at < ?', now - IDLE, now - MAX);
  db.run('INSERT INTO sessions (token_hash, user_id, created_at, last_seen) VALUES (?,?,?,?)', sha256(token), userId, now, now);
  return token;
}
export function readSession(db, token) {
  if (!token) return null;
  const h = sha256(token), now = Date.now();
  const s = db.get(`SELECT s.created_at, s.last_seen, u.id, u.username, u.name, u.role, u.must_change
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND u.active = 1`, h);
  if (!s) return null;
  if (now - s.last_seen > IDLE || now - s.created_at > MAX) { db.run('DELETE FROM sessions WHERE token_hash = ?', h); return null; }
  if (now - s.last_seen > 60e3) db.run('UPDATE sessions SET last_seen = ? WHERE token_hash = ?', now, h);
  return { id: s.id, username: s.username, name: s.name, role: s.role, must_change: s.must_change };
}

// 15 મિનિટમાં યુઝરનેમ+IP દીઠ 5, IP દીઠ 30 અને યુઝરનેમ દીઠ 50 ભૂલ પછી લોગિન થોભે
const LIMITS = (user, ip) => [[`ui:${user.toLowerCase()}|${ip}`, 5], [`ip:${ip}`, 30], [`u:${user.toLowerCase()}`, 50]];
export function assertNotThrottled(db, user, ip) {
  for (const [k, max] of LIMITS(user, ip)) {
    const f = db.get('SELECT count, first_at FROM login_fails WHERE key = ?', k);
    if (f && Date.now() - f.first_at < WINDOW && f.count >= max) throw new AppError(429, 'ઘણી વાર ખોટો પ્રયાસ થયો. 15 મિનિટ પછી ફરી પ્રયત્ન કરો.');
  }
}
export function noteFailure(db, user, ip) {
  const now = Date.now();
  db.run('DELETE FROM login_fails WHERE first_at < ?', now - WINDOW);
  for (const [k] of LIMITS(user, ip)) db.run('INSERT INTO login_fails (key,count,first_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count = count + 1', k, now);
}
export function clearFailures(db, user, ip) {
  const [[ui], ...rest] = LIMITS(user, ip);
  db.run('DELETE FROM login_fails WHERE key = ?', ui);
  for (const [k] of rest) db.run('UPDATE login_fails SET count = MAX(count - 1, 0) WHERE key = ?', k); // સફળ લોગિન ભૂલમાં ન ગણાય
}
