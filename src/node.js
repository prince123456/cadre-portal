import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { Hono } from 'hono';
import { nodeDb } from './db.js';
import { migrate } from './schema.js';
import { createApi } from './api.js';
import { SECURITY_HEADERS } from './headers.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.env.DB_FILE ?? join(root, 'data', 'cadre.db'), port = Number(process.env.PORT ?? 3000), host = process.env.HOST ?? '127.0.0.1';
if (!existsSync(join(root, 'public', 'index.html'))) { console.error('પહેલાં ચલાવો: npm run build'); process.exit(1); }
mkdirSync(dirname(file), { recursive: true });
const db = nodeDb(new DatabaseSync(file)); migrate(db);
const setupToken = process.env.SETUP_TOKEN ?? randomBytes(9).toString('base64url');
// HTTPS reverse proxy પાછળ: SECURE_COOKIES=1 TRUST_PROXY=1
const api = createApi({
  db, config: { setupToken, secureCookies: process.env.SECURE_COOKIES === '1' },
  getIp: (c) => (process.env.TRUST_PROXY === '1' && c.req.header('x-forwarded-for')?.split(',').at(-1).trim()) || getConnInfo(c).remote.address || '',
});
const app = new Hono();
app.use('*', async (c, next) => { await next(); for (const [k, v] of Object.entries(SECURITY_HEADERS)) c.header(k, v); });
app.route('/', api);
app.use('*', serveStatic({ root: join(root, 'public') }));
serve({ fetch: app.fetch, port, hostname: host }, () => {
  console.log(`કેડર પોર્ટલ: http://localhost:${port}`);
  if (!db.get('SELECT 1 FROM users LIMIT 1')) console.log(`પ્રથમ સેટઅપ ટોકન: ${setupToken}`);
});
setInterval(() => { try { api.applyDue(); } catch (e) { console.error(e); } }, 15 * 60e3).unref();
