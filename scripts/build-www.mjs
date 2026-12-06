// Menyalin web/ ke www/ (folder yang dibungkus Capacitor) lalu menyesuaikan untuk aplikasi:
// 1. Membuang Cloudflare Web Analytics (tidak dipakai di aplikasi).
// 2. Mengganti Google Fonts dengan font lokal dari paket @fontsource, agar tampilan sama saat offline.
//    Bila paket font tidak ada, link Google Fonts dibiarkan (font cadangan dipakai saat offline).
// 3. Menambahkan penanganan tombol Kembali Android (plugin @capacitor/app).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'web');
const OUT = path.join(ROOT, 'www');

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });

// --- font lokal ---
const FONTS = [
  { pkg: '@fontsource/ibm-plex-sans', weights: [400, 500, 600, 700] },
  { pkg: '@fontsource/vt323', weights: [400] },
];
let fontsOk = true;
const imports = [];
for (const f of FONTS) {
  const dir = path.join(ROOT, 'node_modules', f.pkg);
  if (!fs.existsSync(dir)) { fontsOk = false; break; }
  const name = path.basename(f.pkg);
  const outDir = path.join(OUT, 'fonts', name);
  fs.mkdirSync(path.join(outDir, 'files'), { recursive: true });
  for (const w of f.weights) {
    const css = ['latin-' + w + '.css', w + '.css'].map((n) => path.join(dir, n)).find((p) => fs.existsSync(p));
    if (!css) { fontsOk = false; break; }
    const text = fs.readFileSync(css, 'utf8');
    for (const m of text.matchAll(/url\(\.\/files\/([^)]+)\)/g)) {
      fs.copyFileSync(path.join(dir, 'files', m[1]), path.join(outDir, 'files', m[1]));
    }
    fs.writeFileSync(path.join(outDir, path.basename(css)), text);
    imports.push(`@import "${name}/${path.basename(css)}";`);
  }
}
if (fontsOk) fs.writeFileSync(path.join(OUT, 'fonts', 'fonts.css'), imports.join('\n') + '\n');
else fs.rmSync(path.join(OUT, 'fonts'), { recursive: true, force: true });

// --- skrip tombol Kembali Android ---
const BACK = '<script>(function(){var C=window.Capacitor,A=C&&C.Plugins&&C.Plugins.App;if(!A)return;' +
  'A.addListener("backButton",function(e){if(e.canGoBack)history.back();else A.exitApp();});})();</script>';

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) fixHtml(p);
  }
}
function fixHtml(file) {
  let s = fs.readFileSync(file, 'utf8');
  const before = s.length;
  s = s.replace(/<!-- Cloudflare Web Analytics -->[\s\S]*?<\/script>\s*(<!-- End Cloudflare Web Analytics -->)?/g, '');
  if (fontsOk) {
    const rel = path.relative(path.dirname(file), path.join(OUT, 'fonts', 'fonts.css')).split(path.sep).join('/');
    s = s.replace(/<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"( crossorigin)?>\s*/g, '');
    s = s.replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2[^"]*" rel="stylesheet">/g, `<link href="${rel}" rel="stylesheet">`);
  }
  s = s.replace('</body>', BACK + '\n</body>');
  fs.writeFileSync(file, s);
  console.log(path.relative(OUT, file), before, '->', s.length);
}
walk(OUT);
console.log('font lokal:', fontsOk ? 'ya' : 'tidak (tetap Google Fonts)');

// --- backend Firebase ---
// www/app/backend.js dari web/ adalah backend UJI (data lokal). Di sini diganti bundel Firebase.
// Leaflet (peta Request kunjungan) disalin lokal agar tidak bergantung CDN; aplikasi memakai CDN bila tidak ada
const leaflet = path.join(ROOT, 'node_modules', 'leaflet', 'dist');
if (fs.existsSync(leaflet)) {
  fs.cpSync(leaflet, path.join(OUT, 'vendor', 'leaflet'), { recursive: true });
  console.log('leaflet: lokal');
} else console.log('leaflet: CDN');

const hasFb = fs.existsSync(path.join(ROOT, 'node_modules', 'firebase')) && fs.existsSync(path.join(ROOT, 'node_modules', 'esbuild'));
if (hasFb) {
  const esbuild = await import('esbuild');
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'backend-firebase.js')],
    bundle: true, format: 'iife', minify: true, target: 'es2020', legalComments: 'none',
    outfile: path.join(OUT, 'app', 'backend.js'),
  });
  console.log('backend: firebase', fs.statSync(path.join(OUT, 'app', 'backend.js')).size, 'byte');
} else if (process.env.CI || process.env.STS_FIREBASE) {
  console.error('GAGAL: paket firebase/esbuild tidak ada, aplikasi tidak boleh dibuild dengan backend uji.');
  process.exit(1);
} else {
  console.log('backend: UJI LOKAL (firebase/esbuild belum terpasang)');
}
