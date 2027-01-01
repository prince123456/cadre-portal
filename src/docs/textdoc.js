import { strToU8 } from 'fflate';
import { pack } from './engine.js';

// લખેલા ફોર્મેટમાંથી Word ફાઇલ.  "^ " = વચ્ચે, "> " = જમણે, "# " = મોટું મથાળું, "| a | b |" = કોષ્ટક, **ઘાટું**
const x = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b-\u001f]/g, '');
const FONT = '<w:rFonts w:ascii="Nirmala UI" w:hAnsi="Nirmala UI" w:eastAsia="Nirmala UI" w:cs="Nirmala UI"/>';
const run = (s, { b, sz = 22 } = {}) => `<w:r><w:rPr>${FONT}${b ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${x(s)}</w:t></w:r>`;
const runs = (s, o = {}) => s.split(/\*\*(.+?)\*\*/).map((t, i) => (t ? run(t, { ...o, b: o.b || i % 2 === 1 }) : '')).join('');
const para = (s, { al, after = 100, ...o } = {}) => `<w:p><w:pPr><w:spacing w:after="${after}" w:line="300" w:lineRule="auto"/>${al ? `<w:jc w:val="${al}"/>` : ''}</w:pPr>${runs(s, o)}</w:p>`;
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function table(lines) {
  const rows = lines.filter((l) => !/^\|[\s|:-]+\|$/.test(l.trim())).map(cells);
  const n = Math.max(...rows.map((r) => r.length)), W = 9638;
  const small = n > 1 && rows[0][0].length <= 6;
  const w = Array.from({ length: n }, (_, i) => (small ? (i ? Math.floor((W - 800) / (n - 1)) : 800) : Math.floor(W / n)));
  const bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="444444"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${W}" w:type="dxa"/><w:tblBorders>${bd}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map((v) => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${
    rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/>${i ? '' : '<w:tblHeader/>'}</w:trPr>${w.map((v, j) => `<w:tc><w:tcPr><w:tcW w:w="${v}" w:type="dxa"/>${i ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>'}</w:tcPr>${para(r[j] ?? '', { b: !i, sz: 20, after: 40 })}</w:tc>`).join('')}</w:tr>`).join('')
  }</w:tbl>${para('', { after: 60 })}`;
}
export function textToDocx(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), body = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) { const t = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) t.push(lines[i++]); i--; body.push(table(t)); }
    else if (l.startsWith('# ')) body.push(para(l.slice(2), { al: 'center', b: true, sz: 28 }));
    else if (l.startsWith('^ ')) body.push(para(l.slice(2), { al: 'center' }));
    else if (l.startsWith('> ')) body.push(para(l.slice(2), { al: 'right', after: 40 }));
    else body.push(para(l));
  }
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const f = {
    '[Content_Types].xml': `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `${H}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
  return pack(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)])));
}

export const DEFAULT_TEMPLATE = `# કચેરી આદેશ
^ (અહીં કચેરીનું નામ અને સરનામું લખો)

હુકમ નંબર: {{ઓર્ડર_નંબર}}
> તારીખ: {{ઓર્ડર_તારીખ}}

**વિષય: {{વિષય}}**

વહીવટી હિતમાં નીચે જણાવેલ {{કુલ_અધિકારી}} અધિકારી/અધિકારીઓની તેમના નામ સામે દર્શાવેલ જગ્યાએ બદલી કરવામાં આવે છે. આ હુકમનો અમલ {{અમલ}} ગણાશે.

| ક્રમ | અધિકારીનું નામ | હાલની જગ્યા | ક્યારથી | બદલીથી નિમણૂકની જગ્યા | શેરો |
| {{ક્રમ}} | {{અધિકારી_નામ}} ({{અધિકારી_કોડ}}) | {{જૂની_પોસ્ટિંગ}} | {{હાલની_જગ્યાએ_ક્યારથી}} | {{નવી_પોસ્ટિંગ}} | {{શેરો}} |

{{નોંધ}}

> **{{સહી_નામ}}**
> {{સહી_હોદ્દો}}

નકલ રવાના:
{{નકલ_રવાના}}`;

export const ENGLISH_TEMPLATE = `# GOVERNMENT OF GUJARAT
^ (Write the name and address of the department here)
^ **TRANSFER ORDER**

Order No.: {{order_no}}
> Date: {{order_date}}

**Subject: {{subject}}**

In the administrative interest, the following {{total}} officer(s) are hereby transferred and posted as shown against their names. This order shall take effect {{effect}}.

| Sr. | Name of Officer | Present Post | In Present Post Since | Transferred and Posted As | Remarks |
| {{sr}} | {{officer_name}} | {{old_posting}} | {{old_since}} | {{new_posting}} | {{remarks}} |

{{note}}

> **{{signatory_name}}**
> {{signatory_post}}

Copy to:
{{copies_to}}`;
export const ENGLISH_NAME = 'Transfer Order (English, with table)';
