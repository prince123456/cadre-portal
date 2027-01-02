import { reportUI } from './reports.js';
import { html, $, $$, part, fmt, fmtAt, place, api, save, toast, formData, errBox, modal, combo, showDoc, printDoc, pdfText, showScan, shrink, setAuthHandler, quick, setFreshHandler } from './lib.js';
import { tr, lang, setLang, setData } from './i18n.js';
import { moveView, tileMap, districtBody } from './views.js';
import { DISTRICTS, STANDARD, MAIN_TYPE, POST_TYPES } from '../src/gujarat.js';

const S = { user: null, today: '', meta: null };
const ROLE = { admin: 'એડમિન', operator: 'ઓપરેટર', approver: 'મંજૂરકર્તા', viewer: 'દર્શક' };
const OSTAT = { draft: ['ડ્રાફ્ટ', ''], submitted: ['ચકાસણી બાકી', 'info'], returned: ['સુધારા માટે પાછો', 'bad'], approved: ['મંજૂર, અમલ બાકી', 'info'], completed: ['અમલ થયો', 'ok'], cancelled: ['રદ', 'bad'] };
const FSTAT = { active: 'સેવામાં સક્રિય', deputation: 'પ્રતિનિયુક્તિ પર', retired: 'નિવૃત્ત', left: 'સેવા સમાપ્ત' };
const MODE = { effective_date: 'નક્કી કરેલી તારીખે', relieve_join: 'છૂટા / હાજર થયાની નોંધ પ્રમાણે' };
const canEdit = () => ['admin', 'operator'].includes(S.user.role);
const isAdmin = () => S.user.role === 'admin';
const canExport = () => S.user.role !== 'viewer';
const otag = (s) => html`<span class="tag ${OSTAT[s][1]}">${OSTAT[s][0]}</span>`;
const vac = html`<span class="tag vac">ખાલી</span>`;
const opts = (list, sel, all) => html`${all !== undefined && html`<option value="">${all}</option>`}${list.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return html`<option value="${v}" ${v === sel ? html`selected` : ''}>${l}</option>`; })}`;
const field = (label, name, v = '', o = {}) => html`<label class="${o.full ? 'full' : ''}">${label}${!o.req && !o.hideOpt && html` <span class="opt">(વૈકલ્પિક)</span>`}${o.area ? html`<textarea name="${name}">${v}</textarea>` : html`<input name="${name}" type="${o.type ?? 'text'}" value="${v ?? ''}" ${o.req ? html`required` : ''} ${o.list ? html`list="${o.list}"` : ''} ${o.max ? html`max="${o.max}"` : ''} ${o.ph ? html`placeholder="${o.ph}"` : ''} autocomplete="${o.ac ?? 'off'}">`}</label>`;
// Shri, Smt., Dr. વગેરે નામમાં પહેલેથી હોય તો સંબોધન બીજી વાર ન લખાય
const titled = (f) => (f.title && !/^(shri|smt|kum|miss|mrs?|ms|dr|lt)[.\s]|^(શ્રી|શ્રીમતી|કુ\.|ડૉ)/i.test(f.name) ? html`${f.title} <span>${f.name}</span>` : f.name);
const datalists = () => html`${['offices', 'places', 'cadres'].map((k) => html`<datalist id="dl-${k}">${S.meta[k].map((v) => html`<option value="${v}" label="${v}">`)}</datalist>`)}`;
const head = (t, sub, act, crumb) => html`<div class="head"><div>${crumb && html`<a class="crumb" href="${crumb[0]}">← ${crumb[1]}</a>`}<h1>${t}</h1>${sub && html`<p class="soft">${sub}</p>`}</div><div class="actions">${act}</div></div>`;
const loadMeta = async () => { S.meta = await api('/meta'); setData(S.meta.en); };
// ભાષાનું બટન હંમેશાં બીજી ભાષાના પોતાના નામે
const langBtn = () => html`<button type="button" class="lang" data-lang data-raw lang="${lang === 'en' ? 'gu' : 'en'}">${lang === 'en' ? 'ગુજરાતી' : 'English'}</button>`;
document.addEventListener('click', (e) => { if (!e.target.closest('[data-lang]')) return; setLang(lang === 'en' ? 'gu' : 'en'); if (S.user && !S.user.must_change) { $('#app').innerHTML = ''; route(); } else boot(); });
const empty = (m) => html`<div class="empty">${m}</div>`;
const tryDo = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, true); } };

/* ---------- પ્રવેશ ---------- */
function authPage(inner) { document.body.classList.remove('nav-open'); $('#app').innerHTML = html`<div class="auth"><div class="card"><div class="auth-top"><img src="/icon.svg" alt="">${langBtn()}</div>${inner}</div></div>`; }
function bindAuth(fn) { const f = $('#app form'); f.onsubmit = async (e) => { e.preventDefault(); const b = $('[type=submit]', f); b.disabled = true; try { await fn(formData(f)); } catch (x) { $('.err', f).textContent = x.message; } finally { b.disabled = false; } }; }
function loginPage(msg = '') {
  S.user = null;
  authPage(html`<h1>કેડર પોર્ટલ</h1><p class="soft">અધિકારીઓ, જગ્યાઓ અને બદલી</p><form><div class="err" role="alert">${msg}</div>${field('યુઝરનેમ', 'username', '', { req: 1, ac: 'username' })}${field('પાસવર્ડ', 'password', '', { req: 1, type: 'password', ac: 'current-password' })}<button type="submit">લોગિન</button></form>`);
  bindAuth(async (d) => { await api('/login', d); await boot(); });
}
function passwordPage(first) {
  authPage(html`<h1>પાસવર્ડ બદલો</h1><p class="soft">${first ? 'આગળ વધતા પહેલાં તમારો પોતાનો પાસવર્ડ રાખો.' : ''} ઓછામાં ઓછા 10 અક્ષર.</p><form><div class="err" role="alert"></div>${field('હાલનો પાસવર્ડ', 'current', '', { req: 1, type: 'password', ac: 'current-password' })}${field('નવો પાસવર્ડ', 'password', '', { req: 1, type: 'password', ac: 'new-password' })}${field('નવો પાસવર્ડ ફરીથી', 'again', '', { req: 1, type: 'password', ac: 'new-password' })}<button type="submit">પાસવર્ડ બદલો</button>${!first && html`<p style="margin:1rem 0 0"><a href="#/">પાછા જાઓ</a></p>`}</form>`);
  bindAuth(async (d) => { if (d.password !== d.again) throw new Error('બંને નવા પાસવર્ડ સરખા નથી'); await api('/password', d); toast('પાસવર્ડ બદલાયો'); location.hash = '#/'; await boot(); });
}
function setupPage() {
  authPage(html`<h1>પ્રથમ સેટઅપ</h1><p class="soft">પહેલું એડમિન ખાતું બનાવો. ટોકન સર્વરની ગોઠવણીમાંથી મળશે.</p><form><div class="err" role="alert"></div>${field('સેટઅપ ટોકન', 'token', '', { req: 1, type: 'password' })}${field('તમારું નામ', 'name', '', { req: 1 })}${field('યુઝરનેમ (અંગ્રેજીમાં)', 'username', '', { req: 1, ac: 'username' })}${field('પાસવર્ડ (ઓછામાં ઓછા 10 અક્ષર)', 'password', '', { req: 1, type: 'password', ac: 'new-password' })}<button type="submit">પોર્ટલ શરૂ કરો</button></form>`);
  bindAuth(async (d) => {
    await api('/setup', d);
    await boot();
  });
}
setAuthHandler((e) => (e.must_change ? passwordPage(true) : S.user && loginPage('સમય પૂરો થયો હોવાથી ફરી લોગિન કરો.')));

/* ---------- માળખું ---------- */
const NAV = [['', 'ડેશબોર્ડ'], ['reports', 'રિપોર્ટ'], ['districts', 'જિલ્લાવાર'], ['officers', 'અધિકારીઓ'], ['positions', 'જગ્યાઓ'], ['vacancies', 'વેકન્સી'], ['charge-needed', 'Charge arrangement needed'], ['charges', 'Charge Arrangement'], ['orders', 'ટ્રાન્સફર ઓર્ડર'], ['scans', 'સ્કેન કરેલા ઓર્ડર', () => S.user.role !== 'viewer'], ['history', 'બદલીનો ઇતિહાસ'], null, ['manage', 'સંચાલન', isAdmin], ['templates', 'ઓર્ડર ફોર્મેટ', () => S.user.role !== 'viewer'], ['users', 'યુઝર', isAdmin], ['audit', 'ઓડિટ લોગ', isAdmin]];
function shell() {
  $('#app').innerHTML = html`<div class="shell"><div class="shade"></div><aside class="side"><div class="logo"><img src="/icon.svg" alt="">કેડર પોર્ટલ</div><nav aria-label="મુખ્ય">${NAV.map((n) => (!n ? (S.user.role !== 'viewer' && html`<hr>`) : (!n[2] || n[2]()) && html`<a href="#/${n[0]}" data-n="${n[0]}">${n[1]}</a>`))}</nav><div class="who"><b>${S.user.name}</b><br>${ROLE[S.user.role]}<br>${langBtn()}<br><button class="link" data-pw>પાસવર્ડ બદલો</button><button class="link" data-out>લોગઆઉટ</button></div></aside>
  <div><div class="top"><button data-menu aria-label="મેનુ ખોલો">☰</button><span style="flex:1">કેડર પોર્ટલ</span>${langBtn()}</div><main id="main" tabindex="-1"></main></div></div>`;
  // કંઈ પરત ન કરવું: onclick માંથી false પરત થાય તો બ્રાઉઝર લિંક ખોલતું નથી
  const nav = (o) => { document.body.classList.toggle('nav-open', o); };
  $('[data-menu]').onclick = () => nav(true); $('.shade').onclick = () => nav(false); $('.side nav').onclick = () => nav(false);
  $('[data-pw]').onclick = () => { location.hash = '#/password'; }; $('[data-out]').onclick = async () => { await tryDo(() => api('/logout', {})); loginPage(); };
}
const PAGES = { '': dashboard, districts, district, manage, officers, officer, positions, position, vacancies, 'charge-needed': chargeNeeded, charges, orders, order, 'order-edit': orderEdit, scans, history: historyPage, reports: (m, src, q) => (canExport() && src !== 'lists' ? reportPage(m, src, q) : reports(m)), templates, template, users, audit };
let seq = 0;
async function route(quiet = false) {
  if (!S.user) return; quiet = quiet === true;
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?'), [name, arg] = path.split('/').map(decodeURIComponent);
  if (name === 'password') return passwordPage(false);
  if (!$('#main')) shell();
  const active = { district: 'districts', officer: 'officers', position: 'positions', order: 'orders', 'order-edit': 'orders', template: 'templates' }[name] ?? name;
  $$('.side nav a').forEach((a) => (a.dataset.n === active ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const my = ++seq, main = document.createElement('main'); main.id = 'main'; main.tabIndex = -1; if (!quiet) $('#main').setAttribute('aria-busy', 'true');
  try { await (PAGES[name] ?? notFound)(main, arg, Object.fromEntries(new URLSearchParams(qs ?? ''))); } catch (e) { if (!S.user || quiet) return; main.innerHTML = html`<h1>પાનું ખૂલ્યું નહીં</h1>${retryBox(e)} <a class="btn sec" href="#/">ડેશબોર્ડ પર જાઓ</a>`; $('[data-retry]', main).onclick = route; }
  if (my !== seq || !$('#main')) return;
  $('#main').replaceWith(main); document.title = `${tr($('h1', main)?.textContent ?? '')} · ${tr('કેડર પોર્ટલ')}`; if (!quiet) window.scrollTo(0, 0); main.dispatchEvent(new Event('shown'));
}
const notFound = (m) => { m.innerHTML = html`<h1>પાનું મળ્યું નથી</h1><a href="#/">ડેશબોર્ડ પર જાઓ</a>`; };
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
const retryBox = (e) => html`<p class="err" role="alert">${e.message}</p><button data-retry>ફરી પ્રયત્ન કરો</button>`;
async function boot() {
  let s; try { s = await api('/boot'); } catch (e) { $('#app').innerHTML = html`<div class="boot">${retryBox(e)}</div>`; $('[data-retry]').onclick = boot; return; }
  S.today = s.today; S.user = s.user;
  if (s.needs_setup) return setupPage();
  if (!s.user) return loginPage();
  if (s.user.must_change) return passwordPage(true);
  S.meta = s.meta; setData(s.meta.en); $('#app').innerHTML = ''; await route();
  if (s.backup_due) dailyBackup();
}
/* ---------- બેકઅપ ---------- */
async function backupNow() { await save('/backup.zip'); await api('/backup/done', {}); }
let backing = false;
// દિવસના પહેલા એડમિન લોગિન પર પૂરો બેકઅપ આપમેળે ઊતરે. નિષ્ફળ જાય તો બટન સાથે જણાવે.
async function dailyBackup() {
  if (backing) return; backing = true;
  try { await backupNow(); toast('આજનો બેકઅપ ડાઉનલોડ થયો. ફાઇલ સુરક્ષિત જગ્યાએ રાખો.'); $('.nobackup')?.remove(); }
  catch (e) {
    if (S.user && $('.top') && !$('.nobackup')) { const d = document.createElement('div'); d.className = 'nobackup'; d.innerHTML = html`<span>આજનો બેકઅપ ડાઉનલોડ થયો નથી.</span> <button type="button" class="link">ફરી પ્રયત્ન કરો</button>`; $('.top').after(d); $('button', d).onclick = dailyBackup; } else if (S.user) toast(e.message, true);
  } finally { backing = false; }
}
async function backupTab(m, pre, sub) {
  const b = await api('/backup'), left = b.missing_files.length;
  m.innerHTML = html`${head('સંચાલન', sub)}${pre}
  <section class="card"><h2>રોજનો બેકઅપ</h2><p>દરરોજ એડમિન પહેલી વાર પોર્ટલ ખોલે ત્યારે પૂરી માહિતીની ZIP ફાઇલ આપમેળે ડાઉનલોડ થાય છે. તેમાં Excel ફાઇલ છે, અને પોર્ટલ ફરી ઊભું કરવા માટેની બધી માહિતી પણ છે.</p><p class="soft">${b.last ? `છેલ્લો બેકઅપ: ${fmtAt(b.last)}` : 'હજી એક પણ બેકઅપ લેવાયો નથી.'}</p><button type="button" data-bk>હમણાં બેકઅપ ડાઉનલોડ કરો</button><p class="small soft" style="margin:.8rem 0 0">આ ફાઇલમાં અંગત માહિતી છે. બીજા કોઈને ન મોકલો.</p></section>
  <section class="card"><h2>બેકઅપમાંથી પાછું ભરો</h2>${left ? html`<p class="warn">${left} ફાઇલ ભરવાની બાકી છે. એ જ ZIP ફાઇલ ફરી પસંદ કરો.</p>` : ''}<p>${b.empty || left ? 'ZIP ફાઇલ ખોલ્યા વગર પસંદ કરો. હાલની યાદીઓ અને ઓર્ડર ફોર્મેટની જગ્યાએ બેકઅપની માહિતી આવશે.' : 'પોર્ટલમાં માહિતી હોય ત્યારે આ બંધ રહે છે, જેથી ભૂલથી કંઈ ન બદલાય.'}</p><button type="button" class="sec" data-rs ${b.empty || left ? '' : html`disabled`}>બેકઅપ ફાઇલ પસંદ કરો</button></section>
  <section class="card"><h2>બધી માહિતી કાઢો</h2><p>અજમાવવા ભરેલી માહિતી કાઢીને સાચી માહિતીથી શરૂ કરવા માટે. એક-બે ખોટી નોંધ હોય તો અધિકારી અથવા જગ્યાની યાદીમાં “કાઢો” વાપરો.</p><button type="button" class="danger" data-wipe ${b.empty ? html`disabled` : ''}>બધી માહિતી કાઢો</button>${b.empty ? html`<p class="small soft" style="margin:.8rem 0 0">પોર્ટલ ખાલી છે. કાઢવા જેવું કંઈ નથી.</p>` : ''}</section>`;
  $('[data-bk]', m).onclick = async (e) => { e.target.disabled = true; await tryDo(async () => { await backupNow(); toast('બેકઅપ ડાઉનલોડ થયો'); route(); }); e.target.disabled = false; };
  $('[data-wipe]', m).onclick = async () => {
    if (await modal({ title: 'બધી માહિતી કાઢવી છે?', ok: 'બેકઅપ લઈને બધું કાઢો', danger: 1, body: html`<p><b>બધા અધિકારીઓ, જગ્યાઓ, બદલી અને ઓર્ડર નીકળી જશે.</b> પહેલાં પૂરો બેકઅપ આપમેળે ડાઉનલોડ થશે. યુઝર, પદના પ્રકાર, જિલ્લા, ઓર્ડર ફોર્મેટ અને ઓડિટ લોગ રહેશે.</p>${field('ખાતરી માટે તમારો પાસવર્ડ', 'password', '', { req: 1, type: 'password', ac: 'current-password' })}`, onSave: async (d) => { await backupNow(); return api('/data/clear', d); } })) { toast('પોર્ટલ હવે ખાલી છે'); await boot(); }
  };
  $('[data-rs]', m).onclick = async () => {
    const r = await modal({ title: 'બેકઅપમાંથી પાછું ભરો', ok: 'માહિતી પાછી ભરો', body: html`<label>બેકઅપની ZIP ફાઇલ<input type="file" name="file" accept=".zip,application/zip" required></label>${left ? '' : field('ખાતરી માટે તમારો પાસવર્ડ', 'password', '', { req: 1, type: 'password', ac: 'current-password' })}<p class="small soft">બેકઅપમાં પાસવર્ડ હોતા નથી. બીજા યુઝરને “યુઝર” પાના પરથી નવો પાસવર્ડ આપવો પડશે.</p>`, onSave: async (d) => {
      const { unzipSync, strFromU8 } = await part(import('fflate')); let z; try { z = unzipSync(new Uint8Array(await d.file.arrayBuffer())); } catch { throw new Error('ZIP ફાઇલ ખૂલી નહીં'); }
      if (!z['restore/data.json']) throw new Error('આ કેડર પોર્ટલની બેકઅપ ફાઇલ નથી');
      const x = left ? { files: b.missing_files } : await api('/restore', { password: d.password, data: JSON.parse(strFromU8(z['restore/data.json'])) });
      for (const f of x.files) { const bytes = z[`restore/files/${f.id}`]; if (!bytes) throw new Error(`બેકઅપમાં આ ફાઇલ નથી: ${f.name}`); await api(`/restore/files/${f.id}`, new Blob([bytes])); }
      return x;
    } });
    if (r) toast('બેકઅપની માહિતી પાછી ભરાઈ'); await boot();
  };
}

window.addEventListener('hashchange', () => route());
// પાછળથી આવેલી તાજી માહિતી: માત્ર જોવાનાં પાનાં પર, કંઈ ખુલ્લું કે લખાતું ન હોય ત્યારે
setFreshHandler(() => { const n = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]; if (['', 'districts', 'district'].includes(n) && !$('dialog[open]') && !/^(INPUT|SELECT)$/.test(document.activeElement?.tagName)) route(true); });

/* ---------- ડેશબોર્ડ ---------- */
// હોમ પેજના અલગ ટેબ: રાજ્ય ઉપરાંત આ બે જિલ્લા
const HOME_TABS = ['અમદાવાદ', 'ગાંધીનગર'];
// કુલ / ભરાયેલી / ખાલી / હવાલામાં / હવાલો બાકી: દરેક આંકડો તેની યાદી ખોલે
function suspended(list) {
  // તારીખ અલગથી ન ભરી હોય તો કારણના લખાણમાંથી, જેમ કે "W.E.F. 12/10/2023"
  const since = (f) => f.away_since || /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(f.detail)?.slice(1).reverse().map((x) => x.padStart(2, '0')).join('-') || '';
  return html`<section class="card"><h2>Under Suspension</h2>${list.length ? html`<div class="tbl"><table class="cards"><thead><tr>${['અધિકારી', 'સસ્પેન્શનની વિગત', 'ક્યારથી', 'કેટલો સમય', 'છેલ્લી પોસ્ટિંગ'].map((x) => html`<th scope="col">${x}</th>`)}</tr></thead><tbody>${list.map((f) => html`<tr><td><a class="main" href="#/officer/${f.id}">${titled(f)}</a><span class="soft">${f.code}${f.cadre && ` · ${f.cadre}`}</span></td><td data-l="સસ્પેન્શનની વિગત"><span data-raw>${f.detail}</span></td><td data-l="ક્યારથી" class="nowrap">${fmt(since(f)) || '-'}</td><td data-l="કેટલો સમય">${lasted(since(f)) || '-'}</td><td data-l="છેલ્લી પોસ્ટિંગ">${f.designation ? html`${f.designation}<span class="soft">${place(f)}</span>` : '-'}</td></tr>`)}</tbody></table></div>` : empty('હાલ કોઈ અધિકારી સસ્પેન્શનમાં નથી.')}<p class="small soft" style="margin:.8rem 0 0">અધિકારીની કોઈ પણ વિગતમાં Under Suspension અથવા ફરજ મોકૂફી લખેલું હોય તે અહીં આપમેળે આવે છે.</p></section>`;
}
function postTable(list, key) {
  const url = (x, state) => `#/positions?${new URLSearchParams({ [key]: x.name || '-', ...(state && { state }) })}`, sum = (f) => list.reduce((n, x) => n + f(x), 0), num = (x, n, s) => html`<td>${n ? html`<a href="${url(x, s)}">${n}</a>` : 0}</td>`;
  const C = [[(x) => x.total], [(x) => x.filled, 'filled'], [(x) => x.total - x.filled, 'vacant'], [(x) => x.charge, 'incharge'], [(x) => x.total - x.filled - x.charge, 'charge']];
  return html`<div class="tbl posts" data-t="${key}" ${key === 'district' ? '' : html`hidden`}><table class="mini"><thead><tr><th>${key === 'district' ? 'જિલ્લો' : 'વિભાગ'}<th>કુલ<th>ભરાયેલી<th>ખાલી<th>હવાલામાં<th>Charge arrangement needed</thead><tbody>${list.map((x) => html`<tr><td><a href="${url(x)}">${x.name || 'વિભાગ લખ્યો નથી'}</a></td>${C.map(([f, s]) => num(x, f(x), s))}</tr>`)}<tr><td><b>કુલ</b></td>${C.map(([f]) => html`<td><b>${sum(f)}</b></td>`)}</tr></tbody></table></div>`;
}
let postsBy = 'district';
async function dashboard(m, _, q) {
  const [d, { rows: ds }] = await Promise.all([quick('/dashboard'), quick('/districts')]), pick = ds.find((x) => x.district === q.d), susp = !pick && q.d === 'suspension';
  const tabs = html`<nav class="tabs" aria-label="જિલ્લો પસંદ કરો"><a href="#/" ${!pick && !susp ? html`aria-current="page"` : ''}>આખું રાજ્ય <b>${d.positions}</b></a>${ds.filter((x) => HOME_TABS.includes(x.district)).map((x) => html`<a href="#/?d=${encodeURIComponent(x.district)}" ${pick === x ? html`aria-current="page"` : ''}><span>${x.district}</span> <b>${x.total}</b></a>`)}<a href="#/?d=suspension" ${susp ? html`aria-current="page"` : ''}><span>Under Suspension</span> <b>${d.suspended.length}</b></a></nav>`;
  if (susp) { m.innerHTML = html`${head('ડેશબોર્ડ', `${fmt(S.today)} ની સ્થિતિ`)}${tabs}${suspended(d.suspended)}`; return; }
  if (pick) { m.innerHTML = html`${head('ડેશબોર્ડ', `${fmt(S.today)} ની સ્થિતિ`, canEdit() && html`<a class="btn" href="#/order-edit/new">નવો ટ્રાન્સફર ઓર્ડર</a>`)}${tabs}${pick.total && canEdit() ? html`<div class="actions bar-a">${addTools()}</div>` : ''}${districtBody(pick, { admin: isAdmin(), edit: canEdit(), tools: addTools() })}`; bindChange(m, pick.posts); bindAdd(m, pick.district); return; }
  const v = d.positions - d.filled;
  const tasks = [
    ...(S.user.role === 'approver' ? d.to_review.map((o) => [`#/order/${o.id}`, `ઓર્ડર ${o.number}`, 'ચકાસીને મંજૂર કરો અથવા પાછો મોકલો']) : []),
    ...d.my_drafts.map((o) => [`#/order/${o.id}`, o.number ? `ઓર્ડર ${o.number}` : `ડ્રાફ્ટ ${o.id}`, o.status === 'returned' ? `પાછો આવ્યો: ${o.review_note}` : 'ડ્રાફ્ટ પૂરો કરો']),
    ...(canEdit() ? d.to_relieve.map((o) => [`#/order/${o.id}`, o.name, o.relieved_on || !o.has_from ? 'હાજર થવાની નોંધ બાકી' : 'છૂટા થવાની નોંધ બાકી']) : []),
    ...d.upcoming.map((o) => [`#/order/${o.id}`, `ઓર્ડર ${o.number}`, o.apply_error ? `અમલ અટક્યો: ${o.apply_error}` : `${fmt(o.effective_date)} ના રોજ આપમેળે અમલમાં આવશે`, o.apply_error]),
  ];
  const bars = (list, key) => html`<div class="legend"><span><i></i>ભરાયેલી</span><span><i class="e"></i>ખાલી</span></div><div class="bars">${list.map((x) => html`<a class="bar" href="#/positions?${new URLSearchParams({ [key]: x[key] })}"><span>${x[key]}</span><span class="track" role="img" aria-label="${x.filled} ભરાયેલી, ${x.total - x.filled} ખાલી">${x.filled > 0 && html`<i style="flex:${x.filled}"></i>`}${x.total > x.filled ? html`${!x.filled && html`<i hidden></i>`}<i style="flex:${x.total - x.filled}"></i>` : ''}</span><span class="soft">${x.total - x.filled} / ${x.total} ખાલી</span></a>`)}</div>`;
  m.innerHTML = html`${head('ડેશબોર્ડ', html`<span>${fmt(S.today)} ની સ્થિતિ</span> · <a href="#/officers?status=active">${d.officers} સક્રિય અધિકારીઓ</a>`, canEdit() && html`<a class="btn" href="#/order-edit/new">નવો ટ્રાન્સફર ઓર્ડર</a>`)}${tabs}${canEdit() && !d.filled && !d.recent.length ? startCard(d) : ''}
  <div class="kpis k6 k7"><a href="#/positions"><b>${d.positions}</b>કુલ જગ્યા</a><a href="#/positions?state=filled"><b>${d.filled}</b>ભરાયેલી જગ્યા</a><a class="v" href="#/vacancies"><b>${v}</b>ખાલી જગ્યા</a><a href="#/officers?posting=waiting"><b>${d.waiting}</b>પોસ્ટિંગની રાહમાં</a><a href="#/charges"><b>${d.charges}</b>વધારાના હવાલામાં</a><a class="v" href="#/charge-needed"><b>${d.charge_needed}</b>Charge arrangement needed</a><a class="v" href="#/?d=suspension"><b>${d.suspended.length}</b>Under Suspension</a></div>
  ${d.positions ? html`<section class="card" data-posts><div class="head" style="margin-bottom:.8rem"><div><h2 style="margin:0">જગ્યાઓ</h2></div><div class="actions" role="group" aria-label="જગ્યાઓ"><button type="button" class="sec" data-by="district" aria-pressed="true">જિલ્લા પ્રમાણે</button><button type="button" class="sec" data-by="department" aria-pressed="false">વિભાગ પ્રમાણે</button></div></div>${postTable(d.districts, 'district')}${postTable(d.departments, 'department')}</section>` : ''}
  <section class="card"><div class="head" style="margin-bottom:.8rem"><div><h2 style="margin:0">જિલ્લાવાર સ્થિતિ</h2></div><a href="#/districts">અધિકારીઓનાં નામ સાથે જુઓ</a></div>${tileMap(ds)}</section>
  <div class="cols"><div>
    <section class="card"><h2>તાજેતરની બદલી</h2>${d.recent.length ? html`<ul class="list">${d.recent.map((r) => html`<li><div><a class="main" href="#/officer/${r.officer_id}"><b>${r.name}</b></a><div class="small soft">${r.from_designation ? `${r.from_designation}, ${r.from_place}` : 'રાહમાં'} → <span style="color:var(--ink)">${r.to_designation ? `${r.to_designation}, ${r.to_place}` : 'રાહમાં'}</span></div>${r.swap_with && html`<div class="small"><span class="tag swap">⇄ અદલાબદલી</span> <span>${r.swap_with}</span></div>`}</div><span class="small">${r.joined_on || r.relieved_on && !r.to_designation ? fmt(r.joined_on ?? r.relieved_on) : html`<span class="tag info">અમલ બાકી</span>`}</span></li>`)}</ul><p style="margin:.8rem 0 0"><a href="#/history">આખો ઇતિહાસ જુઓ</a></p>` : empty('હજી કોઈ બદલી થઈ નથી')}</section>
    <section class="card"><h2>પદ પ્રમાણે</h2>${d.designations.length ? bars(d.designations.slice(0, 12), 'designation') : ''}${d.designations.length > 12 ? html`<details><summary>બાકીનાં ${d.designations.length - 12} પદ</summary>${bars(d.designations.slice(12), 'designation')}</details>` : ''}</section>
  </div><div>
    <section class="card"><h2>બાકી કામ</h2>${tasks.length ? html`<ul class="list">${tasks.map((t) => html`<li><div><a href="${t[0]}"><b>${t[1]}</b></a><div class="small ${t[3] ? '' : 'soft'}">${t[2]}</div></div></li>`)}</ul>` : html`<p class="soft" style="margin:0">કોઈ કામ બાકી નથી.</p>`}</section>
    ${d.scales.length ? html`<section class="card"><h2>સંવર્ગની સ્થિતિ</h2><table class="mini"><thead><tr><th>સંવર્ગ<th>મંજૂર<th>ભરાયેલી<th>ખાલી</thead><tbody>${d.scales.map((x) => html`<tr><td><a href="#/officers?cadre=${encodeURIComponent(x.cadre)}">${x.cadre}</a></td><td>${x.sanctioned}</td><td>${x.filled}</td><td>${x.sanctioned - x.filled}</td></tr>`)}<tr><td><b>કુલ</b></td>${['sanctioned', 'filled'].map((k) => html`<td><b>${d.scales.reduce((n, x) => n + x[k], 0)}</b></td>`)}<td><b>${d.scales.reduce((n, x) => n + x.sanctioned - x.filled, 0)}</b></td></tr></tbody></table></section>` : ''}
    ${d.retiring.length ? html`<section class="card"><h2>છ મહિનામાં નિવૃત્તિ</h2><p class="small soft">નિવૃત્તિની તારીખ પછી જગ્યા આપમેળે ખાલી થાય છે.</p><ul class="list">${d.retiring.map((x) => html`<li><div><a href="#/officer/${x.id}"><b>${x.name}</b></a><div class="small soft">${x.cadre}</div></div><span class="small">${x.retire < S.today ? html`<span class="tag vac">તારીખ વીતી ગઈ</span> ` : ''}${fmt(x.retire)}</span></li>`)}</ul></section>` : ''}
    <section class="card"><h2>તાજેતરની વેકન્સી</h2>${d.vacancies.length ? html`<ul class="list">${d.vacancies.map((p) => html`<li><div><a href="#/position/${p.id}"><b>${p.designation}</b></a><div class="small soft">${place(p)}</div>${p.pending && html`<div class="small">આવનાર: ${p.pending.officer}</div>`}</div><span class="small soft">${p.since ? `${fmt(p.since)} થી` : ''}</span></li>`)}</ul><p style="margin:.8rem 0 0"><a href="#/vacancies">બધી ${v} ખાલી જગ્યા જુઓ</a></p>` : html`<p class="soft" style="margin:0">${d.positions ? 'બધી જગ્યા ભરાયેલી છે.' : 'હજી કોઈ જગ્યા ઉમેરી નથી.'}</p>`}</section>
  </div></div>`;
  const by = (k) => { postsBy = k; $$('[data-by]', m).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.by === k))); $$('[data-t]', m).forEach((t) => { t.hidden = t.dataset.t !== k; }); };
  $$('[data-by]', m).forEach((b) => { b.onclick = () => by(b.dataset.by); }); by(postsBy);
  bindAdd(m);
}

