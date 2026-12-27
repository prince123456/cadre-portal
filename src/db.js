// બંને ડેટાબેઝ (Node ની SQLite ફાઇલ અને Cloudflare Durable Object SQLite) માટે એક સરખું નાનું ઇન્ટરફેસ.
// બંને synchronous છે, તેથી tx() ની અંદર વચ્ચે બીજી વિનંતી ઘૂસી શકતી નથી.
const clean = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));

export function nodeDb(sqlite) {
  sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const cache = new Map();
  const st = (sql) => { let s = cache.get(sql); if (!s) cache.set(sql, (s = sqlite.prepare(sql))); return s; };
  let depth = 0;
  return {
    exec: (sql) => sqlite.exec(sql),
    all: (sql, ...p) => st(sql).all(...clean(p)),
    get: (sql, ...p) => st(sql).get(...clean(p)) ?? null,
    run: (sql, ...p) => { st(sql).run(...clean(p)); },
    insert: (sql, ...p) => Number(st(sql).run(...clean(p)).lastInsertRowid),
    tx(fn) {
      if (depth) return fn();
      sqlite.exec('BEGIN IMMEDIATE'); depth++;
      try { const r = fn(); sqlite.exec('COMMIT'); return r; }
      catch (e) { sqlite.exec('ROLLBACK'); throw e; }
      finally { depth--; }
    },
  };
}

export function durableDb(storage) {
  const q = (sql, p) => storage.sql.exec(sql, ...clean(p));
  let depth = 0;
  return {
    exec: (sql) => { storage.sql.exec(sql); },
    all: (sql, ...p) => q(sql, p).toArray(),
    get: (sql, ...p) => q(sql, p).toArray()[0] ?? null,
    run: (sql, ...p) => { q(sql, p).toArray(); },
    insert: (sql, ...p) => { q(sql, p).toArray(); return storage.sql.exec('SELECT last_insert_rowid() AS id').one().id; },
    tx(fn) {
      if (depth) return fn();
      depth++;
      try { return storage.transactionSync(fn); } finally { depth--; }
    },
  };
}
