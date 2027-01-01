import { tr, lang } from './i18n.js';
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const show = (v) => (v === null || v === undefined || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(show).join('') : String(v).replace(/[&<>"']/g, (c) => ESC[c]));
/** દરેક કિંમત આપમેળે escape થાય છે, તેથી વપરાશકર્તાનું લખાણ HTML તરીકે ચાલતું નથી */
export const html = (s, ...v) => new Raw(s.reduce((a, x, i) => a + show(v[i - 1]) + x));
export const $ = (q, r = document) => r.querySelector(q);
export const $$ = (q, r = document) => [...r.querySelectorAll(q)];
export const fmt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
export const fmtAt = (d) => (d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }) : '');
export const place = (p, s = '') => [p[`${s}office`], p[`${s}place`]].filter(Boolean).join(', ');
let onAuth = () => {};
export const setAuthHandler = (f) => { onAuth = f; };
// ઉપરની પ્રગતિ પટ્ટી: કોઈ પણ વિનંતી ચાલુ હોય ત્યાં સુધી
let busy = 0, bt;
const progress = (n) => { busy += n; clearTimeout(bt); if (busy) bt = setTimeout(() => $('#bar').classList.add('on'), 80); else $('#bar').classList.remove('on'); };
const LIMIT = { read: [8e3, 10e3], write: [60e3], file: 90e3, ...window.__limits };
async function once(path, o, ms) {
  const a = new AbortController(); let t = setTimeout(() => a.abort(), ms);
  try {
    const r = await fetch('/api' + path, { ...o, signal: a.signal });
    if (r.ok && r.headers.get('content-disposition')) { clearTimeout(t); t = setTimeout(() => a.abort(), LIMIT.file); return { ok: true, file: new Response(await r.blob(), { headers: r.headers }) }; }
    return { ok: r.ok, status: r.status, text: await r.text() };
  } finally { clearTimeout(t); }
}
/** દરેક વિનંતીને સમય મર્યાદા છે. માત્ર વાંચવાની વિનંતી એક વાર આપમેળે ફરી થાય છે; લખવાની કદી નહીં, જેથી કંઈ બે વાર ન સચવાય. */
async function send(path, o) {
  const read = o.method === 'GET', tries = read ? LIMIT.read : LIMIT.write; progress(1);
  try {
    for (let i = 0; ; i++) {
      const last = i === tries.length - 1;
      try { const r = await once(path, o, tries[i]); if (r.ok || r.status < 500 || last) return r; } catch (e) {
        if (last) throw new Error(e.name !== 'AbortError' ? 'સર્વર સાથે જોડાણ થતું નથી. ઇન્ટરનેટ તપાસો.' : read ? 'સર્વરનો જવાબ મોડો આવે છે. ફરી પ્રયત્ન કરો.' : 'સર્વરનો જવાબ મળ્યો નહીં. ફરી કરતા પહેલાં તપાસો કે ફેરફાર સચવાયો છે કે નહીં.');
      }
      await new Promise((f) => setTimeout(f, 500));
    }
  } finally { progress(-1); }
}
// સાઇટ અપડેટ થયા પછી જૂના ખુલ્લા પાનાને પોતાની ફાઇલ ન મળે તો
export const part = (p) => p.catch(() => { throw new Error('પોર્ટલ અપડેટ થયું છે અથવા ઇન્ટરનેટ બંધ છે. પાનું ફરી ખોલો.'); });
export async function api(path, body, method) {
  const o = { method: method ?? (body === undefined ? 'GET' : 'POST'), headers: { 'x-requested-with': 'cadre' } };
  if (body instanceof FormData || body instanceof Blob) o.body = body; else if (body !== undefined) { o.body = JSON.stringify(body); o.headers['content-type'] = 'application/json'; }
  const write = o.method !== 'GET'; if (write) fresh();
  let r; try { r = await send(path, o); } finally { if (write) fresh(); }
  if (r.file) return r.file;
  let j; try { j = JSON.parse(r.text); } catch { j = { error: 'સર્વરનો જવાબ સમજાયો નહીં' }; if (r.ok) throw new Error(j.error); }
  if (!r.ok) { const e = Object.assign(new Error(j.error), j, { status: r.status }); if ((r.status === 401 && path !== '/login') || j.must_change) onAuth(e); throw e; }
  return j;
}
// છેલ્લે મળેલી માહિતી તરત બતાવો અને પાછળથી તાજી કરો. કોઈ પણ ફેરફાર પછી આ યાદી ખાલી થાય છે.
const kept = new Map(); let gen = 0, onFresh = () => {};
const fresh = () => { gen++; kept.clear(); };
export const setFreshHandler = (f) => { onFresh = f; };
export async function quick(path) {
  const pull = async () => { const g = gen, v = await api(path); if (g === gen) kept.set(path, { v, s: JSON.stringify(v), at: Date.now() }); return v; }, k = kept.get(path);
  if (!k) return pull();
  if (Date.now() - k.at > 3000) { k.at = Date.now(); pull().then((v) => { if (JSON.stringify(v) !== k.s) onFresh(); }, () => {}); }
  return k.v;
}
export async function save(path, body) {
  const r = await api(path, body), b = await r.blob(), n = decodeURIComponent(/filename\*=UTF-8''(.+)$/.exec(r.headers.get('content-disposition'))?.[1] ?? 'file');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: n }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
let tt;
export function toast(m, isBad) { const t = $('#toast'); t.textContent = m; t.className = isBad ? 'on bad' : 'on'; clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, isBad ? 6000 : 3500); }
export const formData = (f) => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
export const errBox = (e) => (e.errors?.length > 1 ? html`<ul>${e.errors.map((x) => html`<li>${x}</li>`)}</ul>` : html`${e.message}`);

