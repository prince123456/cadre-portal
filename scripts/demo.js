// કલ્પિત માહિતીવાળો સ્થાનિક ડેમો તૈયાર કરે છે અને રેન્ડમ પાસવર્ડ એક વાર બતાવે છે.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { nodeDb } from '../src/db.js';
import { migrate } from '../src/schema.js';
import { createApi } from '../src/api.js';
import { randomPassword } from '../src/auth.js';
const file = process.env.DB_FILE ?? 'data/cadre.db';
if (existsSync(file)) { console.error(`${file} પહેલેથી છે. નવો ડેમો જોઈએ તો પહેલાં તે ફાઇલ જાતે ખસેડો, અથવા DB_FILE=data/demo2.db વાપરો.`); process.exit(1); }
mkdirSync(dirname(file), { recursive: true });
const db = nodeDb(new DatabaseSync(file)); migrate(db);
const api = createApi({ db, config: { setupToken: 'local', secureCookies: false }, getIp: () => 'local' }), password = randomPassword();
const r = await api.request('/api/setup', { method: 'POST', headers: { 'x-requested-with': 'cadre', 'content-type': 'application/json' }, body: JSON.stringify({ token: 'local', username: 'admin', name: 'ડેમો એડમિન', password, demo: true }) });
const j = await r.json(); if (!r.ok) throw new Error(j.error);
console.log('\nડેમો તૈયાર છે (100 કલ્પિત અધિકારી). આ પાસવર્ડ ફરી નહીં દેખાય:\n');
for (const u of [{ username: 'admin', role: 'admin', password }, ...j.demo_users]) console.log(`  ${u.role.padEnd(9)} ${u.username.padEnd(10)} ${u.password}`);
console.log('\nહવે ચલાવો: npm start\n');