/* ---------- જિલ્લાવાર ---------- */
async function districts(m) {
  const { rows } = await quick('/districts'), main = (S.meta.types.find((t) => t.gu === MAIN_TYPE.gu && t.single) ?? S.meta.types.find((t) => t.single))?.gu;
  m.innerHTML = html`${head('ગુજરાતના જિલ્લા', main ? `દરેક જિલ્લામાં ${main} અને બાકીની જગ્યાઓ` : '')}<section class="card">${tileMap(rows, main)}</section>
  <section class="card"><h2>જિલ્લાની યાદી</h2><div class="tbl"><table class="cards"><thead><tr><th>જિલ્લો<th>${main ?? 'અધિકારી'}<th>કુલ જગ્યા<th>ભરાયેલી<th>ખાલી</thead><tbody>${rows.map((d) => { const p = d.posts.find((x) => x.designation === main); return html`<tr><td><a class="main" href="#/district/${encodeURIComponent(d.district)}">${d.district}</a></td><td>${p ? (p.officer_id ? html`<a href="#/officer/${p.officer_id}">${p.officer_name}</a>` : vac) : '-'}</td><td data-l="કુલ જગ્યા">${d.total}</td><td data-l="ભરાયેલી">${d.filled}</td><td data-l="ખાલી">${d.total - d.filled ? html`<span class="tag vac">${d.total - d.filled}</span>` : 0}</td></tr>`; })}</tbody></table></div></section>`;
}
async function district(m, name) {
  const { rows } = await quick('/districts'), i = rows.findIndex((x) => x.district === name), d = rows[i]; if (!d) return notFound(m);
  const url = (x) => `#/district/${encodeURIComponent(x.district)}`, prev = rows[(i || rows.length) - 1], next = rows[(i + 1) % rows.length];
  m.innerHTML = html`${head(d.district, 'જિલ્લાની બધી જગ્યાઓ અને અધિકારીઓ', d.total && canEdit() ? addTools() : '', ['#/districts', 'જિલ્લાવાર'])}
  <nav class="hop" aria-label="જિલ્લો બદલો"><a class="btn sec" href="${url(prev)}">← <span>${prev.district}</span></a><select aria-label="જિલ્લો પસંદ કરો">${rows.map((x) => html`<option value="${x.district}" ${x === d ? html`selected` : ''}>${x.district}</option>`)}</select><a class="btn sec" href="${url(next)}"><span>${next.district}</span> →</a></nav>
  ${districtBody(d, { admin: isAdmin(), edit: canEdit(), tools: addTools() })}`;
  $('.hop select', m).onchange = (e) => go(`#/district/${encodeURIComponent(e.target.value)}`);
  bindChange(m, d.posts); bindAdd(m, d.district);
}

/* ---------- ઉમેરવાનાં બટન અને શરૂઆત ---------- */
const addTools = () => html`<button type="button" class="sec" data-bulk>ઘણી જગ્યા એકસાથે</button><button type="button" data-addp>જગ્યા ઉમેરો</button>`;
const bindAdd = (m, dist) => m.addEventListener('click', async (e) => {
  const on = (k) => e.target.closest(`[data-${k}]`);
  if (on('addp')) { if (await positionForm(null, dist)) route(); } else if (on('bulk')) { if (await bulkForm(dist)) route(); } else if (on('addo')) { if (await officerForm()) route(); } else if (on('csvo')) await importForm();
});
function startCard(d) {
  const step = (n, done, t, p, act) => html`<li class="${done ? 'done' : ''}"><span class="n" aria-hidden="true">${done ? '✓' : n}</span><div><b>${t}</b><p class="small soft">${p}</p>${act && html`<div class="actions">${act}</div>`}</div></li>`;
  return html`<section class="card start"><h2>પોર્ટલ શરૂ કરવાનાં ત્રણ પગલાં</h2><ol class="steps">
  ${step(1, d.positions, 'જગ્યાઓ ગોઠવો', d.positions ? `${d.positions} જગ્યા ઉમેરાઈ છે` : 'કયા જિલ્લામાં કયા પદની કેટલી જગ્યા છે તે લખો', html`<button type="button" class="${d.positions ? 'sec' : ''}" data-bulk>ઘણી જગ્યા એકસાથે</button><button type="button" class="sec" data-addp>એક જગ્યા ઉમેરો</button>`)}
  ${step(2, d.officers, 'અધિકારીઓ ઉમેરો', d.officers ? `${d.officers} અધિકારી ઉમેરાયા છે` : 'એક પછી એક, અથવા Excel ફાઇલમાંથી બધા એકસાથે', html`<button type="button" class="${d.positions && !d.officers ? '' : 'sec'}" data-addo>અધિકારી ઉમેરો</button><button type="button" class="sec" data-csvo>Excel થી ઉમેરો</button>`)}
  ${step(3, d.filled && d.filled === d.positions, 'અધિકારીઓને જગ્યા પર મૂકો', d.positions ? `${d.positions - d.filled} જગ્યા ખાલી છે` : 'નકશામાં જિલ્લો ખોલીને “અધિકારી મૂકો” દબાવો', d.positions > d.filled && html`<a class="btn ${d.officers ? '' : 'sec'}" href="#/${isAdmin() ? 'manage/posts?state=vacant' : 'vacancies'}">ખાલી જગ્યાઓ જુઓ</a>`)}
  </ol></section>`;
}
async function bulkForm(dist = '') {
  const known = Object.values(STANDARD), types = [...S.meta.types.map((t) => ({ gu: t.gu, en: t.en, single: t.single, office: known.find((k) => k[0] === t.gu)?.[2] ?? '' })), ...known.filter((k) => !S.meta.types.some((t) => t.gu === k[0])).map((k) => ({ gu: k[0], en: k[1], office: k[2] }))];
  const row = (t, i) => html`<tr data-i="${i}"><td>${t ? html`<b>${t.gu}</b>${t.single ? html`<span class="soft">દરેક જિલ્લામાં એક</span>` : ''}` : html`<input data-f="designation" aria-label="બીજું પદ" placeholder="બીજું પદ"><input data-f="en" aria-label="અંગ્રેજી નામ" placeholder="અંગ્રેજી નામ">`}</td><td><input data-f="office" aria-label="કચેરી" placeholder="કચેરી" value="${t?.office ?? ''}" list="dl-offices"></td><td><input data-f="count" type="number" inputmode="numeric" min="0" max="${t?.single ? 1 : 50}" aria-label="દરેક જિલ્લામાં સંખ્યા" value="${t?.gu === MAIN_TYPE.gu && !dist ? 1 : 0}"></td></tr>`;
  const r = await modal({ title: 'ઘણી જગ્યા એકસાથે ઉમેરો', ok: 'જગ્યાઓ ઉમેરો', body: html`<label>ક્યાં ઉમેરવી?<select name="district"><option value="">બધા જિલ્લામાં</option>${opts(S.meta.district_list, dist)}</select></label><p class="small soft" style="margin-top:.6rem">દરેક જિલ્લામાં ઉમેરવાની સંખ્યા લખો. “દરેક જિલ્લામાં એક” પદ જ્યાં પહેલેથી હોય ત્યાં ફરી નહીં ઉમેરાય. સ્થળ તરીકે જિલ્લાનું મુખ્ય મથક લેવાશે.</p><table class="bulk"><thead><tr><th>પદ<th>કચેરી<th>સંખ્યા</thead><tbody>${[...types, null].map(row)}</tbody></table><p data-sum aria-live="polite"></p>${datalists()}`,
    ready: (d) => { const sum = () => { const n = $$('[data-f=count]', d).reduce((a, x) => a + (+x.value || 0), 0) * ($('[name=district]', d).value ? 1 : S.meta.district_list.length); $('[data-sum]', d).innerHTML = html`<b>કુલ ${n} જગ્યા</b>`; }; $('form', d).addEventListener('input', sum); sum(); },
    onSave: (f, el) => api('/positions/bulk', { district: f.district, items: $$('[data-i]', el).map((tr) => { const v = (k) => $(`[data-f=${k}]`, tr)?.value.trim() ?? '', t = types[+tr.dataset.i]; return { designation: t?.gu ?? v('designation'), en: t?.en ?? v('en'), office: v('office'), count: +v('count') }; }) }) });
  if (r) { toast(r.skipped ? `${r.added} જગ્યા ઉમેરાઈ, ${r.skipped} પહેલેથી હતી` : `${r.added} જગ્યા ઉમેરાઈ`); await loadMeta(); }
  return r;
}