/** ફોર્મવાળું dialog. onSave નિષ્ફળ જાય તો ભૂલ અંદર જ બતાવે. */
export function modal({ title, body, ok = 'સાચવો', danger, onSave, ready }) {
  return new Promise((done) => {
    const d = document.createElement('dialog'); d.setAttribute('aria-label', title);
    d.innerHTML = html`<form method="dialog"><h2>${title}</h2><div class="err" role="alert"></div>${body}<div class="foot"><button type="button" class="sec" data-x>${onSave ? 'રહેવા દો' : 'બંધ કરો'}</button>${onSave && html`<button type="submit" class="${danger ? 'danger' : ''}">${ok}</button>`}</div></form>`;
    document.body.append(d); const f = $('form', d); let r = null;
    $('[data-x]', d).onclick = () => d.close(); d.onclose = () => { d.remove(); done(r); };
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = $('[type=submit]', f); if (!b || b.disabled) return; b.disabled = true;
      try { r = (await onSave(formData(f), f)) ?? true; d.close(); } catch (x) { $('.err', f).innerHTML = errBox(x); $('.err', f).scrollIntoView({ block: 'center' }); } finally { b.disabled = false; }
    };
    d.showModal(); ready?.(d);
  });
}
let cid = 0;
/** શોધીને પસંદ કરવાની યાદી. items: [{id,label,sub,vac}] */
export function combo(host, { items, value, placeholder, label, name, onPick }) {
  const n = `cb${++cid}`; let cur = items.find((i) => i.id === value) ?? null, list = [], at = -1;
  host.classList.add('combo');
  host.innerHTML = html`<input id="${n}" role="combobox" aria-expanded="false" aria-controls="${n}l" aria-autocomplete="list" aria-label="${label}" autocomplete="off" placeholder="${placeholder}" value="${tr(cur?.label ?? '')}">${name && html`<input type="hidden" name="${name}" value="${cur?.id ?? ''}">`}<ul id="${n}l" role="listbox" hidden></ul>`;
  const inp = $('input', host), ul = $('ul', host), hid = $('[type=hidden]', host);
  const close = () => { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
  const mark = () => { $$('li', ul).forEach((l, i) => l.setAttribute('aria-selected', i === at)); const l = ul.children[at]; if (l?.id) { inp.setAttribute('aria-activedescendant', l.id); l.scrollIntoView({ block: 'nearest' }); } };
  const open = (q) => {
    const w = q.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
    list = items.filter((i) => { const s = `${i.label} ${i.sub ?? ''}${lang === 'en' ? ` ${tr(i.label)} ${tr(i.sub ?? '')}` : ''}`.toLowerCase(); return w.every((x) => s.includes(x)); }).slice(0, 60); at = -1;
    ul.innerHTML = list.length ? html`${list.map((i, k) => html`<li role="option" id="${n}o${k}" data-k="${k}">${i.label} ${i.vac && html`<span class="tag vac">ખાલી</span>`}<span class="soft">${i.sub}</span></li>`)}` : html`<li class="soft">કંઈ મળ્યું નથી</li>`;
    ul.hidden = false; inp.setAttribute('aria-expanded', 'true');
  };
  const pick = (i) => { cur = i; inp.value = tr(i?.label ?? ''); if (hid) hid.value = i?.id ?? ''; close(); onPick?.(i); };
  inp.onfocus = () => { inp.select(); open(''); }; inp.oninput = () => open(inp.value);
  inp.onblur = () => setTimeout(() => { if (!host.isConnected) return; close(); if (!inp.value.trim() && cur) pick(null); else inp.value = tr(cur?.label ?? ''); }, 160);
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (ul.hidden) open(''); at = Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); mark(); }
    else if (e.key === 'Enter' && !ul.hidden) { e.preventDefault(); if (list[at] ?? (list.length === 1 && list[0])) pick(list[at] ?? list[0]); }
    else if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
  };
  ul.onmousedown = (e) => { e.preventDefault(); const l = e.target.closest('[data-k]'); if (l) { pick(list[l.dataset.k]); inp.blur(); } };
}
/** Word ફાઇલનું સાચું પ્રીવ્યૂ; બીજા પ્રકાર માટે લખાણ */
export async function showDoc(box, path) {
  box.innerHTML = html`<p class="soft">પ્રીવ્યૂ તૈયાર થાય છે…</p>`;
  try {
    const r = await api(path), blob = await r.blob();
    if (/wordprocessingml/.test(blob.type)) {
      const { renderAsync } = await part(import('docx-preview')); box.innerHTML = '';
      await renderAsync(blob, box, null, { renderAltChunks: false, useBase64URL: true, ignoreLastRenderedPageBreak: true });
      for (const a of $$('a[href]', box)) if (!/^(https?:|mailto:|#)/i.test(a.getAttribute('href'))) a.removeAttribute('href');
      const w = $('.docx-wrapper', box), sec = $('section.docx', box);
      // પાનું ખાનાની પહોળાઈમાં સમાવો; વાંચી ન શકાય એટલું નાનું ન કરો
      if (w && sec) { const full = sec.offsetWidth, fit = () => { const cs = getComputedStyle(box), z = (box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / full; w.style.zoom = Math.max(.55, Math.min(1, z)); }; fit(); new ResizeObserver(fit).observe(box); }
      return 'docx';
    }
    const j = await api(`${path}${path.includes('?') ? '&' : '?'}as=text`);
    box.innerHTML = html`<p class="small soft">.${j.kind} ફાઇલનું લખાણ અહીં દેખાય છે. મૂળ લેઆઉટ જોવા ફાઇલ ડાઉનલોડ કરીને ખોલો.</p><pre>${j.text}</pre>`;
    return j.kind;
  } catch (e) { box.innerHTML = html`<p class="err">${e.message}</p>`; return null; }
}
export function printDoc(box) { let p = $('#print'); p?.remove(); p = document.createElement('div'); p.id = 'print'; p.innerHTML = box.innerHTML; document.body.append(p); window.print(); }
/** PDF માંથી લખાણ, બ્રાઉઝરમાં જ */
export async function pdfText(file) {
  const pdf = await part(import('pdfjs-dist/legacy/build/pdf.mjs')); pdf.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }), doc = await task.promise; let out = '';
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    const { items } = await (await doc.getPage(i)).getTextContent(); let y = null;
    for (const t of items) { if (!('str' in t)) continue; if (y !== null && Math.abs(t.transform[5] - y) > 4 && !out.endsWith('\n')) out += '\n'; out += t.str; if (t.hasEOL && !out.endsWith('\n')) out += '\n'; if (t.str.trim()) y = t.transform[5]; }
    out += '\n';
  }
  await task.destroy(); return out.trim();
}

