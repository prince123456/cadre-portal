import { build } from 'esbuild';
import { rmSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { SECURITY_HEADERS } from '../src/headers.js';
rmSync('public', { recursive: true, force: true }); mkdirSync('public');
const js = await build({ entryPoints: ['web/app.js'], outdir: 'public', bundle: true, format: 'esm', splitting: true, minify: true, target: 'es2022', metafile: true, entryNames: 'assets/[name]-[hash]', chunkNames: 'assets/[name]-[hash]', logLevel: 'warning', external: ['fs', 'path', 'url', 'module'] });
const css = await build({ entryPoints: ['web/style.css'], outdir: 'public', bundle: true, minify: true, loader: { '.woff2': 'file', '.woff': 'empty' }, metafile: true, entryNames: 'assets/[name]-[hash]', assetNames: 'fonts/[name]-[hash]', publicPath: '/', logLevel: 'warning' });
// ફાઇલના નામમાં hash છે: બ્રાઉઝર તેને કાયમ સાચવી શકે, અને નવું સંસ્કરણ તરત મળે
const entry = (r) => Object.entries(r.metafile.outputs).find(([, o]) => o.entryPoint), url = (f) => f.replace('public', '');
const [jsFile, jsOut] = entry(js), [cssFile] = entry(css), first = jsOut.imports.filter((i) => i.kind === 'import-statement').map((i) => i.path);
writeFileSync('public/index.html', readFileSync('web/index.html', 'utf8').replace('<!--head-->', () => [`<link rel="stylesheet" href="${url(cssFile)}">`, ...first.map((f) => `<link rel="modulepreload" href="${url(f)}">`), `<script type="module" src="${url(jsFile)}"></script>`].join('\n')));
copyFileSync('web/icon.svg', 'public/icon.svg');
copyFileSync('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'public/pdf.worker.min.mjs');
writeFileSync('public/robots.txt', 'User-agent: *\nDisallow: /\n');
writeFileSync('public/_headers', `/*\n${Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n${['fonts', 'assets'].map((d) => `/${d}/*\n  Cache-Control: public, max-age=31536000, immutable\n`).join('')}`);
console.log('public/ તૈયાર છે');
