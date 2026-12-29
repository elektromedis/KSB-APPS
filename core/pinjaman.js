// Paket, pengajuan, plafon gaji, akad, pencairan, angsuran, potong gaji.
import { pastikan, teks, uang, bulat, pilih, rp, tambahBulan, namaPeriode, tglPanjang, akhir4, sha256, terbilang, jasaTeks } from './util.js';
import { audit, jurnal, param, ajukan, PENANGAN, simpanBerkas, beriTahuAnggota, beriTahuPeran, siapa, PENGURUS } from './inti.js';
import { cocokkanKode } from './akses.js';
import { saldo, catatSimpanan, lunasiWajib, buatPencairan } from './anggota.js';

export const hitungAngsuran = (nominal, tenor, bp) => { const pokok = Math.round(nominal / tenor), jasa = Math.round(nominal * bp / 10000); return { pokok, jasa, angsuran: pokok + jasa, totalJasa: jasa * tenor }; };
export function sisaPinjaman(db, id) {
  const r = db.get('SELECT COALESCE(SUM(pokok-bayar_pokok),0) pokok, COALESCE(SUM(jasa-bayar_jasa),0) jasa, COUNT(*) n, COALESCE(SUM(bayar_pokok>=pokok AND bayar_jasa>=jasa),0) lunas FROM angsuran WHERE pinjaman_id=?', id);
  return { ...r, total: r.pokok + r.jasa };
}
// Pelunasan lebih cepat: sisa pokok ditambah jasa yang sudah jatuh sampai bulan ini. Tanpa denda.
export function pelunasan(c, id) {
  const s = sisaPinjaman(c.db, id), j = c.db.get('SELECT COALESCE(SUM(jasa-bayar_jasa),0) n FROM angsuran WHERE pinjaman_id=? AND periode<=?', id, c.tgl.slice(0, 7)).n;
  return { pokok: s.pokok, jasa: j, total: s.pokok + j };
}
export function daftarPaket(c, anggota_id) {
  return c.db.all('SELECT * FROM paket WHERE aktif=1 ORDER BY id').map((p) => {
    const jalan = c.db.all("SELECT * FROM pinjaman WHERE paket_id=? AND status IN('berjalan','diajukan','disetujui','akad','siap_cair') AND (?=0 OR anggota_id=?)", p.id, anggota_id ? 1 : 0, anggota_id || 0);
    const beredar = c.db.get("SELECT COALESCE(SUM(a.pokok-a.bayar_pokok),0) n FROM angsuran a JOIN pinjaman q ON q.id=a.pinjaman_id WHERE q.paket_id=? AND q.status='berjalan'", p.id).n;
    const milik = anggota_id ? jalan.reduce((s, q) => s + (q.status === 'berjalan' ? sisaPinjaman(c.db, q.id).pokok : q.nominal), 0) : 0;
    return { ...p, beredar, sisa_dana: p.dana - beredar, terpakai: milik, sisa_plafon: Math.max(0, p.plafon - milik) };
  });
}
export const potonganBulanan = (c, anggota_id) => {
  const ang = c.db.get("SELECT COALESCE(SUM(angsuran),0) n FROM pinjaman WHERE anggota_id=? AND status IN('berjalan','siap_cair','akad','disetujui') AND cara_bayar='potong_gaji'", anggota_id).n;
  const a = c.db.get('SELECT sukarela_rutin FROM anggota WHERE id=?', anggota_id);
  return { wajib: param(c, 'simpanan_wajib'), sukarela: a.sukarela_rutin, angsuran: ang, total: param(c, 'simpanan_wajib') + a.sukarela_rutin + ang };
};
export const plafonBerlaku = (c, anggota_id) => c.db.get('SELECT * FROM plafon_gaji WHERE anggota_id=? AND batas IS NOT NULL AND berlaku>=? ORDER BY id DESC LIMIT 1', anggota_id, c.tgl);
export function cekPlafon(c, pinjaman) {
  const p = plafonBerlaku(c, pinjaman.anggota_id);
  if (pinjaman.cara_bayar !== 'potong_gaji') return { status: 'tidak_perlu', plafon: p };
  if (!p) return { status: 'belum' };
  const k = potonganBulanan(c, pinjaman.anggota_id), sendiri = ['disetujui', 'akad', 'siap_cair', 'berjalan'].includes(pinjaman.status) ? pinjaman.angsuran : 0;
  const sisa = p.batas - (k.total - sendiri);
  return { status: sisa >= pinjaman.angsuran ? 'sanggup' : 'tidak_cukup', plafon: p, terpakai: k.total - sendiri, sisa, perlu: pinjaman.angsuran };
}
const nomorPinjaman = (c) => { const t = c.tgl.slice(2, 4) + c.tgl.slice(5, 7); return `PJ-${t}-${String(c.db.get('SELECT COUNT(*) n FROM pinjaman WHERE nomor LIKE ?', `PJ-${t}-%`).n + 1).padStart(3, '0')}`; };

