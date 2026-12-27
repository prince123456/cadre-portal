import { nowIso, todayIST } from './util.js';
import { renderOrder, getOrder, saveFile, syncFrom } from './orders.js';
import { MIME } from './docs/upload.js';
import { DISTRICTS, MAIN_TYPE } from './gujarat.js';

// જિલ્લાનાં નામ સાચાં છે; અધિકારીઓનાં નામ, જગ્યાઓની સંખ્યા અને ઓર્ડર કલ્પિત છે. ઇમેઇલ .invalid પર.
const FIRST = [['આરવ', 'Aarav'], ['દિશા', 'Disha'], ['કેતન', 'Ketan'], ['મીરા', 'Meera'], ['નીલેશ', 'Nilesh'], ['પૂજા', 'Pooja'], ['રાકેશ', 'Rakesh'], ['સોનલ', 'Sonal'], ['તુષાર', 'Tushar'], ['વૈશાલી', 'Vaishali'], ['યશ', 'Yash'], ['હેતલ', 'Hetal'], ['જયેશ', 'Jayesh'], ['ક્રિના', 'Krina'], ['લલિત', 'Lalit'], ['અમી', 'Ami'], ['ભાવિન', 'Bhavin'], ['ચાર્મી', 'Charmi'], ['ધવલ', 'Dhaval'], ['ઈશાની', 'Ishani']];
const LAST = [['દીપવાલા', 'Deepwala'], ['સાગરિયા', 'Sagariya'], ['વનરાજી', 'Vanraji'], ['કમલકર', 'Kamalkar'], ['નભેસરા', 'Nabhesara']];
const CADRE = ['અધિક કલેક્ટર સંવર્ગ', 'Additional Collector cadre'];
const T = {
  main: [MAIN_TYPE.gu, MAIN_TYPE.en, 'કલેક્ટર કચેરી', 'Collector Office'],
  dev: ['નાયબ જિલ્લા વિકાસ અધિકારી', 'Deputy District Development Officer', 'જિલ્લા પંચાયત કચેરી', 'District Panchayat Office'],
  sec: ['નાયબ સચિવ', 'Deputy Secretary', 'સચિવાલય', 'Secretariat'],
  dir: ['સંયુક્ત નિયામક', 'Joint Director', 'નિયામક કચેરી', 'Directorate'],
  mun: ['નાયબ મ્યુનિસિપલ કમિશનર', 'Deputy Municipal Commissioner', 'મહાનગરપાલિકા', 'Municipal Corporation'],
};
const EXTRA = { ગાંધીનગર: [['sec', 14], ['dir', 4]], અમદાવાદ: [['mun', 8]], સુરત: [['mun', 3]], વડોદરા: [['mun', 2]], રાજકોટ: [['mun', 1]] };
const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

