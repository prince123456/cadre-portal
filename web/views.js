import { html, fmt } from './lib.js';
import { tr } from './i18n.js';

const initial = (n) => (globalThis.Intl?.Segmenter ? [...new Intl.Segmenter('gu').segment(tr(n))][0]?.segment : tr(n)[0]);

const vac = html`<span class="tag vac">ખાલી</span>`, WAIT = 'પોસ્ટિંગની રાહમાં';
const post = (p) => html`<span class="v-d">${p.district}</span><b class="v-p">${p.designation}</b><span class="v-o">${p.office}</span>`;

/** બદલીનું ચિત્ર. items: [{name, from, to}], from/to = જગ્યા (id સાથે) અથવા null */
export function moveView(items) {
  const used = new Set(), out = [], next = (p) => items.find((i) => i.to?.id === p.id)?.name;
  const side = (p, was, now) => html`<div class="v-post">${post(p)}<span class="v-was"><small>પહેલાં</small><s>${was}</s></span><span class="v-now"><small>હવે</small><strong>${now}</strong></span></div>`;
  for (const a of items) {
    if (used.has(a)) continue;
    const b = a.from && a.to && items.find((x) => x !== a && x.from?.id === a.to.id && x.to?.id === a.from.id);
    if (b) { used.add(a).add(b); out.push(html`<div class="v-swap"><p><span class="tag swap">⇄ અદલાબદલી</span></p>${side(a.from, a.name, b.name)}<div class="v-x" aria-hidden="true">⇄</div>${side(b.from, b.name, a.name)}</div>`); continue; }
    used.add(a);
    const come = a.from && next(a.from);
    out.push(html`<div class="v-move"><p><span class="tag info">બદલી</span> <strong>${a.name}</strong></p><div class="v-post">${a.from ? html`${post(a.from)}<span class="v-now"><small>હવે</small>${come ? html`<strong>${come}</strong>` : html`<span class="tag vac">વેકન્સીમાં જશે</span>`}</span>` : html`<b class="v-p">${WAIT}</b>`}</div><div class="v-x" aria-hidden="true">→</div><div class="v-post">${a.to ? html`${post(a.to)}<span class="v-now"><small>હવે</small><strong>${a.name}</strong></span>` : html`<b class="v-p">${WAIT}</b>`}</div></div>`);
  }
  return html`<div class="v-all">${out}</div>`;
}

/** ગુજરાતનો ખાનાવાળો નકશો. main આપો તો તે પદના અધિકારીનું નામ પણ દેખાય */
export function tileMap(rows, main) {
  return html`<div class="legend map"><span><i></i>બધી ભરાયેલી</span><span><i class="e"></i>ખાલી જગ્યા છે</span></div><div class="tiles ${main ? 'named' : ''}">${rows.map((d) => {
    const [r, c] = d.tile.split(','), empty = d.total - d.filled, p = main && d.posts.find((x) => x.designation === main);
    return html`<a class="tile ${!d.total ? 'none' : empty ? 'has-v' : ''}" href="#/district/${encodeURIComponent(d.district)}" ${c ? html`style="--r:${+r};--c:${+c}"` : ''}><b>${d.district}</b>${main && html`<span class="t-n">${p ? p.officer_name ?? vac : '-'}</span>`}<span class="t-c"><span>${d.filled}/${d.total}</span>${empty ? html`<em>${empty} ખાલી</em>` : ''}</span></a>`;
  })}</div>`;
}

/** એક જિલ્લાની બધી જગ્યા, પદ પ્રમાણે */
export function districtBody(d, { admin, edit, tools = '' }) {
  const groups = new Map(), empty = d.total - d.filled;
  for (const p of d.posts) groups.set(p.designation, [...(groups.get(p.designation) ?? []), p]);
  return html`<div class="kpis k3"><a href="#/positions?district=${encodeURIComponent(d.district)}"><b>${d.total}</b>કુલ જગ્યા</a><a href="#/officers?district=${encodeURIComponent(d.district)}"><b>${d.filled}</b>પોસ્ટિંગ પર અધિકારીઓ</a><a class="v" href="#/vacancies?district=${encodeURIComponent(d.district)}"><b>${empty}</b>ખાલી જગ્યા</a></div>
  ${d.total ? [...groups].sort((a, b) => a[1].length - b[1].length).map(([g, list]) => html`<section class="card"><h2><span>${g}</span> <span class="tag">${list.length}</span></h2><div class="people">${list.map((p) => html`<article class="person ${p.officer_id ? '' : 'is-v'}"><div class="av" aria-hidden="true">${p.officer_id ? initial(p.officer_name) : '?'}</div><div class="pi">${p.officer_id ? html`<a class="main" href="#/officer/${p.officer_id}"><b>${p.officer_name}</b></a>` : vac}<a class="small soft" href="#/position/${p.id}">${p.office && `${p.office}, `}${p.place}</a><span class="small soft">${p.officer_id ? `${fmt(p.since)} થી` : p.vacant_since ? `${fmt(p.vacant_since)} થી ખાલી` : ''}</span>${p.pending && html`<span class="small">આવનાર: ${p.pending.officer}</span>`}</div>${admin ? html`<button class="${p.officer_id ? 'sec' : ''}" data-chg="${p.id}">${p.officer_id ? 'બદલો' : 'અધિકારી મૂકો'}</button>` : edit && !p.officer_id && !p.pending ? html`<a class="btn sec" href="#/order-edit/new?position=${p.id}">ભરો</a>` : ''}</article>`)}</div></section>`) : html`<section class="card empty"><h2>આ જિલ્લામાં હજી કોઈ જગ્યા ઉમેરી નથી</h2>${edit ? html`<p>પહેલાં જગ્યા ઉમેરો, પછી તેના પર અધિકારી મૂકો.</p><div class="actions mid">${tools}</div>` : ''}</section>`}`;
}
