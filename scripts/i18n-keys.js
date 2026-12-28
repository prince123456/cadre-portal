// કોડમાંનું દરેક ગુજરાતી લખાણ શોધે છે, જેથી en.js માં કંઈ રહી ન જાય (test/i18n.test.js વાપરે છે).
import { parse } from 'acorn';
import { readFileSync } from 'node:fs';
const GU = /[\u0A80-\u0AFF]/;
const FILES = ['web/app.js', 'web/lib.js', 'web/views.js', 'web/xlsx-read.js', 'src/api.js', 'src/orders.js', 'src/util.js', 'src/auth.js', 'src/docs/fields.js', 'src/docs/upload.js', 'src/docs/engine.js', 'src/docs/textdoc.js', 'src/csv.js', 'src/reports.js', 'src/backup.js'];
export function keys(root = new URL('..', import.meta.url)) {
  const out = new Map();
  for (const f of FILES) {
    const add = (s) => { s = s.replace(/&gt;/g, '>').replace(/&lt;/g, '<').trim().replace(/\s+/g, ' '); if (GU.test(s)) out.set(s, f); };
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (n.type === 'TaggedTemplateExpression' && n.tag.name === 'html') {
        const s = n.quasi.quasis.map((q) => q.value.cooked).join('{}');
        for (const [, v] of s.matchAll(/(?:placeholder|aria-label|title|data-l|label)="([^"]*)"/g)) add(v);
        s.replace(/<[^>]*>/g, '\n').split('\n').forEach(add); return walk(n.quasi.expressions);
      }
      if (n.type === 'TemplateLiteral') { add(n.quasis.map((q) => q.value.cooked).join('{}')); return walk(n.expressions); }
      if (n.type === 'Literal' && typeof n.value === 'string') return add(n.value);
      for (const [k, v] of Object.entries(n)) if (k !== 'type') walk(v);
    };
    walk(parse(readFileSync(new URL(f, root), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' }));
  }
  return out;
}
if (process.argv[1] === new URL(import.meta.url).pathname) for (const [k, f] of keys()) console.log(`${f}\t${k}`);
