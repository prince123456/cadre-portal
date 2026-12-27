import CFB from 'cfb';
import { bad } from '../util.js';
import { NATIVE, extractText } from './engine.js';

export const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text', odp: 'application/vnd.oasis.opendocument.presentation', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  pdf: 'application/pdf', doc: 'application/msword', ppt: 'application/vnd.ms-powerpoint', xls: 'application/vnd.ms-excel',
  rtf: 'application/rtf', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8', html: 'text/html', htm: 'text/html',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
};
const starts = (b, ...sig) => sig.every((v, i) => b[i] === v);
const SIG = {
  zip: (b) => starts(b, 0x50, 0x4b, 3, 4), cfb: (b) => starts(b, 0xd0, 0xcf, 0x11, 0xe0),
  pdf: (b) => new TextDecoder('latin1').decode(b.subarray(0, 1024)).includes('%PDF-'),
  png: (b) => starts(b, 0x89, 0x50, 0x4e, 0x47), jpg: (b) => starts(b, 0xff, 0xd8, 0xff), webp: (b) => starts(b, 0x52, 0x49, 0x46, 0x46),
  rtf: (b) => starts(b, 0x7b, 0x5c, 0x72, 0x74, 0x66),
};
const need = (e) => (NATIVE.includes(e) ? 'zip' : ['doc', 'ppt', 'xls'].includes(e) ? 'cfb' : e === 'jpeg' ? 'jpg' : SIG[e] ? e : null);

