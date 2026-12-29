// Pengeluaran, jurnal manual, kas opname, rekonsiliasi bank, pengaturan.
import { pastikan, teks, uang, bulat, pilih, rp, tglSah, tambahBulan, jasaTeks } from './util.js';
import { audit, jurnal, ajukan, PENANGAN, simpanBerkas, saldoAkun, siapa, PERAN } from './inti.js';
import { PARAMETER } from './skema.js';
import { terapkanPengguna } from './akses.js';
import { hitungPecahan } from './usaha.js';

export const AKUN_KELUAR = ['6-1100', '6-1200', '6-1300', '6-1400', '6-1500', '6-1900', '1-1510', '1-1700', '1-2300', '2-1200', '2-1410', '2-1420', '2-1430', '2-1440', '2-1500'];
export function ajukanPengeluaran(c, d) {
  const akun = pilih(d.akun, AKUN_KELUAR, 'Jenis pengeluaran'), nominal = uang(d.nominal, 'Nominal'), dari = pilih(d.dari, ['kas', 'bank'], 'Sumber dana'), konflik = teks(d.konflik, 'Hubungan penerima', { wajib: false, maks: 160 });
  if (akun.startsWith('2-')) pastikan(nominal <= saldoAkun(c.db, akun), `Saldo ${c.db.get('SELECT nama FROM akun WHERE kode=?', akun).nama} hanya ${rp(saldoAkun(c.db, akun))}.`);
  const b = simpanBerkas(c, d.berkas, { wajib: false }), penerima = teks(d.penerima, 'Penerima', { maks: 80 }), ket = teks(d.keterangan, 'Keterangan', { min: 5, maks: 200 });
  const { id } = c.db.run('INSERT INTO pengeluaran(tgl,akun,penerima,keterangan,nominal,dari,berkas_id,konflik,oleh) VALUES(?,?,?,?,?,?,?,?,?)', c.tgl, akun, penerima, ket, nominal, dari, b, konflik, siapa(c));
  ajukan(c, 'pengeluaran', { ref: id, judul: `${ket}, ${penerima}`, nominal, konflik, rincian: { akun: c.db.get('SELECT nama FROM akun WHERE kode=?', akun).nama, dari, konflik, berkas_id: b } }); return { id };
}
PENANGAN.pengeluaran = {
  setuju(c, p) { const x = c.db.get('SELECT * FROM pengeluaran WHERE id=?', p.ref_id), kas = x.dari === 'kas' ? '1-1100' : '1-1200'; pastikan(saldoAkun(c.db, kas) >= x.nominal, `Saldo ${x.dari} di buku ${rp(saldoAkun(c.db, kas))}, tidak cukup.`); const j = jurnal(c, { uraian: `${x.keterangan} (${x.penerima})`, sumber: 'pengeluaran', ref: x.id, baris: [[x.akun, x.nominal, 0], [kas, 0, x.nominal]] }); c.db.run("UPDATE pengeluaran SET status='dibayar',jurnal_id=? WHERE id=?", j, x.id); },
  tolak(c, p) { c.db.run("UPDATE pengeluaran SET status='ditolak' WHERE id=?", p.ref_id); },
};
export function usulJurnal(c, d) {
  pastikan(tglSah(d.tgl) && d.tgl <= c.tgl, 'Tanggal jurnal belum benar.'); const uraian = teks(d.uraian, 'Uraian', { min: 5 });
  const baris = (d.baris || []).filter((b) => b.akun && (b.debit || b.kredit)).map((b) => { pastikan(c.db.get('SELECT 1 x FROM akun WHERE kode=?', b.akun), 'Akun tidak ditemukan.'); pastikan(!['1-1300', '3-1100', '3-1200', '2-1100'].includes(b.akun), 'Akun simpanan dan piutang pinjaman hanya berubah lewat menunya, supaya cocok dengan kartu anggota.'); return [b.akun, uang(b.debit || 0, 'Debit', { min: 0 }), uang(b.kredit || 0, 'Kredit', { min: 0 })]; });
  const D = baris.reduce((s, b) => s + b[1], 0), K = baris.reduce((s, b) => s + b[2], 0); pastikan(baris.length >= 2 && D === K && D > 0, `Debit ${rp(D)} dan kredit ${rp(K)} harus sama.`);
  const { id } = c.db.run("INSERT INTO usulan(jenis,isi,dasar) VALUES('jurnal',?,?)", JSON.stringify({ tgl: d.tgl, uraian, baris }), teks(d.dasar, 'Bukti atau berita acara', { min: 3 }));
  ajukan(c, 'jurnal', { ref: id, judul: `Jurnal manual: ${uraian}`, nominal: D, rincian: { tgl: d.tgl, dasar: d.dasar, baris: baris.map((b) => `${b[0]} ${b[1] ? 'D ' + rp(b[1]) : 'K ' + rp(b[2])}`).join('; ') } });
}
PENANGAN.jurnal = { setuju(c, p) { const u = JSON.parse(c.db.get('SELECT isi FROM usulan WHERE id=?', p.ref_id).isi); jurnal(c, { ...u, sumber: 'manual', ref: p.ref_id, manual: 1 }); c.db.run("UPDATE usulan SET status='diterapkan' WHERE id=?", p.ref_id); }, tolak(c, p) { c.db.run("UPDATE usulan SET status='ditolak' WHERE id=?", p.ref_id); } };
export function catatKasOpname(c, { akun = '1-1100', pecahan, alasan, saksi }) {
  pilih(akun, ['1-1100'], 'Kas'); const f = hitungPecahan(pecahan), b = saldoAkun(c.db, akun), al = f !== b ? teks(alasan, 'Penjelasan selisih', { min: 5 }) : null;
  c.db.run('INSERT INTO kas_opname(tgl,akun,buku,fisik,pecahan,alasan,saksi,oleh) VALUES(?,?,?,?,?,?,?,?)', c.tgl, akun, b, f, JSON.stringify(pecahan), al, teks(saksi, 'Saksi', { maks: 80 }), siapa(c)); audit(c, 'Kas opname', rp(f), f === b ? 'Cocok' : `Selisih ${rp(f - b)}. ${al}`); return { buku: b, fisik: f, selisih: f - b };
}
export function catatRekon(c, { tgl, koran, pos = [] }) {
  pastikan(tglSah(tgl) && tgl <= c.tgl, 'Tanggal rekening koran belum benar.'); const k = uang(koran, 'Saldo rekening koran', { min: 0 }), b = saldoAkun(c.db, '1-1200', tgl);
  const p = pos.filter((x) => x.ket || x.nominal).map((x) => ({ ket: teks(x.ket, 'Penjelasan selisih'), nominal: uang(x.nominal, 'Nominal selisih', { min: -1e12 }) })), jml = p.reduce((s, x) => s + x.nominal, 0);
  pastikan(b + jml === k, `Buku ${rp(b)} ditambah penjelasan ${rp(jml)} belum sama dengan rekening koran ${rp(k)}. Masih beda ${rp(k - b - jml)}.`);
  c.db.run('INSERT INTO rekon_bank(tgl,buku,koran,pos,oleh) VALUES(?,?,?,?,?)', tgl, b, k, JSON.stringify(p), siapa(c)); audit(c, 'Rekonsiliasi bank', tgl, `Rekening koran ${rp(k)}`);
}
// ---------- Pengaturan (semua lewat persetujuan) ----------
export function usulAturan(c, d) {
  const dasar = teks(d.dasar, 'Dasar perubahan', { min: 5 }); let judul, isi;
  if (d.jenis === 'parameter') {
    const p = PARAMETER[d.kunci]; pastikan(p, 'Aturan tidak dikenal.'); const nilai = p.satuan === 'rp' ? uang(d.nilai, p.nama, { min: 0 }) : bulat(d.nilai, p.nama, { maks: p.satuan === '%' ? 100 : p.satuan === 'tanggal' ? 28 : 365 });
    isi = { kunci: d.kunci, nilai, berlaku: tglSah(d.berlaku) && d.berlaku >= c.tgl ? d.berlaku : tambahBulan(c.tgl.slice(0, 7), 1) + '-01', dasar }; judul = `${p.nama} menjadi ${p.satuan === 'rp' ? rp(nilai) : nilai + ' ' + p.satuan}`;
  } else if (d.jenis === 'shu') {
    const k = ['shu_cadangan', 'shu_anggota', 'shu_pengurus', 'shu_sosial', 'shu_karyawan', 'shu_pengawas'], v = Object.fromEntries(k.map((x) => [x, bulat(d[x], PARAMETER[x].nama, { maks: 100 })])); pastikan(k.reduce((s, x) => s + v[x], 0) === 100, 'Jumlah semua bagian SHU harus 100%.');
    isi = { nilai: v, berlaku: c.tgl, dasar }; judul = 'Komposisi pembagian SHU';
  } else if (d.jenis === 'paket') {
    isi = { id: d.id || null, nama: teks(d.nama, 'Nama paket', { maks: 60 }), untuk: teks(d.untuk, 'Kegunaan', { maks: 100 }), jasa_bp: Math.round(Number(String(d.jasa).replace(',', '.')) * 100), plafon: uang(d.plafon, 'Plafon'), tenor: bulat(d.tenor, 'Tenor', { min: 1, maks: 120 }), dana: uang(d.dana, 'Dana paket'), aktif: d.aktif === false ? 0 : 1 }; pastikan(Number.isInteger(isi.jasa_bp) && isi.jasa_bp >= 0 && isi.jasa_bp <= 500, 'Jasa antara 0 dan 5% per bulan.');
    judul = `${d.id ? 'Ubah' : 'Tambah'} paket ${isi.nama}, jasa ${jasaTeks(isi.jasa_bp)} per bulan`;
  } else if (d.jenis === 'matriks') {
    const m = c.db.get('SELECT * FROM matriks WHERE id=?', d.id); pastikan(m, 'Aturan tidak ditemukan.', 404); const l = (d.langkah || []).filter(Boolean); l.forEach((x) => pilih(x, ['bendahara', 'sekretaris', 'ketua', 'pengawas'], 'Penyetuju')); pastikan(l.length && new Set(l).size === l.length, 'Isi penyetuju tanpa ganda.');
    isi = { id: m.id, langkah: l, di_atas: m.di_atas ? uang(d.di_atas, 'Batas nominal') : 0 }; judul = `Penyetuju ${m.nama}: ${l.map((x) => PERAN[x]).join(', lalu ')}`;
  } else pastikan(false, 'Perubahan tidak dikenal.');
  const { id } = c.db.run('INSERT INTO usulan(jenis,isi,dasar) VALUES(?,?,?)', d.jenis, JSON.stringify(isi), dasar); ajukan(c, 'pengaturan', { ref: id, judul, rincian: { dasar, ...(isi.berlaku ? { berlaku: isi.berlaku } : {}) } });
}
PENANGAN.pengaturan = {
  setuju(c, p) {
    const u = c.db.get('SELECT * FROM usulan WHERE id=?', p.ref_id), d = JSON.parse(u.isi);
    const catat = (k, v) => c.db.run('INSERT INTO parameter VALUES(?,?,?,?,?,?)', k, String(v), d.berlaku < c.tgl ? c.tgl : d.berlaku, d.dasar, siapa(c), c.waktu);
    if (u.jenis === 'parameter') catat(d.kunci, d.nilai); if (u.jenis === 'shu') for (const [k, v] of Object.entries(d.nilai)) catat(k, v);
    if (u.jenis === 'paket') { if (d.id) c.db.run('UPDATE paket SET nama=?,untuk=?,jasa_bp=?,plafon=?,tenor=?,dana=?,aktif=? WHERE id=?', d.nama, d.untuk, d.jasa_bp, d.plafon, d.tenor, d.dana, d.aktif, d.id); else c.db.run('INSERT INTO paket(kode,nama,untuk,jasa_bp,plafon,tenor,dana) VALUES(?,?,?,?,?,?,?)', 'P' + Date.now().toString(36), d.nama, d.untuk, d.jasa_bp, d.plafon, d.tenor, d.dana); }
    if (u.jenis === 'matriks') c.db.run('UPDATE matriks SET langkah=?,di_atas=? WHERE id=?', JSON.stringify(d.langkah), d.di_atas, d.id); if (u.jenis === 'pengguna') terapkanPengguna(c, d); c.db.run("UPDATE usulan SET status='diterapkan' WHERE id=?", u.id);
  },
  tolak(c, p) { c.db.run("UPDATE usulan SET status='ditolak' WHERE id=?", p.ref_id); },
};