/* ---------- એડમિનનો સીધો ફેરફાર ---------- */
const bindChange = (m, posts) => m.addEventListener('click', async (e) => { const b = e.target.closest('[data-chg]'); if (b?.dataset.chg && (posts ?? m.rows).some((p) => p.id === +b.dataset.chg) && await changeDialog({ positionId: +b.dataset.chg })) route(); });
async function changeDialog({ officerId = null, positionId = null }) {
  const [offs, poss] = await Promise.all([api('/officers?status=active&size=1000'), api('/positions?size=1000')]), F = new Map(offs.rows.map((f) => [f.id, f])), P = new Map(poss.rows.map((p) => [p.id, p]));
  const pl = (p) => `${p.designation}, ${p.office && `${p.office}, `}${p.place}`, fixedPos = !!positionId, tgt = P.get(positionId); let off = officerId, to = positionId, empty = false, add = false;
  if (fixedPos && !tgt.officer_id && !offs.rows.length) return officerForm(null, tgt);
  const r = await modal({ title: fixedPos ? (tgt.officer_id ? 'આ જગ્યાના અધિકારી બદલો' : 'આ જગ્યાએ અધિકારી મૂકો') : 'અધિકારીની જગ્યા બદલો', ok: 'ફેરફાર કરો', body: html`<p class="soft">ઓર્ડર વગર તરત લાગુ થાય છે અને ઇતિહાસ તથા ઓડિટ લોગમાં નોંધાય છે. ભરાયેલી જગ્યા પસંદ કરો તો બંને અધિકારીની અદલાબદલી થાય.</p>
    <div class="grid">${fixedPos ? html`<div class="full"><b>${pl(tgt)}</b><br><span class="soft">${tgt.officer_name ? html`હાલ: <b>${tgt.officer_name}</b>` : 'હાલ ખાલી'}</span></div>` : html`<div class="full"><b>${F.get(off).name}</b><br><span class="soft">${F.get(off).position_id ? pl(P.get(F.get(off).position_id)) : 'પોસ્ટિંગની રાહમાં'}</span></div>`}
    <label class="full">${fixedPos ? 'અહીં કોને મૂકવા?' : 'નવી જગ્યા'}<div data-c></div></label>${fixedPos && !tgt.officer_id && html`<p class="full small" style="margin:0">યાદીમાં નથી? <button type="button" class="link" data-new-off>નવા અધિકારી ઉમેરીને અહીં મૂકો</button></p>`}
    ${(fixedPos ? tgt.officer_id : F.get(off).position_id) ? html`<label class="check full"><input type="checkbox" name="empty" value="1">માત્ર જગ્યા ખાલી કરો, અધિકારી પોસ્ટિંગની રાહમાં જશે</label>` : ''}
    <div class="full" data-v></div>${field('તારીખ', 'date', S.today, { req: 1, type: 'date', max: S.today })}${field('કારણ', 'reason', '', { req: 1 })}</div>`,
    ready: (d) => {
      const items = fixedPos ? offs.rows.filter((f) => f.id !== tgt.officer_id && !f.pending).map((f) => ({ id: f.id, label: `${f.name} (${f.code})`, sub: f.designation ? `${f.designation}, ${f.place}` : 'પોસ્ટિંગની રાહમાં' })).sort((a, b) => (F.get(b.id).position_id ? 0 : 1) - (F.get(a.id).position_id ? 0 : 1))
        : poss.rows.filter((p) => p.id !== F.get(off).position_id && !p.pending).map((p) => ({ id: p.id, label: pl(p), sub: p.officer_name ? `હાલ: ${p.officer_name}` : p.code, vac: !p.officer_id })).sort((a, b) => b.vac - a.vac);
      const plan = () => {
        const v = $('[data-v]', d), who = empty && fixedPos ? tgt.officer_id : off, dest = empty ? null : to, f = F.get(who); if (!f || (!dest && !empty)) { v.innerHTML = ''; return; }
        const from = P.get(f.position_id) ?? null, T = P.get(dest) ?? null, list = [{ name: f.name, from, to: T }]; if (T?.officer_id) list.push({ name: T.officer_name, from: T, to: from }); v.innerHTML = moveView(list);
      };
      const draw = () => combo($('[data-c]', d), { items, value: fixedPos ? off : to, label: fixedPos ? 'અધિકારી' : 'નવી જગ્યા', placeholder: fixedPos ? 'નામ, કોડ અથવા હાલની જગ્યા લખો' : 'પદ અથવા સ્થળ લખો', onPick: (v) => { if (fixedPos) off = v?.id ?? null; else to = v?.id ?? null; plan(); } });
      draw(); $('[data-new-off]', d)?.addEventListener('click', () => { add = true; d.close(); }); const ch = $('[name=empty]', d); if (ch) ch.onchange = () => { empty = ch.checked; $('[data-c]', d).closest('label').hidden = empty; plan(); };
    },
    onSave: (d) => { const who = empty && fixedPos ? tgt.officer_id : off, dest = empty ? null : to; if (!who) throw new Error('અધિકારી પસંદ કરો'); if (!dest && !empty) throw new Error('નવી જગ્યા પસંદ કરો'); return api('/moves', { officer_id: who, to_position_id: dest, date: d.date, reason: d.reason, from_position_id: F.get(who).position_id ?? null, occupant_id: P.get(dest)?.officer_id ?? null }); } });
  if (add) return officerForm(null, tgt);
  if (r) toast(r.swapped ? 'બંને અધિકારીની અદલાબદલી થઈ' : r.displaced ? `ફેરફાર થયો. ${r.displaced} હવે પોસ્ટિંગની રાહમાં છે` : 'ફેરફાર થયો');
  return r;
}

/* ---------- સંચાલન ---------- */
const bindDel = (m, kind, label, title) => m.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-del]'), x = b && m.rows.find((y) => y.id === +b.dataset.del); if (!x) return;
  if (await modal({ title, ok: 'કાયમ માટે કાઢો', danger: 1, body: html`<p><b>${label(x)}</b></p><p>ભૂલથી અથવા અજમાવવા ઉમેરેલી નોંધ માટે જ વાપરો. સેવા પૂરી થઈ હોય તો અધિકારીની સ્થિતિ બદલો, અને જગ્યા રદ થઈ હોય તો તેને બંધ કરો.</p>`, onSave: () => api(`/${kind}/${x.id}`, undefined, 'DELETE') })) { toast('કાઢી નાખ્યું'); await loadMeta(); route(); }
});
const TERMS = { type: 'પદના પ્રકાર', district: 'જિલ્લા', office: 'કચેરીઓ', place: 'સ્થળો', cadre: 'સંવર્ગ' };
async function manage(m, tab = 'start', q) {
  if (!isAdmin()) throw new Error('આ કામ માટે તમને પરવાનગી નથી');
  const pre = html`<nav class="tabs" aria-label="સંચાલન">${[['start', 'શરૂઆત'], ['posts', 'ખાલી / ભરાયેલી જગ્યા'], ['officers', 'અધિકારીઓ'], ...Object.entries(TERMS), ['backup', 'બેકઅપ']].map(([k, v]) => html`<a href="#/manage/${k}" ${k === tab ? html`aria-current="page"` : ''}>${v}</a>`)}</nav>`, sub = 'અહીંથી બધું ઉમેરો, સુધારો અને બદલો';
  if (tab === 'start') {
    const [d, { rows }] = await Promise.all([quick('/dashboard'), quick('/districts')]);
    m.innerHTML = html`${head('સંચાલન', sub)}${pre}${startCard(d)}<section class="card"><h2>જિલ્લો ખોલીને ફેરફાર કરો</h2>${tileMap(rows)}</section>`;
    bindAdd(m); return;
  }
  if (tab === 'backup') return backupTab(m, pre, sub);
  if (tab === 'posts') {
    await listPage(m, { base: 'manage/posts', q, pre, title: 'સંચાલન', sub, actions: addTools(), filters: html`${posFilters(q)}${sel('સ્થિતિ', 'state', [['filled', 'ભરાયેલી'], ['vacant', 'ખાલી'], ['incharge', 'વધારાના હવાલામાં'], ['charge', 'Charge arrangement needed'], ['closed', 'બંધ કરેલી']], q, 'ચાલુ બધી')}`, load: (qs) => api(`/positions?${qs}`), cols: ['પદ', 'સ્થાન', 'હાલના અધિકારી', ''],
      row: (p) => html`<tr><td><a class="main" href="#/position/${p.id}">${p.designation}</a><span class="soft">${p.code}</span></td><td>${p.district}<span class="soft">${p.office && `${p.office}, `}${p.place}</span></td><td>${p.officer_id ? html`<a href="#/officer/${p.officer_id}">${p.officer_name}</a>` : p.active ? vac : html`<span class="tag">બંધ</span>`}${p.pending && html`<span class="soft">આવનાર: ${p.pending.officer}</span>`}</td><td class="acts">${p.active ? html`<button class="sec" data-chg="${p.id}">${p.officer_id ? 'અધિકારી બદલો' : 'અધિકારી મૂકો'}</button>` : ''}<button class="link" data-ed="${p.id}">સુધારો</button>${!p.officer_id && html`<button class="link" data-del="${p.id}">કાઢો</button>`}</td></tr>` });
    bindChange(m); bindAdd(m); bindDel(m, 'positions', (p) => `${p.designation}, ${p.office && `${p.office}, `}${p.place} (${p.code})`, 'જગ્યા કાઢવી છે?');
    m.addEventListener('click', async (e) => { const b = e.target.closest('[data-ed]'); if (b && await positionForm(m.rows.find((p) => p.id === +b.dataset.ed))) route(); });
    return;
  }
  if (tab === 'officers') {
    await listPage(m, { base: 'manage/officers', q, pre, title: 'સંચાલન', sub, actions: html`<button class="sec" data-csvo>Excel થી ઉમેરો</button><button data-addo>અધિકારી ઉમેરો</button>`, filters: html`${search(q, 'નામ, કોડ, પદ અથવા સ્થળ')}${sel('જિલ્લો', 'district', S.meta.districts, q)}${sel('સંવર્ગ', 'cadre', S.meta.cadres, q)}${sel('પોસ્ટિંગ', 'posting', [['posted', 'પોસ્ટિંગ પર'], ['waiting', 'રાહમાં']], q)}${sel('સ્થિતિ', 'status', Object.entries(FSTAT), q)}`, load: (qs) => api(`/officers?${qs}`), cols: ['અધિકારી', 'હાલની જગ્યા', 'સ્થિતિ', ''],
      row: (f) => html`<tr><td><a class="main" href="#/officer/${f.id}">${f.name}</a><span class="soft">${f.code}</span></td><td>${f.designation ? html`${f.designation}<span class="soft">${f.office && `${f.office}, `}${f.place}</span>` : '-'}</td><td>${f.pending ? html`<span class="tag info">બદલી બાકી</span>` : f.status !== 'active' ? html`<span class="tag">${FSTAT[f.status]}</span>` : f.designation ? html`<span class="tag ok">સક્રિય</span>` : html`<span class="tag vac">પોસ્ટિંગની રાહમાં</span>`}</td><td class="acts">${f.status === 'active' && !f.pending ? html`<button class="sec" data-mvo="${f.id}">જગ્યા બદલો</button>` : ''}<button class="link" data-ed="${f.id}">સુધારો</button><button class="link" data-del="${f.id}">કાઢો</button></td></tr>` });
    bindAdd(m); bindDel(m, 'officers', (f) => `${f.name} (${f.code})`, 'અધિકારી કાઢવા છે?');
    m.addEventListener('click', async (e) => { const a = e.target.closest('[data-mvo]'), b = e.target.closest('[data-ed]'); if ((a && await changeDialog({ officerId: +a.dataset.mvo })) || (b && await officerForm(m.rows.find((f) => f.id === +b.dataset.ed)))) route(); });
    return;
  }
  if (!TERMS[tab]) return notFound(m);
  const { rows } = await api(`/terms/${tab}`), type = tab === 'type', count = type || tab === 'district';
  m.innerHTML = html`${head('સંચાલન', sub, html`<button data-new>નવું ઉમેરો</button>`)}${pre}<section class="card"><h2>${TERMS[tab]}</h2><p class="small soft">નામ બદલશો તો આખા પોર્ટલમાં બદલાશે. અંગ્રેજી નામ અંગ્રેજી ભાષામાં દેખાય છે. મોકલેલા અને મંજૂર ઓર્ડરની ફાઇલ બદલાતી નથી.</p><div class="tbl"><table class="cards"><thead><tr><th>ગુજરાતી નામ<th>અંગ્રેજી નામ<th>${tab === 'cadre' ? 'વપરાશ' : 'જગ્યાઓ'}${count && html`<th>ખાલી`}<th>સ્થિતિ<th></thead><tbody>${rows.map((t) => html`<tr><td data-raw><b>${t.gu}</b></td><td data-raw>${t.en || '-'}</td><td data-l="જગ્યાઓ">${t.used}</td>${count && html`<td data-l="ખાલી">${t.vacant}</td>`}<td>${t.active ? html`<span class="tag ok">ચાલુ</span>` : html`<span class="tag">બંધ</span>`}${t.single ? html` <span class="tag info">દરેક જિલ્લામાં એક</span>` : ''}</td><td class="acts"><button class="link" data-ed="${t.id}">સુધારો</button>${!t.used && html`<button class="link" data-rm="${t.id}">કાઢો</button>`}</td></tr>`)}</tbody></table></div></section>`;
  const form = async (t) => { if (await modal({ title: t ? 'નામ સુધારો' : 'નવું ઉમેરો', body: html`<div class="grid">${field('ગુજરાતી નામ', 'gu', t?.gu, { req: 1 })}${field('અંગ્રેજી નામ', 'en', t?.en, { req: 1 })}${tab === 'cadre' ? field('મંજૂર જગ્યાની સંખ્યા', 'sanctioned', t?.sanctioned || '', { type: 'number' }) : ''}${type && html`<label class="check full"><input type="checkbox" name="single" value="1" ${t?.single ? html`checked` : ''}>દરેક જિલ્લામાં આ પદની એક જ જગ્યા હોય</label>`}<label class="check full"><input type="checkbox" name="active" value="1" ${!t || t.active ? html`checked` : ''}>નવી જગ્યા ઉમેરતી વખતે યાદીમાં બતાવો</label></div>`, onSave: (d) => { const x = { ...d, active: !!d.active, single: !!d.single }; return t ? api(`/terms/${t.id}`, x, 'PUT') : api(`/terms/${tab}`, x); } })) { toast('સચવાયું'); await loadMeta(); route(); } };
  $('[data-new]', m).onclick = () => form();
  $$('[data-ed]', m).forEach((b) => { b.onclick = () => form(rows.find((t) => t.id === +b.dataset.ed)); });
  $$('[data-rm]', m).forEach((b) => { b.onclick = async () => { const t = rows.find((x) => x.id === +b.dataset.rm); if (await modal({ title: 'યાદીમાંથી કાઢવું છે?', ok: 'કાઢો', danger: 1, body: html`<p data-raw><b>${t.gu}</b> ${t.en && `(${t.en})`}</p>`, onSave: () => api(`/terms/${t.id}`, undefined, 'DELETE') })) { toast('યાદીમાંથી કાઢ્યું'); await loadMeta(); route(); } }; });
}

