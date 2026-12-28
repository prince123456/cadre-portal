import { unzipSync, strFromU8 } from 'fflate';

const xml = (b) => new DOMParser().parseFromString(strFromU8(b), 'text/xml'), all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
const text = (n) => all(n, 't').filter((t) => t.parentElement.localName !== 'rPh').map((t) => t.textContent).join('');
const colNo = (ref) => [.../^[A-Z]+/.exec(ref)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** Excel ફાઇલની દરેક શીટ: { name, rows: [[લખાણ]] }. તારીખ YYYY-MM-DD બને છે. */
export async function readXlsx(file) {
  let z; try { z = unzipSync(new Uint8Array(await file.arrayBuffer())); } catch { throw new Error('Excel ફાઇલ ખૂલી નહીં. તેને .xlsx તરીકે સાચવીને ફરી પસંદ કરો.'); }
  if (!z['xl/workbook.xml']) throw new Error('Excel ફાઇલ ખૂલી નહીં. તેને .xlsx તરીકે સાચવીને ફરી પસંદ કરો.');
  const shared = z['xl/sharedStrings.xml'] ? all(xml(z['xl/sharedStrings.xml']), 'si').map(text) : [];
  const st = z['xl/styles.xml'] && xml(z['xl/styles.xml']), custom = new Set(st ? all(st, 'numFmt').filter((f) => /[dy]/i.test(f.getAttribute('formatCode').replace(/"[^"]*"|\[[^\]]*\]/g, ''))).map((f) => f.getAttribute('numFmtId')) : []);
  const isDate = st ? all(all(st, 'cellXfs')[0], 'xf').map((x) => { const n = x.getAttribute('numFmtId') ?? '0'; return custom.has(n) || (+n >= 14 && +n <= 17) || +n === 22; }) : [];
  const rel = Object.fromEntries(all(xml(z['xl/_rels/workbook.xml.rels']), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/')]));
  return all(xml(z['xl/workbook.xml']), 'sheet').map((s) => {
    const part = z[rel[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')]];
    const rows = part ? all(xml(part), 'row').map((r) => { const out = []; all(r, 'c').forEach((c, i) => {
      const t = c.getAttribute('t'), v = all(c, 'v')[0]?.textContent ?? '', ref = c.getAttribute('r'); let x = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? text(c) : v;
      if (!t && v !== '' && isDate[+(c.getAttribute('s') ?? 0)]) x = new Date(Math.round((+v - 25569) * 864e5)).toISOString().slice(0, 10);
      out[ref ? colNo(ref) : i] = x.trim();
    }); return Array.from(out, (x) => x ?? ''); }) : [];
    return { name: s.getAttribute('name'), rows };
  });
}