/** { kind:'native'|'text', ext, text, notice } — native = મૂળ લેઆઉટ જળવાય; text = લખાણમાંથી નવી Word ફાઇલ બને */
export function readUpload(name, bytes) {
  const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
  if (!MIME[ext]) throw bad(`“.${ext}” પ્રકાર સ્વીકારાતો નથી. ચાલે તેવા પ્રકાર: ${Object.keys(MIME).join(', ')}`);
  const sig = need(ext);
  if (sig && !SIG[sig](bytes)) throw bad('ફાઇલનો પ્રકાર તેના નામ સાથે મેળ ખાતો નથી');
  if (NATIVE.includes(ext)) return { kind: ext, ext, text: extractText(bytes, ext) };
  let text = '';
  try {
    if (ext === 'doc') text = docText(bytes);
    else if (ext === 'ppt') text = pptText(bytes);
    else if (ext === 'rtf') text = rtfText(decode(bytes));
    else if (ext === 'html' || ext === 'htm') text = htmlText(decode(bytes));
    else if (ext === 'txt' || ext === 'md' || ext === 'csv') text = decode(bytes);
  } catch { text = ''; }
  text = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 100000);
  return { kind: 'text', ext, text };
}
function decode(b) {
  if (starts(b, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (starts(b, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(b.subarray(2));
  return new TextDecoder().decode(b).replace(/^\uFEFF/, '');
}
const stream = (cfb, n) => { const e = CFB.find(cfb, n); if (!e) throw new Error('stream'); return Uint8Array.from(e.content); };
const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const latin = new TextDecoder('windows-1252'), u16 = new TextDecoder('utf-16le');

function docText(bytes) { // Word 97-2003: piece table
  const cfb = CFB.read(bytes, { type: 'array' }), w = stream(cfb, 'WordDocument'), v = dv(w);
  if (v.getUint16(0x0a, true) & 0x100) throw new Error('encrypted');
  const t = stream(cfb, v.getUint16(0x0a, true) & 0x200 ? '1Table' : '0Table'), tv = dv(t);
  let p = v.getUint32(0x1a2, true); const end = p + v.getUint32(0x1a6, true), ccp = v.getUint32(0x4c, true);
  while (p < end && t[p] === 1) p += 3 + tv.getUint16(p + 1, true);
  if (t[p] !== 2) throw new Error('clx');
  const lcb = tv.getUint32(p + 1, true), n = (lcb - 4) / 12, base = p + 5; let out = '';
  for (let i = 0; i < n; i++) {
    const a = tv.getUint32(base + i * 4, true), z = tv.getUint32(base + i * 4 + 4, true), fc = tv.getUint32(base + (n + 1) * 4 + i * 8 + 2, true);
    out += fc & 0x40000000 ? latin.decode(w.subarray((fc & 0x3fffffff) / 2, (fc & 0x3fffffff) / 2 + z - a)) : u16.decode(w.subarray(fc, fc + (z - a) * 2));
  }
  return out.slice(0, ccp).replace(/\x13[^\x14\x15]*\x14?/g, '').replace(/\x15/g, '').replace(/\x07\x07/g, '\n').replace(/\x07/g, ' | ').replace(/[\x0b\x0c\r]/g, '\n');
}
function pptText(bytes) { // PowerPoint 97-2003: ટેક્સ્ટ atom
  const b = stream(CFB.read(bytes, { type: 'array' }), 'PowerPoint Document'), v = dv(b), out = [];
  (function go(p, end) {
    while (p + 8 <= end) {
      const ver = v.getUint16(p, true) & 15, type = v.getUint16(p + 2, true), len = v.getUint32(p + 4, true), s = p + 8, e = Math.min(s + len, end);
      if (ver === 15) { if (type !== 1016) go(s, e); } // 1016 = main master
      else if (type === 4000) out.push(u16.decode(b.subarray(s, e)));
      else if (type === 4008) out.push(latin.decode(b.subarray(s, e)));
      p = s + len;
    }
  })(0, b.length);
  return [...new Set(out)].join('\n').replace(/[\r\x0b]/g, '\n');
}
function rtfText(s) {
  const skip = /^\\(\*|fonttbl|colortbl|stylesheet|info|pict|header|footer|themedata|listtable|listoverridetable|generator)/;
  let out = '', i = 0; const st = [{ skip: false, uc: 1 }];
  while (i < s.length) {
    const c = s[i], top = st[st.length - 1];
    if (c === '{') { st.push({ ...top, skip: top.skip || skip.test(s.slice(i + 1, i + 25)) }); i++; }
    else if (c === '}') { if (st.length > 1) st.pop(); i++; }
    else if (c === '\\') {
      const m = /^\\([a-z]+)(-?\d+)? ?/i.exec(s.slice(i, i + 40));
      if (m) {
        i += m[0].length;
        if (m[1] === 'uc') top.uc = +m[2];
        else if (m[1] === 'u') {
          if (!top.skip) out += String.fromCharCode((+m[2] + 65536) % 65536);
          for (let k = 0; k < top.uc && i < s.length && !'{}'.includes(s[i]); k++) { if (s[i] === '\\' && s[i + 1] === "'") i += 4; else if (s[i] === '\\') break; else i++; }
        } else if (!top.skip) { if (['par', 'line', 'row', 'sect', 'page'].includes(m[1])) out += '\n'; else if (m[1] === 'cell') out += ' | '; else if (m[1] === 'tab') out += '\t'; }
      } else if (s[i + 1] === "'") { if (!top.skip) out += latin.decode(Uint8Array.of(parseInt(s.slice(i + 2, i + 4), 16))); i += 4; }
      else { if (!top.skip && '\\{}'.includes(s[i + 1])) out += s[i + 1]; i += 2; }
    } else { if (!top.skip && c !== '\r' && c !== '\n') out += c; i++; }
  }
  return out;
}
function htmlText(s) {
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" };
  return s.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '').replace(/\s+/g, ' ').replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, ' | ')
    .replace(/<tr[^>]*>\s*/gi, '| ').replace(/\s*<\/tr>/gi, ' |\n').replace(/<br[^>]*>|<\/(p|div|h\d|li|table)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, h, n) => { const c = parseInt(n, h ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
    .replace(/&(\w+);/g, (m, n) => ent[n] ?? m).replace(/^[ \t]+/gm, '');
}
