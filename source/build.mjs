// Builds dist/app.json + dist/build.txt for the SagaPulse updater.  Run: node source/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { whatsNew } from './whatsnew.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '..', 'dist'), read = f => fs.readFileSync(path.join(here, f), 'utf8'); fs.mkdirSync(out, { recursive: true });
const { build, label } = JSON.parse(read('version.json')); if (!/^[A-Za-z0-9._-]{3,40}$/.test(build) || /['"]/.test(label)) throw new Error('bad version.json');
const news = whatsNew(here, build, 'sagapulse_lastbuild');   // the lines at Update now (news.json)
const sub = t => t.replaceAll('__BUILD__', build).replaceAll('__LABEL__', label);
const plain = f => read(f).replace(/^import .*$/gm, '').replace(/^export /gm, ''), safe = t => { if (/<\/script/i.test(t)) throw new Error('script end tag inside js'); return t; };
const js = safe(['workers/rules.js', 'lib.js', 'csv.js', 'sync.js', 'store.js', 'scan.js', 'face.js', 'account.js', 'extras.js', 'badges.js', 'family.js', 'help.js', 'app.js'].map(plain).join('\n')), proofJs = safe(['workers/rules.js', 'proof/app.js'].map(plain).join('\n'));   // the Stage 1 proof page stays, at /proof
const html = sub(read('index.html').replace('/*__JS__*/', () => js)).replace('</head>', () => news.head + '</head>'), proof = sub(read('proof/index.html').replace('/*__JS__*/', () => proofJs)), sw = sub(read('sw.js')) + news.sw, svg = read('icon.svg'); if (/__(BUILD|LABEL|JS)__/.test(html + proof + sw)) throw new Error('placeholder left');
const browser = await chromium.launch();
async function png(size, square) { const pg = await browser.newPage({ viewport: { width: size, height: size } }); await pg.setContent(`<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${(square ? svg.replace(' rx="112"', '') : svg).replace('<svg ', `<svg width="${size}" height="${size}" `)}</div>`); const b = await pg.screenshot({ omitBackground: !square }); await pg.close(); return b.toString('base64'); }
const manifest = JSON.stringify({ name: 'SagaPulse', short_name: 'SagaPulse', description: 'Books and movies, series by series', start_url: '/', scope: '/', display: 'standalone', background_color: '#f7f0df', theme_color: '#f7f0df', icons: [{ src: `/icon-192.png?v=${build}`, sizes: '192x192', type: 'image/png' }, { src: `/icon-512.png?v=${build}`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] });
const app = { app: 'sagapulse', build, label, html, sw, manifest, icon_svg: svg, i192: await png(192), i512: await png(512, true), apple: await png(180, true), files: {
  '/proof': { type: 'text/html; charset=utf-8', text: proof },
  '/zxing-reader.js': { type: 'application/javascript; charset=utf-8', text: read('vendor/zxing-reader.js') }, '/zxing_reader.wasm': { type: 'application/wasm', b64: fs.readFileSync(path.join(here, 'vendor/zxing_reader.wasm')).toString('base64') }, '/zxing-license.txt': { type: 'text/plain; charset=utf-8', text: read('vendor/ZXING-WASM-LICENSE') } } };
await browser.close();
const ascii = JSON.stringify(app).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); if (JSON.stringify(JSON.parse(ascii)) !== JSON.stringify(app)) throw new Error('escape check failed');   // plain ASCII, so the updater can never cut a character in half
fs.writeFileSync(path.join(out, 'app.json'), ascii); fs.writeFileSync(path.join(out, 'build.txt'), build + '\n'); console.log('built', build, ascii.length, 'bytes');
