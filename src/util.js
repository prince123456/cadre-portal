export class AppError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const bad = (m, extra) => new AppError(400, m, extra);
export const nowIso = () => new Date().toISOString();
// ભારતીય સમય પ્રમાણે આજની તારીખ (સર્વર UTC માં હોય તો પણ)
export const todayIST = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
export const fmtDate = (d) => (d ? d.split('-').reverse().join('/') : '');
export const isDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s && s >= '1900-01-01' && s <= '2199-12-31';
};
export function str(v, label, { req = false, max = 200, multi = false } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw bad(`${label}: ખોટી માહિતી`);
  v = v.normalize('NFC').replace(multi ? /[\u0000-\u0008\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, multi ? '' : ' ').trim();
  if (req && !v) throw bad(`${label} જરૂરી છે`);
  if (v.length > max) throw bad(`${label} ${max} અક્ષરથી લાંબું છે`);
  return v;
}
export function date(v, label, { req = false, past = false } = {}) {
  if (!v) { if (req) throw bad(`${label} જરૂરી છે`); return null; }
  if (!isDate(v)) throw bad(`${label}: તારીખ સાચી નથી`);
  if (past && v > todayIST()) throw bad(`${label} ભવિષ્યની ન હોઈ શકે`);
  return v;
}
export const id = (v, label = 'ID') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw bad(`${label} સાચું નથી`);
  return n;
};
export const optId = (v, label) => (v === null || v === undefined || v === '' ? null : id(v, label));
export const oneOf = (v, list, label) => { if (!list.includes(v)) throw bad(`${label} સાચું નથી`); return v; };
export const postLabel = (p) => (p ? `${p.designation}, ${p.office && `${p.office}, `}${p.place}${p.district && p.district !== p.place ? `, જિ. ${p.district}` : ''}` : '');