export function ajukanPinjaman(c, d) {
  const anggota_id = c.user.peran === 'anggota' || d.sendiri ? c.user.anggota_id : Number(d.anggota_id);
  const a = c.db.get("SELECT * FROM anggota WHERE id=? AND status='aktif'", anggota_id); pastikan(a, 'Hanya anggota aktif yang bisa mengajukan pinjaman.');
  const pk = daftarPaket(c, anggota_id).find((x) => x.id === Number(d.paket_id)); pastikan(pk, 'Pilih paket pinjaman.');
  const nominal = uang(d.nominal, 'Nominal', { min: 500000 }), tenor = bulat(d.tenor, 'Tenor', { min: 1, maks: pk.tenor }), cara = pilih(d.cara_bayar, ['potong_gaji', 'sendiri'], 'Cara membayar');
  pastikan(nominal % 100000 === 0, 'Nominal pinjaman kelipatan Rp 100.000.');
  pastikan(nominal <= pk.sisa_plafon, `Sisa plafon paket ini ${rp(pk.sisa_plafon)}.`);
  pastikan(!c.db.get("SELECT 1 x FROM pinjaman WHERE anggota_id=? AND status IN('diajukan','disetujui','akad','siap_cair')", anggota_id), 'Masih ada pengajuan yang diproses. Tunggu sampai selesai.');
  const total = c.db.get("SELECT COALESCE(SUM(a.pokok-a.bayar_pokok),0) n FROM angsuran a JOIN pinjaman q ON q.id=a.pinjaman_id WHERE q.anggota_id=? AND q.status='berjalan'", anggota_id).n;
  pastikan(total + nominal <= param(c, 'batas_total_pinjaman'), `Total pinjaman melebihi batas per anggota ${rp(param(c, 'batas_total_pinjaman'))}.`);
  pastikan(nominal <= pk.sisa_dana, 'Dana paket ini sedang tidak cukup. Coba nominal lebih kecil atau paket lain.');
  pastikan(a.rek4, 'Rekening pencairan belum terdaftar. Minta koreksi data dulu.');
  pastikan(d.setuju === true, 'Centang persetujuan dulu.');
  const h = hitungAngsuran(nominal, tenor, pk.jasa_bp);
  const pr = c.db.get('SELECT peran FROM pengguna WHERE anggota_id=?', anggota_id)?.peran;
  const konflik = [a.relasi, ['ketua', 'bendahara', 'sekretaris', 'pengawas'].includes(pr) ? `Pemohon menjabat ${pr}` : null].filter(Boolean).join('; ') || null;
  const { id } = c.db.run("INSERT INTO pinjaman(nomor,anggota_id,paket_id,nominal,tenor,jasa_bp,angsuran,cara_bayar,keperluan,konflik,status,diajukan) VALUES(?,?,?,?,?,?,?,?,?,?,'diajukan',?)", nomorPinjaman(c), anggota_id, pk.id, nominal, tenor, pk.jasa_bp, h.angsuran, cara, teks(d.keperluan, 'Keperluan', { wajib: false, maks: 200 }), konflik, c.waktu);
  ajukan(c, 'pinjaman', { ref: id, judul: `${pk.nama} ${a.nama} (${a.nomor})`, nominal, konflik, rincian: { tenor, angsuran: h.angsuran, jasa: jasaTeks(pk.jasa_bp), cara_bayar: cara, rekening: `${a.bank} ${akhir4(a.rek4)}`, konflik, keperluan: d.keperluan || null, ...(c.user.anggota_id === anggota_id ? {} : { anggota_id }) } });
  return { id };
}
export function batalkanPinjaman(c, id) {
  const p = c.db.get("SELECT * FROM pinjaman WHERE id=? AND status IN('diajukan','disetujui','akad')", id);
  pastikan(p && p.anggota_id === c.user.anggota_id, 'Pengajuan ini tidak bisa dibatalkan.', 403);
  c.db.run("UPDATE pinjaman SET status='dibatalkan',alasan='Dibatalkan pemohon' WHERE id=?", id);
  c.db.run("UPDATE persetujuan SET status='ditarik',peran_kini=NULL,selesai=? WHERE jenis='pinjaman' AND ref_id=? AND status='menunggu'", c.waktu, id);
  c.db.run('DELETE FROM akad WHERE pinjaman_id=? AND status<>?', id, 'sah');
  audit(c, 'Membatalkan pengajuan', p.nomor);
}
export function tanyaPlafon(c, { pinjaman_id, anggota_id }) {
  const p = pinjaman_id ? c.db.get('SELECT * FROM pinjaman WHERE id=?', pinjaman_id) : null, aid = p?.anggota_id || Number(anggota_id);
  const a = c.db.get('SELECT * FROM anggota WHERE id=?', aid); pastikan(a, 'Anggota tidak ditemukan.', 404);
  pastikan(!c.db.get('SELECT 1 x FROM plafon_gaji WHERE anggota_id=? AND dijawab IS NULL', aid), 'Pertanyaan untuk anggota ini sudah dikirim dan belum dijawab.');
  const { id } = c.db.run('INSERT INTO plafon_gaji(anggota_id,pinjaman_id,ditanya,oleh) VALUES(?,?,?,?)', aid, p?.id ?? null, c.waktu, siapa(c));
  audit(c, 'Menanyakan plafon gaji ke RSUD', a.nama);
  return { id };
}
export function jawabPlafon(c, d) {
  const q = c.db.get('SELECT g.*,a.nama FROM plafon_gaji g JOIN anggota a ON a.id=g.anggota_id WHERE g.id=?', d.id); pastikan(q, 'Pertanyaan tidak ditemukan.', 404); pastikan(!q.dijawab, 'Sudah dijawab.');
  pastikan(q.anggota_id !== c.user.anggota_id, 'Plafon gaji Anda sendiri dicatat pengurus lain.', 403);
  const batas = uang(d.batas, 'Batas potong', { min: 0 });
  c.db.run('UPDATE plafon_gaji SET dijawab=?,penjawab=?,batas=?,berlaku=?,catatan=?,oleh=? WHERE id=?', c.waktu, teks(d.penjawab, 'Nama atau bagian yang menjawab', { maks: 100 }), batas, tambahBulan(c.tgl.slice(0, 7), param(c, 'masa_plafon_bulan')) + '-01', teks(d.catatan, 'Catatan', { wajib: false }), siapa(c), q.id);
  audit(c, 'Mencatat jawaban plafon gaji', q.nama, `Batas ${rp(batas)}`);
}
PENANGAN.pinjaman = {
  halangan(c, p) {
    const q = c.db.get('SELECT * FROM pinjaman WHERE id=?', p.ref_id), h = cekPlafon(c, q);
    if (q.anggota_id === c.user.anggota_id) return 'Ini pinjaman Anda sendiri. Persetujuannya dari orang lain.';
    if (h.status === 'belum') return 'Batas potong gaji belum ada. Tanyakan ke RSUD dan catat jawabannya dulu.';
    if (h.status === 'tidak_cukup') return `Sisa batas potong ${rp(Math.max(0, h.sisa))}, angsuran ${rp(h.perlu)}. Tolak, atau minta anggota mengurangi nominal.`;
    return null;
  },
  setuju(c, p) {
    const q = c.db.get('SELECT * FROM pinjaman WHERE id=?', p.ref_id);
    c.db.run("UPDATE pinjaman SET status='akad' WHERE id=?", q.id);
    buatAkad(c, q);
    beriTahuAnggota(c, q.anggota_id, 'Pinjaman disetujui', 'Langkah berikutnya: baca dan tanda tangani akad.', '/anggota/akad/' + q.id);
  },
  tolak(c, p, alasan) { c.db.run("UPDATE pinjaman SET status='ditolak',alasan=? WHERE id=? AND status='diajukan'", alasan, p.ref_id); },
};

