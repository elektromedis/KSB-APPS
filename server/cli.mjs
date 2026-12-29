// Perintah pengelola: node server/cli.mjs <perintah>
import { parseArgs } from 'node:util';
import { lingkungan } from './basis.mjs';
import { DIR, buka, cadangkan } from './kelola.mjs';
import { konteks, meta, audit } from '../core/inti.js';
import { buatPengguna, kodeKartu, cariPengguna } from '../core/akses.js';
import { isiContoh } from '../core/contoh.js';
import { periksa } from '../core/periksa.js';
const { positionals: [p], values: v } = parseArgs({ allowPositionals: true, options: { nama: { type: 'string' }, email: { type: 'string' }, peran: { type: 'string', default: 'sekretaris' }, penyiap: { type: 'boolean', default: false } } });
const env = lingkungan(DIR), db = buka(), c = konteks(db, env, null); env.suratAktif = false;
const kode = (u) => { const r = kodeKartu({ ...c, user: { id: 0, nama: 'Pengelola server', peran: 'ketua' } }, u); console.log(`Akun ${r.kenal}. Kode aktivasi: ${r.kode} (berlaku 7 hari, sekali pakai)`); };
if (p === 'isi-contoh') { if (db.get('SELECT 1 x FROM anggota LIMIT 1') || db.get('SELECT 1 x FROM pengguna LIMIT 1')) { console.error('Basis data tidak kosong. Tidak ada yang diubah.'); process.exit(1); } isiContoh(db, env); console.log('Data contoh terisi.'); }
else if (p === 'buat-pengguna') { db.tx(() => { const id = buatPengguna(c, { nama: v.nama, email: v.email, peran: v.peran }); if (v.penyiap) db.run('UPDATE pengguna SET penyiap=1 WHERE id=?', id); audit(c, 'Membuat pengguna dari server', v.nama); kode(id); }); }
else if (p === 'kode') { const u = cariPengguna(db, v.email); if (!u) { console.error('Akun tidak ditemukan.'); process.exit(1); } kode(u.id); }
else if (p === 'cadangkan') console.log(cadangkan(db));
else if (p === 'periksa') { const r = periksa(db); for (const x of r) console.log(x.cocok ? 'ok   ' : 'BEDA ', x.nama, x.cocok ? '' : `${x.buku} / ${x.kartu}`); console.log('Data contoh:', meta(db, 'contoh') === '1' ? 'ya' : 'tidak'); process.exit(r.every((x) => x.cocok) ? 0 : 1); }
else console.log('Perintah: isi-contoh | buat-pengguna --nama --email --peran [--penyiap] | kode --email | cadangkan | periksa');
db.tutup();
