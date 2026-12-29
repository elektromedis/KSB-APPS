import { bukaBasis, lingkungan } from '../server/basis.mjs';
import { isiContoh } from '../core/contoh.js';
import { rmSync } from 'node:fs';
rmSync('/tmp/uji', { recursive: true, force: true }); const env = lingkungan('/tmp/uji'); const db = bukaBasis('/tmp/uji/a.db');
console.time('isi'); isiContoh(db, env); console.timeEnd('isi');
for (const t of ['anggota','jurnal','penjualan','pinjaman','persetujuan','audit','notifikasi','pencairan']) console.log(t, db.get(`SELECT COUNT(*) n FROM ${t}`).n);
console.log(db.all("SELECT jenis,peran_kini,COUNT(*) n,GROUP_CONCAT(judul,' | ') j FROM persetujuan WHERE status='menunggu' GROUP BY 1,2"));
import { periksa } from '../core/periksa.js';
import { LAPORAN, buatLaporan } from '../core/laporan.js';
import { laporanPdf, laporanXlsx, akadPdf } from '../core/cetak.js';
import { konteks, saldoAkun } from '../core/inti.js';
import { writeFileSync, mkdirSync } from 'node:fs';
console.table(periksa(db)); mkdirSync('/tmp/uji/l');
const c = konteks(db, env, { id: 1, nama: 'Uji', peran: 'ketua' });
for (const k of Object.keys(LAPORAN)) { try { const l = buatLaporan(c, k, { anggota: 'KSB-0012', pinjaman: 10 }); writeFileSync(`/tmp/uji/l/${k}.pdf`, laporanPdf(l, env.logo)); writeFileSync(`/tmp/uji/l/${k}.xlsx`, laporanXlsx(l)); console.log(k, l.judul, l.bagian.map((b) => b.baris?.length).join('+'), l.catatan || ''); } catch (e) { console.log('GAGAL', k, e.message, e.stack.split('\n')[1]); } }
writeFileSync('/tmp/uji/l/akad.pdf', akadPdf(db.get('SELECT * FROM akad WHERE status=\'sah\' LIMIT 1'), env.logo, true));
for (const a of ['1-1100','1-1200','1-1510','2-1200','3-1900','4-1100','4-2100','4-3100']) console.log(a, saldoAkun(db, a).toLocaleString('id-ID'));
