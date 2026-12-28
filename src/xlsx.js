import { strToU8 } from 'fflate';
import { pack } from './docs/engine.js';

// નાનું Excel લેખક. દરેક લખાણ inline string છે, તેથી = થી શરૂ થતું લખાણ ફોર્મ્યુલા તરીકે ચાલતું નથી.
const x = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g, '');
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const isoDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-03-01';
const cell = (v, ref, s) => {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
  if (isoDate(v)) return `<c r="${ref}" s="2"><v>${Date.parse(v) / 864e5 + 25569}</v></c>`;
  return `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${x(v).slice(0, 32000)}</t></is></c>`;
};
/** sheets: [{ name, head: [..], rows: [[..]] }]. YYYY-MM-DD લખાણ સાચી Excel તારીખ બને છે. */
export function toXlsx(sheets) {
  const f = {}, used = new Set();
  const names = sheets.map((s, i) => { let n = s.name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 28).trim() || `Sheet${i + 1}`; while (used.has(n)) n += '_'; used.add(n); return n; });
  sheets.forEach((s, i) => {
    const w = s.head.map((h, c) => Math.min(46, Math.max(h.length, ...s.rows.slice(0, 200).map((r) => String(r[c] ?? '').length)) + 3));
    const row = (r, n, st) => `<row r="${n}">${r.map((v, c) => cell(v, col(c) + n, st)).join('')}</row>`;
    f[`xl/worksheets/sheet${i + 1}.xml`] = `${H}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((v, c) => `<col min="${c + 1}" max="${c + 1}" width="${v}" customWidth="1"/>`).join('')}</cols><sheetData>${row(s.head, 1, 1)}${s.rows.map((r, n) => row(r, n + 2)).join('')}</sheetData>${s.rows.length ? `<autoFilter ref="A1:${col(s.head.length - 1)}${s.rows.length + 1}"/>` : ''}</worksheet>`;
  });
  f['xl/styles.xml'] = `${H}<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Nirmala UI"/></font><font><b/><sz val="11"/><name val="Nirmala UI"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2EFEC"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`;
  f['xl/workbook.xml'] = `${H}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  f['xl/_rels/workbook.xml.rels'] = `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rIdS" Type="${R}/styles" Target="styles.xml"/></Relationships>`;
  f['_rels/.rels'] = `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  f['[Content_Types].xml'] = `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  return pack(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)])));
}