export function loadDemo(db, { operator, approver }) {
  const today = todayIST(), at = nowIso(), posts = [], offs = [];
  db.run("INSERT INTO settings (key,value) VALUES ('demo','1')");
  const term = (kind, gu, en) => db.run('INSERT INTO terms (kind,gu,en) VALUES (?,?,?) ON CONFLICT (kind,gu) DO UPDATE SET en = excluded.en', kind, gu, en);
  term('cadre', ...CADRE);
  const post = (d, k, n, of) => {
    const [gu, en, off, offEn] = T[k], office = of > 1 ? `${off} (શાખા ${n})` : off;
    term('type', gu, en); term('office', office, of > 1 ? `${offEn} (Branch ${n})` : offEn); term('place', d.hq, d.hq_en);
    posts.push(db.insert('INSERT INTO positions (code,designation,office,place,district,cadre,created_at) VALUES (?,?,?,?,?,?,?)', `POST-${String(posts.length + 1).padStart(3, '0')}`, gu, office, d.hq, d.gu, CADRE[0], at));
  };
  // 34 જિલ્લામાં અધિક કલેક્ટરની એક-એક જગ્યા, પછી બાકીની 66 જગ્યા: કુલ 100
  for (const d of DISTRICTS) post(d, 'main', 1, 1);
  for (const d of DISTRICTS) { post(d, 'dev', 1, 1); for (const [k, n] of EXTRA[d.gu] ?? []) for (let i = 1; i <= n; i++) post(d, k, i, n); }
  for (let i = 0; i < 100; i++) {
    const f = FIRST[i % 20], l = LAST[(Math.floor(i / 20) + i) % 5];
    offs.push(db.insert('INSERT INTO officers (code,name,name_en,cadre,dob,joined_service,phone,email,created_at) VALUES (?,?,?,?,?,?,?,?,?)', `OFF-${String(i + 1).padStart(3, '0')}`, `${f[0]} ${l[0]}`, `${f[1]} ${l[1]}`, CADRE[0],
      `${1968 + (i * 7) % 25}-${String(1 + i % 12).padStart(2, '0')}-${String(1 + (i * 5) % 28).padStart(2, '0')}`, `${1998 + (i * 7) % 20}-07-01`, `00000 ${String(10000 + i * 37)}`, `officer${i + 1}@example.invalid`, at));
  }
  // શરૂઆતમાં 97 પોસ્ટિંગ પર. નીચે એક અધિકારી છૂટા થાય છે, એટલે અંતે 96 ભરાયેલી, 4 ખાલી અને 4 રાહમાં.
  const empty = new Set([13, 41, 77]), open = posts.filter((_, i) => !empty.has(i));
  for (let i = 0; i < 97; i++) db.run('INSERT INTO postings (officer_id,position_id,start_date) VALUES (?,?,?)', offs[i], open[i], add(today, -(400 + (i * 53) % 900)));
  const vac = [...empty].map((i) => posts[i]), cur = (o) => db.get('SELECT position_id p FROM postings WHERE officer_id = ? AND end_date IS NULL', o)?.p;
  const tpl = db.get('SELECT id FROM templates ORDER BY id LIMIT 1').id;

  function order({ n, ago, mode = 'effective_date', eff, status, items, subject = 'વહીવટી હિતમાં અધિકારીઓની બદલી બાબત' }) {
    const od = add(today, -ago), stamp = `${od}T06:00:00.000Z`, done = ['approved', 'completed'].includes(status);
    const oid = db.insert(`INSERT INTO orders (number,order_date,subject,note,signatory_name,signatory_post,copies_to,mode,effective_date,template_id,status,created_by,submitted_by,submitted_at,reviewed_by,reviewed_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      `DEMO/${n}/${od.slice(0, 4)}`, od, subject, 'સંબંધિત અધિકારીએ પોતાનો હવાલો નિયમ મુજબ સોંપવાનો રહેશે.', 'નમૂના સહીકર્તા', 'નમૂના હોદ્દો', 'સંબંધિત અધિકારીઓ\nસંબંધિત કલેક્ટર કચેરીઓ\nપસંદગી ફાઇલ', mode, eff ?? null, tpl, status, operator,
      status === 'draft' ? null : operator, status === 'draft' ? null : stamp, done ? approver : null, done ? stamp : null, stamp);
    items.forEach(([o, to], i) => db.run('INSERT INTO order_items (order_id,seq,officer_id,to_position_id) VALUES (?,?,?,?)', oid, i + 1, o, to));
    syncFrom(db, oid);
    if (status !== 'draft') { const o = getOrder(db, oid), r = renderOrder(db, o); db.run('UPDATE orders SET file_id = ? WHERE id = ?', saveFile(db, r.name, MIME[r.kind], r.bytes), oid); }
    if (status === 'completed') {
      const its = db.all('SELECT * FROM order_items WHERE order_id = ?', oid);
      for (const i of its) db.run("UPDATE postings SET end_date = ?, end_order_id = ?, end_reason = 'બદલી' WHERE officer_id = ? AND end_date IS NULL", eff, oid, i.officer_id);
      for (const i of its) db.run('INSERT INTO postings (officer_id,position_id,start_date,start_order_id) VALUES (?,?,?,?)', i.officer_id, i.to_position_id, eff, oid);
      db.run('UPDATE order_items SET relieved_on = ?, joined_on = ? WHERE order_id = ?', eff, eff, oid);
    }
    return oid;
  }
  const swap = (a, b) => [[offs[a], cur(offs[b])], [offs[b], cur(offs[a])]];
  // ત્રણ જણની સાંકળ, એક અદલાબદલી, પછી ખાલી જગ્યાએ બદલી
  order({ n: 1, ago: 210, eff: add(today, -200), status: 'completed', items: [[offs[4], cur(offs[5])], [offs[5], cur(offs[6])], [offs[6], cur(offs[4])]] });
  order({ n: 2, ago: 120, eff: add(today, -115), status: 'completed', items: [[offs[10], vac[0]]] });
  order({ n: 3, ago: 40, eff: add(today, -35), status: 'completed', items: swap(0, 27) });
  // છૂટા/હાજર પદ્ધતિ: એક અધિકારી છૂટા થયા છે, હાજર થવાના બાકી
  const o4 = order({ n: 4, ago: 6, mode: 'relieve_join', status: 'approved', items: [[offs[30], vac[1]]] });
  db.run("UPDATE postings SET end_date = ?, end_order_id = ?, end_reason = 'બદલી' WHERE officer_id = ? AND end_date IS NULL", add(today, -2), o4, offs[30]);
  db.run('UPDATE order_items SET relieved_on = ? WHERE order_id = ? AND officer_id = ?', add(today, -2), o4, offs[30]);
  order({ n: 5, ago: 3, eff: add(today, 7), status: 'approved', items: [[offs[50], vac[2]]] });
  order({ n: 6, ago: 1, eff: add(today, 5), status: 'submitted', items: swap(8, 15) });
  order({ n: 7, ago: 0, eff: add(today, 10), status: 'draft', items: swap(20, 21) });
}
