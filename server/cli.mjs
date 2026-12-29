// Perintah pengelola: node server/cli.mjs <perintah>
import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { lingkungan, kunci, bukaBasis } from './basis.mjs';
import { kunciCadangan, pulihkan, bacaTeks, daftar, folder } from './cadangan.mjs';
import { lepasDua } from '../core/dua.js';
import { DIR, buka, cadangkan } from './kelola.mjs';
import { konteks, meta, aturMeta, audit } from '../core/inti.js';
import { buatPengguna, kodeKartu, cariPengguna } from '../core/akses.js';
import { isiContoh } from '../core/contoh.js';
import { periksa } from '../core/periksa.js';
const { positionals: [p], values: v } = parseArgs({ allowPositionals: true, options: { nama: { type: 'string' }, email: { type: 'string' }, peran: { type: 'string', default: 'sekretaris' }, penyiap: { type: 'boolean', default: false }, alasan: { type: 'string', default: 'Dari pengelola server' }, berkas: { type: 'string' }, kunci: { type: 'string' }, ke: { type: 'string' } } });
const tampil = (r) => { for (const x of r) console.log(x.cocok ? 'ok   ' : 'BEDA ', x.nama, x.cocok ? '' : `${x.buku} / ${x.kartu}`); return r.every((x) => x.cocok); };
// Pemulihan tidak menyentuh data yang sedang dipakai, jadi dikerjakan sebelum basis data dibuka.
if (p === 'pulihkan') {
  if (!v.berkas || !v.kunci || !v.ke) { console.error('Pakai: pulihkan --berkas <cadangan.ksbcad> --kunci <berkas kunci.txt> --ke <folder kosong>'); process.exit(1); }
  try { const h = await pulihkan({ berkas: v.berkas, kunciTeks: bacaTeks(v.kunci), ke: v.ke }), b = bukaBasis(join(v.ke, 'koperasi.db')); console.log(`Cadangan ${h.dibuat} terbuka di ${v.ke}`); const ok = tampil(periksa(b)); console.log(`Anggota: ${b.get('SELECT COUNT(*) n FROM anggota').n}, jurnal: ${b.get('SELECT COUNT(*) n FROM jurnal').n}`); const r = b.get('SELECT rek_rahasia x FROM anggota WHERE rek_rahasia IS NOT NULL LIMIT 1'); if (r) { delete process.env.KSB_KUNCI; lingkungan(v.ke).buka(r.x); console.log('ok    Nomor rekening bisa dibuka'); } b.tutup(); process.exit(ok ? 0 : 1); } catch (e) { console.error(e.message); process.exit(1); }
}
const env = lingkungan(DIR), db = buka(), c = konteks(db, env, null); env.suratAktif = false;
const kode = (u) => { const r = kodeKartu({ ...c, user: { id: 0, nama: 'Pengelola server', peran: 'ketua' } }, u); console.log(`Akun ${r.kenal}. Kode aktivasi: ${r.kode} (berlaku 7 hari, sekali pakai)`); };
if (p === 'isi-contoh') { if (db.get('SELECT 1 x FROM anggota LIMIT 1') || db.get('SELECT 1 x FROM pengguna LIMIT 1')) { console.error('Basis data tidak kosong. Tidak ada yang diubah.'); process.exit(1); } isiContoh(db, env); console.log('Data contoh terisi.'); }
else if (p === 'buat-pengguna') { db.tx(() => { const id = buatPengguna(c, { nama: v.nama, email: v.email, peran: v.peran }); if (v.penyiap) db.run('UPDATE pengguna SET penyiap=1 WHERE id=?', id); audit(c, 'Membuat pengguna dari server', v.nama); kode(id); }); }
else if (p === 'kode') { const u = cariPengguna(db, v.email); if (!u) { console.error('Akun tidak ditemukan.'); process.exit(1); } kode(u.id); }
else if (p === 'cadangkan') { const asal = cadangkan(db), k = JSON.parse(meta(db, 'kunci_cadangan', 'null')); console.log(asal); if (k) console.log(join(folder(DIR), await kunciCadangan({ dir: DIR, asal, publik: k.publik, kunciData: kunci(DIR).toString('hex'), dibuat: new Date().toISOString() }))); else console.log('Kunci cadangan belum dipasang, jadi salinan terkunci belum dibuat.'); }
else if (p === 'daftar-cadangan') for (const x of daftar(DIR)) console.log(x.nama, x.ukuran);
else if (p === 'catat-salinan') { aturMeta(db, 'cadangan_disalin', c.waktu); console.log('Tercatat', c.waktu); }
else if (p === 'lepas-dua') { const u = cariPengguna(db, v.email); if (!u) { console.error('Akun tidak ditemukan.'); process.exit(1); } db.tx(() => lepasDua(c, u.id, v.alasan)); console.log(`Verifikasi dua langkah ${u.nama} dilepas.`); }
else if (p === 'periksa') { const ok = tampil(periksa(db)); console.log('Data contoh:', meta(db, 'contoh') === '1' ? 'ya' : 'tidak'); process.exit(ok ? 0 : 1); }
else console.log('Perintah: isi-contoh | buat-pengguna --nama --email --peran [--penyiap] | kode --email | lepas-dua --email --alasan | cadangkan | daftar-cadangan | catat-salinan | pulihkan --berkas --kunci --ke | periksa');
db.tutup();