/* ---------- રિપોર્ટ ---------- */
const COND = { has: 'સમાવે છે', eq: 'બરાબર', ne: 'સિવાય', range: 'થી / સુધી' }, CONDS = { text: ['has', 'eq'], list: ['eq', 'ne'], date: ['range'], num: ['range'] };
const READY = [
  ['અધિકારીઓની યાદી', 'officers', 'name post cadre dob qualification native scale_date deemed_date since', { cadre: ['filled'], status: ['eq', ['સેવામાં સક્રિય', 'પ્રતિનિયુક્તિ પર']] }, 'cadre'], ['વેકન્સી યાદી', 'positions', 'post post_type district department vacancy_reason charge charge_order remarks', { state: ['eq', ['ખાલી']] }, 'department'],
  ['RAC / DRDA / TASP', 'matrix', ''], ['Charge arrangement needed', 'positions', 'post department district vacant_since last vacancy_reason', { charge_needed: ['eq', ['હા']] }, 'vacant_since'], ['પોસ્ટિંગની રાહમાં', 'officers', 'name cadre dob qualification native scale_date away_since remarks', { status: ['eq', ['સેવામાં સક્રિય']], designation: ['blank'], away_reason: ['blank'] }],
  ['લાંબા સમયનો વધારાનો હવાલો', 'charges', 'holder own post order_ref start_date', { state: ['eq', ['ચાલુ']] }], ['આ વર્ષે નિવૃત્તિ', 'officers', 'name post dob retire_on cadre status remarks', { retire_on: ['range', '@Y-01-01', '@Y-12-31'] }, 'retire_on'],
  ['અમદાવાદ અને ગાંધીનગર', 'officers', 'name post cadre dob qualification native scale_date since', { district: ['eq', ['અમદાવાદ', 'ગાંધીનગર']] }, 'cadre'],
];
async function reportPage(m, src = 'officers', q) {
  const d = await api(`/reports/${encodeURIComponent(src)}`), F = d.fields, by = new Map(F.map((f) => [f.key, f]));
  m.innerHTML = html`${head('રિપોર્ટ', 'કોઈ પણ ફીલ્ડ પસંદ કરો અને તે ભરેલું કે ખાલી હોય તે પ્રમાણે યાદી બનાવો')}<nav class="tabs" aria-label="રિપોર્ટ">${d.sources.map(([k, v]) => html`<a href="#/reports/${k}" ${k === src ? html`aria-current="page"` : ''}>${v}</a>`)}<a href="#/reports/lists">તૈયાર યાદીઓ</a></nav>
  <div class="ready"><b>તૈયાર રિપોર્ટ</b>${READY.map(([label, s], i) => html`<a href="#/reports/${s}?r=${i}" ${q?.r === String(i) ? html`aria-current="page"` : ''}>${label}</a>`)}</div>
  <form><section class="card"><div class="head" style="margin-bottom:.6rem"><h2 style="margin:0">ફીલ્ડ અને શરત</h2><div class="actions"><button type="button" class="link" data-all="1">બધાં ફીલ્ડ લો</button><button type="button" class="link" data-all="">બધાં કાઢો</button><button type="button" class="link" data-reset>ફરી શરૂ કરો</button></div></div>
  <div class="rep"><div class="rh" aria-hidden="true"><span>રિપોર્ટમાં બતાવો</span><span>કેટલામાં છે</span><span>શરત</span></div>${F.map((f) => html`<div class="rf" data-k="${f.key}"><label class="check"><input type="checkbox" data-col ${f.on ? html`checked` : ''}>${f.label}</label>
    <div class="fill"><button type="button" data-q="filled" aria-pressed="false">ભરેલું ${f.filled}</button><button type="button" data-q="blank" aria-pressed="false">ખાલી ${d.total - f.filled}</button></div>
    <div class="cond"><select data-op aria-label="${f.label}">${opts([['filled', 'ભરેલું હોય'], ['blank', 'ખાલી હોય'], ...CONDS[f.type].map((k) => [k, COND[k]])], '', 'કોઈ શરત નહીં')}</select><span data-v></span></div></div>`)}</div></section>
  <section class="card"><div class="filters"><label>ગણતરી<select name="group">${opts(F.map((f) => [f.key, `${f.label} પ્રમાણે સંખ્યા`]), '', 'યાદી બતાવો')}</select></label><label>શેના ક્રમમાં<select name="sort">${opts(F.map((f) => [f.key, f.label]), '', 'સામાન્ય')}</select></label><label>ગોઠવણ<select name="desc">${opts([['1', 'ઊતરતો']], '', 'ચડતો')}</select></label></div>
  <div class="actions mid" style="justify-content:flex-start"><button type="button" data-x="xlsx">Excel ડાઉનલોડ</button><button type="button" class="sec" data-x="csv">CSV ડાઉનલોડ</button><button type="button" class="sec" data-pr>પ્રિન્ટ / PDF</button></div><div class="out" aria-live="polite"></div></section></form>`;
  const f = $('form', m), out = $('.out', m); let timer, n = 0;
  if (src === 'matrix') $$('form > .card:first-child, .filters', m).forEach((x) => { x.hidden = true; });
  const query = () => ({ source: src, columns: $$('.rf', m).filter((r) => $('[data-col]', r).checked).map((r) => r.dataset.k), group: f.group.value || undefined, sort: f.sort.value || undefined, desc: !!f.desc.value,
    filters: $$('.rf', m).filter((r) => $('[data-op]', r).value).map((r) => ({ field: r.dataset.k, op: $('[data-op]', r).value, value: $('.pick', r) ? $$('.pick input:checked', r).map((x) => x.value) : $('[data-i=value]', r)?.value ?? '', from: $('[data-i=from]', r)?.value ?? '', to: $('[data-i=to]', r)?.value ?? '' })) });
  const cell = (v, c) => (v === null ? '' : c.type === 'date' ? fmt(v) : v), table = (r) => html`<table class="rt"><thead><tr>${r.cols.map((c) => html`<th scope="col">${c.label}</th>`)}</tr></thead><tbody>${r.rows.map((x) => html`<tr>${x.map((v, i) => html`<td>${v === null && f.group.value && !i ? 'ખાલી' : cell(v, r.cols[i])}</td>`)}</tr>`)}</tbody></table>`;
  const run = async () => {
    if (n && !m.isConnected) return; const my = ++n; out.setAttribute('aria-busy', 'true');
    try { const r = await api('/reports', query()); if (my !== n) return; out.innerHTML = html`<p class="small soft">${r.total} નોંધ મળી</p>${r.rows.length ? html`<div class="tbl">${table(r)}</div>${r.rows.length < r.total && !f.group.value ? html`<p class="small soft">પહેલી ${r.rows.length} બતાવી છે. ડાઉનલોડમાં બધી આવશે.</p>` : ''}` : empty('આ શરત પ્રમાણે કંઈ મળ્યું નથી.')}`; }
    catch (e) { if (my !== n) return; out.innerHTML = retryBox(e); $('[data-retry]', out).type = 'button'; $('[data-retry]', out).onclick = run; }
    out.removeAttribute('aria-busy');
  };
  const setOp = (r, op) => {
    const x = by.get(r.dataset.k), t = x.type === 'date' ? 'date' : 'number'; $('[data-op]', r).value = op; $$('[data-q]', r).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.q === op)));
    $('[data-v]', r).innerHTML = op === 'range' ? html`<input type="${t}" data-i="from" aria-label="થી"><span class="soft" aria-hidden="true">→</span><input type="${t}" data-i="to" aria-label="સુધી">` : ['eq', 'ne'].includes(op) && x.options ? html`<div class="pick" role="group" aria-label="${x.label}">${x.options.map((v) => html`<label class="check"><input type="checkbox" value="${v}">${v}</label>`)}</div>` : ['has', 'eq'].includes(op) ? html`<input data-i="value" aria-label="કિંમત" placeholder="લખો">` : '';
  };
  // તૈયાર રિપોર્ટ: ફીલ્ડ અને શરત પહેલેથી ભરેલાં
  const ready = READY[+q?.r]; if (ready && ready[1] === src) {
    const [, , cols, conds = {}, sort] = ready; $$('.rf', m).forEach((r) => { $('[data-col]', r).checked = cols.split(' ').includes(r.dataset.k); }); $$('.rf', m).sort((a, b) => (cols.split(' ').indexOf(a.dataset.k) + 1 || 99) - (cols.split(' ').indexOf(b.dataset.k) + 1 || 99)).forEach((r) => r.parentElement.append(r));
    for (const [k, [op, a, b]] of Object.entries(conds)) { const r = $(`.rf[data-k=${k}]`, m); setOp(r, op); if (op === 'range') { $('[data-i=from]', r).value = a.replace('@Y', S.today.slice(0, 4)); $('[data-i=to]', r).value = b.replace('@Y', S.today.slice(0, 4)); } else $$('.pick input', r).forEach((x) => { x.checked = a.includes(x.value); }); }
    if (sort) f.sort.value = sort;
  }
  f.onsubmit = (e) => e.preventDefault();
  f.addEventListener('input', (e) => { if (e.target.matches('[data-op]')) setOp(e.target.closest('.rf'), e.target.value); clearTimeout(timer); timer = setTimeout(run, e.target.matches('input:not([type=checkbox])') ? 350 : 0); });
  m.addEventListener('click', async (e) => {
    const q = e.target.closest('[data-q]'), a = e.target.closest('[data-all]'), x = e.target.closest('[data-x]');
    if (q) { const r = q.closest('.rf'); setOp(r, $('[data-op]', r).value === q.dataset.q ? '' : q.dataset.q); run(); }
    else if (a) { $$('[data-col]', m).forEach((c) => { c.checked = !!a.dataset.all; }); run(); }
    else if (e.target.closest('[data-reset]')) route();
    else if (x) { x.disabled = true; await tryDo(() => save('/reports/export', { ...query(), format: x.dataset.x, lang })); x.disabled = false; }
    else if (e.target.closest('[data-pr]')) await tryDo(async () => {
      const r = await api('/reports', { ...query(), all: true }); if (r.rows.length < r.total && !f.group.value) throw new Error('પ્રિન્ટમાં 5000 થી વધુ નોંધ ન આવે. Excel ડાઉનલોડ કરો.');
      const box = document.createElement('div'); box.hidden = true; box.innerHTML = html`<h1>કેડર પોર્ટલ: ${r.label}</h1><p>${fmt(S.today)} · ${r.total} નોંધ</p>${table(r)}`; document.body.append(box); await new Promise((k) => setTimeout(k)); printDoc(box); box.remove();
    });
  });
  await run();
}

/* ---------- ફિલ્ટરવાળી યાદી ---------- */
function listPage(m, { base, q, title, sub, actions, filters, load, row, cols, none, pre = '' }) {
  let timer, n = 0;
  m.innerHTML = html`${head(title, sub, actions)}${pre}<section class="card"><form class="filters" role="search">${filters}</form><div class="out" aria-live="polite"></div></section>`;
  const f = $('form', m), out = $('.out', m);
  const run = async (pageNo = 1) => {
    if (n && !m.isConnected) return; // બીજું પાનું ખૂલી ગયું હોય તો જૂની શોધ સરનામું ન બદલે
    const p = Object.fromEntries(Object.entries({ ...formData(f), page: pageNo > 1 ? pageNo : '' }).filter(([, v]) => v)), qs = new URLSearchParams(p), my = ++n;
    history.replaceState(null, '', `#/${base}${[...qs].length ? `?${qs}` : ''}`); m.dataset.qs = qs; out.setAttribute('aria-busy', 'true');
    try {
      const r = await load(qs); m.rows = r.rows; if (my !== n) return;
      const pages = Math.ceil(r.total / 25);
      out.innerHTML = r.rows.length ? html`<p class="small soft">${r.total} મળ્યા</p><div class="tbl"><table class="cards"><thead><tr>${cols.map((c) => html`<th scope="col">${c}</th>`)}</tr></thead><tbody>${r.rows.map(row)}</tbody></table></div>${pages > 1 && html`<div class="pager"><button class="sec" data-p="${pageNo - 1}" ${pageNo <= 1 ? html`disabled` : ''}>પાછળ</button><span>પાનું ${pageNo} / ${pages}</span><button class="sec" data-p="${pageNo + 1}" ${pageNo >= pages ? html`disabled` : ''}>આગળ</button></div>`}` : empty(none ?? 'આ શોધ પ્રમાણે કંઈ મળ્યું નથી. ફિલ્ટર બદલી જુઓ.');
    } catch (e) { if (my !== n) return; out.innerHTML = retryBox(e); $('[data-retry]', out).onclick = () => run(pageNo); }
    out.removeAttribute('aria-busy');
  };
  f.onsubmit = (e) => { e.preventDefault(); run(); }; f.oninput = (e) => { clearTimeout(timer); timer = setTimeout(run, e.target.type === 'search' ? 300 : 0); };
  out.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { run(+b.dataset.p); window.scrollTo(0, 0); } };
  return run(+q.page || 1);
}
const search = (q, ph) => html`<label>શોધ<input type="search" name="q" value="${q.q ?? ''}" placeholder="${ph}"></label>`;
const sel = (label, name, list, q, all = 'બધા') => html`<label>${label}<select name="${name}">${opts(list, q[name], all)}</select></label>`;