// ---------- Akad ----------
function buatAkad(c, q) {
  const a = c.db.get('SELECT a.*,u.nama unit FROM anggota a LEFT JOIN unit_kerja u ON u.id=a.unit_id WHERE a.id=?', q.anggota_id), pk = c.db.get('SELECT * FROM paket WHERE id=?', q.paket_id), h = hitungAngsuran(q.nominal, q.tenor, q.jasa_bp);
  const ketua = c.db.get("SELECT nama FROM pengguna WHERE peran='ketua' AND status='aktif'")?.nama || 'Ketua';
  const nomor = `${q.nomor.slice(3)}/AKAD/KOP-KSB/${c.tgl.slice(0, 4)}`;
  const isi = {
    nomor, tgl: c.tgl, pihak1: ketua, pihak2: a.nama, nomor_anggota: a.nomor, unit: a.unit, paket: pk.nama,
    pasal: [
      ['Pokok pinjaman', `Koperasi meminjamkan ${rp(q.nominal)} (${terbilang(q.nominal)}) kepada anggota untuk ${pk.untuk.toLowerCase()}.`],
      ['Jasa dan jangka waktu', `Jasa pinjaman ${jasaTeks(q.jasa_bp)} per bulan dari pokok awal. Jangka waktu ${q.tenor} bulan.`],
      ['Angsuran', `Angsuran ${rp(h.angsuran)} per bulan, terdiri dari pokok ${rp(h.pokok)} dan jasa ${rp(h.jasa)}. Angsuran terakhir menyesuaikan pembulatan.`],
      ['Cara membayar', q.cara_bayar === 'potong_gaji' ? `Angsuran dipotong dari gaji setiap tanggal ${param(c, 'tgl_potong')} mulai bulan setelah dana cair. Anggota mengizinkan Koperasi mengirim daftar potongan ke Keuangan RSUD Cipayung.` : `Angsuran ditransfer anggota ke rekening Koperasi paling lambat tanggal ${param(c, 'tgl_potong')} setiap bulan.`],
      ['Pencairan', `Dana dicairkan hanya ke rekening terdaftar atas nama anggota, ${a.bank} ${akhir4(a.rek4)}.`],
      ['Pelunasan lebih cepat', 'Anggota boleh melunasi lebih cepat tanpa denda. Jasa dihitung sampai bulan pelunasan.'],
      ['Berhenti menjadi anggota', 'Bila keanggotaan berakhir, sisa pinjaman diperhitungkan dengan simpanan anggota (ART Pasal 5 ayat 2).'],
      ['Penyelesaian', 'Perbedaan pendapat diselesaikan dengan musyawarah untuk mufakat.'],
    ],
  };
  const t = JSON.stringify(isi);
  c.db.run("INSERT INTO akad(pinjaman_id,nomor,isi,sidik,status) VALUES(?,?,?,?,'menunggu')", q.id, nomor, t, sha256(t));
}
export function tandaTangan(c, d) {
  const q = c.db.get('SELECT * FROM pinjaman WHERE id=?', d.pinjaman_id); pastikan(q && q.anggota_id === c.user.anggota_id, 'Akad ini bukan milik Anda.', 403);
  pastikan(q.status === 'akad', 'Akad ini tidak sedang menunggu tanda tangan.');
  const k = c.db.get('SELECT * FROM akad WHERE pinjaman_id=?', q.id);
  if (d.tipe === 'B') {
    const b = simpanBerkas(c, d.berkas, { anggota_id: q.anggota_id });
    c.db.run("UPDATE akad SET tipe='B',berkas_id=?,status='perlu_cek',waktu=? WHERE id=?", b, c.waktu, k.id);
    audit(c, 'Mengunggah akad bertanda tangan basah', k.nomor);
    beriTahuPeran(c, 'sekretaris', 'Akad perlu dicek', `${k.nomor} diunggah ${c.user.nama}.`, '/pengurus/arsip');
    return { status: 'perlu_cek' };
  }
  pastikan(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]{200,400000}$/.test(d.ttd || ''), 'Tanda tangan belum digambar.');
  const u = c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.asal || c.user.id);
  if (c.env.suratAktif && u.email && !c.user.asal) { const s = cocokkanKode(c, u, 'akad', q.id, d.kode); if (s) return { gagal: s, status: 400 }; }
  else pastikan(c.env.cocok(String(d.sandi || ''), u.sandi), 'Kata sandi belum cocok.');
  c.db.run("UPDATE akad SET tipe='A',ttd=?,status='sah',waktu=? WHERE id=?", d.ttd, c.waktu, k.id);
  audit(c, 'Menandatangani akad', k.nomor, 'Sidik ' + k.sidik.slice(0, 16));
  akadSah(c, q);
  return { status: 'sah' };
}
function akadSah(c, q) {
  const a = c.db.get('SELECT nama FROM anggota WHERE id=?', q.anggota_id);
  c.db.run("UPDATE pinjaman SET status='siap_cair' WHERE id=?", q.id);
  buatPencairan(c, { jenis: 'pinjaman', ref: q.id, anggota_id: q.anggota_id, penerima: a.nama, nominal: q.nominal });
  beriTahuPeran(c, 'bendahara', 'Pinjaman siap dicairkan', `${a.nama}, ${rp(q.nominal)}.`, '/pengurus/pencairan');
}
export function cekAkad(c, { pinjaman_id, sah, alasan }) {
  const k = c.db.get("SELECT * FROM akad WHERE pinjaman_id=? AND status='perlu_cek'", pinjaman_id); pastikan(k, 'Tidak ada akad yang perlu dicek.');
  const q = c.db.get('SELECT * FROM pinjaman WHERE id=?', pinjaman_id);
  pastikan(q.anggota_id !== c.user.anggota_id, 'Akad Anda sendiri dicek pengurus lain.', 403);
  if (sah) { c.db.run("UPDATE akad SET status='sah',verifikasi=? WHERE id=?", `${siapa(c)}, ${c.waktu}`, k.id); audit(c, 'Mengesahkan akad unggahan', k.nomor); akadSah(c, q); }
  else { const al = teks(alasan, 'Alasan', { min: 5 }); c.db.run("UPDATE akad SET status='menunggu',tipe=NULL,berkas_id=NULL WHERE id=?", k.id); audit(c, 'Mengembalikan akad unggahan', k.nomor, al); beriTahuAnggota(c, q.anggota_id, 'Akad perlu diunggah ulang', al, '/anggota/akad/' + q.id); }
}

