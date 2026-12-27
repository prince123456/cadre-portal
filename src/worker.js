import { DurableObject } from 'cloudflare:workers';
import { durableDb } from './db.js';
import { migrate } from './schema.js';
import { createApi } from './api.js';
import { SECURITY_HEADERS } from './headers.js';

// આખો API એક જ Durable Object માં ચાલે છે: ડેટાબેઝ એ જ ઑબ્જેક્ટની અંદરની SQLite છે.
export class CadreStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const db = durableDb(ctx.storage);
    ctx.blockConcurrencyWhile(async () => { migrate(db); if (!(await ctx.storage.getAlarm())) await this.schedule(); });
    this.api = createApi({ db, config: { setupToken: env.SETUP_TOKEN, secureCookies: env.SECURE_COOKIES !== '0' }, getIp: (c) => c.req.header('cf-connecting-ip') ?? '' });
  }
  // દરરોજ રાત્રે 00:01 (IST) અમલની તારીખવાળા ઓર્ડર લાગુ કરો
  schedule() { const d = 864e5, off = 5.5 * 3600e3, now = Date.now() + off; return this.ctx.storage.setAlarm(Math.floor(now / d) * d + d + 60e3 - off); }
  async alarm() { this.api.applyDue(); await this.schedule(); }
  fetch(req) { return this.api.fetch(req); }
}
export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const store = env.STORE.get(env.STORE.idFromName('main'), { locationHint: 'apac' });
    const r = await store.fetch(req), res = new Response(r.body, r);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
    return res;
  },
};
