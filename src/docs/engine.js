import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { bad } from '../util.js';
import { PLACEHOLDER, lookup } from './fields.js';

const MAX_UNZIPPED = 40e6;
export const NATIVE = ['docx', 'pptx', 'xlsx', 'odt', 'odp', 'ods'];
const PARTS = {
  docx: /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/,
  pptx: /^ppt\/slides\/slide\d+\.xml$/,
  xlsx: /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/,
  odt: /^(content|styles)\.xml$/, odp: /^(content|styles)\.xml$/, ods: /^(content|styles)\.xml$/,
};

function open(bytes, kind) {
  let total = 0, files;
  try {
    files = unzipSync(bytes, { filter: (f) => { total += f.originalSize; if (total > MAX_UNZIPPED) throw new Error('big'); return true; } });
  } catch (e) { throw bad(e.message === 'big' ? 'ફાઇલ ખોલ્યા પછી બહુ મોટી થાય છે' : 'ફાઇલ ખુલતી નથી. ફાઇલ બગડેલી અથવા પાસવર્ડવાળી હોઈ શકે.'); }
  if (Object.keys(files).some((n) => /vbaProject\.bin$/i.test(n) || /^Basic\/.+\/.+\.xml$/.test(n))) throw bad('મેક્રોવાળી ફાઇલ સુરક્ષાને કારણે સ્વીકારાતી નથી');
  const names = Object.keys(files).filter((n) => PARTS[kind].test(n))
    .sort((a, b) => (/document|content|slide|shared/.test(b) - /document|content|slide|shared/.test(a)) || a.localeCompare(b, 'en', { numeric: true }));
  if (!names.length) throw bad('ફાઇલનો પ્રકાર તેના નામ સાથે મેળ ખાતો નથી');
  return { files, names };
}
function parse(u8) {
  const s = strFromU8(u8).replace(/^\uFEFF/, '');
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw bad('ફાઇલમાં અસુરક્ષિત XML છે');
  try { return new DOMParser({ onError: (l, m) => { if (l !== 'warning') throw new Error(m); } }).parseFromString(s, 'text/xml'); }
  catch { throw bad('ફાઇલની અંદરનું XML વાંચી શકાતું નથી'); }
}

const kids = (n) => Array.from(n.childNodes ?? []);
const el = (n) => n.nodeType === 1;
const isPara = (n) => el(n) && (['p', 'si', 'is'].includes(n.localName) || (n.localName === 'h' && n.prefix === 'text'));
const isRow = (n) => el(n) && (n.localName === 'tr' || n.localName === 'table-row');
// આ ફકરાના પોતાના ટેક્સ્ટ નોડ (અંદરના text box ના ફકરા નહીં). Office માં <t>, ODF માં સીધું લખાણ.
function textNodes(p, odf) {
  const out = [];
  (function go(n, inT) {
    for (const c of kids(n)) {
      if (el(c)) { if (!isPara(c)) go(c, inT || c.localName === 't'); }
      else if (c.nodeType === 3 && (odf || inT)) out.push(c);
    }
  })(p, false);
  return out;
}
const pText = (p, odf) => textNodes(p, odf).map((t) => t.data).join('');
function deepText(n, odf) {
  if (isPara(n)) return pText(n, odf) + kids(n).map((c) => (el(c) ? innerParas(c, odf) : '')).join('');
  return kids(n).map((c) => (el(c) ? deepText(c, odf) : '')).join('\n');
}
const innerParas = (n, odf) => (isPara(n) ? deepText(n, odf) : kids(n).map((c) => (el(c) ? innerParas(c, odf) : '')).join(''));
const itemFieldIn = (s) => [...s.matchAll(PLACEHOLDER)].some((m) => lookup(m[1])?.item);