// ---------- Pencairan ----------
export function cairkan(c, d) {
  const x = c.db.get('SELECT * FROM pencairan WHERE id=?', d.id); pastikan(x, 'Pencairan tidak ditemukan.', 404);
  pastikan(x.status === 'siap', x.status === 'cair' ? 'Sudah dicairkan.' : 'Masih menunggu persetujuan Ketua.');
  pastikan(x.anggota_id !== c.user.anggota_id || x.anggota_id == null, 'Pencairan untuk diri sendiri dilakukan pengurus lain.', 403);
  const ref = teks(d.ref_transfer, 'Nomor referensi', { min: 6, maks: 40 });
  pastikan(/^[A-Za-z0-9./-]+$/.test(ref), 'Nomor referensi hanya huruf dan angka.');
  pastikan(!c.db.get('SELECT 1 x FROM pencairan WHERE ref_transfer=?', ref), 'Nomor referensi ini sudah pernah dipakai.');
  const akun = { pinjaman: '1-1300', sukarela: '2-1100', keluar: '2-1600', shu: '2-1450', lebih: '2-1150' }[x.jenis];
  const bank = c.db.get("SELECT COALESCE(SUM(debit-kredit),0) n FROM jurnal_baris WHERE akun='1-1200'").n;
  pastikan(bank >= x.nominal, `Saldo bank di buku ${rp(bank)}, tidak cukup.`);
  const j = jurnal(c, { uraian: `Pencairan ${{ pinjaman: 'pinjaman', sukarela: 'tarik sukarela', keluar: 'pengembalian simpanan', shu: 'SHU', lebih: 'kelebihan potong gaji' }[x.jenis]} ${x.penerima} (ref ${ref})`, sumber: 'pencairan', ref: x.id, baris: [[akun, x.nominal, 0], ['1-1200', 0, x.nominal]] });
  c.db.run("UPDATE pencairan SET status='cair',ref_transfer=?,berkas_id=?,oleh=?,waktu=?,jurnal_id=? WHERE id=?", ref, simpanBerkas(c, d.berkas, { anggota_id: x.anggota_id, wajib: false }), siapa(c), c.waktu, j, x.id);
  if (x.jenis === 'pinjaman') { c.db.run("UPDATE pinjaman SET status='berjalan',dicairkan=? WHERE id=?", c.tgl, x.ref_id); buatJadwal(c, x.ref_id, tambahBulan(c.tgl.slice(0, 7), 1)); }
  if (x.jenis === 'sukarela') { catatSimpanan(c, x.anggota_id, 'sukarela', -x.nominal, `Ditarik ke rekening (ref ${ref})`, j); c.db.run("UPDATE tarik SET status='cair' WHERE id=?", x.ref_id); }
  if (x.jenis === 'keluar') c.db.run("UPDATE keluar SET status='dibayar' WHERE id=?", x.ref_id);
  audit(c, 'Mencairkan dana', x.penerima, `${rp(x.nominal)}, ref ${ref}`);
  beriTahuAnggota(c, x.anggota_id, 'Dana sudah ditransfer', `${rp(x.nominal)} ke rekening terdaftar Anda. Referensi ${ref}.`, x.jenis === 'pinjaman' ? '/anggota/pinjaman' : '/anggota/riwayat');
}
export function buatJadwal(c, id, mulai) {
  const q = c.db.get('SELECT * FROM pinjaman WHERE id=?', id), h = hitungAngsuran(q.nominal, q.tenor, q.jasa_bp), hari = String(param(c, 'tgl_potong')).padStart(2, '0');
  let sisa = q.nominal;
  for (let i = 1; i <= q.tenor; i++) { const per = tambahBulan(mulai, i - 1), pokok = i === q.tenor ? sisa : Math.min(h.pokok, sisa); sisa -= pokok; c.db.run('INSERT INTO angsuran(pinjaman_id,ke,periode,tempo,pokok,jasa) VALUES(?,?,?,?,?,?)', id, i, per, `${per}-${hari}`, pokok, h.jasa); }
}
// Membagi satu pembayaran ke angsuran paling lama: jasa dulu, lalu pokok.
export function bayarAngsuran(c, id, nominal, { kas, uraian, lunasi = false, tgl = c.tgl, jurnalKe }) {
  let sisa = nominal, pokok = 0, jasa = 0;
  const kini = c.tgl.slice(0, 7);
  for (const a of c.db.all('SELECT * FROM angsuran WHERE pinjaman_id=? AND (bayar_pokok<pokok OR bayar_jasa<jasa) ORDER BY ke', id)) {
    if (sisa <= 0 && !(lunasi && a.pokok - a.bayar_pokok === 0)) break;
    const wajibJasa = lunasi && a.periode > kini ? 0 : a.jasa - a.bayar_jasa;
    const j = Math.min(sisa, wajibJasa); sisa -= j;
    const p = Math.min(sisa, a.pokok - a.bayar_pokok); sisa -= p;
    pokok += p; jasa += j;
    if (lunasi && a.periode > kini) c.db.run('UPDATE angsuran SET jasa=bayar_jasa,bayar_pokok=bayar_pokok+?,dibayar=? WHERE id=?', p, tgl, a.id);
    else c.db.run('UPDATE angsuran SET bayar_pokok=bayar_pokok+?,bayar_jasa=bayar_jasa+?,dibayar=? WHERE id=?', p, j, tgl, a.id);
  }
  pastikan(sisa === 0, 'Pembayaran melebihi sisa pinjaman.');
  if (jurnalKe) { jurnalKe.pokok += pokok; jurnalKe.jasa += jasa; } else jurnal(c, { tgl, uraian, sumber: 'angsuran', ref: id, baris: [[kas, nominal, 0], ['1-1300', 0, pokok], ['4-1100', 0, jasa]] });
  if (sisaPinjaman(c.db, id).pokok === 0 && sisaPinjaman(c.db, id).jasa === 0) {
    c.db.run("UPDATE pinjaman SET status='lunas',lunas=? WHERE id=?", tgl, id);
    const q = c.db.get('SELECT nomor,anggota_id FROM pinjaman WHERE id=?', id);
    beriTahuAnggota(c, q.anggota_id, 'Pinjaman lunas', `Pinjaman ${q.nomor} sudah lunas.`, '/anggota/pinjaman');
  }
  return { pokok, jasa };
}
export function kolektibilitas(c) {
  const kini = c.tgl;
  return c.db.all("SELECT p.id,p.nomor,p.nominal,p.anggota_id,a.nama,a.nomor no_anggota,k.nama paket FROM pinjaman p JOIN anggota a ON a.id=p.anggota_id JOIN paket k ON k.id=p.paket_id WHERE p.status='berjalan' ORDER BY p.id").map((p) => {
    const s = sisaPinjaman(c.db, p.id), t = c.db.get('SELECT MIN(tempo) t, COUNT(*) n, COALESCE(SUM(pokok-bayar_pokok+jasa-bayar_jasa),0) jml FROM angsuran WHERE pinjaman_id=? AND tempo<? AND (bayar_pokok<pokok OR bayar_jasa<jasa)', p.id, kini);
    const hari = t.t ? Math.round((Date.parse(kini) - Date.parse(t.t)) / 864e5) : 0;
    const gol = hari <= 7 ? 'Lancar' : hari <= 90 ? 'Kurang lancar' : hari <= 180 ? 'Diragukan' : 'Macet';
    return { ...p, sisa: s.pokok, tunggak: t.jml, hari, gol, cadangan: Math.round(s.pokok * { Lancar: 0.005, 'Kurang lancar': 0.1, Diragukan: 0.5, Macet: 1 }[gol]) };
  });
}

