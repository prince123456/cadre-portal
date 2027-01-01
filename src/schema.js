import { DISTRICTS, SINGLE_TYPES, TYPES, CADRES } from './gujarat.js';
import { ENGLISH_TEMPLATE, ENGLISH_NAME } from './docs/textdoc.js';

// દરેક માઇગ્રેશન એક જ વાર, ક્રમમાં ચાલે છે. જૂનું માઇગ્રેશન ક્યારેય ન બદલવું; નવું ઉમેરવું.
export const MIGRATIONS = [`
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE users (
  id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','operator','approver','viewer')),
  pw_hash TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL
);
CREATE TABLE login_fails (key TEXT PRIMARY KEY, count INTEGER NOT NULL, first_at INTEGER NOT NULL);

CREATE TABLE positions (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, designation TEXT NOT NULL, office TEXT NOT NULL,
  place TEXT NOT NULL, district TEXT NOT NULL, cadre TEXT NOT NULL DEFAULT '', remarks TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE officers (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, name_en TEXT NOT NULL DEFAULT '',
  cadre TEXT NOT NULL DEFAULT '', dob TEXT, joined_service TEXT, phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', remarks TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','deputation','retired','left')),
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
-- end_date NULL = હાલની પોસ્ટિંગ. જૂની પંક્તિઓ જ ઇતિહાસ છે.
CREATE TABLE postings (
  id INTEGER PRIMARY KEY, officer_id INTEGER NOT NULL REFERENCES officers(id),
  position_id INTEGER NOT NULL REFERENCES positions(id), start_date TEXT NOT NULL, end_date TEXT,
  start_order_id INTEGER, end_order_id INTEGER, end_reason TEXT NOT NULL DEFAULT '',
  CHECK (end_date IS NULL OR end_date >= start_date)
);
-- એક જગ્યાએ એક જ અધિકારી અને એક અધિકારીની એક જ જગ્યા: ડેટાબેઝ પોતે ખાતરી કરે છે.
CREATE UNIQUE INDEX one_open_per_officer ON postings(officer_id) WHERE end_date IS NULL;
CREATE UNIQUE INDEX one_open_per_position ON postings(position_id) WHERE end_date IS NULL;
CREATE INDEX postings_officer ON postings(officer_id, start_date);
CREATE INDEX postings_position ON postings(position_id, start_date);

CREATE TABLE files (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
  sha256 TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE file_chunks (
  file_id INTEGER NOT NULL REFERENCES files(id), seq INTEGER NOT NULL, data BLOB NOT NULL,
  PRIMARY KEY (file_id, seq)
);
CREATE TABLE templates (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, file_id INTEGER REFERENCES files(id),
  body TEXT NOT NULL DEFAULT '', mappings TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, number TEXT NOT NULL DEFAULT '', order_date TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '', signatory_name TEXT NOT NULL DEFAULT '', signatory_post TEXT NOT NULL DEFAULT '',
  copies_to TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL CHECK (mode IN ('effective_date','relieve_join')), effective_date TEXT,
  template_id INTEGER NOT NULL REFERENCES templates(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','returned','approved','completed','cancelled')),
  created_by INTEGER NOT NULL REFERENCES users(id), submitted_by INTEGER REFERENCES users(id), submitted_at TEXT,
  reviewed_by INTEGER REFERENCES users(id), reviewed_at TEXT, review_note TEXT NOT NULL DEFAULT '',
  apply_error TEXT NOT NULL DEFAULT '', file_id INTEGER REFERENCES files(id),
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE INDEX orders_status ON orders(status, mode, effective_date);
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), seq INTEGER NOT NULL,
  officer_id INTEGER NOT NULL REFERENCES officers(id), from_position_id INTEGER REFERENCES positions(id),
  to_position_id INTEGER REFERENCES positions(id), remarks TEXT NOT NULL DEFAULT '',
  relieved_on TEXT, joined_on TEXT, UNIQUE (order_id, officer_id)
);
CREATE INDEX items_officer ON order_items(officer_id);
CREATE INDEX items_to ON order_items(to_position_id);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id INTEGER, username TEXT NOT NULL, role TEXT NOT NULL,
  action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER, summary TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT ''
);
CREATE INDEX audit_entity ON audit_log(entity, entity_id);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
`, `
-- પદ, જિલ્લો, કચેરી, સ્થળ અને સંવર્ગની બે ભાષાની યાદી. gu એ જ લખાણ positions / officers માં સચવાય છે.
CREATE TABLE terms (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('type','district','office','place','cadre')),
  gu TEXT NOT NULL, en TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
  single INTEGER NOT NULL DEFAULT 0, tile TEXT NOT NULL DEFAULT '', UNIQUE (kind, gu)
);
-- ઓર્ડર વગર એડમિને કરેલા સીધા ફેરફાર. એક grp = એક ફેરફાર (અદલાબદલીમાં બે પંક્તિ).
CREATE TABLE direct_moves (
  id INTEGER PRIMARY KEY, grp INTEGER NOT NULL, officer_id INTEGER NOT NULL REFERENCES officers(id),
  from_position_id INTEGER REFERENCES positions(id), to_position_id INTEGER REFERENCES positions(id),
  date TEXT NOT NULL, reason TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
);
CREATE INDEX direct_grp ON direct_moves(grp);
INSERT INTO terms (kind,gu,en,tile) VALUES ${DISTRICTS.map((d) => `('district','${d.gu}','${d.en}','${d.tile}')`).join(',')};
INSERT INTO terms (kind,gu,en,single) VALUES ('type','અધિક કલેક્ટર','Additional Collector',1);
INSERT OR IGNORE INTO terms (kind,gu) SELECT DISTINCT 'type', designation FROM positions;
INSERT OR IGNORE INTO terms (kind,gu) SELECT DISTINCT 'district', district FROM positions;
INSERT OR IGNORE INTO terms (kind,gu) SELECT DISTINCT 'office', office FROM positions;
INSERT OR IGNORE INTO terms (kind,gu) SELECT DISTINCT 'place', place FROM positions;
INSERT OR IGNORE INTO terms (kind,gu) SELECT 'cadre', cadre FROM (SELECT cadre FROM positions UNION SELECT cadre FROM officers) WHERE cadre <> '';
`, `
-- સાચી કેડર યાદી માટેનાં ખાનાં: સ્કેલ, લાયકાત, વતન, નિવૃત્તિ, કેડર / એક્સ-કેડર, ખાલી રહેવાનું કારણ અને વધારાનો હવાલો.
ALTER TABLE officers ADD COLUMN qualification TEXT NOT NULL DEFAULT '';
ALTER TABLE officers ADD COLUMN native TEXT NOT NULL DEFAULT '';
ALTER TABLE officers ADD COLUMN scale_date TEXT;
ALTER TABLE officers ADD COLUMN deemed_date TEXT;
ALTER TABLE officers ADD COLUMN retire_on TEXT;
ALTER TABLE officers ADD COLUMN away_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE officers ADD COLUMN away_since TEXT;
ALTER TABLE positions ADD COLUMN department TEXT NOT NULL DEFAULT '';
ALTER TABLE positions ADD COLUMN post_type TEXT NOT NULL DEFAULT '';
ALTER TABLE positions ADD COLUMN vacancy_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE terms ADD COLUMN sanctioned INTEGER NOT NULL DEFAULT 0;
-- ખાલી જગ્યાનો વધારાનો હવાલો. હવાલો સંભાળનાર યાદી બહારના પણ હોઈ શકે (IAS, જુનિયર સ્કેલ), ત્યારે માત્ર holder.
CREATE TABLE charges (
  id INTEGER PRIMARY KEY, position_id INTEGER NOT NULL REFERENCES positions(id), officer_id INTEGER REFERENCES officers(id),
  holder TEXT NOT NULL DEFAULT '', order_ref TEXT NOT NULL DEFAULT '', start_date TEXT, end_date TEXT, created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX one_open_charge ON charges(position_id) WHERE end_date IS NULL;
CREATE INDEX charges_officer ON charges(officer_id);
-- જગ્યા ભરાય અથવા હવાલો સંભાળનાર સેવામાં ન રહે ત્યારે હવાલો આપમેળે પૂરો
CREATE TRIGGER posting_ends_charge AFTER INSERT ON postings WHEN NEW.end_date IS NULL BEGIN
  UPDATE charges SET end_date = MAX(NEW.start_date, COALESCE(start_date, NEW.start_date)) WHERE position_id = NEW.position_id AND end_date IS NULL;
  UPDATE positions SET vacancy_reason = '' WHERE id = NEW.position_id AND vacancy_reason <> '';
  UPDATE officers SET away_reason = '', away_since = NULL WHERE id = NEW.officer_id AND (away_reason <> '' OR away_since IS NOT NULL);
END;
CREATE TRIGGER leaving_ends_charge AFTER UPDATE OF status ON officers WHEN NEW.status <> 'active' BEGIN
  UPDATE charges SET end_date = MAX(date('now','+330 minutes'), COALESCE(start_date, '')) WHERE officer_id = NEW.id AND end_date IS NULL;
END;
UPDATE terms SET single = 0 WHERE kind = 'type' AND gu = 'અધિક કલેક્ટર';
${[...SINGLE_TYPES.map((t) => ['type', ...t, 1]), ...TYPES.map((t) => ['type', ...t, 0]), ...CADRES.map((t) => ['cadre', ...t, 0])].map(([k, gu, en, one]) => `INSERT INTO terms (kind,gu,en,single) VALUES ('${k}','${gu}','${en}',${one}) ON CONFLICT (kind,gu) DO UPDATE SET en = excluded.en WHERE terms.en = '';`).join('\n')}
`, `
-- અધિકારીની વિગતનું ફોર્મ: સંબોધન, ડેપ્યુટેશન, ઓફિસનો મોબાઇલ અને ઇમેઇલ. phone અને email અંગત છે.
ALTER TABLE officers ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE officers ADD COLUMN deputation TEXT NOT NULL DEFAULT '';
ALTER TABLE officers ADD COLUMN office_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE officers ADD COLUMN office_email TEXT NOT NULL DEFAULT '';
UPDATE officers SET title = CASE WHEN name LIKE 'Shri %' OR name LIKE 'Shri.%' OR name LIKE 'Mr. %' OR name LIKE 'શ્રી %' THEN 'Mr.'
  WHEN name LIKE 'Smt %' OR name LIKE 'Smt.%' OR name LIKE 'Mrs. %' OR name LIKE 'શ્રીમતી %' THEN 'Mrs.'
  WHEN name LIKE 'Kum %' OR name LIKE 'Kum.%' OR name LIKE 'Miss %' OR name LIKE 'Miss.%' OR name LIKE 'Ms %' OR name LIKE 'Ms.%' OR name LIKE 'કુ. %' THEN 'Ms.' ELSE '' END;
UPDATE officers SET deputation = away_reason WHERE status = 'deputation';
`, `
-- કઈ નિવૃત્તિ તારીખ માટે આપમેળે નિવૃત્તિ થઈ ગઈ. મુદત વધારો મળે અને ફરી સક્રિય કરાય તો એ જ તારીખે ફરી નિવૃત્ત ન થાય.
ALTER TABLE officers ADD COLUMN retire_done TEXT;
`, `
-- ઓર્ડર ફોર્મેટની ભાષા. ચાલુ પોર્ટલમાં English કોષ્ટકવાળો ફોર્મેટ અને મૂળ ગુજરાતી ફોર્મેટમાં "ક્યારથી" કૉલમ ઉમેરો.
ALTER TABLE templates ADD COLUMN lang TEXT NOT NULL DEFAULT 'gu';
UPDATE templates SET version = version + 1, body = REPLACE(REPLACE(body, '| હાલની જગ્યા | બદલીથી', '| હાલની જગ્યા | ક્યારથી | બદલીથી'), '{{જૂની_પોસ્ટિંગ}} | {{નવી_પોસ્ટિંગ}}', '{{જૂની_પોસ્ટિંગ}} | {{હાલની_જગ્યાએ_ક્યારથી}} | {{નવી_પોસ્ટિંગ}}')
  WHERE kind = 'text' AND INSTR(body, '| હાલની જગ્યા | બદલીથી') AND INSTR(body, '{{જૂની_પોસ્ટિંગ}} | {{નવી_પોસ્ટિંગ}}');
INSERT INTO templates (name,kind,lang,body,created_at) SELECT '${ENGLISH_NAME}', 'text', 'en', '${ENGLISH_TEMPLATE.replaceAll("'", "''")}', strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE EXISTS (SELECT 1 FROM users);
`, `
-- હવાલો ક્યારે, કેમ અને કયા ઓર્ડરથી છૂટ્યો. અધિકારીની બદલી થાય કે જગ્યા ભરાય તો આપમેળે નોંધાય; તારીખ હાથે પણ સુધારી શકાય.
ALTER TABLE charges ADD COLUMN end_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE charges ADD COLUMN end_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE charges ADD COLUMN end_order_id INTEGER REFERENCES orders(id);
DROP TRIGGER posting_ends_charge;
CREATE TRIGGER posting_ends_charge AFTER INSERT ON postings WHEN NEW.end_date IS NULL BEGIN
  UPDATE charges SET end_date = MAX(NEW.start_date, COALESCE(start_date, NEW.start_date)), end_reason = 'જગ્યા ભરાઈ', end_order_id = NEW.start_order_id WHERE position_id = NEW.position_id AND end_date IS NULL;
  UPDATE positions SET vacancy_reason = '' WHERE id = NEW.position_id AND vacancy_reason <> '';
  UPDATE officers SET away_reason = '', away_since = NULL WHERE id = NEW.officer_id AND (away_reason <> '' OR away_since IS NOT NULL);
END;
CREATE TRIGGER moving_ends_charge AFTER UPDATE OF end_date ON postings WHEN NEW.end_date IS NOT NULL AND OLD.end_date IS NULL BEGIN
  UPDATE charges SET end_date = MAX(NEW.end_date, COALESCE(start_date, NEW.end_date)), end_reason = NEW.end_reason, end_order_id = NEW.end_order_id WHERE officer_id = NEW.officer_id AND end_date IS NULL;
END;
DROP TRIGGER leaving_ends_charge;
CREATE TRIGGER leaving_ends_charge AFTER UPDATE OF status ON officers WHEN NEW.status <> 'active' BEGIN
  UPDATE charges SET end_date = MAX(date('now','+330 minutes'), COALESCE(start_date, '')), end_reason = 'સેવામાં સક્રિય નથી' WHERE officer_id = NEW.id AND end_date IS NULL;
END;
`, `
-- સહીવાળા મૂળ ઓર્ડરની સ્કેન ફાઇલો. એક ઓર્ડરમાં ઘણા અધિકારી હોઈ શકે.
CREATE TABLE scans (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, number TEXT NOT NULL DEFAULT '', order_date TEXT, subject TEXT NOT NULL DEFAULT '', file_id INTEGER NOT NULL REFERENCES files(id), created_by INTEGER REFERENCES users(id), created_at TEXT NOT NULL);
CREATE TABLE scan_officers (id INTEGER PRIMARY KEY, scan_id INTEGER NOT NULL REFERENCES scans(id), officer_id INTEGER NOT NULL REFERENCES officers(id), UNIQUE (scan_id, officer_id));
CREATE INDEX scan_officers_officer ON scan_officers(officer_id);
CREATE INDEX scans_number ON scans(number);
`];

export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (n INTEGER PRIMARY KEY)');
  const done = db.get('SELECT COALESCE(MAX(n), 0) AS n FROM _migrations').n;
  for (let i = done; i < MIGRATIONS.length; i++) {
    db.tx(() => { db.exec(MIGRATIONS[i]); db.run('INSERT INTO _migrations (n) VALUES (?)', i + 1); });
  }
}
