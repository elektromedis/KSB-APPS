// Server aplikasi. Node 22 ke atas, tanpa paket luar.
import http from 'node:http';
import { readFileSync, existsSync, createReadStream, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { AKAR, lingkungan, kunci } from './basis.mjs';
import { DIR, buka, cadangkan, kosongkan } from './kelola.mjs';
import { folder, daftar, sahPublik, tantangan, kunciCadangan } from './cadangan.mjs';
import { meta } from '../core/inti.js';
import { layani, daftarRute } from '../core/rute.js';
import { tglDari } from '../core/util.js';

const env = lingkungan(DIR); let db = buka(); const PORT = +(process.env.PORT || 8080), PROKSI = process.env.KSB_PROKSI === '1', AMAN = process.env.KSB_HTTP !== '1';
env.cadangan = { daftar: () => daftar(DIR), sahPublik, tantangan };
// Cadangan biasa untuk pemulihan cepat di server, dan salinan terkunci untuk dibawa keluar bila kuncinya sudah dipasang.
async function cadangkanSemua() { const asal = cadangkan(db), k = JSON.parse(meta(db, 'kunci_cadangan', 'null')); if (k) await kunciCadangan({ dir: DIR, asal, publik: k.publik, kunciData: kunci(DIR).toString('hex'), dibuat: new Date().toISOString() }); }
const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const KEPALA = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", ...(AMAN ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) };
const NS = AMAN ? '__Host-ksb' : 'ksb', NP = AMAN ? '__Host-ksb-hp' : 'ksb-hp', kuki = (n, v, umur) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax${AMAN ? '; Secure' : ''}${umur == null ? '' : `; Max-Age=${umur}`}`;

// Berkas tampilan dibaca sekali saat mulai.
const statis = new Map(); const muat = (url, f) => { const d = readFileSync(join(AKAR, f)), x = extname(f); statis.set(url, { d, z: /\.(html|js|css|svg|webmanifest)$/.test(f) ? gzipSync(d) : null, tipe: TIPE[x], tag: '"' + createHash('sha256').update(d).digest('base64url').slice(0, 20) + '"' }); };
for (const f of ['index.html', 'app.css', 'app.js', 'alat.js', 'anggota.js', 'pengurus.js', 'usaha.js', 'keamanan.js', 'panduan.js', 'qr.js', 'logo.jpg', 'ikon.png', 'manifest.webmanifest']) if (existsSync(join(AKAR, 'web', f))) muat('/' + f, 'web/' + f); for (const f of ['util.js', 'xlsx.js']) muat('/inti/' + f, 'core/' + f);

const ember = new Map(); const lewat = (k, batas, ms) => { const t = Date.now(); let e = ember.get(k); if (!e || e.t < t) { e = { n: 0, t: t + ms }; ember.set(k, e); } return ++e.n > batas; };
setInterval(() => { const t = Date.now(); for (const [k, e] of ember) if (e.t < t) ember.delete(k); }, 60e3).unref();
const badan = (q) => new Promise((y, t) => { let n = 0; const b = []; q.on('data', (d) => { n += d.length; if (n > 7e6) { t(Object.assign(new Error('besar'), { status: 413 })); q.destroy(); } else b.push(d); }); q.on('end', () => { try { y(b.length ? JSON.parse(Buffer.concat(b).toString('utf8')) : {}); } catch { t(Object.assign(new Error('json'), { status: 400 })); } }); q.on('error', t); });
const jaw = (s, kode, data, h = {}) => { s.writeHead(kode, { ...KEPALA, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); s.end(JSON.stringify(data)); };

const server = http.createServer(async (q, s) => {
  try {
    const u = new URL(q.url, 'http://x'), ip = PROKSI ? String(q.headers['x-forwarded-for'] || '').split(',').pop().trim() || q.socket.remoteAddress : q.socket.remoteAddress;
    if (u.pathname === '/sehat') { db.get('SELECT 1 x'); return jaw(s, 200, { sehat: true }); }
    if (u.pathname.startsWith('/api/')) {
      if (lewat('u' + ip, 900, 60e3)) return jaw(s, 429, { pesan: 'Terlalu banyak permintaan. Tunggu sebentar.' });
      if (!['GET', 'POST'].includes(q.method)) return jaw(s, 405, { pesan: 'Cara ini tidak didukung.' }); const jalur = u.pathname.slice(4); let b = {};
      if (q.method === 'POST') {
        const asal = q.headers.origin; if (q.headers['x-ksb'] !== '1' || !String(q.headers['content-type']).startsWith('application/json') || (asal && new URL(asal).host !== q.headers.host)) return jaw(s, 403, { pesan: 'Permintaan ditolak.' });
        const r = daftarRute.find((x) => x.cara === 'POST' && x.re.test(jalur)); if (r?.laju && lewat(r.laju + ip, 80, 15 * 60e3)) return jaw(s, 429, { pesan: 'Terlalu banyak percobaan dari jaringan ini. Coba lagi 15 menit lagi.' }); b = await badan(q);
      }
      const ck = Object.fromEntries(String(q.headers.cookie || '').split(/; */).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
      const h = layani({ db, env, cara: q.method, jalur, q: Object.fromEntries(u.searchParams), b, token: ck[NS], tokenPerangkat: ck[NP], perangkat: q.headers['user-agent'] });
      if (h.berkas) { const f = h.berkas; s.writeHead(200, { ...KEPALA, ...(f.tipe === 'application/pdf' ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'; plugin-types application/pdf" } : { 'Content-Security-Policy': "default-src 'none'; sandbox" }), 'Content-Type': f.tipe, 'Content-Length': f.isi.length, 'Cache-Control': 'private, no-store', 'Content-Disposition': `${f.tipe.includes('sheet') || u.searchParams.has('unduh') ? 'attachment' : 'inline'}; filename="${f.nama.replace(/[^\w .()-]/g, '_')}"` }); return s.end(f.isi); }
      const kk = [], d = h.data; if (d.token) { kk.push(kuki(NS, d.token)); delete d.token; } if (d.tokenPerangkat) { kk.push(kuki(NP, d.tokenPerangkat, 180 * 86400)); delete d.tokenPerangkat; } if (d.hapusSesi) { kk.push(kuki(NS, '', 0)); delete d.hapusSesi; }
      if (d.kosongkan) { const x = kosongkan(db, env, d.kosongkan); db = x.db; kk.push(kuki(NS, '', 0)); return jaw(s, 200, { selesai: true }, { 'Set-Cookie': kk }); }
      if (d.unduhCadangan) { const f = join(folder(DIR), d.unduhCadangan); s.writeHead(200, { ...KEPALA, 'Content-Type': 'application/octet-stream', 'Content-Length': statSync(f).size, 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="${d.unduhCadangan}"` }); return createReadStream(f).on('error', () => s.destroy()).pipe(s); }
      if (d.cadangkan) { delete d.cadangkan; await cadangkanSemua(); d.daftar = daftar(DIR); }
      return jaw(s, h.status, d, kk.length ? { 'Set-Cookie': kk } : {});
    }
    if (!['GET', 'HEAD'].includes(q.method)) return jaw(s, 405, { pesan: 'Tidak didukung.' });
    if (u.pathname === '/robots.txt') { s.writeHead(200, { ...KEPALA, 'Content-Type': 'text/plain' }); return s.end('User-agent: *\nDisallow: /\n'); }
    const f = statis.get(u.pathname) || (extname(u.pathname) ? null : statis.get('/index.html')); if (!f) { s.writeHead(404, KEPALA); return s.end('Tidak ditemukan'); }
    if (q.headers['if-none-match'] === f.tag) { s.writeHead(304, { ...KEPALA, ETag: f.tag }); return s.end(); } const z = f.z && /gzip/.test(q.headers['accept-encoding'] || ''); s.writeHead(200, { ...KEPALA, 'Content-Type': f.tipe, 'Cache-Control': 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding', ...(z ? { 'Content-Encoding': 'gzip' } : {}) }); s.end(q.method === 'HEAD' ? undefined : z ? f.z : f.d);
  } catch (e) { if (!s.headersSent) jaw(s, e.status || 500, { pesan: e.status === 413 ? 'Berkas terlalu besar.' : e.status === 400 ? 'Isi permintaan tidak terbaca.' : 'Ada kesalahan di server.' }); if (!e.status) env.catat(e, q.url.split('?')[0]); }
});
let cadangTerakhir = ''; setInterval(() => { const t = tglDari(new Date()), j = new Date(Date.now() + 7 * 3600e3).getUTCHours(); if (j === 2 && cadangTerakhir !== t) { cadangTerakhir = t; try { cadangkanSemua().catch((e) => env.catat(e, 'cadangan')); db.run('DELETE FROM sesi WHERE dibuat<?', Date.now() - 864e5); db.run('DELETE FROM kode WHERE kedaluwarsa<?', Date.now() - 7 * 864e5); } catch (e) { env.catat(e, 'cadangan'); } } }, 60e3).unref();
server.requestTimeout = 60e3; server.listen(PORT, process.env.KSB_ALAMAT || '127.0.0.1', () => console.log('Koperasi KSB berjalan di port ' + PORT)); for (const x of ['SIGTERM', 'SIGINT']) process.on(x, () => server.close(() => { db.tutup(); process.exit(0); }) && setTimeout(() => process.exit(0), 3000).unref());