// ---------- Potong gaji ----------
export function buatSiklus(c, { periode }) {
  pastikan(/^\d{4}-(0[1-9]|1[0-2])$/.test(periode || ''), 'Pilih bulan potongan.');
  pastikan(!c.db.get("SELECT 1 x FROM siklus WHERE periode=? AND status<>'batal'", periode), 'Daftar untuk bulan ini sudah ada.');
  pastikan(!c.db.get("SELECT 1 x FROM siklus WHERE status NOT IN('ditutup','batal')"), 'Tutup daftar bulan sebelumnya dulu.');
  pastikan(periode <= tambahBulan(c.tgl.slice(0, 7), 1), 'Daftar paling jauh untuk bulan depan.');
  c.db.run("DELETE FROM siklus_baris WHERE siklus_id IN(SELECT id FROM siklus WHERE periode=? AND status='batal')", periode);
  c.db.run("DELETE FROM siklus WHERE periode=? AND status='batal'", periode);
  const kode = `PG-${periode.slice(2, 4)}${periode.slice(5)}`, iuran = param(c, 'simpanan_wajib', periode + '-28' > c.tgl ? periode + '-28' : c.tgl);
  const { id } = c.db.run("INSERT INTO siklus(kode,periode,status,dibuat,oleh) VALUES(?,?,'menunggu',?,?)", kode, periode, c.waktu, siapa(c));
  let total = 0, n = 0;
  for (const a of c.db.all("SELECT id,sukarela_rutin FROM anggota WHERE status IN('aktif','proses_keluar') ORDER BY nomor")) {
    if (!c.db.get('SELECT 1 x FROM wajib_tagihan WHERE anggota_id=? AND periode=?', a.id, periode)) c.db.run('INSERT INTO wajib_tagihan(anggota_id,periode,nominal) VALUES(?,?,?)', a.id, periode, iuran);
    const rinci = [], w = c.db.all('SELECT * FROM wajib_tagihan WHERE anggota_id=? AND periode<=? AND dibayar<nominal AND tagih_sendiri=0 ORDER BY periode', a.id, periode);
    let wajib = 0, ang = 0;
    for (const t of w) { wajib += t.nominal - t.dibayar; rinci.push({ jenis: 'wajib', ket: `Simpanan wajib ${namaPeriode(t.periode)}`, nominal: t.nominal - t.dibayar }); }
    if (a.sukarela_rutin) rinci.push({ jenis: 'sukarela', ket: 'Simpanan sukarela rutin', nominal: a.sukarela_rutin });
    for (const g of c.db.all("SELECT g.*,p.nomor,k.nama paket,p.tenor FROM angsuran g JOIN pinjaman p ON p.id=g.pinjaman_id JOIN paket k ON k.id=p.paket_id WHERE p.anggota_id=? AND p.status='berjalan' AND p.cara_bayar='potong_gaji' AND g.tagih_sendiri=0 AND g.periode<=? AND (g.bayar_pokok<g.pokok OR g.bayar_jasa<g.jasa) ORDER BY g.pinjaman_id,g.ke", a.id, periode)) {
      const s = g.pokok - g.bayar_pokok + g.jasa - g.bayar_jasa; ang += s;
      rinci.push({ jenis: 'angsuran', pinjaman_id: g.pinjaman_id, ket: `Angsuran ${g.paket} ke-${g.ke} dari ${g.tenor}`, nominal: s });
    }
    const t = wajib + a.sukarela_rutin + ang; if (!t) continue;
    c.db.run('INSERT INTO siklus_baris(siklus_id,anggota_id,wajib,sukarela,angsuran,rincian,total) VALUES(?,?,?,?,?,?,?)', id, a.id, wajib, a.sukarela_rutin, ang, JSON.stringify(rinci), t); total += t; n++;
  }
  pastikan(n, 'Belum ada anggota yang perlu dipotong.');
  c.db.run('UPDATE siklus SET tertagih=? WHERE id=?', total, id);
  ajukan(c, 'potong_gaji', { ref: id, judul: `Potong gaji ${namaPeriode(periode)} (${kode})`, nominal: total, rincian: { anggota: n } });
  return { id, kode };
}
PENANGAN.potong_gaji = { setuju(c, p) { c.db.run("UPDATE siklus SET status='disetujui' WHERE id=?", p.ref_id); }, tolak(c, p) { c.db.run("UPDATE siklus SET status='batal' WHERE id=?", p.ref_id); } };
export function kirimSiklus(c, id) {
  const s = c.db.get("SELECT * FROM siklus WHERE id=? AND status='disetujui'", id); pastikan(s, 'Daftar ini belum disetujui atau sudah dikirim.');
  c.db.run("UPDATE siklus SET status='dikirim',dikirim=? WHERE id=?", c.waktu, id); audit(c, 'Mengirim daftar potong gaji ke RSUD', s.kode, rp(s.tertagih));
}
export function imporHasil(c, { id, baris, semua }) {
  const s = c.db.get("SELECT * FROM siklus WHERE id=? AND status IN('dikirim','dicocokkan')", id); pastikan(s, 'Daftar ini belum dikirim ke RSUD.');
  const peta = new Map();
  if (!semua) {
    pastikan(Array.isArray(baris) && baris.length, 'Berkas hasil potongan kosong.');
    for (const [i, b] of baris.entries()) { const n = String(b.nomor || '').trim().toUpperCase(); pastikan(n, `Baris ${i + 2}: nomor anggota kosong.`); pastikan(!peta.has(n), `Baris ${i + 2}: nomor ${n} muncul dua kali.`); peta.set(n, { v: uang(b.terpotong || 0, `Baris ${i + 2}: nominal`, { min: 0 }), cat: String(b.catatan || '').slice(0, 120) || null }); }
  }
  const semuaBaris = c.db.all('SELECT b.*,a.nomor FROM siklus_baris b JOIN anggota a ON a.id=b.anggota_id WHERE b.siklus_id=?', id), kenal = new Set(semuaBaris.map((b) => b.nomor));
  const asing = [...peta.keys()].filter((n) => !kenal.has(n)); pastikan(!asing.length, `Nomor ini tidak ada di daftar ${s.kode}: ${asing.slice(0, 5).join(', ')}.`);
  let masuk = 0;
  for (const b of semuaBaris) { const v = semua ? b.total : peta.get(b.nomor)?.v ?? 0, hasil = v === b.total ? 'sesuai' : v === 0 ? 'gagal' : v < b.total ? 'kurang' : 'lebih'; masuk += v; c.db.run('UPDATE siklus_baris SET terpotong=?,hasil=?,catatan=?,tindak=NULL WHERE id=?', v, hasil, semua ? null : peta.get(b.nomor)?.cat ?? null, b.id); }
  c.db.run("UPDATE siklus SET status='dicocokkan',diimpor=?,masuk=? WHERE id=?", c.waktu, masuk, id);
  audit(c, 'Mengimpor hasil potong gaji', s.kode, rp(masuk));
}
export const TINDAK = { gagal: { tagih: 'Tagih bayar sendiri', gabung: 'Gabung bulan depan' }, kurang: { tagih: 'Tagih sisa ke anggota', gabung: 'Gabung bulan depan' }, lebih: { kembalikan: 'Kembalikan ke rekening', sukarela: 'Jadikan simpanan sukarela' } };
export function tindakSelisih(c, { id, tindak }) {
  const b = c.db.get("SELECT b.*,s.status,s.kode,a.nama FROM siklus_baris b JOIN siklus s ON s.id=b.siklus_id JOIN anggota a ON a.id=b.anggota_id WHERE b.id=?", id);
  pastikan(b && b.status === 'dicocokkan' && b.hasil !== 'sesuai', 'Baris ini tidak perlu tindak lanjut.');
  pilih(tindak, Object.keys(TINDAK[b.hasil]), 'Tindak lanjut'); c.db.run('UPDATE siklus_baris SET tindak=? WHERE id=?', tindak, id);
  audit(c, 'Menindaklanjuti selisih potong gaji', `${b.kode} ${b.nama}`, TINDAK[b.hasil][tindak]);
}
export function tutupSiklus(c, id) {
  const s = c.db.get("SELECT * FROM siklus WHERE id=? AND status='dicocokkan'", id); pastikan(s, 'Hasil potongan belum diimpor.');
  const sisa = c.db.get("SELECT COUNT(*) n FROM siklus_baris WHERE siklus_id=? AND hasil<>'sesuai' AND tindak IS NULL", id).n; pastikan(!sisa, `Masih ada ${sisa} selisih yang belum ditindaklanjuti.`);
  const J = { wajib: 0, sukarela: 0, pokok: 0, jasa: 0, lebih: 0 }, mutasi = [];
  for (const b of c.db.all('SELECT * FROM siklus_baris WHERE siklus_id=?', id)) {
    let sisa2 = b.terpotong;
    for (const r of JSON.parse(b.rincian)) {
      const v = Math.min(sisa2, r.nominal); if (!v) continue; sisa2 -= v;
      if (r.jenis === 'wajib') { lunasiWajib(c, b.anggota_id, v); J.wajib += v; mutasi.push([b.anggota_id, 'wajib', v]); }
      else if (r.jenis === 'sukarela') { J.sukarela += v; mutasi.push([b.anggota_id, 'sukarela', v]); }
      else { const sp = sisaPinjaman(c.db, r.pinjaman_id).total, pakai = Math.min(v, sp); if (pakai) bayarAngsuran(c, r.pinjaman_id, pakai, { jurnalKe: J }); if (v > pakai) { J.sukarela += v - pakai; mutasi.push([b.anggota_id, 'sukarela', v - pakai]); } }
    }
    if (sisa2 > 0) { if (b.tindak === 'sukarela') { J.sukarela += sisa2; mutasi.push([b.anggota_id, 'sukarela', sisa2]); } else { J.lebih += sisa2; const a = c.db.get('SELECT nama FROM anggota WHERE id=?', b.anggota_id); buatPencairan(c, { jenis: 'lebih', ref: b.id, anggota_id: b.anggota_id, penerima: a.nama, nominal: sisa2 }); beriTahuAnggota(c, b.anggota_id, 'Kelebihan potong gaji', `${rp(sisa2)} akan dikembalikan ke rekening Anda.`, '/anggota/riwayat'); audit(c, 'Mencatat kelebihan potong gaji', a.nama, rp(sisa2)); } }
    if (b.tindak === 'tagih') { c.db.run('UPDATE wajib_tagihan SET tagih_sendiri=1 WHERE anggota_id=? AND periode<=? AND dibayar<nominal', b.anggota_id, s.periode); c.db.run("UPDATE angsuran SET tagih_sendiri=1 WHERE periode<=? AND (bayar_pokok<pokok OR bayar_jasa<jasa) AND pinjaman_id IN(SELECT id FROM pinjaman WHERE anggota_id=? AND status='berjalan')", s.periode, b.anggota_id); beriTahuAnggota(c, b.anggota_id, 'Ada tagihan yang belum terpotong', `Potong gaji ${namaPeriode(s.periode)} kurang ${rp(b.total - b.terpotong)}. Bayar lewat transfer dan unggah buktinya.`, '/anggota/bayar'); }
  }
  if (s.masuk) { const j = jurnal(c, { uraian: `Hasil potong gaji ${namaPeriode(s.periode)} (${s.kode})`, sumber: 'potong_gaji', ref: id, baris: [['1-1200', s.masuk, 0], ['3-1200', 0, J.wajib], ['2-1100', 0, J.sukarela], ['1-1300', 0, J.pokok], ['4-1100', 0, J.jasa], ['2-1150', 0, J.lebih]] }); for (const [a, k, v] of mutasi) catatSimpanan(c, a, k, v, `Potong gaji ${namaPeriode(s.periode)}`, j); }
  c.db.run("UPDATE siklus SET status='ditutup',ditutup=? WHERE id=?", c.waktu, id);
  audit(c, 'Menutup potong gaji', s.kode, rp(s.masuk));
}
// Pinjaman yang sudah berjalan sebelum aplikasi dipakai.
export function imporPinjamanAwal(c, baris) {
  pastikan(Array.isArray(baris) && baris.length && baris.length <= 2000, 'Belum ada baris untuk diimpor.'); const galat = []; let total = 0;
  baris.forEach((b, i) => { try {
    const a = c.db.get("SELECT * FROM anggota WHERE nomor=? AND status='aktif'", String(b.nomor || '').trim().toUpperCase()); pastikan(a, `Nomor anggota ${b.nomor || ''} tidak ditemukan.`);
    const k = c.db.get('SELECT * FROM paket WHERE nama=? COLLATE NOCASE OR kode=? COLLATE NOCASE', String(b.paket || '').trim(), String(b.paket || '').trim()); pastikan(k, `Paket ${b.paket || ''} tidak ditemukan.`);
    const pokok = uang(b.sisa_pokok, 'Sisa pokok'), n = bulat(b.sisa_bulan, 'Sisa bulan', { min: 1, maks: 240 }), bp = b.jasa === '' || b.jasa == null ? k.jasa_bp : Math.round(Number(String(b.jasa).replace(',', '.')) * 100); pastikan(Number.isInteger(bp) && bp >= 0 && bp <= 1000, 'Jasa belum benar.');
    const cara = /sendiri/i.test(b.cara_bayar || '') ? 'sendiri' : 'potong_gaji', h = hitungAngsuran(pokok, n, bp);
    const { id } = c.db.run("INSERT INTO pinjaman(nomor,anggota_id,paket_id,nominal,tenor,jasa_bp,angsuran,cara_bayar,keperluan,status,diajukan,dicairkan,saldo_awal) VALUES(?,?,?,?,?,?,?,?,'Saldo awal dari buku lama','berjalan',?,?,1)", nomorPinjaman(c), a.id, k.id, pokok, n, bp, h.angsuran, cara, c.waktu, c.tgl);
    buatJadwal(c, id, tambahBulan(c.tgl.slice(0, 7), 1)); jurnal(c, { uraian: `Saldo awal pinjaman ${a.nama} (${a.nomor})`, sumber: 'saldo_awal', ref: id, baris: [['1-1300', pokok, 0], ['3-1900', 0, pokok]] }); total += pokok;
  } catch (e) { galat.push(`Baris ${i + 2}: ${e.message}`); } });
  pastikan(!galat.length, galat.slice(0, 8).join('\n') + (galat.length > 8 ? `\ndan ${galat.length - 8} baris lain.` : '')); audit(c, 'Mengimpor pinjaman berjalan', `${baris.length} pinjaman`, rp(total)); return { jumlah: baris.length, total };
}
export function detailPinjaman(c, id) {
  const p = c.db.get('SELECT p.*,k.nama paket,k.kode paket_kode,a.nama,a.nomor no_anggota,a.bank,a.rek4,u.nama unit FROM pinjaman p JOIN paket k ON k.id=p.paket_id JOIN anggota a ON a.id=p.anggota_id LEFT JOIN unit_kerja u ON u.id=a.unit_id WHERE p.id=?', id); pastikan(p, 'Pinjaman tidak ditemukan.', 404);
  const ps = c.db.get("SELECT * FROM persetujuan WHERE jenis='pinjaman' AND ref_id=? ORDER BY id DESC LIMIT 1", id), k = c.db.get('SELECT nomor,status,tipe,waktu,berkas_id FROM akad WHERE pinjaman_id=?', id);
  return { ...p, rekening: `${p.bank} ${akhir4(p.rek4)}`, jadwal: c.db.all('SELECT ke,tempo,pokok,jasa,bayar_pokok,bayar_jasa,dibayar FROM angsuran WHERE pinjaman_id=? ORDER BY ke', id), sisa: sisaPinjaman(c.db, id), lunasi: p.status === 'berjalan' ? pelunasan(c, id) : null, langkah: ps ? JSON.parse(ps.langkah) : [], akad: k, tglCair: tglPanjang(p.dicairkan), saldo: undefined };
}
export { saldo, PENGURUS };