/** સ્કેન બતાવો: ફોટો સીધો, PDF નાં પાનાં ચિત્ર તરીકે */
export async function showScan(box, path) {
  box.innerHTML = html`<p class="soft">પ્રીવ્યૂ તૈયાર થાય છે…</p>`;
  try {
    const blob = await (await api(path)).blob();
    if (blob.type !== 'application/pdf') { const i = new Image(); i.alt = ''; i.src = URL.createObjectURL(blob); await i.decode(); URL.revokeObjectURL(i.src); box.replaceChildren(i); return; }
    const pdf = await part(import('pdfjs-dist/legacy/build/pdf.mjs')); pdf.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const task = pdf.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }), doc = await task.promise, n = Math.min(doc.numPages, 20); box.replaceChildren();
    for (let i = 1; i <= n && box.isConnected; i++) { const g = await doc.getPage(i), w = g.getViewport({ scale: 1 }).width, v = g.getViewport({ scale: 1400 / w }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; box.append(c); await g.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; }
    if (doc.numPages > n) box.insertAdjacentHTML('beforeend', `${html`<p class="soft">પહેલાં ${n} પાનાં બતાવ્યાં છે. બાકીનાં માટે ફાઇલ ડાઉનલોડ કરો.</p>`}`);
    await task.destroy();
  } catch (e) { console.warn(e); box.innerHTML = html`<p class="soft">પ્રીવ્યૂ બતાવી શકાયું નથી. ફાઇલ ડાઉનલોડ કરીને જુઓ.</p>`; }
}
/** મોબાઇલના મોટા ફોટા નાના કરો, જેથી 5 MB ની મર્યાદામાં રહે અને ઝડપથી ખૂલે */
export async function shrink(file) {
  if (!/^image\//.test(file.type) || file.size < 1.5e6) return file;
  try {
    const b = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const out = await new Promise((f) => c.toBlob(f, 'image/jpeg', .85)); return out && out.size < file.size ? new File([out], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
