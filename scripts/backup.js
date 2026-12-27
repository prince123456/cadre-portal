import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
mkdirSync('data/backups', { recursive: true });
const out = `data/backups/cadre-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
await backup(new DatabaseSync(process.env.DB_FILE ?? 'data/cadre.db', { readOnly: true }), out);
console.log('બેકઅપ:', out);
