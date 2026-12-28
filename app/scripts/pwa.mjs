// 把 expo web export 的 dist/ 變成可安裝的 PWA：加入 manifest、iOS meta 與 service worker
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const BASE = '/skyline/';

// 圖示網址帶版本號，已安裝的 PWA 才會發現圖示換了
const APP_VERSION = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo.version;
const icon = (f) => `${BASE}${f}?v=${APP_VERSION}`;

const manifest = {
  name: '天際 Skyline',
  short_name: 'Skyline',
  description: '預測哪裡、什麼時候能看到好看的日出與夕陽',
  lang: 'zh-Hant-TW',
  start_url: BASE,
  scope: BASE,
  display: 'standalone',
    background_color: '#090D18',
  theme_color: '#090D18',
  icons: [
    { src: icon('icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: icon('icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: icon('icon-maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
writeFileSync(join(DIST, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// 預先快取 app 殼（JS、圖示），天氣資料走網路優先
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (!/\.(map|json)$/.test(f) || f === 'manifest.webmanifest') files.push(BASE + relative(DIST, p));
  }
})(DIST);
const version = Date.now().toString(36);
const sw = `const CACHE='skyline-${version}';
const SHELL=${JSON.stringify([BASE, ...files.filter((f) => !f.endsWith('sw.js'))])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  // 頁面導覽完全交給瀏覽器（永遠拿最新版）；只有離線時才用快取的主頁。
  // iframe 裡的 3D 示意圖（scene3d/）等其他頁面一律不攔截。
  if(e.request.mode==='navigate'){
    if(!self.navigator.onLine&&(u.pathname==='${BASE}'||u.pathname==='${BASE}index.html'))e.respondWith(caches.match('${BASE}').then(r=>r||fetch(e.request)));
    return;
  }
  if(u.origin===location.origin&&!u.pathname.endsWith('data.json')&&!u.pathname.endsWith('version.json')){
    e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('${BASE}'))));
    return;
  }
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request)));
});
`;
writeFileSync(join(DIST, 'sw.js'), sw);
writeFileSync(join(DIST, 'version.json'), JSON.stringify({ version: JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo.version }));

let html = readFileSync(join(DIST, 'index.html'), 'utf8');
html = html.replace('<html lang="en">', '<html lang="zh-Hant-TW">');
html = html.replace('content="width=device-width, initial-scale=1, shrink-to-fit=no"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
const head = `
<link rel="manifest" href="${BASE}manifest.webmanifest">
<link rel="apple-touch-icon" href="${icon('apple-touch-icon.png')}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Skyline">
<meta name="description" content="${manifest.description}">
<meta name="theme-color" content="#090D18">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+TC:wght@400;500;700;900&display=swap">
<style>
html,body{background:#090D18}
div[dir="auto"]:not([style*="font-family"]),input,textarea{font-family:Inter,"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif!important}
:focus-visible{outline:2px solid #F6BD77!important;outline-offset:2px}
input::placeholder{color:#6B7891}
input:focus-visible{outline:none!important}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
</style>
<script>if(location.search.includes('reset=1')&&'serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister()))).then(()=>caches.keys()).then(ks=>Promise.all(ks.map(k=>caches.delete(k)))).finally(()=>location.replace('${BASE}'))}else if('serviceWorker' in navigator){const had=!!navigator.serviceWorker.controller;let done=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!done){done=true;location.reload()}});addEventListener('load',()=>navigator.serviceWorker.register('${BASE}sw.js',{scope:'${BASE}',updateViaCache:'none'}).then(r=>r&&r.update()).catch(()=>{}))}</script>
`;
html = html.replace('</head>', head + '</head>');
writeFileSync(join(DIST, 'index.html'), html);
console.log(`PWA ready: ${files.length} files cached`);