/* ---------- અધિકારીઓ ---------- */
async function officers(m, _, q) {
  await listPage(m, { base: 'officers', q, title: 'અધિકારીઓ', sub: 'કોણ કઈ જગ્યાએ છે',
    actions: html`${canExport() && html`<button class="sec" data-csv>CSV ડાઉનલોડ</button>`}${canEdit() && html`<button class="sec" data-imp>Excel થી ઉમેરો</button><button data-new>અધિકારી ઉમેરો</button>`}`,
    filters: html`${search(q, 'નામ, કોડ, પદ અથવા સ્થળ')}${sel('પદ', 'designation', S.meta.designations, q)}${sel('જિલ્લો', 'district', S.meta.districts, q)}${sel('સ્થળ', 'place', S.meta.places, q)}${sel('સંવર્ગ', 'cadre', S.meta.cadres, q)}${sel('પોસ્ટિંગ', 'posting', [['posted', 'પોસ્ટિંગ પર'], ['waiting', 'રાહમાં']], q)}${sel('સ્થિતિ', 'status', Object.entries(FSTAT), q)}`,
    load: (qs) => api(`/officers?${qs}`), cols: ['અધિકારી', 'પદ', 'સ્થાન', 'ક્યારથી', 'સ્થિતિ'],
    row: (f) => html`<tr><td><a class="main" href="#/officer/${f.id}">${titled(f)}</a><span class="soft">${f.code}${f.cadre && ` · ${f.cadre}`}</span></td><td>${f.designation ?? ''}</td><td>${f.designation ? html`${f.place}<span class="soft">${f.office}</span>` : f.away_reason ? html`<span class="soft" data-raw>${f.away_reason}</span>` : f.status === 'active' ? html`<span class="tag vac">પોસ્ટિંગની રાહમાં</span>` : ''}</td><td data-l="ક્યારથી" class="nowrap">${fmt(f.since ?? f.away_since)}</td><td>${f.status !== 'active' ? html`<span class="tag">${FSTAT[f.status]}</span>` : f.pending ? html`<span class="tag info">બદલી બાકી</span><span class="soft">${f.pending.to_label ? `→ ${f.pending.to_label}` : ''}</span>` : html`<span class="tag ok">સક્રિય</span>`}</td></tr>` });
  $('[data-csv]', m)?.addEventListener('click', () => tryDo(() => save(`/officers.csv?${m.dataset.qs}`)));
  $('[data-new]', m)?.addEventListener('click', async () => { const r = await officerForm(); if (r) go(`#/officer/${r.id}`); });
  $('[data-imp]', m)?.addEventListener('click', importForm);
}
const vacantItems = async () => (await api('/positions?state=vacant&size=1000')).rows.filter((p) => !p.pending).map((p) => ({ id: p.id, label: `${p.designation}, ${p.office && `${p.office}, `}${p.place}`, sub: p.code, vac: true }));
// સેવામાં 58 વર્ષ: જન્મના મહિનાની છેલ્લી તારીખે નિવૃત્તિ
const retireOn = (dob) => { const [y, mo] = (dob ?? '').split('-').map(Number); return y > 1900 && mo ? new Date(Date.UTC(y + 58, mo, 0)).toISOString().slice(0, 10) : ''; };
const SCALES = ['ગુ.વ.સે. (એપેક્ષ સ્કેલ)', 'ગુ.વ.સે. (સિલેક્શન સ્કેલ)', 'ગુ.વ.સે. (સિનિયર સ્કેલ)'];
const SCALE_DATE = 'ગુ.વ.સે. (એપેક્ષ / સિલેક્શન / સિનિયર સ્કેલ) માં નિમણૂક તારીખ';
async function officerForm(f, at) {
  if (f && !f.history) f = await api(`/officers/${f.id}`);
  const c = f?.current, free = !c && (!f || (f.status === 'active' && !f.pending)), items = free ? await vacantItems() : null, opt = html` <span class="opt">(વૈકલ્પિક)</span>`, D = { type: 'date' };
  const pick = (label, name, list, v) => html`<label>${label}${opt}<select name="${name}">${opts(v && !list.includes(v) ? [...list, v] : list, v, 'પસંદ કરો')}</select></label>`;
  const r = await modal({ title: f ? 'અધિકારીની માહિતી સુધારો' : 'નવા અધિકારી', body: html`<div class="grid">${pick('સંબોધન', 'title', ['Mr.', 'Mrs.', 'Ms.'], f?.title)}${field('નામ', 'name', f?.name, { req: 1 })}
    ${free ? html`<label>ચાલુ હોદ્દો${opt}<div data-pos></div><span class="small soft">માત્ર ખાલી જગ્યાઓ દેખાય છે. પોસ્ટિંગ ન થઈ હોય તો ખાલી રાખો.</span></label>${field('હાલના હોદ્દા પર નિમણૂક તારીખ', 'start_date', at ? S.today : '', { ...D, max: S.today })}`
    : html`<label>ચાલુ હોદ્દો<input value="${c ? [c.designation, c.office, c.place].filter(Boolean).join(', ') : f.away_reason || FSTAT[f.status]}" readonly>${c && html`<span class="small soft">હોદ્દો બદલવા બદલીનો ઓર્ડર અથવા સીધો ફેરફાર કરો.</span>`}</label>${c && html`<label>હાલના હોદ્દા પર નિમણૂક તારીખ<input type="date" ${c.fixed ? html`readonly` : html`name="since" required`} value="${c.start_date}" max="${S.today}"></label>`}`}
    ${pick('સંવર્ગ', 'cadre', SCALES, f?.cadre)}${field('જન્મ તારીખ', 'dob', f?.dob, { ...D, max: S.today })}${field('સેવામાં જોડાયા તારીખ', 'joined_service', f?.joined_service, { ...D, max: S.today })}${field('શૈક્ષણિક લાયકાત', 'qualification', f?.qualification)}
    <label>નિવૃત્તિ તારીખ<input type="date" data-retire value="${retireOn(f?.dob) || f?.retire || ''}" readonly tabindex="-1"><span class="small soft">જન્મ તારીખ પરથી આપમેળે: 58 વર્ષ, જન્મના મહિનાની છેલ્લી તારીખ</span></label>
    ${field('વતન', 'native', f?.native)}${field(SCALE_DATE, 'scale_date', f?.scale_date, D)}${field('ડેપ્યુટેશનની વિગત', 'deputation', f?.deputation)}${field('અંગત મોબાઇલ નંબર', 'phone', f?.phone, { type: 'tel' })}${field('ઓફિસ મોબાઇલ નંબર', 'office_phone', f?.office_phone, { type: 'tel' })}${field('અંગત ઇમેઇલ', 'email', f?.email, { type: 'email' })}${field('ઓફિસ ઇમેઇલ', 'office_email', f?.office_email, { type: 'email' })}${field('અન્ય વિગતો', 'remarks', f?.remarks, { area: 1, full: 1 })}
    <details class="full"><summary>પોર્ટલ માટેની વધારાની માહિતી</summary><div class="grid">${field('અધિકારી કોડ', 'code', f?.code, f ? { req: 1 } : { ph: 'ખાલી રાખો તો આપમેળે' })}${field('નામ (અંગ્રેજી)', 'name_en', f?.name_en)}${field('માની લીધેલી તારીખ (Deemed)', 'deemed_date', f?.deemed_date, D)}${f && !c && html`${field('પોસ્ટિંગ વગર હોવાનું કારણ', 'away_reason', f.away_reason, { ph: 'જેમ કે Under Suspension. પોસ્ટિંગની રાહમાં હોય તો ખાલી રાખો' })}${field('પોસ્ટિંગ વગર ક્યારથી', 'away_since', f.away_since, D)}`}</div></details></div>`,
    ready: (d) => {
      if (free) combo($('[data-pos]', d), { items, value: at?.id, name: 'position_id', label: 'ચાલુ હોદ્દો', placeholder: 'પદ અથવા સ્થળ લખો' });
      $('[name=dob]', d).addEventListener('input', (e) => { $('[data-retire]', d).value = retireOn(e.target.value); });
      const code = $('[name=code]', d); code.addEventListener('invalid', () => { code.closest('details').open = true; });
    },
    onSave: (d) => (f ? api(`/officers/${f.id}`, { ...d, version: f.version }, 'PUT') : api('/officers', d)) });
  if (r) { toast(f ? 'માહિતી સચવાઈ' : 'અધિકારી ઉમેરાયા'); await loadMeta(); }
  return r;
}
async function importForm() {
  const r = await modal({ title: 'Excel અથવા CSV માંથી ઉમેરો', ok: 'તપાસીને ઉમેરો', body: html`<p>દરેક પંક્તિમાં અધિકારી, જગ્યા અથવા બંને હોઈ શકે. માત્ર જગ્યા હોય તો તે ખાલી જગ્યા તરીકે ઉમેરાશે. એક પણ પંક્તિમાં ભૂલ હશે તો કંઈ સચવાશે નહીં.</p><p><button type="button" class="link" data-s>નમૂનાની ફાઇલ ડાઉનલોડ કરો</button></p><label>Excel અથવા CSV ફાઇલ<input type="file" name="file" accept=".xlsx,.csv,text/csv,.txt" required></label>`,
    ready: (d) => { $('[data-s]', d).onclick = () => tryDo(() => save('/import/sample.csv')); },
    onSave: async (d) => { const b = {}; if (/\.xlsx$/i.test(d.file.name)) { const { readXlsx } = await part(import('./xlsx-read.js')), [one, ...rest] = await readXlsx(d.file); b.csv = one.rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n'); b.cadres = rest.find((s) => /Sanctioned|મંજૂર/.test(s.name))?.rows.slice(1).filter((r) => r[0]).map((r) => ({ name: r[0], sanctioned: r[1] })); } else b.csv = await d.file.text();
      const x = await api('/import', b); if (!x.saved) throw Object.assign(new Error('કંઈ સચવાયું નથી'), { errors: ['કંઈ સચવાયું નથી. આ પંક્તિઓ સુધારો:', ...x.errors.map((e) => `પંક્તિ ${e.row}: ${e.error}`)] }); return x; } });
  if (r) { toast(`${r.count} અધિકારી અને ${r.new_positions} નવી જગ્યા ઉમેરાઈ`); await loadMeta(); route(); }
}
async function officer(m, id) {
  const f = await api(`/officers/${id}`), c = f.current, act = f.status === 'active';
  m.innerHTML = html`${head(titled(f), `${f.code}${f.cadre ? ` · ${f.cadre}` : ''}${f.name_en ? ` · ${f.name_en}` : ''}`, canEdit() && html`<button class="sec" data-e>માહિતી સુધારો</button>${act && !c && !f.pending && html`<button class="sec" data-p>જગ્યા આપો</button>`}${isAdmin() && act && !f.pending && html`<button class="sec" data-chg>સીધો ફેરફાર</button>`}${act && !f.pending && html`<a class="btn" href="#/order-edit/new?officer=${f.id}">બદલી કરો</a>`}`, ['#/officers', 'અધિકારીઓ'])}
  <div class="cols"><div><section class="card"><h2>હાલની પોસ્ટિંગ</h2>${c ? html`<p style="margin:0"><a href="#/position/${c.position_id}"><b>${c.designation}</b></a><br>${place(c)}${c.district !== c.place && `, ${c.district}`}<br><span class="soft">${fmt(c.start_date)} થી</span></p>` : html`<p style="margin:0">${act ? html`<span class="tag vac">${f.away_reason || 'પોસ્ટિંગની રાહમાં'}</span>` : html`<span class="tag">${FSTAT[f.status]}</span>${f.away_reason && html` ${f.away_reason}`}`}${f.away_since && html`<br><span class="soft">${fmt(f.away_since)} થી</span>`}</p>`}
    ${f.charges.length ? html`<h3 style="margin:1rem 0 .3rem">વધારાનો હવાલો</h3><ul class="list">${f.charges.map((h) => html`<li><div><a href="#/position/${h.position_id}"><b>${h.designation}</b></a><div class="small soft">${place(h)}</div><div class="small soft" data-raw>${h.order_ref}</div></div><span class="small">${h.start_date ? html`<span>${fmt(h.start_date)} થી</span><br>${lasted(h.start_date)}` : ''}</span></li>`)}</ul>` : ''}${pastCharges(f.past_charges)}
    ${f.pending && html`<p class="hint"><a href="#/order/${f.pending.id}">ઓર્ડર ${f.pending.number}</a>: ${f.pending.to_label ? `${f.pending.to_label} ખાતે` : ''} ${f.pending.status === 'submitted' ? 'બદલીની ચકાસણી બાકી' : f.pending.relieved_on ? `${fmt(f.pending.relieved_on)} ના રોજ છૂટા થયા, હાજર થવાનું બાકી` : 'બદલી મંજૂર, અમલ બાકી'}</p>`}</section>
  <section class="card"><h2>પોસ્ટિંગનો ઇતિહાસ</h2>${f.history.length ? html`<ol class="time">${f.history.map((h) => html`<li class="${h.end_date ? '' : 'now'}"><b>${h.designation}</b>, ${place(h)}<br><span class="small soft">${fmt(h.start_date)} થી ${h.end_date ? fmt(h.end_date) : 'આજ સુધી'}${h.end_reason && ` · ${h.end_reason}`}</span>${h.order_number && html`<br><a class="small" href="#/order/${h.start_order_id}">ઓર્ડર ${h.order_number}</a>`}</li>`)}</ol>` : html`<p class="soft" style="margin:0">કોઈ પોસ્ટિંગ નોંધાઈ નથી.</p>`}</section>${f.scans && html`<section class="card"><h2>સ્કેન કરેલા ઓર્ડર</h2>${scanList(f.scans)}${canEdit() && html`<div class="actions" style="justify-content:flex-start;margin-top:.8rem"><button class="sec" data-scan>સ્કેન અપલોડ કરો</button></div>`}</section>`}</div>
  <div><section class="card"><h2>અધિકારીની વિગતો</h2><dl>${[['સંબોધન', f.title], ['નામ', f.name], ['ચાલુ હોદ્દો', c?.designation], ['હાલના હોદ્દા પર નિમણૂક તારીખ', fmt(c?.start_date)], ['સંવર્ગ', f.cadre], ['જન્મ તારીખ', f.private ? '••••••' : fmt(f.dob)], ['સેવામાં જોડાયા તારીખ', fmt(f.joined_service)], ['શૈક્ષણિક લાયકાત', f.qualification, 1], !f.private && ['નિવૃત્તિ તારીખ', fmt(f.retire)], !f.private && ['વતન', f.native], [SCALE_DATE, fmt(f.scale_date)], f.deemed_date && ['માની લીધેલી તારીખ (Deemed)', fmt(f.deemed_date)], ['ડેપ્યુટેશનની વિગત', f.deputation, 1], ['અંગત મોબાઇલ નંબર', f.phone], ['ઓફિસ મોબાઇલ નંબર', f.office_phone], ['અંગત ઇમેઇલ', f.email, 1], ['ઓફિસ ઇમેઇલ', f.office_email, 1], !f.private && ['અન્ય વિગતો', f.remarks, 1], ['સ્થિતિ', FSTAT[f.status]]].filter(Boolean).map(([k, v, raw]) => html`<dt>${k}</dt><dd ${raw ? html`data-raw` : ''}>${v || '-'}</dd>`)}</dl>${f.private && html`<p class="small soft" style="margin:.8rem 0 0">તમારી ભૂમિકામાં અંગત માહિતી છુપાવેલી છે.</p>`}${canEdit() && html`<p style="margin:1rem 0 0"><button class="sec" data-s>સેવાની સ્થિતિ બદલો</button></p>`}</section></div></div>`;
  $('[data-chg]', m)?.addEventListener('click', async () => { if (await changeDialog({ officerId: f.id })) route(); });
  bindScans(m, () => f.scans); $('[data-scan]', m)?.addEventListener('click', async () => { if (await scanForm({ officers: [{ id: f.id, name: f.name }] })) route(); });
  $('[data-e]', m)?.addEventListener('click', async () => { if (await officerForm(f)) route(); });
  $('[data-p]', m)?.addEventListener('click', async () => { const items = await vacantItems(); if (await modal({ title: `${f.name}ને જગ્યા આપો`, body: html`<p class="soft">પહેલી વાર માહિતી ભરતી વખતે આ વાપરો. બદલી માટે ઓર્ડર બનાવો.</p><div class="grid"><label>ખાલી જગ્યા<div data-pos></div></label>${field('હાજર થયાની તારીખ', 'start_date', S.today, { req: 1, type: 'date', max: S.today })}</div>`, ready: (d) => combo($('[data-pos]', d), { items, name: 'position_id', label: 'ખાલી જગ્યા', placeholder: 'પદ અથવા સ્થળ લખો' }), onSave: (d) => api(`/officers/${f.id}/posting`, d) })) { toast('પોસ્ટિંગ નોંધાઈ'); route(); } });
  $('[data-s]', m)?.addEventListener('click', async () => { if (await modal({ title: 'સેવાની સ્થિતિ', body: html`${c && html`<p class="warn">સક્રિય સિવાયની સ્થિતિ રાખવાથી હાલની જગ્યા ખાલી થઈ વેકન્સી યાદીમાં આવશે.</p>`}<div class="grid"><label>નવી સ્થિતિ<select name="status">${opts(Object.entries(FSTAT).filter(([k]) => k !== f.status))}</select></label>${field('કઈ તારીખથી', 'date', S.today, { req: 1, type: 'date', max: S.today })}</div>`, onSave: (d) => api(`/officers/${f.id}/status`, d) })) { toast('સ્થિતિ બદલાઈ'); route(); } });
}

/* ---------- જગ્યાઓ અને વેકન્સી ---------- */
const NO_DEPT = ['-', 'વિભાગ લખ્યો નથી'], deptSel = (q) => sel('વિભાગ', 'department', [...S.meta.departments, NO_DEPT], q);
const posFilters = (q) => html`${search(q, 'પદ, કચેરી, સ્થળ અથવા નામ')}${sel('પદ', 'designation', S.meta.designations, q)}${sel('જિલ્લો', 'district', S.meta.districts, q)}${sel('સ્થળ', 'place', S.meta.places, q)}`;
async function positions(m, _, q) {
  await listPage(m, { base: 'positions', q, title: 'જગ્યાઓ', sub: 'દરેક મંજૂર જગ્યા અને તેના હાલના અધિકારી', actions: html`${canExport() && html`<button class="sec" data-csv>CSV ડાઉનલોડ</button>`}${canEdit() && html`<button class="sec" data-dep>વિભાગ એકસાથે ભરો</button><button data-new>જગ્યા ઉમેરો</button>`}`,
    filters: html`${posFilters(q)}${deptSel(q)}${sel('સ્થિતિ', 'state', [['filled', 'ભરાયેલી'], ['vacant', 'ખાલી'], ['incharge', 'વધારાના હવાલામાં'], ['charge', 'Charge arrangement needed'], ['closed', 'બંધ કરેલી']], q, 'ચાલુ બધી')}${sel('ગોઠવણ', 'by', [['department', 'વિભાગ પ્રમાણે']], q, 'જિલ્લા પ્રમાણે')}`, load: (qs) => api(`/positions?${qs}`), cols: ['પદ', 'સ્થાન', 'વિભાગ', 'હાલના અધિકારી', 'ક્યારથી'],
    row: (p, i, all) => html`${new URLSearchParams(m.dataset.qs).get('by') && p.department !== all[i - 1]?.department ? html`<tr class="grp"><th colspan="5">${p.department || NO_DEPT[1]}</th></tr>` : ''}<tr><td><a class="main" href="#/position/${p.id}">${p.designation}</a><span class="soft">${p.code}${p.cadre && ` · ${p.cadre}`}</span></td><td>${p.place}<span class="soft">${p.office}</span></td><td data-l="વિભાગ">${p.department || '-'}</td><td>${p.officer_id ? html`<a href="#/officer/${p.officer_id}">${p.officer_name}</a>` : p.active ? html`${vac}${p.charge ? html`<span class="soft">હવાલો: <span data-raw>${p.charge.name}</span></span>` : ''}${p.pending && html`<span class="soft">આવનાર: ${p.pending.officer}</span>`}` : html`<span class="tag">બંધ</span>`}</td><td data-l="ક્યારથી" class="nowrap">${fmt(p.officer_id ? p.since : p.vacant_since)}</td></tr>` });
  $('[data-csv]', m)?.addEventListener('click', () => tryDo(() => save(`/positions.csv?${m.dataset.qs}`)));
  $('[data-dep]', m)?.addEventListener('click', async () => {
    const qs = new URLSearchParams(m.dataset.qs); qs.set('department', '-'); qs.delete('page'); const { total } = await api(`/positions?${qs}&size=1`); if (!total) return toast('આ યાદીમાં બધી જગ્યાનો વિભાગ ભરેલો છે');
    const r = await modal({ title: 'વિભાગ એકસાથે ભરો', body: html`<p>હાલના ફિલ્ટર પ્રમાણે <b>${total}</b> જગ્યાનો વિભાગ લખ્યો નથી. તે બધીમાં નીચેનો વિભાગ ભરાશે. પહેલાં કચેરી અથવા પદ શોધીને યાદી નાની કરો.</p><label>વિભાગ<select name="department" required>${opts(S.meta.departments, '', 'પસંદ કરો')}</select></label>`, onSave: (d) => api('/positions/department', { department: d.department, filters: Object.fromEntries(qs) }) });
    if (r) { toast(`${r.updated} જગ્યાનો વિભાગ ભરાયો`); route(); }
  });
  $('[data-new]', m)?.addEventListener('click', async () => { const r = await positionForm(); if (r) go(`#/position/${r.id}`); });
}
async function vacancies(m, _, q) {
  await listPage(m, { base: 'vacancies', q, title: 'વેકન્સી', sub: 'જ્યાં હાલ કોઈ અધિકારી નથી તેવી જગ્યાઓ', actions: canExport() && html`<button class="sec" data-csv>CSV ડાઉનલોડ</button>`, filters: html`${posFilters(q)}${deptSel(q)}${sel('કેડર / એક્સ-કેડર', 'post_type', POST_TYPES.map((x) => x[0]), q)}`, none: 'આ ફિલ્ટર પ્રમાણે કોઈ જગ્યા ખાલી નથી.',
    load: (qs) => api(`/positions?state=vacant&${qs}`), cols: ['પદ', 'સ્થાન', 'ખાલી ક્યારથી', 'વધારાનો હવાલો', 'આવનાર', ''],
    row: (p) => html`<tr><td><a class="main" href="#/position/${p.id}">${p.designation}</a><span class="soft">${p.code}${p.post_type && ` · ${p.post_type}`}</span></td><td>${p.place}<span class="soft">${p.office}</span></td><td data-l="ખાલી ક્યારથી">${p.vacant_since ? html`<span class="nowrap">${fmt(p.vacant_since)}</span>` : ''}<span class="soft" data-raw>${p.vacancy_reason || p.last_officer || (p.vacant_since ? '' : '-')}</span></td><td data-l="વધારાનો હવાલો">${p.charge ? html`<span data-raw>${p.charge.name}</span>` : html`<a class="tag vac" href="#/position/${p.id}">Charge arrangement needed</a>`}</td><td data-l="આવનાર">${p.pending ? html`<a href="#/order/${p.pending.id}">${p.pending.officer}</a><span class="soft">${p.pending.status === 'submitted' ? 'ચકાસણી બાકી' : p.pending.mode === 'effective_date' ? `${fmt(p.pending.effective_date)} થી` : 'હાજર થવાના બાકી'}</span>` : '-'}</td><td>${canEdit() && !p.pending && html`<a class="btn sec" href="#/order-edit/new?position=${p.id}">ભરો</a>`}</td></tr>` });
  $('[data-csv]', m)?.addEventListener('click', () => tryDo(() => save(`/positions.csv?state=vacant&${m.dataset.qs}`)));
}
// ખાલી જગ્યા જ્યાં કોઈને હવાલો સોંપાયો નથી
async function chargeNeeded(m, _, q) {
  await listPage(m, { base: 'charge-needed', q, title: 'Charge arrangement needed', sub: 'ખાલી જગ્યાઓ જેનો હવાલો કોઈને સોંપવાનો બાકી છે', actions: canExport() && html`<button class="sec" data-csv>CSV ડાઉનલોડ</button>`, filters: html`${posFilters(q)}${deptSel(q)}`, none: 'આ ફિલ્ટર પ્રમાણે કોઈ જગ્યાનો હવાલો સોંપવાનો બાકી નથી.',
    load: (qs) => api(`/positions?state=charge&${qs}`), cols: ['પદ', 'સ્થાન', 'વિભાગ', 'ખાલી ક્યારથી', 'છેલ્લા અધિકારી', 'આવનાર', ''],
    row: (p) => html`<tr><td><a class="main" href="#/position/${p.id}">${p.designation}</a><span class="soft">${p.code}${p.post_type && ` · ${p.post_type}`}</span></td><td>${p.place}<span class="soft">${p.office}</span></td><td data-l="વિભાગ">${p.department || '-'}</td><td data-l="ખાલી ક્યારથી" class="nowrap">${fmt(p.vacant_since) || '-'}</td><td data-l="છેલ્લા અધિકારી">${p.last_officer ?? '-'}${p.vacancy_reason ? html`<span class="soft" data-raw>${p.vacancy_reason}</span>` : p.last_reason ? html`<span class="soft">${p.last_reason}</span>` : ''}</td><td data-l="આવનાર">${p.pending ? html`<a href="#/order/${p.pending.id}">${p.pending.officer}</a>` : '-'}</td><td class="acts">${canEdit() && html`<button data-give="${p.id}">હવાલો સોંપો</button>`}</td></tr>` });
  $('[data-csv]', m)?.addEventListener('click', () => tryDo(() => save(`/positions.csv?state=charge&${m.dataset.qs}`)));
  m.addEventListener('click', async (e) => { const b = e.target.closest('[data-give]'); if (b && await giveCharge(m.rows.find((p) => p.id === +b.dataset.give))) route(); });
}
// બે તારીખ વચ્ચેનો સમય: વર્ષ, મહિના, દિવસ
const lasted = (a, b) => {
  if (!a) return ''; const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = (b || S.today).split('-').map(Number); let mo = (y2 - y1) * 12 + m2 - m1, d = d2 - d1;
  if (d < 0) { mo--; d += new Date(Date.UTC(y2, m2 - 1, 0)).getUTCDate(); } if (mo < 0) return '';
  const l = [[Math.floor(mo / 12), 'વર્ષ'], [mo % 12, 'મહિના'], [d, 'દિવસ']].filter((x) => x[0]); return html`<span class="nowrap">${(l.length ? l : [[0, 'દિવસ']]).map(([n, u]) => html`<span>${n} ${u}</span> `)}</span>`;
};
const endedBy = (h) => html`${h.end_reason && html`<span class="soft">${h.end_reason}</span>`}${h.end_order_id ? html`<a class="small" href="#/order/${h.end_order_id}">ઓર્ડર ${h.end_order_number}</a>` : h.end_ref && html`<span class="soft" data-raw>${h.end_ref}</span>`}`;
async function charges(m, _, q) {
  await listPage(m, { base: 'charges', q, title: 'Charge Arrangement', sub: 'કયા અધિકારી પાસે કઈ જગ્યાનો હવાલો કેટલા સમયથી છે, અને ક્યારે છોડ્યો', none: 'આ ફિલ્ટર પ્રમાણે કોઈ હવાલો નથી.',
    actions: html`${canExport() && html`<button class="sec" data-csv>CSV ડાઉનલોડ</button>`}${canEdit() && html`<a class="btn" href="#/charge-needed">હવાલો સોંપો</a>`}`,
    filters: html`${search(q, 'અધિકારી, પદ, સ્થળ અથવા ઓર્ડર')}${sel('સ્થિતિ', 'state', [['ended', 'છોડેલા'], ['all', 'બધા']], q, 'ચાલુ')}${sel('પદ', 'designation', S.meta.designations, q)}${sel('જિલ્લો', 'district', S.meta.districts, q)}${deptSel(q)}`,
    load: (qs) => api(`/charges?${qs}`), cols: ['હવાલો સંભાળનાર', 'હવાલાની જગ્યા', 'હવાલો ક્યારથી', 'કેટલો સમય', 'હવાલો છોડ્યો', ''],
    row: (h) => html`<tr><td>${h.officer_id ? html`<a class="main" href="#/officer/${h.officer_id}">${h.name}</a>` : html`<b data-raw>${h.name}</b>`}${h.own && html`<span class="soft">${h.own}</span>`}</td><td data-l="હવાલાની જગ્યા"><a href="#/position/${h.position_id}">${h.designation}</a><span class="soft">${place(h)}</span></td><td data-l="હવાલો ક્યારથી"><span class="nowrap">${fmt(h.start_date) || '-'}</span>${h.order_ref && html`<span class="soft" data-raw>${h.order_ref}</span>`}</td><td data-l="કેટલો સમય">${lasted(h.start_date, h.end_date) || '-'}</td><td data-l="હવાલો છોડ્યો">${h.end_date ? html`<span class="nowrap">${fmt(h.end_date)}</span>${endedBy(h)}` : html`<span class="tag ok">ચાલુ</span>`}</td><td class="acts">${canEdit() && html`<button class="sec" data-fix="${h.id}">${h.end_date ? 'સુધારો' : 'તારીખ નોંધો'}</button>`}</td></tr>` });
  $('[data-csv]', m)?.addEventListener('click', () => tryDo(() => save(`/charges.csv?${m.dataset.qs}`)));
  m.addEventListener('click', async (e) => { const b = e.target.closest('[data-fix]'); if (b && await chargeForm(m.rows.find((h) => h.id === +b.dataset.fix))) route(); });
}
async function chargeForm(h, end) {
  const r = await modal({ title: end ? 'હવાલો પૂરો કરવો છે?' : 'હવાલાની તારીખ અને હુકમ', ok: end ? 'હવાલો પૂરો કરો' : undefined, body: html`<p><b data-raw>${h.name}</b><br><span class="soft">${h.designation}, ${place(h)}</span></p><div class="grid">${field('હવાલો ક્યારથી', 'start_date', h.start_date, { type: 'date' })}${field('હવાલાનો હુકમ', 'order_ref', h.order_ref, { ph: 'હુકમ નંબર' })}${field('હવાલો છોડ્યો તારીખ', 'end_date', h.end_date ?? (end ? S.today : ''), { type: 'date', max: S.today, req: end })}${field('છોડ્યાનો હુકમ', 'end_ref', h.end_order_number || h.end_ref, { ph: 'હુકમ નંબર' })}</div>${!end && html`<p class="small soft" style="margin:.8rem 0 0">અધિકારીની બદલી થાય કે જગ્યા ભરાય ત્યારે છોડ્યાની તારીખ અને ઓર્ડર આપમેળે આવે છે. હવાલો હજી ચાલુ હોય તો છોડ્યાની તારીખ ખાલી રાખો.</p>`}`, onSave: (d) => api(`/charges/${h.id}`, d, 'PUT') });
  if (r) toast(end ? 'હવાલો પૂરો થયો' : 'હવાલાની વિગત સચવાઈ'); return r;
}
const pastCharges = (l, who) => (l.length ? html`<h3 style="margin:1rem 0 .3rem">છોડેલા હવાલા</h3><ul class="list">${l.map((h) => html`<li><div>${who ? (h.officer_id ? html`<a href="#/officer/${h.officer_id}"><b>${h.name}</b></a>` : html`<b data-raw>${h.name}</b>`) : html`<a href="#/position/${h.position_id}"><b>${h.designation}</b></a><div class="small soft">${place(h)}</div>`}<div class="small soft">${h.start_date ? `${fmt(h.start_date)} થી ${fmt(h.end_date)}` : `${fmt(h.end_date)} સુધી`}</div><div class="small">${endedBy(h)}</div></div><span class="small">${lasted(h.start_date, h.end_date)}</span></li>`)}</ul>` : '');
async function giveCharge(p) {
  const items = (await api('/officers?status=active&size=1000')).rows.map((f) => ({ id: f.id, label: f.name, sub: f.designation ? [f.designation, f.office].filter(Boolean).join(', ') : f.code }));
  const r = await modal({ title: 'વધારાનો હવાલો સોંપો', body: html`<p><b>${p.designation}</b>, ${place(p)}</p><div class="grid"><label class="full">અધિકારી<div data-off></div></label>${field('અથવા યાદી બહારના અધિકારીનું નામ અને હોદ્દો', 'holder', '', { full: 1 })}${field('હવાલાનો હુકમ', 'order_ref', '', { ph: 'હુકમ નંબર' })}${field('હવાલો ક્યારથી', 'start_date', S.today, { type: 'date' })}</div>`, ready: (d) => combo($('[data-off]', d), { items, name: 'officer_id', label: 'અધિકારી', placeholder: 'નામ અથવા પદ લખો' }), onSave: (d) => api(`/positions/${p.id}/charge`, d) });
  if (r) toast('હવાલો સોંપાયો'); return r;
}
const withOld = (l, v) => (v && !l.includes(v) ? [v, ...l] : l);
async function positionForm(p, dist = '') {
  const hq = (d) => DISTRICTS.find((x) => x.gu === d)?.hq ?? '', off = (t) => Object.values(STANDARD).find((k) => k[0] === t)?.[2] ?? '';
  const r = await modal({ title: p ? 'જગ્યાની માહિતી સુધારો' : 'નવી જગ્યા', body: html`<div class="grid">${field('જગ્યા કોડ', 'code', p?.code, p ? { req: 1 } : { ph: 'ખાલી રાખો તો આપમેળે' })}<label>પદ<select name="designation" required>${opts(withOld(S.meta.types.map((t) => t.gu), p?.designation), p?.designation, 'પસંદ કરો')}</select></label>${field('કચેરી', 'office', p?.office, { list: 'dl-offices' })}${field('સ્થળ', 'place', p?.place ?? hq(dist), { req: 1, list: 'dl-places' })}<label>જિલ્લો<select name="district" required>${opts(withOld(S.meta.district_list, p?.district), p?.district ?? dist, 'પસંદ કરો')}</select></label><label>વિભાગ <span class="opt">(વૈકલ્પિક)</span><select name="department">${opts(withOld(S.meta.departments, p?.department), p?.department, 'પસંદ કરો')}</select></label><label>કેડર / એક્સ-કેડર <span class="opt">(વૈકલ્પિક)</span><select name="post_type">${opts(withOld(POST_TYPES.map((x) => x[0]), p?.post_type), p?.post_type, 'પસંદ કરો')}</select></label>${field('સંવર્ગ', 'cadre', p?.cadre, { list: 'dl-cadres' })}${!p?.officer_id && field('ખાલી રહેવાનું કારણ', 'vacancy_reason', p?.vacancy_reason, { area: 1, full: 1 })}${field('નોંધ', 'remarks', p?.remarks, { area: 1, full: 1 })}${p && html`<label class="check full"><input type="checkbox" name="active" value="1" ${p.active ? html`checked` : ''}>જગ્યા ચાલુ છે</label>`}</div>${datalists()}`,
    // નવી જગ્યામાં મુખ્ય મથક અને કચેરી આપમેળે ભરો, જો જાતે કંઈ ન લખ્યું હોય
    ready: (d) => { if (p) return; const link = (from, to, f) => { const a = $(`[name=${from}]`, d), b = $(`[name=${to}]`, d); let auto = b.value; a.addEventListener('change', () => { if (b.value === auto) b.value = auto = f(a.value); }); }; link('district', 'place', hq); link('designation', 'office', off); },
    onSave: (d) => (p ? api(`/positions/${p.id}`, { ...d, active: !!d.active, version: p.version }, 'PUT') : api('/positions', d)) });
  if (r) { toast('જગ્યાની માહિતી સચવાઈ'); await loadMeta(); }
  return r;
}
async function position(m, id) {
  const p = await api(`/positions/${id}`);
  m.innerHTML = html`${head(p.designation, `${p.office && `${p.office}, `}${p.place}, ${p.district}`, canEdit() && html`<button class="sec" data-e>માહિતી સુધારો</button>${isAdmin() && p.active ? html`<button class="sec" data-chg="${p.id}">અધિકારી બદલો</button>` : ''}${!p.officer_id && p.active && !p.pending ? html`<a class="btn" href="#/order-edit/new?position=${p.id}">આ જગ્યા ભરો</a>` : ''}`, ['#/positions', 'જગ્યાઓ'])}
  <div class="cols"><div><section class="card"><h2>હાલના અધિકારી</h2>${p.officer_id ? html`<p style="margin:0"><a href="#/officer/${p.officer_id}"><b>${p.officer_name}</b></a> (${p.officer_code})<br><span class="soft">${fmt(p.since)} થી</span></p>` : html`<p style="margin:0">${p.active ? vac : html`<span class="tag">બંધ</span>`} <span class="soft">${p.vacant_since ? `${fmt(p.vacant_since)} થી` : ''}</span></p>`}${p.pending && html`<p class="hint">આવનાર: <b>${p.pending.officer}</b>, <a href="#/order/${p.pending.id}">ઓર્ડર ${p.pending.number}</a></p>`}${p.vacancy_reason && html`<p style="margin:.8rem 0 0"><span class="soft">ખાલી રહેવાનું કારણ</span><br><span data-raw>${p.vacancy_reason}</span></p>`}</section>
  ${!p.officer_id && p.active ? html`<section class="card"><h2>વધારાનો હવાલો</h2>${p.charge ? html`<p>${p.charge.officer_id ? html`<a href="#/officer/${p.charge.officer_id}"><b>${p.charge.name}</b></a>` : html`<b data-raw>${p.charge.name}</b>`}${p.charge.start_date && html`<br><span class="soft">${fmt(p.charge.start_date)} થી</span> · ${lasted(p.charge.start_date)}`}${p.charge.order_ref && html`<br><span class="small soft" data-raw>${p.charge.order_ref}</span>`}</p>` : html`<p><span class="tag vac">Charge arrangement needed</span></p><p class="soft">હવાલો કોઈ પાસે નથી.</p>`}${canEdit() && html`<div class="actions" style="justify-content:flex-start"><button class="sec" data-give>${p.charge ? 'હવાલો બદલો' : 'હવાલો સોંપો'}</button>${p.charge && html`<button class="sec" data-end>હવાલો પૂરો કરો</button>`}</div>`}${pastCharges(p.past_charges, 1)}</section>` : p.past_charges.length ? html`<section class="card"><h2>વધારાનો હવાલો</h2>${pastCharges(p.past_charges, 1)}</section>` : ''}
  <section class="card"><h2>આ જગ્યાનો ઇતિહાસ</h2>${p.history.length ? html`<ol class="time">${p.history.map((h) => html`<li class="${h.end_date ? '' : 'now'}"><a href="#/officer/${h.officer_id}"><b>${h.name}</b></a><br><span class="small soft">${fmt(h.start_date)} થી ${h.end_date ? fmt(h.end_date) : 'આજ સુધી'}${h.end_reason && ` · ${h.end_reason}`}</span></li>`)}</ol>` : html`<p class="soft" style="margin:0">હજી કોઈ અધિકારી મુકાયા નથી.</p>`}</section></div>
  <div><section class="card"><h2>વિગતો</h2><dl><dt>કોડ</dt><dd>${p.code}</dd><dt>વિભાગ</dt><dd>${p.department || '-'}</dd><dt>કેડર / એક્સ-કેડર</dt><dd>${p.post_type || '-'}</dd><dt>સંવર્ગ</dt><dd>${p.cadre || '-'}</dd><dt>કચેરી</dt><dd>${p.office || '-'}</dd><dt>સ્થળ</dt><dd>${p.place}</dd><dt>જિલ્લો</dt><dd>${p.district}</dd>${p.remarks && html`<dt>નોંધ</dt><dd>${p.remarks}</dd>`}</dl></section></div></div>`;
  bindChange(m, [p]);
  $('[data-e]', m)?.addEventListener('click', async () => { if (await positionForm(p)) route(); });
  $('[data-end]', m)?.addEventListener('click', async () => { if (await chargeForm({ ...p, ...p.charge }, true)) route(); });
  $('[data-give]', m)?.addEventListener('click', async () => { if (await giveCharge(p)) route(); });
}

/* ---------- ઓર્ડર ---------- */
async function orders(m, _, q) {
  await listPage(m, { base: 'orders', q, title: 'ટ્રાન્સફર ઓર્ડર', sub: 'ડ્રાફ્ટથી અમલ સુધી', actions: canEdit() && html`<a class="btn" href="#/order-edit/new">નવો ઓર્ડર</a>`, filters: html`${search(q, 'ઓર્ડર નંબર, વિષય અથવા અધિકારી')}${sel('સ્થિતિ', 'status', Object.entries(OSTAT).filter(([k]) => S.user.role !== 'viewer' || ['approved', 'completed'].includes(k)).map(([k, v]) => [k, v[0]]), q)}`,
    load: (qs) => api(`/orders?${qs}`), cols: ['ઓર્ડર', 'તારીખ', 'અધિકારી', 'અમલ', 'સ્થિતિ'],
    row: (o) => html`<tr><td><a class="main" href="#/order/${o.id}">${o.number || `ડ્રાફ્ટ ${o.id}`}</a><span class="soft">${o.subject}</span></td><td data-l="તારીખ" class="nowrap">${fmt(o.order_date)}</td><td data-l="અધિકારી">${o.items}</td><td data-l="અમલ">${o.mode === 'effective_date' ? fmt(o.effective_date) : 'છૂટા / હાજર પ્રમાણે'}</td><td>${otag(o.status)}${o.apply_error && html`<span class="soft">અમલ અટક્યો</span>`}</td></tr>` });
}
const SUBJECT = { gu: 'વહીવટી હિતમાં અધિકારીઓની બદલી બાબત', en: 'Transfer of officers in the administrative interest' };
async function orderEdit(m, id, q) {
  if (!canEdit()) throw new Error('ઓર્ડર બનાવવાની તમને પરવાનગી નથી');
  const [old, tpl, offs, poss] = await Promise.all([id === 'new' ? null : api(`/orders/${id}`), api('/templates'), api('/officers?status=active&size=1000'), api('/positions?size=1000')]);
  if (old && !old.can.edit) throw new Error('મોકલેલો ઓર્ડર સુધારી ન શકાય');
  const P = new Map(poss.rows.map((p) => [p.id, p])), F = new Map(offs.rows.map((f) => [f.id, f])), T = tpl.rows.filter((t) => t.active || t.id === old?.template_id);
  // નવો ઓર્ડર પહેલેથી English ફોર્મેટમાં; ઘણા હોય તો સૌથી વધુ વપરાયેલો
  const first = [...T].sort((a, b) => (b.lang === 'en') - (a.lang === 'en') || b.used - a.used)[0];
  const o = old ?? { number: '', order_date: S.today, subject: SUBJECT[first?.lang ?? 'gu'], mode: 'effective_date', effective_date: S.today, template_id: first?.id, note: '', signatory_name: '', signatory_post: '', copies_to: '' };
  let rows = old ? old.items.map((i) => ({ officer: i.officer_id, to: i.to_position_id, wait: !i.to_position_id && !!i.from_position_id, remarks: i.remarks })) : [{ officer: +q.officer || null, to: +q.position || null, remarks: '' }];
  const pl = (p) => `${p.designation}, ${p.office && `${p.office}, `}${p.place}`;
  const offItems = (skip) => offs.rows.filter((f) => (!f.pending || f.pending.id === old?.id) && !rows.some((r) => r !== skip && r.officer === f.id)).map((f) => ({ id: f.id, label: `${f.name} (${f.code})`, sub: f.designation ? `${f.designation}, ${f.place}` : 'પોસ્ટિંગની રાહમાં' }));
  const posItems = (r) => { const from = F.get(r.officer)?.position_id, taken = new Set(rows.filter((x) => x !== r).map((x) => x.to)), leaving = new Set(rows.map((x) => F.get(x.officer)?.position_id)); return poss.rows.filter((p) => p.id !== from && !taken.has(p.id) && (!p.pending || p.pending.id === old?.id)).map((p) => ({ id: p.id, label: pl(p), sub: `${p.officer_name && !leaving.has(p.id) ? (from ? `હાલ: ${p.officer_name}, અદલાબદલી થશે` : `હાલ: ${p.officer_name}`) : p.officer_name ? `${p.officer_name} અહીંથી જાય છે` : p.code}`, vac: !p.officer_name || leaving.has(p.id) })).sort((a, b) => b.vac - a.vac); };
  m.innerHTML = html`${head(old ? 'ઓર્ડર સુધારો' : 'નવો ટ્રાન્સફર ઓર્ડર', null, null, old ? [`#/order/${old.id}`, 'ઓર્ડર'] : ['#/orders', 'ટ્રાન્સફર ઓર્ડર'])}
  <form id="of"><div class="err" role="alert"></div><section class="card"><h2>કોની બદલી ક્યાં?</h2><div id="rows"></div><button type="button" class="sec" data-add>+ અધિકારી ઉમેરો</button></section><section class="card" data-view hidden></section>
  <section class="card"><h2>અમલ ક્યારે?</h2>${Object.entries({ effective_date: 'નક્કી કરેલી તારીખે: મંજૂરી પછી તે તારીખ આવે ત્યારે પોસ્ટિંગ આપમેળે બદલાય', relieve_join: 'છૂટા / હાજર થયાની નોંધ પ્રમાણે: છૂટા થાય ત્યારે જૂની જગ્યા ખાલી થાય, હાજર થાય ત્યારે નવી જગ્યાએ નામ આવે' }).map(([k, v]) => html`<label class="check"><input type="radio" name="mode" value="${k}" ${o.mode === k ? html`checked` : ''}>${v}</label>`)}<div class="grid" data-eff>${field('અમલની તારીખ', 'effective_date', o.effective_date ?? S.today, { type: 'date', req: 1 })}</div></section>
  <section class="card"><h2>ઓર્ડરની વિગતો</h2><div class="grid">${field('ઓર્ડર નંબર', 'number', o.number, { hideOpt: 1, ph: 'મોકલતા પહેલાં જરૂરી' })}${field('ઓર્ડરની તારીખ', 'order_date', o.order_date, { type: 'date', req: 1 })}<label>ઓર્ડર ફોર્મેટ<select name="template_id" required>${opts(T.map((t) => [t.id, t.name]), o.template_id)}</select></label>${field('વિષય', 'subject', o.subject, { full: 1, hideOpt: 1 })}${field('સહી કરનારનું નામ', 'signatory_name', o.signatory_name, { hideOpt: 1 })}${field('સહી કરનારનો હોદ્દો', 'signatory_post', o.signatory_post, { hideOpt: 1 })}${field('શરત / નોંધ', 'note', o.note, { area: 1, full: 1 })}${field('નકલ રવાના (દરેક લીટીમાં એક)', 'copies_to', o.copies_to, { area: 1, full: 1 })}</div></section>
  <div class="actions"><button type="submit">ડ્રાફ્ટ સાચવો અને પ્રીવ્યૂ જુઓ</button><a class="btn sec" href="${old ? `#/order/${old.id}` : '#/orders'}">રહેવા દો</a></div></form>`;
  const f = $('#of', m), box = $('#rows', m);
  // ભરાયેલી જગ્યા પસંદ થાય તો ત્યાંના અધિકારી આપમેળે સામેની જગ્યાએ: અદલાબદલી
  const autoSwap = (r) => {
    rows = rows.filter((y) => y.auto !== r); const o2 = P.get(r.to)?.officer_id, from = F.get(r.officer)?.position_id;
    if (!o2 || !r.officer || o2 === r.officer || rows.some((y) => y.officer === o2) || (F.get(o2)?.pending && F.get(o2).pending.id !== old?.id)) return;
    const free = from && !rows.some((y) => y.to === from);
    rows.splice(rows.indexOf(r) + 1, 0, { officer: o2, to: free ? from : null, wait: !free, remarks: '', auto: r });
    if (free) toast(`અદલાબદલી: ${F.get(o2)?.name} આપમેળે ઉમેરાયા`);
  };
  const draw = () => {
    box.innerHTML = html`${rows.map((r, i) => {
      const x = F.get(r.officer), from = x?.position_id && P.get(x.position_id), to = P.get(r.to), occ = to?.officer_id && to.officer_id !== r.officer && !rows.some((y) => y.officer === to.officer_id) && to, repl = from && rows.find((y) => y.to === from.id);
      return html`<div class="move" data-i="${i}"><div class="move-h"><b>${i + 1}. ${x?.name ?? 'અધિકારી પસંદ કરો'}</b>${rows.length > 1 && html`<button type="button" class="link" data-del>કાઢો</button>`}</div>
      <label>અધિકારી<div data-off></div></label><div class="fromto" style="margin-top:.7rem"><div><label>હાલની જગ્યા</label><div class="fixed">${from ? html`${pl(from)}${x.since && html`<br><span class="small soft">${fmt(x.since)} થી</span>`}` : x ? 'પોસ્ટિંગની રાહમાં' : html`<span class="soft">અધિકારી પસંદ કરો એટલે આપમેળે દેખાશે</span>`}</div></div><div class="arrow" aria-hidden="true">→</div><div><label>નવી જગ્યા</label>${r.wait ? html`<div class="fixed">હવે પછીના હુકમની રાહમાં</div>` : html`<div data-to></div>`}${occ && html`<p class="hint warn" style="margin-bottom:0">અહીં હાલ <b>${occ.officer_name}</b> છે. ${F.get(occ.officer_id)?.pending ? 'તેમની બદલી બીજા ઓર્ડરમાં ચાલુ છે.' : html`<button type="button" class="link" data-occ="${occ.officer_id}">તેમની બદલી પણ ઉમેરો</button>`}</p>`}${from && html`<label class="check small"><input type="checkbox" data-wait ${r.wait ? html`checked` : ''}>હાલ નવી જગ્યા આપવી નથી</label>`}</div></div>
      ${from && html`<div class="after"><span><b>${pl(from)}</b> ખાતે હવે:</span>${repl ? html`<span class="tag ok">${F.get(repl.officer)?.name ?? 'અધિકારી પસંદ કરો'}</span>` : html`<span class="tag vac">વેકન્સીમાં જશે</span><div data-rep></div>`}</div>`}
      <label style="margin-top:.7rem">શેરો <span class="opt">(વૈકલ્પિક)</span><input data-rem value="${r.remarks}"></label></div>`;
    })}`;
    const seen = rows.filter((r) => F.get(r.officer) && (r.to || r.wait)).map((r) => ({ name: F.get(r.officer).name, from: P.get(F.get(r.officer).position_id) ?? null, to: P.get(r.to) ?? null })), view = $('[data-view]', m);
    view.hidden = !seen.length; view.innerHTML = seen.length ? html`<h2>બદલી એક નજરે</h2>${moveView(seen)}` : '';
    $$('.move', box).forEach((el) => {
      const r = rows[el.dataset.i], x = F.get(r.officer), from = x?.position_id;
      combo($('[data-off]', el), { items: offItems(r), value: r.officer, label: 'અધિકારી', placeholder: 'નામ, કોડ અથવા હાલની જગ્યા લખો', onPick: (v) => { r.officer = v?.id ?? null; if (F.get(r.officer)?.position_id === r.to) r.to = null; if (!F.get(r.officer)?.position_id) r.wait = false; autoSwap(r); draw(); } });
      const to = $('[data-to]', el); if (to) combo(to, { items: posItems(r), value: r.to, label: 'નવી જગ્યા', placeholder: 'પદ અથવા સ્થળ લખો', onPick: (v) => { r.to = v?.id ?? null; delete r.auto; autoSwap(r); draw(); } });
      const rep = $('[data-rep]', el); if (rep) combo(rep, { items: offItems(null), label: 'જૂની જગ્યાએ કોને મૂકવા', placeholder: 'અહીં બીજા અધિકારીને મૂકો', onPick: (v) => { if (v) { rows.splice(rows.indexOf(r) + 1, 0, { officer: v.id, to: from, remarks: '' }); draw(); } } });
      $('[data-del]', el)?.addEventListener('click', () => { rows = rows.filter((y) => y !== r && y.auto !== r); draw(); });
      $('[data-occ]', el)?.addEventListener('click', (e) => { rows.splice(rows.indexOf(r) + 1, 0, { officer: +e.target.dataset.occ, to: null, remarks: '' }); draw(); });
      $('[data-wait]', el)?.addEventListener('change', (e) => { r.wait = e.target.checked; if (r.wait) r.to = null; draw(); });
      $('[data-rem]', el).oninput = (e) => { r.remarks = e.target.value; };
    });
  };
  draw();
  $('[data-add]', m).onclick = () => { rows.push({ officer: null, to: null, remarks: '' }); draw(); };
  const eff = () => { const on = f.mode.value === 'effective_date'; $('[data-eff]', m).hidden = !on; f.effective_date.disabled = !on; }; f.addEventListener('change', eff); eff();
  f.template_id.addEventListener('change', () => { if (Object.values(SUBJECT).includes(f.subject.value)) f.subject.value = SUBJECT[T.find((t) => t.id === +f.template_id.value)?.lang] ?? f.subject.value; });
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $('[type=submit]', f); b.disabled = true;
    try {
      const d = { ...formData(f), items: rows.filter((r) => r.officer).map((r) => ({ officer_id: r.officer, to_position_id: r.to, remarks: r.remarks })) };
      const r = old ? (await api(`/orders/${old.id}`, { ...d, version: old.version }, 'PUT'), old) : await api('/orders', d);
      toast('ડ્રાફ્ટ સચવાયો'); go(`#/order/${r.id}`);
    } catch (x) { $('.err', f).innerHTML = errBox(x); $('.err', f).scrollIntoView({ block: 'center' }); } finally { b.disabled = false; }
  };
}
const CHECKS = { names: 'અધિકારીઓનાં નામ અને કોડ સાચાં છે', postings: 'દરેકની જૂની અને નવી જગ્યા સાચી છે', dates: 'ઓર્ડર નંબર, તારીખ અને અમલની રીત સાચી છે', document: 'દસ્તાવેજનું પ્રીવ્યૂ આખું વાંચ્યું છે' };
async function order(m, id) {
  const o = await api(`/orders/${id}`), c = o.check, can = o.can, L = (p) => (p ? html`<a href="#/position/${p.id}">${p.designation}</a><span class="soft">${place(p)}</span>` : html`<span class="soft">પોસ્ટિંગની રાહમાં</span>`), move = o.mode === 'relieve_join' && ['approved', 'completed'].includes(o.status), editable = ['draft', 'returned'].includes(o.status);
  m.innerHTML = html`${head(o.number ? `ઓર્ડર ${o.number}` : `ડ્રાફ્ટ ${o.id}`, o.subject, html`${can.edit && html`<a class="btn sec" href="#/order-edit/${o.id}">સુધારો</a>`}${can.cancel && html`<button class="danger" data-cancel>રદ કરો</button>`}${can.submit && html`<button data-submit ${c.errors.length ? html`disabled` : ''}>ચકાસણી માટે મોકલો</button>`}`, ['#/orders', 'ટ્રાન્સફર ઓર્ડર'])}
  <p>${otag(o.status)}</p>${o.apply_error && html`<div class="err">અમલ થઈ શક્યો નથી: ${o.apply_error}. કારણ દૂર થાય એટલે આપમેળે ફરી પ્રયત્ન થશે.</div>`}${o.status === 'returned' && html`<div class="err">સુધારાનું કારણ: ${o.review_note}</div>`}${o.status === 'cancelled' && html`<div class="err">રદ કરવાનું કારણ: ${o.review_note}</div>`}
  ${c?.errors.length ? html`<div class="err"><b>આગળ વધતા પહેલાં આ સુધારો:</b><ul>${c.errors.map((e) => html`<li>${e}</li>`)}</ul></div>` : ''}${c?.warnings.length ? html`<div class="warn"><b>ધ્યાન આપો:</b><ul>${c.warnings.map((e) => html`<li>${e}</li>`)}</ul></div>` : ''}
  ${o.items.length ? html`<section class="card"><h2>બદલી એક નજરે</h2>${moveView(o.items.map((i) => ({ name: i.officer.name, from: i.from, to: i.to })))}</section>` : ''}
  <section class="card"><h2>અધિકારીઓ</h2><div class="tbl"><table class="cards"><thead><tr><th>ક્રમ<th>અધિકારી<th>જૂની પોસ્ટિંગ<th>ત્યાં ક્યારથી<th>નવી પોસ્ટિંગ${move && html`<th>છૂટા થયા<th>હાજર થયા`}</thead><tbody>${o.items.map((i, n) => html`<tr><td>${n + 1}</td><td><a class="main" href="#/officer/${i.officer_id}">${i.officer.name}</a><span class="soft">${i.officer.code}</span>${i.officer.status !== 'active' ? html`<span class="tag">${FSTAT[i.officer.status]}</span>` : ''}</td><td data-l="જૂની">${L(i.from)}</td><td data-l="ત્યાં ક્યારથી" class="nowrap">${fmt(i.since) || '-'}</td><td data-l="નવી">${L(i.to)}</td>${move && html`<td data-l="છૂટા થયા">${fmt(i.relieved_on) || (!i.from ? '-' : can.movement && i.officer.status === 'active' ? html`<button class="sec" data-mv="relieve" data-id="${i.id}" data-name="${i.officer.name}">નોંધો</button>` : 'બાકી')}</td><td data-l="હાજર થયા">${fmt(i.joined_on) || (!i.to ? '-' : can.movement && i.officer.status === 'active' && (i.relieved_on || !i.from) ? html`<button data-mv="join" data-id="${i.id}" data-name="${i.officer.name}">નોંધો</button>` : 'બાકી')}</td>`}</tr>`)}</tbody></table></div></section>
  <div class="cols"><div><section class="card"><div class="head" style="margin-bottom:.8rem"><div><h2 style="margin:0">ઓર્ડરનું પ્રીવ્યૂ</h2></div>${o.status !== 'cancelled' || o.file_id ? html`<div class="actions"><button class="sec" data-print hidden>પ્રિન્ટ / PDF</button><button class="sec" data-dl>${editable ? 'ડ્રાફ્ટ ડાઉનલોડ' : 'ડાઉનલોડ'}</button></div>` : ''}</div>${o.items.length ? html`<div class="doc"></div>` : empty('પહેલાં અધિકારી ઉમેરો')}</section></div>
  <div>${can.review && html`<section class="card"><h2>માનવીય ચકાસણી</h2><form id="rv"><div class="err" role="alert"></div>${Object.entries(CHECKS).map(([k, v]) => html`<label class="check"><input type="checkbox" name="${k}">${v}</label>`)}<label style="margin:.6rem 0">નોંધ <span class="opt">(પાછો મોકલવા માટે જરૂરી)</span><textarea name="note"></textarea></label><div class="actions"><button type="submit" disabled>મંજૂર કરો</button><button type="button" class="danger" data-return>સુધારા માટે પાછો મોકલો</button></div></form></section>`}
  ${o.status === 'submitted' && !can.review && html`<section class="card"><p style="margin:0">મંજૂરકર્તાની ચકાસણી બાકી છે. મોકલ્યા પછી ઓર્ડર બદલી શકાતો નથી.</p></section>`}
  ${c && html`<section class="card"><h2>આ ઓર્ડરની અસર</h2>${c.filled.length ? html`<h3>ફરી ભરાતી જગ્યા</h3><ul class="list" style="margin:.4rem 0 1rem">${c.filled.map((x) => html`<li><div>${x.position.designation}, ${place(x.position)}<div class="small soft">${x.officer} → <b>${x.by}</b></div></div></li>`)}</ul>` : ''}<h3>ખાલી પડતી જગ્યા</h3>${c.vacated.length ? html`<ul class="list" style="margin-top:.4rem">${c.vacated.map((x) => html`<li><div>${x.position.designation}, ${place(x.position)}<div class="small soft">${x.officer} જાય છે</div></div>${vac}</li>`)}</ul>` : html`<p class="soft" style="margin:0">કોઈ નહીં</p>`}</section>`}
  <section class="card"><h2>વિગતો</h2><dl><dt>તારીખ</dt><dd>${fmt(o.order_date)}</dd><dt>અમલ</dt><dd>${o.mode === 'effective_date' ? fmt(o.effective_date) || '-' : MODE.relieve_join}</dd><dt>ફોર્મેટ</dt><dd>${o.template_name}</dd><dt>બનાવનાર</dt><dd>${o.created_name}</dd>${o.reviewed_name && html`<dt>ચકાસનાર</dt><dd>${o.reviewed_name}, ${fmtAt(o.reviewed_at)}</dd>`}</dl></section>
  ${o.scans && o.number ? html`<section class="card"><h2>સહીવાળો સ્કેન</h2>${scanList(o.scans)}${canEdit() && html`<div class="actions" style="justify-content:flex-start;margin-top:.8rem"><button class="sec" data-scan>સ્કેન અપલોડ કરો</button></div>`}</section>` : ''}
  ${o.log?.length ? html`<section class="card"><h2>આ ઓર્ડરની નોંધપોથી</h2><ol class="time">${o.log.map((l) => html`<li>${l.summary}<br><span class="small soft">${l.username} · ${fmtAt(l.at)}</span></li>`)}</ol></section>` : ''}</div></div>`;
  bindScans(m, () => o.scans); $('[data-scan]', m)?.addEventListener('click', async () => { if (await scanForm({ number: o.number, order_date: o.order_date, subject: o.subject, officers: o.items.map((i) => ({ id: i.officer_id, name: i.officer.name })) })) route(); });
  const doc = $('.doc', m), act = (fn, msg) => tryDo(async () => { await fn(); toast(msg); route(); });
  if (doc && !(o.status === 'cancelled' && !o.file_id)) m.addEventListener('shown', async () => { const k = await showDoc(doc, `/orders/${o.id}/document`), p = $('[data-print]', m); if (p) p.hidden = k !== 'docx'; }, { once: true });
  $('[data-print]', m)?.addEventListener('click', () => printDoc(doc)); $('[data-dl]', m)?.addEventListener('click', () => tryDo(() => save(`/orders/${o.id}/document?download=1`)));
  $('[data-submit]', m)?.addEventListener('click', () => act(() => api(`/orders/${o.id}/submit`, {}), 'ઓર્ડર ચકાસણી માટે મોકલ્યો'));
  $('[data-cancel]', m)?.addEventListener('click', async () => { if (await modal({ title: 'ઓર્ડર રદ કરવો છે?', ok: 'ઓર્ડર રદ કરો', danger: 1, body: field('કારણ', 'note', '', { req: 1 }), onSave: (d) => api(`/orders/${o.id}/cancel`, d) })) { toast('ઓર્ડર રદ થયો'); route(); } });
  $$('[data-mv]', m).forEach((b) => { b.onclick = async () => { const r = b.dataset.mv === 'relieve'; if (await modal({ title: `${b.dataset.name} ${r ? 'છૂટા થયા' : 'હાજર થયા'}`, ok: 'નોંધો', body: html`<p class="soft">${r ? 'નોંધતાં જ જૂની જગ્યા ખાલી દેખાશે.' : 'નોંધતાં જ નવી જગ્યાએ આ નામ દેખાશે.'}</p>${field('તારીખ', 'date', S.today, { req: 1, type: 'date', max: S.today })}`, onSave: (d) => api(`/orders/${o.id}/items/${b.dataset.id}/${b.dataset.mv}`, d) })) { toast('નોંધ થઈ'); route(); } }; });
  const rv = $('#rv', m);
  if (rv) {
    const ks = Object.keys(CHECKS); rv.onchange = () => { $('[type=submit]', rv).disabled = !ks.every((k) => rv[k].checked); };
    const send = async (path, d, msg) => { try { await api(`/orders/${o.id}/${path}`, d); toast(msg); route(); } catch (e) { $('.err', rv).innerHTML = errBox(e); } };
    rv.onsubmit = (e) => { e.preventDefault(); send('approve', { file_sha256: o.file_sha256, note: rv.note.value, checks: Object.fromEntries(ks.map((k) => [k, rv[k].checked])) }, 'ઓર્ડર મંજૂર થયો'); };
    $('[data-return]', rv).onclick = () => send('return', { note: rv.note.value }, 'ઓર્ડર પાછો મોકલ્યો');
  }
}
async function historyPage(m, _, q) {
  const L = (r, s) => (r[`${s}_designation`] ? html`${r[`${s}_designation`]}<span class="soft">${place(r, `${s}_`)}</span>` : html`<span class="soft">પોસ્ટિંગની રાહમાં</span>`);
  await listPage(m, { base: 'history', q, title: 'બદલીનો ઇતિહાસ', sub: 'મંજૂર થયેલી દરેક બદલી અને એડમિનના સીધા ફેરફાર', actions: canExport() && html`<button class="sec" data-csv>CSV ડાઉનલોડ</button>`, filters: html`${search(q, 'અધિકારી, ઓર્ડર નંબર, પદ અથવા સ્થળ')}${sel('જિલ્લો', 'district', S.meta.districts, q)}<label>ઓર્ડર તારીખથી<input type="date" name="from" value="${q.from ?? ''}"></label><label>સુધી<input type="date" name="to" value="${q.to ?? ''}"></label>`,
    load: (qs) => api(`/history?${qs}`), cols: ['અધિકારી', 'જૂની પોસ્ટિંગ', 'નવી પોસ્ટિંગ', 'છૂટા થયા', 'હાજર થયા', 'ઓર્ડર'],
    row: (r) => html`<tr><td><a class="main" href="#/officer/${r.officer_id}">${r.name}</a><span class="soft">${r.code}</span>${r.swap_with && html`<div class="small"><span class="tag swap">⇄ અદલાબદલી</span> <span>${r.swap_with}</span></div>`}</td><td data-l="જૂની">${L(r, 'from')}</td><td data-l="નવી">${L(r, 'to')}</td><td data-l="છૂટા થયા" class="nowrap">${fmt(r.relieved_on) || '-'}</td><td data-l="હાજર થયા" class="nowrap">${fmt(r.joined_on) || (r.status === 'approved' ? html`<span class="tag info">બાકી</span>` : '-')}</td><td data-l="ઓર્ડર">${r.order_id ? html`<a href="#/order/${r.order_id}">${r.number}</a><span class="soft">${fmt(r.order_date)}</span>` : html`<span>એડમિનનો સીધો ફેરફાર</span><span class="soft" data-raw>${r.reason}</span>`}</td></tr>` });
  $('[data-csv]', m)?.addEventListener('click', () => tryDo(() => save(`/history.csv?${m.dataset.qs}`)));
}