// લખાણ ઘણા run માં વહેંચાયેલું હોય તો પણ બદલી શકાય: બદલીનું લખાણ પહેલા નોડની શૈલી લે છે.
function splice(nodes, start, end, value) {
  let pos = 0, first = true;
  for (const t of nodes) {
    const a = pos, len = t.data.length; pos += len;
    const s = Math.max(start, a), e = Math.min(end, a + len);
    if (s >= e) continue;
    t.data = t.data.slice(0, s - a) + (first ? value : '') + t.data.slice(e - a);
    first = false;
    if (t.parentNode.localName === 't') t.parentNode.setAttribute('xml:space', 'preserve');
  }
}
function replaceIn(p, odf, finder) {
  const nodes = textNodes(p, odf);
  const hits = finder(nodes.map((n) => n.data).join(''));
  for (const h of hits.reverse()) splice(nodes, h.start, h.end, h.value);
}
const applyMappings = (p, odf, maps) => {
  for (const m of maps) replaceIn(p, odf, (s) => {
    const out = [];
    for (let i = s.indexOf(m.find); i >= 0; i = s.indexOf(m.find, i + m.find.length)) out.push({ start: i, end: i + m.find.length, value: `{{${m.field}}}` });
    return out;
  });
};
function fillPara(p, ctx, o) {
  replaceIn(p, o.odf, (s) => [...s.matchAll(PLACEHOLDER)].flatMap((m) => {
    const f = lookup(m[1]);
    if (!f) return [];
    const v = f.item ? (ctx.row ? ctx.row[f.key] : ctx.rows.map((r) => r[f.key]).join('\n')) : ctx.g[f.key];
    return [{ start: m.index, end: m.index + m[0].length, value: v || '' }];
  }));
  if (o.kind === 'xlsx') return;
  for (const t of textNodes(p, o.odf)) if (t.data.includes('\n')) breakLines(t, o);
}
function breakLines(t, { kind, odf }) {
  const lines = t.data.split('\n'), doc = t.ownerDocument;
  if (kind === 'pptx') { t.data = lines.filter(Boolean).join(', '); return; }
  t.data = lines[0];
  const holder = odf ? t : t.parentNode, parent = holder.parentNode, next = holder.nextSibling;
  for (const line of lines.slice(1)) {
    parent.insertBefore(odf ? doc.createElementNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0', 'text:line-break') : doc.createElementNS(holder.namespaceURI, 'w:br'), next);
    if (odf) parent.insertBefore(doc.createTextNode(line), next);
    else { const c = holder.cloneNode(false); c.setAttribute('xml:space', 'preserve'); c.appendChild(doc.createTextNode(line)); parent.insertBefore(c, next); }
  }
}
const eachPara = (n, fn) => { if (isPara(n)) fn(n); for (const c of kids(n)) if (el(c)) eachPara(c, fn); };

function walk(node, data, o) {
  const list = kids(node);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!el(c)) continue;
    const same = isRow(c) ? isRow : isPara(c) ? isPara : null;
    if (o.kind !== 'xlsx' && same && itemFieldIn(deepText(c, o.odf))) {
      // એકબીજાને અડીને આવેલી અધિકારીની પંક્તિઓ/ફકરાનો આખો જૂથ દરેક અધિકારી માટે ફરી છાપો
      let end = i, j = i + 1;
      for (; j < list.length; j++) {
        const n = list[j];
        if (!el(n)) continue;
        if (!same(n)) break;
        const s = deepText(n, o.odf);
        if (itemFieldIn(s)) end = j; else if (same === isRow || s.trim()) break;
      }
      const group = list.slice(i, end + 1), before = list[end].nextSibling;
      for (const row of data.rows) for (const g of group) {
        const copy = g.cloneNode(true);
        eachPara(copy, (p) => fillPara(p, { g: data.g, row }, o));
        node.insertBefore(copy, before);
      }
      for (const g of group) node.removeChild(g);
      i = end;
    } else {
      if (isPara(c)) fillPara(c, data, o);
      walk(c, data, o);
    }
  }
}

export function fill(bytes, kind, mappings, data) {
  const { files, names } = open(bytes, kind);
  const o = { kind, odf: kind.startsWith('od') };
  for (const n of names) {
    const doc = parse(files[n]);
    if (mappings.length) eachPara(doc.documentElement, (p) => applyMappings(p, o.odf, mappings));
    walk(doc.documentElement, data, o);
    files[n] = strToU8(new XMLSerializer().serializeToString(doc));
  }
  return pack(files);
}
export function pack(files) {
  // ODF માટે mimetype પહેલી અને compress કર્યા વગરની હોવી જોઈએ
  const out = {};
  if (files.mimetype) out.mimetype = [files.mimetype, { level: 0 }];
  for (const [n, d] of Object.entries(files)) if (n !== 'mimetype') out[n] = [d, { level: 6 }];
  return zipSync(out, { mtime: new Date('2026-01-01T00:00:00') });
}
export function extractText(bytes, kind, mappings = []) {
  const { files, names } = open(bytes, kind);
  const odf = kind.startsWith('od'), out = [];
  for (const n of names) {
    const doc = parse(files[n]);
    (function go(node) {
      if (isPara(node)) { applyMappings(node, odf, mappings); out.push(pText(node, odf)); for (const c of kids(node)) if (el(c)) go(c); return; }
      if (isRow(node)) {
        out.push(kids(node).filter(el).map((cell) => { const a = []; eachPara(cell, (p) => { applyMappings(p, odf, mappings); a.push(pText(p, odf)); }); return a.filter(Boolean).join(' / '); }).filter((s, i, arr) => s || arr.length > 1).join(' | '));
        return;
      }
      for (const c of kids(node)) if (el(c)) go(c);
    })(doc.documentElement);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
