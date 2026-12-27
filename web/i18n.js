import { EN } from './en.js';

// મૂળ લખાણ ગુજરાતીમાં છે. અંગ્રેજી પસંદ હોય ત્યારે પાના પર આવતું દરેક લખાણ en.js ની યાદીથી બદલાય છે.
// {} એટલે વચ્ચે આવતી કિંમત (નામ, તારીખ, સંખ્યા); તે પણ અલગથી અનુવાદ થાય છે. માહિતીનાં અંગ્રેજી નામ સર્વરની /meta યાદીમાંથી આવે છે.
let store; try { store = window.localStorage; } catch { store = null; }
export let lang = store?.getItem('lang') === 'en' ? 'en' : 'gu';
let data = new Map(), cache = new Map();
export const missing = new Set();
const GU = /[\u0A80-\u0AFF]/, esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const exact = new Map(Object.entries(EN).filter(([k]) => !k.includes('{}')));
const patterns = Object.entries(EN).filter(([k]) => k.includes('{}')).sort((a, b) => b[0].length - a[0].length).map(([k, v]) => [new RegExp(`^${esc(k).replaceAll('{}', '([\\s\\S]*?)')}$`), v]);
export const setData = (m) => { data = new Map(Object.entries(m ?? {})); cache = new Map(); };

function find(s) {
  const hit = exact.get(s) ?? data.get(s); if (hit !== undefined) return hit;
  for (const [re, out] of patterns) { const m = re.exec(s); if (m) { let i = 0; return out.replace(/\{(\d?)\}/g, (_, n) => tr(m[n ? +n : ++i])); } }
  // "પદ, કચેરી, સ્થળ" જેવી યાદી, અથવા આસપાસ ચિહ્ન / અંક
  for (const sep of [' → ', ' · ', ', ']) if (s.includes(sep)) { const p = s.split(sep).map((x) => [x, tr(x)]); if (p.every(([, y]) => !GU.test(y))) return p.map((x) => x[1]).join(sep); }
  const m = /^([^\u0A80-\u0AFF{]*)([\s\S]*?)([^\u0A80-\u0AFF}]*)$/.exec(s);
  if (m && (m[1] || m[3])) { const x = tr(m[2]); if (!GU.test(x)) return m[1] + x + m[3]; }
  return null;
}
export function tr(s) {
  if (lang !== 'en' || typeof s !== 'string' || !GU.test(s)) return s;
  const c = s.trim().replace(/\s+/g, ' '); let r = cache.get(c);
  if (r === undefined) { r = find(c); if (r === null) { missing.add(c); r = c; } cache.set(c, r); }
  return s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0];
}
const SKIP = '.doc,.src,.secret,textarea,script,style,#print,[data-raw]', ATTR = ['placeholder', 'aria-label', 'title', 'data-l', 'label'];
export function translate(root) {
  if (lang !== 'en') return;
  if (root.nodeType === 3) { if (!root.parentElement?.closest(SKIP)) { const t = tr(root.data); if (t !== root.data) root.data = t; } return; }
  if (root.nodeType !== 1 || root.closest(SKIP)) return;
  const w = document.createTreeWalker(root, 5, { acceptNode: (n) => (n.nodeType === 1 && n.matches(SKIP) ? 2 : 1) });
  for (let n = root; n; n = w.nextNode()) {
    if (n.nodeType === 3) { const t = tr(n.data); if (t !== n.data) n.data = t; }
    else for (const a of ATTR) { const v = n.getAttribute(a); if (v && GU.test(v)) n.setAttribute(a, tr(v)); }
  }
}
new MutationObserver((l) => { for (const m of l) m.addedNodes.forEach((n) => { if (n.isConnected) translate(n); }); }).observe(document.body, { childList: true, subtree: true });
export function setLang(l) { lang = l; cache = new Map(); document.documentElement.lang = l; try { store?.setItem('lang', l); } catch { /* ખાનગી વિન્ડો */ } }
document.documentElement.lang = lang;
if (window.__i18nTest) window.__i18nTest(missing);