/* ---------- સ્કેન કરેલા ઓર્ડર ---------- */
const SCAN = { transfer: 'બદલી ઓર્ડર', posting: 'પોસ્ટિંગ ઓર્ડર', charge: 'હવાલાનો ઓર્ડર', other: 'બીજો ઓર્ડર' };
async function scans(m, _, q) {
  await listPage(m, { base: 'scans', q, title: 'સ્કેન કરેલા ઓર્ડર', sub: 'સહીવાળા બદલી, પોસ્ટિંગ અને હવાલાના ઓર્ડરની મૂળ નકલ', none: 'કોઈ સ્કેન મળ્યો નથી.', actions: canEdit() && html`<button data-scan>સ્કેન અપલોડ કરો</button>`,
    filters: html`${search(q, 'ઓર્ડર નંબર, વિષય અથવા અધિકારી')}${sel('પ્રકાર', 'kind', Object.entries(SCAN), q)}<label>ઓર્ડર તારીખથી<input type="date" name="from" value="${q.from ?? ''}"></label><label>સુધી<input type="date" name="to" value="${q.to ?? ''}"></label>`,
    load: (qs) => api(`/scans?${qs}`), cols: ['ઓર્ડર', 'તારીખ', 'અધિકારી', 'ફાઇલ', ''],
    row: (s) => html`<tr><td><button class="link main" data-see="${s.id}" data-raw>${s.number}</button><span class="soft">${SCAN[s.kind]}</span>${s.subject && html`<span class="soft" data-raw>${s.subject}</span>`}</td><td data-l="તારીખ" class="nowrap">${fmt(s.order_date) || '-'}</td><td data-l="અધિકારી">${s.officers.length ? s.officers.map((f) => html`<a href="#/officer/${f.id}">${f.name}</a><br>`) : '-'}</td><td data-l="ફાઇલ" class="small"><span data-raw>${s.file_name}</span><span class="soft">${s.created_name}, ${fmtAt(s.created_at)}</span></td><td class="acts"><button class="sec" data-see="${s.id}">જુઓ</button></td></tr>` });
  $('[data-scan]', m)?.addEventListener('click', async () => { if (await scanForm()) route(); });
  bindScans(m, () => m.rows);
}
const scanList = (l) => (l.length ? html`<ul class="list">${l.map((s) => html`<li><div><button class="link" data-see="${s.id}"><b data-raw>${s.number}</b></button><div class="small soft">${SCAN[s.kind]}${s.order_date && ` · ${fmt(s.order_date)}`}</div></div><button class="sec" data-see="${s.id}">જુઓ</button></li>`)}</ul>` : html`<p class="soft" style="margin:0">હજી કોઈ સ્કેન મૂક્યો નથી.</p>`);
const bindScans = (m, rows) => m.addEventListener('click', async (e) => { const b = e.target.closest('[data-see]'); if (b && await seeScan(rows().find((s) => s.id === +b.dataset.see))) route(); });
async function seeScan(s) {
  let next; await modal({ title: `ઓર્ડર ${s.number}`, body: html`<p class="soft" style="margin-top:0">${SCAN[s.kind]}${s.order_date && ` · ${fmt(s.order_date)}`}${s.subject && html`<br><span data-raw>${s.subject}</span>`}</p><div class="actions" style="justify-content:flex-start;margin-bottom:.8rem"><button type="button" class="sec" data-dl>ડાઉનલોડ</button>${canEdit() && html`<button type="button" class="sec" data-e>વિગત સુધારો</button>`}${isAdmin() && html`<button type="button" class="danger" data-rm>કાઢો</button>`}</div><div class="scan"></div>`,
    ready: (d) => { showScan($('.scan', d), `/scans/${s.id}/file`); $('[data-dl]', d).onclick = () => tryDo(() => save(`/scans/${s.id}/file`)); for (const k of ['e', 'rm']) { const b = $(`[data-${k}]`, d); if (b) b.onclick = () => { next = k; d.close(); }; } } });
  if (next === 'e') return scanForm({}, s);
  if (next === 'rm' && await modal({ title: 'આ સ્કેન કાઢવો છે?', ok: 'કાઢો', danger: 1, body: html`<p><b data-raw>${s.number}</b></p><p>ફાઇલ પોર્ટલમાંથી કાયમ માટે નીકળી જશે.</p>`, onSave: () => api(`/scans/${s.id}`, undefined, 'DELETE') })) { toast('સ્કેન કાઢ્યો'); return true; }
}
async function scanForm(init = {}, s) {
  const v = { kind: 'transfer', number: '', order_date: S.today, subject: '', officers: [], ...init, ...s }, items = (await api('/officers?size=1000')).rows.map((f) => ({ id: f.id, label: f.name, sub: f.designation ? [f.designation, f.office].filter(Boolean).join(', ') : f.code })), on = [...v.officers];
  const r = await modal({ title: s ? 'સ્કેનની વિગત સુધારો' : 'સ્કેન કરેલો ઓર્ડર અપલોડ કરો', ok: s ? undefined : 'અપલોડ કરો', body: html`<div class="grid">${!s && html`<label class="full">સ્કેન ફાઇલ (PDF અથવા ફોટો, 5 MB સુધી)<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></label>`}<label>ઓર્ડરનો પ્રકાર<select name="kind">${opts(Object.entries(SCAN), v.kind)}</select></label>${field('ઓર્ડર નંબર', 'number', v.number, { req: 1 })}${field('ઓર્ડર તારીખ', 'order_date', v.order_date, { type: 'date' })}${field('વિષય', 'subject', v.subject)}<label class="full">કયા અધિકારીનો ઓર્ડર છે? <span class="opt">(વૈકલ્પિક)</span><div data-off></div></label><div class="full chips" data-on></div></div>`,
    ready: (d) => {
      const box = $('[data-on]', d), draw = () => { box.innerHTML = html`${on.map((f) => html`<span class="tag info">${f.name} <button type="button" class="link" data-rm="${f.id}" aria-label="કાઢો">×</button></span> `)}`; }; draw();
      box.onclick = (e) => { const b = e.target.closest('[data-rm]'); if (b) { on.splice(on.findIndex((f) => f.id === +b.dataset.rm), 1); draw(); } };
      const pick = () => combo($('[data-off]', d), { items, label: 'અધિકારી', placeholder: 'નામ અથવા પદ લખો', onPick: (i) => { if (!i) return; if (!on.some((f) => f.id === i.id)) on.push({ id: i.id, name: i.label }); draw(); pick(); } }); pick();
    },
    onSave: async (d) => {
      const ids = on.map((f) => f.id); if (s) return api(`/scans/${s.id}`, { ...d, officers: ids }, 'PUT');
      const file = await shrink(d.file); if (file.size > 5 * 1024 * 1024) throw new Error('ફાઇલ 5 MB થી નાની રાખો');
      const fd = new FormData(); for (const k of ['kind', 'number', 'order_date', 'subject']) fd.set(k, d[k]); fd.set('officers', JSON.stringify(ids)); fd.set('file', file, file.name); return api('/scans', fd);
    } });
  if (r) toast(s ? 'સ્કેનની વિગત સચવાઈ' : 'સ્કેન સચવાયો'); return r;
}

