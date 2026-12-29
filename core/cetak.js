// Mengubah laporan menjadi PDF atau Excel, dan membuat surat: akad, bukti pencairan, surat keanggotaan.
import { Pdf } from './pdf.js';
import { buatXlsx } from './xlsx.js';
import { KOP, JENIS_CAIR } from './laporan.js';
import { rp, terbilang, tglPanjang } from './util.js';

function kop(p, logo) {
  if (logo) p.pasang(logo, p.m, p.y - 4, 50, 50 * logo.h / logo.w); const x = p.m + 60, w = p.L - p.m * 2 - 60;
  p.teks(KOP[0], x, p.y, { u: 13, b: true, w }); p.teks(KOP[1], x, p.y + 17, { u: 10.5, b: true }); p.teks(KOP[2], x, p.y + 31, { u: 7.5 }); p.teks(KOP[3], x, p.y + 41, { u: 7.5 });
  p.y += 58; p.garis(p.m, p.y, p.L - p.m, p.y, 1.4, 0.15); p.garis(p.m, p.y + 2.5, p.L - p.m, p.y + 2.5, 0.4, 0.15); p.y += 16;
}
function tandaTangan(p, daftar, tgl) {
  p.perlu(120); p.y += 16; const w = (p.L - p.m * 2) / daftar.length; if (tgl) { p.teks(`Jakarta, ${tgl}`, p.L - p.m - 200, p.y, { u: 9, a: 'kanan', w: 200 }); p.y += 18; }
  daftar.forEach(([j, n], i) => { p.teks(j, p.m + w * i, p.y, { u: 9, a: 'tengah', w }); p.teks(n || '........................', p.m + w * i, p.y + 66, { u: 9, b: true, a: 'tengah', w }); }); p.y += 82;
}
const contoh = (p, ya) => { if (ya) { p.kotak(p.m, p.y, p.L - p.m * 2, 16, 0.92); p.teks('DATA CONTOH FIKTIF, bukan data anggota atau keuangan yang sebenarnya', p.m, p.y + 4, { u: 8, b: true, a: 'tengah', w: p.L - p.m * 2, c: [0.6, 0.1, 0.1] }); p.y += 24; } };
export function laporanPdf(l, logo) {
  const p = new Pdf({ mendatar: !!l.mendatar, logo, judul: `${l.kode} ${l.judul}. Dicetak ${l.dicetak}` }); kop(p, logo); contoh(p, l.contoh);
  p.paragraf(l.judul, { u: 14, b: true }); p.paragraf(l.sub || '', { u: 9, c: 0.35 }); p.y += 6;
  for (const b of l.bagian) { if (b.judul) { p.perlu(60); p.y += 6; p.paragraf(b.judul, { u: 10.5, b: true }); p.y += 3; } if (b.teks) for (const t of b.teks) { p.paragraf(t); p.y += 5; } if (b.kolom) p.tabel(b.kolom, b.baris); p.y += 8; }
  if (l.catatan) p.paragraf(l.catatan, { u: 8.5, c: 0.3 }); tandaTangan(p, l.ttd, '........................'); return p.selesai();
}
export function laporanXlsx(ls) {
  return buatXlsx([].concat(ls).map((l) => { const br = [{ g: 1, s: [KOP[0] + ' ' + KOP[1]] }, { g: 1, s: [`${l.kode} ${l.judul}`] }, { s: [l.sub] }]; if (l.contoh) br.push({ g: 1, s: ['DATA CONTOH FIKTIF'] }); br.push({ s: [] }); let lebar = [];
    for (const b of l.bagian) { if (b.judul) br.push({ g: 1, s: [b.judul] }); if (b.teks) for (const t of b.teks) br.push({ s: [t] }); if (b.kolom) { br.push({ g: 1, s: b.kolom.map((k) => k.t) }); for (const r of b.baris) br.push(r.s ? r : { s: r }); lebar = b.kolom.map((k, i) => Math.max(lebar[i] || 0, Math.round(k.w * 9 + 4))); } br.push({ s: [] }); }
    if (l.catatan) br.push({ s: [l.catatan] }); br.push({ s: ['Dicetak ' + l.dicetak] }); return { nama: `${l.kode} ${l.judul}`, baris: br, lebar }; }));
}
export function akadPdf(k, logo, cth, gambarTtd) {
  const d = JSON.parse(k.isi), p = new Pdf({ logo, judul: `${k.nomor}. Sidik dokumen ${k.sidik.slice(0, 32)}` }); kop(p, logo); contoh(p, cth); const W = p.L - p.m * 2;
  p.teks('PERJANJIAN PINJAMAN ANGGOTA', p.m, p.y, { u: 13, b: true, a: 'tengah', w: W }); p.y += 17; p.teks('Nomor ' + d.nomor, p.m, p.y, { u: 9.5, a: 'tengah', w: W }); p.y += 22;
  p.paragraf(`Pada ${tglPanjang(d.tgl)}, ${d.pihak1}, Ketua Pengurus, bertindak untuk Koperasi Konsumen Sejahtera Bersama RSUD Cipayung (Koperasi), dan ${d.pihak2}, anggota nomor ${d.nomor_anggota}, unit ${d.unit || '-'} (Anggota), menyepakati ${d.paket} dengan ketentuan berikut.`); p.y += 6;
  d.pasal.forEach(([j, t], i) => { p.perlu(40); p.paragraf(`Pasal ${i + 1}. ${j}`, { b: true }); p.paragraf(t); p.y += 5; }); p.perlu(130); p.y += 14; const y = p.y, w = W / 2;
  p.teks('Koperasi', p.m, y, { u: 9.5, a: 'tengah', w }); p.teks('Anggota', p.m + w, y, { u: 9.5, a: 'tengah', w }); if (gambarTtd) p.pasang(gambarTtd, p.m + w + w / 2 - 60, y + 14, 120, 120 * gambarTtd.h / gambarTtd.w); else if (k.status === 'sah') p.teks('Ditandatangani di aplikasi', p.m + w, y + 34, { u: 8, a: 'tengah', w, c: 0.4 });
  p.teks(d.pihak1, p.m, y + 76, { u: 9.5, b: true, a: 'tengah', w }); p.teks(d.pihak2, p.m + w, y + 76, { u: 9.5, b: true, a: 'tengah', w }); p.y = y + 96;
  p.paragraf(k.status === 'sah' ? `Ditandatangani ${k.waktu} WIB ${k.tipe === 'A' ? 'dengan tanda tangan digambar di layar dan konfirmasi akun' : 'dengan tanda tangan basah, diperiksa ' + (k.verifikasi || '')}. Sidik dokumen ${k.sidik}` : 'Belum ditandatangani.', { u: 7.5, c: 0.4 }); return p.selesai();
}
export function buktiPdf(x, logo, cth, oleh) {
  const p = new Pdf({ logo, judul: `Bukti pencairan ${x.ref_transfer}` }); kop(p, logo); contoh(p, cth); p.paragraf('Bukti pencairan', { u: 15, b: true }); p.y += 8;
  p.tabel([{ t: 'Keterangan', w: 2 }, { t: 'Isi', w: 4 }], [['Untuk', JENIS_CAIR[x.jenis]], ['Penerima', x.penerima], ['Rekening', x.rekening || '-'], ['Nominal', rp(x.nominal)], ['Terbilang', terbilang(x.nominal)], ['Nomor referensi bank', x.ref_transfer], ['Waktu', x.waktu + ' WIB'], ['Dicairkan oleh', x.oleh]], { u: 10 }); tandaTangan(p, [['Bendahara', oleh], ['Penerima', x.penerima]], tglPanjang(x.waktu.slice(0, 10))); return p.selesai();
}
export function suratAnggotaPdf(a, ketua, logo, cth, tgl) {
  const p = new Pdf({ logo, judul: `Surat keterangan anggota ${a.nomor}` }), W = p.L - p.m * 2; kop(p, logo); contoh(p, cth); p.teks('SURAT KETERANGAN ANGGOTA', p.m, p.y, { u: 13, b: true, a: 'tengah', w: W }); p.y += 32;
  p.paragraf('Pengurus Koperasi Konsumen Sejahtera Bersama RSUD Cipayung menerangkan bahwa:', { u: 10.5 }); p.y += 8; p.tabel([{ t: 'Data', w: 1.4 }, { t: 'Isi', w: 4 }], [['Nama', a.nama], ['Nomor anggota', a.nomor], ['Jenis anggota', a.jenis === 'biasa' ? 'Anggota biasa' : 'Anggota luar biasa'], ['Unit kerja', a.unit || '-'], ['Tanggal bergabung', tglPanjang(a.gabung)]], { u: 10.5 }); p.y += 14;
  p.paragraf(a.status === 'keluar' ? `telah berhenti sebagai anggota pada ${tglPanjang(a.keluar)} dan hak serta kewajibannya sudah diperhitungkan sesuai ART Pasal 5.` : 'terdaftar sebagai anggota aktif dan memiliki hak serta kewajiban sesuai Anggaran Dasar dan Anggaran Rumah Tangga.', { u: 10.5 }); tandaTangan(p, [['', ' '], ['Ketua Pengurus', ketua]], tglPanjang(tgl)); return p.selesai();
}