/* ---------- ઓર્ડર ફોર્મેટ ---------- */
const ACCEPT = '.docx,.doc,.odt,.rtf,.pdf,.pptx,.ppt,.odp,.xlsx,.xls,.ods,.txt,.md,.csv,.html,.htm,.png,.jpg,.jpeg,.webp';
async function templates(m) {
  const { rows } = await api('/templates');
  m.innerHTML = html`${head('ઓર્ડર ફોર્મેટ', 'તમારી કચેરીનો ફોર્મેટ અપલોડ કરો, પોર્ટલ તેમાં વિગતો ભરશે', canEdit() && html`<button data-up>ફોર્મેટ અપલોડ કરો</button>`)}<section class="card"><div class="tbl"><table class="cards"><thead><tr><th>નામ<th>ફાઇલ<th>પરિણામ<th>વપરાયો<th>સ્થિતિ</thead><tbody>${rows.map((t) => html`<tr><td><a class="main" href="#/template/${t.id}">${t.name}</a></td><td data-l="ફાઇલ">${t.file_name ?? 'પોર્ટલમાં લખેલો'}</td><td data-l="પરિણામ">${t.kind === 'text' ? 'લખાણમાંથી Word (.docx)' : `મૂળ લેઆઉટ સાથે .${t.kind}`}</td><td data-l="વપરાયો">${t.used} ઓર્ડરમાં</td><td>${t.active ? html`<span class="tag ok">ચાલુ</span>` : html`<span class="tag">બંધ</span>`}</td></tr>`)}</tbody></table></div></section>
  <section class="card"><h2>કઈ ફાઇલમાં શું થાય?</h2><dl><dt>Word .docx, ODT</dt><dd>મૂળ લેઆઉટ એમ જ રહે. સૌથી સારું પરિણામ આમાં મળે.</dd><dt>PowerPoint .pptx, Excel .xlsx, ODP, ODS</dt><dd>મૂળ લેઆઉટમાં વિગતો ભરાય.</dd><dt>PDF, જૂની .doc, .ppt, RTF, TXT, HTML</dt><dd>લખાણ કાઢીને તપાસવા બતાવાય અને ઓર્ડર નવી Word ફાઇલમાં બને. મૂળ ડિઝાઇન આવતી નથી.</dd><dt>ફોટો, સ્કેન, .xls</dt><dd>મૂળ ફાઇલ સચવાય, પણ લખાણ તમારે લખવું કે પેસ્ટ કરવું પડે.</dd></dl></section>`;
  $('[data-up]', m)?.addEventListener('click', async () => {
    const r = await modal({ title: 'ઓર્ડર ફોર્મેટ અપલોડ કરો', ok: 'અપલોડ કરો', body: html`<div class="grid">${field('ફોર્મેટનું નામ', 'name', '', { req: 1, full: 1 })}<label class="full">ફાઇલ (5 MB સુધી)<input type="file" name="file" accept="${ACCEPT}" required></label></div><p class="small soft" style="margin:.8rem 0 0">ફાઇલમાં {{અધિકારી_નામ}} જેવાં ફીલ્ડ ન હોય તો પણ ચાલે. આગળના પાના પર નમૂનાનું લખાણ ફીલ્ડ સાથે જોડી શકાશે.</p>`,
      onSave: async (d) => { if (d.file.size > 5 * 1024 * 1024) throw new Error('ફાઇલ 5 MB થી નાની રાખો'); const fd = new FormData(); fd.set('name', d.name); fd.set('file', d.file); if (/\.pdf$/i.test(d.file.name)) fd.set('text', await pdfText(d.file).catch((e) => { console.warn(e); return ''; })); return api('/templates', fd); } });
    if (r) { toast(r.empty_text ? 'ફાઇલ સચવાઈ. લખાણ આપમેળે ન મળ્યું, નીચે લખો.' : 'ફોર્મેટ અપલોડ થયો. હવે ફીલ્ડ તપાસો.'); go(`#/template/${r.id}`); }
  });
}
async function template(m, id) {
  const t = await api(`/templates/${id}`), ed = canEdit(), isText = t.kind === 'text'; let maps = [...t.mappings];
  const chips = html`<div class="fields">${S.meta.fields.map((f) => html`<button type="button" data-f="${f.key}" title="${f.label}">${f.label}</button>`)}</div>`;
  m.innerHTML = html`${head(t.name, isText ? 'લખાણમાંથી Word (.docx) બને છે' : `મૂળ .${t.kind} લેઆઉટમાં વિગતો ભરાય છે`, t.file && html`<button class="sec" data-orig>મૂળ ફાઇલ ડાઉનલોડ</button>`, ['#/templates', 'ઓર્ડર ફોર્મેટ'])}
  ${t.check.errors.length ? html`<div class="err"><b>આ ફોર્મેટ હજી વાપરી શકાય તેમ નથી:</b><ul>${t.check.errors.map((e) => html`<li>${e}</li>`)}</ul></div>` : html`<p><span class="tag ok">વાપરવા તૈયાર</span></p>`}${isText && t.file && /\.pdf$/i.test(t.file.name) && html`<div class="warn">PDF માંથી કાઢેલા ગુજરાતી લખાણમાં ભૂલ હોઈ શકે, ખાસ કરીને જૂના ફોન્ટમાં. મૂળ ફાઇલ સાથે સરખાવીને સુધારો.</div>`}${isText && t.file && !t.body && html`<div class="warn">આ ફાઇલમાંથી લખાણ આપમેળે કાઢી શકાયું નથી. મૂળ ફાઇલ જોઈને નીચે લખો અથવા પેસ્ટ કરો.</div>`}
  <form id="tf"><div class="err" role="alert"></div><section class="card"><div class="grid">${field('ફોર્મેટનું નામ', 'name', t.name, { req: 1 })}<label>ઓર્ડરમાં નામ અને જગ્યાની ભાષા<select name="lang">${opts([['gu', 'ગુજરાતી'], ['en', 'English']], t.lang)}</select></label><label class="check" style="align-self:end"><input type="checkbox" name="active" value="1" ${t.active ? html`checked` : ''}>નવા ઓર્ડરમાં વાપરવા માટે ચાલુ</label></div></section>
  ${isText ? html`<section class="card"><h2>ફોર્મેટનું લખાણ</h2><p class="small soft">જ્યાં વિગત જોઈએ ત્યાં કર્સર રાખી નીચેનું ફીલ્ડ દબાવો. લીટીની શરૂઆતમાં <code>^ </code> વચ્ચે, <code>&gt; </code> જમણે, <code># </code> મથાળું. કોષ્ટક માટે <code>| એક | બે |</code>, ઘાટા અક્ષર માટે <code>**લખાણ**</code>. અધિકારીના ફીલ્ડવાળી લીટી કે કોષ્ટકની પંક્તિ દરેક અધિકારી માટે ફરી છપાય છે.</p>${chips}<label style="margin-top:.7rem">લખાણ<textarea class="mono" name="body" rows="22">${t.body}</textarea></label></section>`
    : html`<section class="card"><h2>ફીલ્ડ જોડો</h2><p class="small soft">ફાઇલમાં {{…}} ફીલ્ડ લખેલાં હોય તો અહીં કંઈ કરવું ન પડે. ન હોય તો નમૂનાનું લખાણ (જેમ કે જૂના ઓર્ડરનું નામ) અને તેની જગ્યાએ શું ભરવું તે આપો. અધિકારીની પંક્તિ એક જ રાખો, બાકીની પોર્ટલ ઉમેરશે.</p><div id="maps"></div><button type="button" class="sec" data-addm>+ લખાણ જોડો</button></section><section class="card"><h2>ફાઇલનું લખાણ</h2><p class="small soft">અહીંથી લખાણ પસંદ કરી “+ લખાણ જોડો” દબાવો.</p><pre class="src">${t.original_text}</pre></section>`}
  ${ed && html`<div class="actions" style="margin-bottom:1.1rem"><button type="submit">સાચવો અને પ્રીવ્યૂ જુઓ</button></div>`}</form>
  <section class="card"><h2>નમૂનાની માહિતી સાથે પ્રીવ્યૂ</h2><div class="doc"></div></section>`;
  const f = $('#tf', m), ta = f.body, box = $('#maps', m);
  const draw = () => { if (!box) return; box.innerHTML = html`${maps.map((x, i) => html`<div class="map" data-i="${i}"><label>ફાઇલનું લખાણ<input data-find value="${x.find}"></label><label>તેની જગ્યાએ<select data-field>${opts(S.meta.fields.map((y) => [y.key, y.label]), x.field, 'પસંદ કરો')}</select></label><button type="button" class="link" data-rm>કાઢો</button></div>`)}`; $$('.map', box).forEach((r) => { const x = maps[r.dataset.i]; $('[data-find]', r).oninput = (e) => { x.find = e.target.value; }; $('[data-field]', r).onchange = (e) => { x.field = e.target.value; }; $('[data-rm]', r).onclick = () => { maps = maps.filter((y) => y !== x); draw(); }; }); };
  draw();
  $('[data-addm]', m)?.addEventListener('click', () => { const s = getSelection(), src = $('.src', m), pick = src.contains(s.anchorNode) ? s.toString().split('\n')[0].trim().slice(0, 300) : ''; maps.push({ find: pick, field: '' }); draw(); });
  $$('[data-f]', m).forEach((b) => { b.onclick = () => { ta.setRangeText(`{{${b.dataset.f}}}`, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); }; });
  if (!ed) $$('input,textarea,select,[data-addm],[data-f],[data-rm]', f).forEach((e) => { e.disabled = true; });
  $('[data-orig]', m)?.addEventListener('click', () => tryDo(() => save(`/templates/${t.id}/file`)));
  f.onsubmit = async (e) => { e.preventDefault(); const d = formData(f), b = $('[type=submit]', f); b.disabled = true; try { await api(`/templates/${t.id}`, { ...d, active: !!d.active, mappings: maps.filter((x) => x.find || x.field), version: t.version }, 'PUT'); toast('ફોર્મેટ સચવાયો'); route(); } catch (x) { $('.err', f).innerHTML = errBox(x); $('.err', f).scrollIntoView({ block: 'center' }); } finally { b.disabled = false; } };
  m.addEventListener('shown', () => showDoc($('.doc', m), `/templates/${t.id}/preview`), { once: true });
}

/* ---------- યુઝર અને ઓડિટ ---------- */
const ROLE_INFO = { admin: 'યુઝર, ઓડિટ લોગ અને બધી એન્ટ્રી', operator: 'માહિતી ઉમેરે, ઓર્ડર બનાવે, છૂટા / હાજર નોંધે', approver: 'ઓર્ડર ચકાસી મંજૂર કરે અથવા પાછો મોકલે', viewer: 'માત્ર જુએ, અંગત માહિતી છુપાયેલી' };
async function users(m) {
  const { rows } = await api('/users'), secret = (u, p) => modal({ title: 'કામચલાઉ પાસવર્ડ', body: html`<p><b>${u}</b> માટેનો પાસવર્ડ. તે ફરી નહીં દેખાય. સુરક્ષિત રીતે પહોંચાડો; પહેલા લોગિન વખતે બદલવો પડશે.</p><div class="secret mono">${p}</div>` });
  m.innerHTML = html`${head('યુઝર', 'કોણ શું કરી શકે', html`<button data-new>યુઝર ઉમેરો</button>`)}<section class="card"><div class="tbl"><table class="cards"><thead><tr><th>નામ<th>ભૂમિકા<th>છેલ્લું લોગિન<th>સ્થિતિ<th></thead><tbody>${rows.map((u) => html`<tr><td><b>${u.name}</b><span class="soft">${u.username}</span></td><td>${ROLE[u.role]}<span class="soft">${ROLE_INFO[u.role]}</span></td><td data-l="છેલ્લું લોગિન">${fmtAt(u.last_login) || '-'}</td><td>${u.active ? html`<span class="tag ok">ચાલુ</span>` : html`<span class="tag bad">બંધ</span>`}</td><td><button class="link" data-e="${u.id}">સુધારો</button><button class="link" data-r="${u.id}">નવો પાસવર્ડ</button></td></tr>`)}</tbody></table></div></section>`;
  const rolesel = (v) => html`<label>ભૂમિકા<select name="role">${opts(Object.keys(ROLE).map((k) => [k, `${ROLE[k]}: ${ROLE_INFO[k]}`]), v)}</select></label>`;
  $('[data-new]', m).onclick = async () => { let un; const r = await modal({ title: 'નવો યુઝર', ok: 'યુઝર ઉમેરો', body: html`<div class="grid">${field('નામ', 'name', '', { req: 1 })}${field('યુઝરનેમ (અંગ્રેજીમાં)', 'username', '', { req: 1 })}${rolesel('viewer')}</div>`, onSave: (d) => { un = d.username; return api('/users', d); } }); if (r) { await secret(un, r.password); route(); } };
  $$('[data-e]', m).forEach((b) => { b.onclick = async () => { const u = rows.find((x) => x.id === +b.dataset.e); if (await modal({ title: `${u.username} સુધારો`, body: html`<div class="grid">${field('નામ', 'name', u.name, { req: 1 })}${rolesel(u.role)}<label class="check full"><input type="checkbox" name="active" ${u.active ? html`checked` : ''}>ખાતું ચાલુ છે</label></div>`, onSave: (d) => api(`/users/${u.id}`, { ...d, active: !!d.active }, 'PUT') })) { toast('યુઝર સચવાયો'); route(); } }; });
  $$('[data-r]', m).forEach((b) => { b.onclick = async () => { const u = rows.find((x) => x.id === +b.dataset.r), r = await modal({ title: 'નવો પાસવર્ડ બનાવવો છે?', ok: 'નવો પાસવર્ડ બનાવો', body: html`<p>${u.name}નો જૂનો પાસવર્ડ બંધ થશે અને બધેથી લોગઆઉટ થશે.</p>`, onSave: () => api(`/users/${u.id}/reset`, {}) }); if (r) { await secret(u.username, r.password); route(); } }; });
}
const ENT = { officer: 'અધિકારી', position: 'જગ્યા', order: 'ઓર્ડર', template: 'ફોર્મેટ', scan: 'સ્કેન ઓર્ડર', term: 'યાદી', user: 'યુઝર', history: 'ઇતિહાસ', system: 'સિસ્ટમ' };
async function audit(m, _, q) {
  const detail = (d) => { try { const o = JSON.parse(d); return html`<details><summary class="small">વિગત</summary><dl class="small">${Object.entries(o).filter(([, v]) => v !== null && v !== '').map(([k, v]) => html`<dt>${k}</dt><dd>${Array.isArray(v) ? `${String(v[0]).slice(0, 300) || '(ખાલી)'} → ${String(v[1]).slice(0, 300) || '(ખાલી)'}` : String(v).slice(0, 300)}</dd>`)}</dl></details>`; } catch { return ''; } };
  await listPage(m, { base: 'audit', q, title: 'ઓડિટ લોગ', sub: 'કોણે, ક્યારે, શું કર્યું. આ નોંધ બદલી કે કાઢી શકાતી નથી.', filters: html`${search(q, 'યુઝર અથવા વિગત')}${sel('શેમાં', 'entity', Object.entries(ENT), q)}<label>તારીખથી<input type="date" name="from" value="${q.from ?? ''}"></label><label>સુધી<input type="date" name="to" value="${q.to ?? ''}"></label>`,
    load: (qs) => api(`/audit?${qs}`), cols: ['સમય', 'યુઝર', 'શું થયું', 'IP'], row: (a) => html`<tr><td class="nowrap">${fmtAt(a.at)}</td><td>${a.username}<span class="soft">${ROLE[a.role] ?? (a.role === 'system' ? 'આપમેળે' : '')}</span></td><td>${a.summary}${a.detail && detail(a.detail)}</td><td data-l="IP" class="small">${a.ip}</td></tr>` });
}

boot().catch((e) => { $('#app').innerHTML = html`<p class="boot">${e.message}</p>`; });

async function reports(m) {
 const gu=lang==='gu'
 async function all(route){
   const result=[]
   for(let page=1;;page++){
     const {rows,total}=await api('/'+route+'?page='+page+'&size=100')
     if(!rows.length&&result.length<total)throw Error(gu?'માહિતી ફરી લોડ કરો':'Reload records')
     result.push(...rows)
     if(result.length>=total||!rows.length)return result
   }
 }
 const [off,positions,history,orders,log]=await Promise.all(['officers','positions','history','orders',...(isAdmin()?['audit']:[])].map(all))
 const seats=positions.map(p=>({seat:p.code,post:p.designation,district:p.district,office:p.office,place:p.place,cadre:p.cadre,name:p.officer_name,status:p.officer_id?(gu?'ભરેલી':'Filled'):(gu?'ખાલી':'Vacant'),occupied:!!p.officer_id,since:p.officer_id?p.since:p.vacant_since}))
 const people=off.map(p=>({...{code:p.code,name:p.name,cadre:p.cadre,post:p.designation,district:p.district,office:p.office,place:p.place,status:gu?FSTAT[p.status]:p.status,since:p.since},...(canExport()?{join:p.joined_service}:{})}))
 const moves=history.map(h=>({code:h.code,name:h.name,number:h.number,date:h.order_date||h.joined_on||h.relieved_on,from:[h.from_designation,h.from_office,h.from_place].filter(Boolean).join(', '),to:[h.to_designation,h.to_office,h.to_place].filter(Boolean).join(', '),origin:h.from_district,destination:h.to_district,released:h.relieved_on,joined:h.joined_on,status:h.status}))
 const ps=[people,'code name cadre post district place office status since'+(canExport()?' join':''),'district place post office cadre status name',canExport()?'since join':'since']
 const ss=[seats,'seat post district place office cadre status name since','district place office post cadre status seat name','since']
 const sets={
  0:ps,1:ss,2:[seats.filter(x=>!x.occupied),...ss.slice(1)],
  3:[people.filter((_,i)=>!off[i].position_id&&!off[i].designation&&off[i].status==='active'&&!off[i].away_reason),...ps.slice(1)],
  4:[moves,'number date code name from origin to destination released joined status','origin destination name from to status','date released joined'],
  5:[orders.map(o=>({number:o.number||o.id,subject:o.subject,date:o.order_date,effective:o.effective_date,items:o.items,status:gu?OSTAT[o.status]?.[0]:o.status})),'number subject date effective items status','status number','date effective'],
  6:[...ss,'district'],7:[...ss,'post'],
  8:[people.filter((_,i)=>off[i].status==='retired'),...ps.slice(1)]
 }
 if(isAdmin())sets[9]=[log.map(a=>({date:a.at,user:a.username,role:a.role,kind:a.entity,details:a.summary})),'date user role kind details','role user kind','date']
 if(canExport()&&people.some(p=>p.join))sets[10]=[...ps.slice(0,3),'join since']
 m.innerHTML=html`${head('તૈયાર યાદીઓ', '', '', canExport() && ['#/reports', 'રિપોર્ટ'])}<div data-reports></div>`
 reportUI($('[data-reports]',m),sets,gu,canExport())
}
