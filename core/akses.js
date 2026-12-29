// Masuk, aktivasi, sandi, sesi, pengguna.
import { pastikan, sha256, teks, pilih, samarEmail, tglSah, Galat } from './util.js';
import { duaAktif, cekDua, catatSalah } from './dua.js';
import { audit, ajukan, beriTahu, PENANGAN, PERAN, meta } from './inti.js';

const MENIT = 60e3, UMUR_SESI = 12 * 3600e3, DIAM = 60 * MENIT;
export function cekSandi(s) {
  pastikan(typeof s === 'string' && s.length >= 10, 'Kata sandi paling sedikit 10 huruf atau angka.');
  pastikan(s.length <= 128, 'Kata sandi terlalu panjang.');
  pastikan(/[a-z]/i.test(s) && /\d/.test(s), 'Kata sandi harus memuat huruf dan angka.');
  return s;
}
export function cariPengguna(db, kenal) {
  const k = String(kenal || '').trim();
  if (!k) return null;
  return db.get('SELECT p.*,a.nomor FROM pengguna p LEFT JOIN anggota a ON a.id=p.anggota_id WHERE p.email=? COLLATE NOCASE OR upper(a.nomor)=?', k, k.toUpperCase());
}
const muat = (db, u) => ({ id: u.id, nama: u.nama, email: u.email, peran: u.peran, anggota_id: u.anggota_id, tenant_id: u.tenant_id, penyiap: u.penyiap });
export function sesiDari(db, token, kiniMs) {
  if (!token) return null;
  const s = db.get('SELECT * FROM sesi WHERE token=?', sha256(token));
  if (!s) return null;
  if (kiniMs - s.dibuat > UMUR_SESI || kiniMs - s.dipakai > DIAM) { db.run('DELETE FROM sesi WHERE token=?', s.token); return null; }
  const u = db.get("SELECT * FROM pengguna WHERE id=? AND status='aktif'", s.pengguna_id);
  if (!u || (u.berlaku_sampai && u.berlaku_sampai < new Date(kiniMs + 7 * 3600e3).toISOString().slice(0, 10))) return null;
  if (kiniMs - s.dipakai > MENIT) db.run('UPDATE sesi SET dipakai=? WHERE token=?', kiniMs, s.token);
  return { ...muat(db, u), asal: s.asal };
}
export function buatSesi(c, u, perangkat, asal = null) {
  const token = c.env.acak(32), t = c.kini.getTime();
  c.db.run('INSERT INTO sesi VALUES(?,?,?,?,?,?)', sha256(token), u.id, t, t, String(perangkat || '').slice(0, 120), asal);
  c.db.run('UPDATE pengguna SET masuk_terakhir=?,gagal=0,kunci_sampai=0 WHERE id=?', c.waktu, u.id);
  c.user = muat(c.db, u);
  audit(c, 'Masuk', u.nama);
  return { token, user: c.user };
}
export function kirimKode(c, u, tujuan, ref = null, menit = 10) {
  const t = c.kini.getTime();
  pastikan(c.db.get('SELECT COUNT(*) n FROM kode WHERE pengguna_id=? AND kedaluwarsa>?', u.id, t).n < 5, 'Terlalu banyak permintaan kode. Coba lagi beberapa menit lagi.', 429);
  const kode = String(c.env.acakAngka(1000000)).padStart(6, '0');
  c.db.run('INSERT INTO kode(pengguna_id,tujuan,ref,kode,kedaluwarsa) VALUES(?,?,?,?,?)', u.id, tujuan, ref == null ? null : String(ref), sha256(u.id + ':' + kode), t + menit * MENIT);
  c.env.surat?.({ ke: u.email, judul: 'Kode Koperasi KSB', isi: `Halo ${u.nama},\n\nKode Anda: ${kode}\nBerlaku ${menit} menit.\n\nPengurus tidak pernah meminta kode ini. Jangan berikan kepada siapa pun.` });
  return kode;
}
export function cocokkanKode(c, u, tujuan, ref, kode) {
  const r = c.db.get('SELECT * FROM kode WHERE pengguna_id=? AND tujuan=? AND ref IS ? AND dipakai=0 ORDER BY id DESC LIMIT 1', u.id, tujuan, ref == null ? null : String(ref));
  if (!r || r.kedaluwarsa < c.kini.getTime()) return 'Kode sudah tidak berlaku. Minta kode baru.';
  if (r.coba >= 5) return 'Terlalu banyak percobaan. Minta kode baru.';
  if (r.kode !== sha256(u.id + ':' + String(kode || '').replace(/\D/g, ''))) { c.db.run('UPDATE kode SET coba=coba+1 WHERE id=?', r.id); return 'Kode belum cocok. Periksa lagi 6 angkanya.'; }
  c.db.run('UPDATE kode SET dipakai=1 WHERE id=?', r.id);
  return null;
}

export function masuk(c, { kenal, sandi, perangkat, tokenPerangkat }) {
  const u = cariPengguna(c.db, kenal), t = c.kini.getTime(), umum = 'Email, nomor anggota, atau kata sandi belum cocok.';
  if (u && u.kunci_sampai > t) return { gagal: 'Akun dikunci sementara karena 5 kali salah sandi. Coba lagi 15 menit lagi.', status: 429 };
  const cocok = c.env.cocok(String(sandi || ''), u?.sandi || c.env.sandiSemu);
  if (!u || !cocok || u.status !== 'aktif') {
    if (u && u.status === 'aktif') catatSalah(c, u);
    return { gagal: umum, status: 401 };
  }
  if (u.berlaku_sampai && u.berlaku_sampai < c.tgl) return { gagal: 'Masa akses akun ini sudah berakhir.', status: 403 };
  if (duaAktif(c, u.id)) return { perlu_kode: true, dua: true };
  const kenalHp = tokenPerangkat && c.db.get('SELECT 1 x FROM perangkat WHERE token=? AND pengguna_id=?', sha256(tokenPerangkat), u.id);
  if (c.env.suratAktif && u.email && !kenalHp) { kirimKode(c, u, 'masuk'); return { perlu_kode: true, email: samarEmail(u.email) }; }
  return buatSesi(c, u, perangkat);
}
export function masukKode(c, { kenal, sandi, kode, perangkat }) {
  const u = cariPengguna(c.db, kenal);
  if (!u || u.status !== 'aktif' || u.kunci_sampai > c.kini.getTime() || !c.env.cocok(String(sandi || ''), u.sandi || c.env.sandiSemu)) return { gagal: 'Sesi masuk sudah berakhir. Ulangi dari awal.', status: 401 };
  if (u.berlaku_sampai && u.berlaku_sampai < c.tgl) return { gagal: 'Masa akses akun ini sudah berakhir.', status: 403 };
  if (duaAktif(c, u.id)) { const s = cekDua(c, u, kode); return s ? { gagal: s, status: 400 } : buatSesi(c, u, perangkat); }
  const salah = cocokkanKode(c, u, 'masuk', null, kode);
  if (salah) return { gagal: salah, status: 400 };
  const hp = c.env.acak(32);
  c.db.run('INSERT INTO perangkat VALUES(?,?,?)', sha256(hp), u.id, c.waktu);
  return { ...buatSesi(c, u, perangkat), tokenPerangkat: hp };
}
export function mintaAktivasi(c, { kenal }) {
  const u = cariPengguna(c.db, kenal);
  // Jawaban selalu sama, supaya orang lain tidak bisa menebak siapa yang terdaftar.
  if (u && u.email && u.status !== 'nonaktif' && c.env.suratAktif) kirimKode(c, u, 'aktivasi', null, 30);
  return { pesan: c.env.suratAktif ? 'Bila data Anda terdaftar, kode sudah dikirim ke email yang dicatat Sekretaris.' : 'Minta kode aktivasi ke Sekretaris, lalu masukkan di langkah berikut.' };
}
export function aktivasi(c, { kenal, kode, sandi }) {
  cekSandi(sandi);
  const u = cariPengguna(c.db, kenal);
  if (!u || u.status === 'nonaktif') return { gagal: 'Kode belum cocok. Periksa lagi 6 angkanya.', status: 400 };
  const salah = cocokkanKode(c, u, 'aktivasi', null, kode);
  if (salah) return { gagal: salah, status: 400 };
  c.db.run("UPDATE pengguna SET sandi=?,status='aktif',sandi_diganti=?,gagal=0,kunci_sampai=0 WHERE id=?", c.env.sandi(sandi), c.waktu, u.id);
  c.db.run('DELETE FROM sesi WHERE pengguna_id=?', u.id);
  audit({ ...c, user: muat(c.db, u) }, u.status === 'aktif' ? 'Mengatur ulang sandi' : 'Mengaktifkan akun', u.nama);
  if (duaAktif(c, u.id)) return { masuk_ulang: true }; // Sandi baru tidak melewati verifikasi dua langkah.
  return buatSesi(c, u, 'Aktivasi');
}
export function gantiSandi(c, { lama, baru }) {
  pastikan(!c.user.asal, 'Kembali ke akun Anda dulu untuk mengganti sandi.');
  const u = c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.id);
  pastikan(c.env.cocok(String(lama || ''), u.sandi), 'Kata sandi lama belum cocok.');
  cekSandi(baru); pastikan(lama !== baru, 'Kata sandi baru harus berbeda.');
  c.db.run('UPDATE pengguna SET sandi=?,sandi_diganti=? WHERE id=?', c.env.sandi(baru), c.waktu, u.id);
  c.db.run('DELETE FROM sesi WHERE pengguna_id=?', u.id);
  audit(c, 'Mengganti kata sandi', u.nama);
  return buatSesi(c, u, 'Ganti sandi');
}
// Kode aktivasi yang diserahkan langsung oleh Sekretaris (untuk anggota tanpa email atau bila email sistem belum diatur).
export function kodeKartu(c, penggunaId) {
  const u = c.db.get('SELECT p.*,a.nomor FROM pengguna p LEFT JOIN anggota a ON a.id=p.anggota_id WHERE p.id=?', penggunaId);
  pastikan(u, 'Pengguna tidak ditemukan.', 404);
  pastikan(u.id !== c.user.id, 'Kode untuk akun sendiri tidak bisa dibuat di sini.');
  pastikan(!c.env.suratAktif || !u.email, 'Akun ini punya email. Kode dikirim lewat halaman Aktifkan akun.');
  pastikan(u.status === 'belum_aktif' || c.user.peran === 'ketua', 'Mengatur ulang akun yang sudah aktif hanya bisa oleh Ketua.', 403);
  const kode = kirimKode({ ...c, env: { ...c.env, surat: null } }, u, 'aktivasi', null, 60 * 24 * 7);
  audit(c, 'Membuat kode aktivasi', u.nama);
  return { nama: u.nama, kenal: u.nomor || u.email, kode, berlaku_hari: 7 };
}

export function buatPengguna(c, { nama, email, peran, anggota_id = null, tenant_id = null, berlaku_sampai = null, sandi = null }) {
  const e = teks(email, 'Email', { wajib: false, maks: 120 });
  if (e) { pastikan(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e), 'Alamat email belum benar.'); pastikan(!c.db.get('SELECT 1 x FROM pengguna WHERE email=?', e), 'Email ini sudah dipakai akun lain.'); }
  pilih(peran, Object.keys(PERAN), 'Peran');
  if (berlaku_sampai) pastikan(tglSah(berlaku_sampai), 'Tanggal akhir akses belum benar.');
  return c.db.run('INSERT INTO pengguna(nama,email,sandi,peran,anggota_id,tenant_id,status,berlaku_sampai,dibuat) VALUES(?,?,?,?,?,?,?,?,?)', teks(nama, 'Nama', { maks: 100 }), e, sandi ? c.env.sandi(cekSandi(sandi)) : null, peran, anggota_id, tenant_id, sandi ? 'aktif' : 'belum_aktif', berlaku_sampai, c.waktu).id;
}
export function usulPengguna(c, d) {
  const isi = { aksi: d.aksi };
  if (d.aksi === 'tambah') {
    Object.assign(isi, { nama: teks(d.nama, 'Nama', { maks: 100 }), email: teks(d.email, 'Email', { maks: 120, wajib: false }), peran: pilih(d.peran, Object.keys(PERAN).filter((x) => !['anggota', 'tenant'].includes(x)), 'Peran'), berlaku_sampai: d.berlaku_sampai || null });
    if (isi.email) pastikan(!c.db.get('SELECT 1 x FROM pengguna WHERE email=?', isi.email), 'Email ini sudah dipakai akun lain.');
    if (isi.peran === 'auditor') pastikan(isi.berlaku_sampai, 'Akses auditor harus punya tanggal akhir.');
  } else {
    const u = c.db.get('SELECT * FROM pengguna WHERE id=?', d.id); pastikan(u, 'Pengguna tidak ditemukan.', 404);
    pastikan(u.id !== c.user.id, 'Peran atau akun sendiri tidak bisa diubah.');
    Object.assign(isi, { id: u.id, nama: u.nama });
    if (d.aksi === 'peran') { isi.peran = pilih(d.peran, Object.keys(PERAN).filter((x) => x !== 'tenant'), 'Peran'); pastikan(isi.peran !== 'anggota' || u.anggota_id, 'Akun ini tidak tertaut ke anggota.'); isi.dari = u.peran; }
    else if (d.aksi === 'nonaktif' || d.aksi === 'aktifkan') isi.dari = u.status;
    else throw new Galat('Perubahan tidak dikenal.');
  }
  const { id } = c.db.run("INSERT INTO usulan(jenis,isi,dasar) VALUES('pengguna',?,?)", JSON.stringify(isi), teks(d.dasar, 'Dasar perubahan', { maks: 200 }));
  const judul = { tambah: `Tambah pengguna ${isi.nama} sebagai ${PERAN[isi.peran]}`, peran: `Ubah peran ${isi.nama} menjadi ${PERAN[isi.peran]}`, nonaktif: `Nonaktifkan akun ${isi.nama}`, aktifkan: `Aktifkan lagi akun ${isi.nama}` }[d.aksi];
  return { persetujuan: ajukan(c, 'pengaturan', { ref: id, judul, rincian: { dasar: d.dasar } }) };
}
export function terapkanPengguna(c, isi) {
  if (isi.aksi === 'tambah') buatPengguna(c, isi);
  else if (isi.aksi === 'peran') { c.db.run('UPDATE pengguna SET peran=? WHERE id=?', isi.peran, isi.id); c.db.run('DELETE FROM sesi WHERE pengguna_id=?', isi.id); }
  else { c.db.run('UPDATE pengguna SET status=? WHERE id=?', isi.aksi === 'nonaktif' ? 'nonaktif' : (c.db.get('SELECT sandi FROM pengguna WHERE id=?', isi.id).sandi ? 'aktif' : 'belum_aktif'), isi.id); c.db.run('DELETE FROM sesi WHERE pengguna_id=?', isi.id); }
}
// ---------- Mode contoh dan penyiapan awal ----------
// Selama data contoh dipakai, akun penyiap boleh melihat aplikasi sebagai pengguna contoh mana pun.
export function jadiPeran(c, { id }) {
  const asal = c.user.asal || c.user.id, a = c.db.get('SELECT * FROM pengguna WHERE id=?', asal);
  pastikan(meta(c.db, 'contoh') === '1' && a?.penyiap, 'Hanya tersedia selama data contoh dipakai.', 403);
  const u = c.db.get("SELECT * FROM pengguna WHERE id=? AND status='aktif'", Number(id)); pastikan(u && (u.id === asal || /@contoh\.test$/.test(u.email || '')), 'Akun contoh tidak ditemukan.', 404);
  return buatSesi(c, u, 'Mode contoh', u.id === asal ? null : asal);
}
export const pengurusKosong = (c) => !c.db.get("SELECT 1 x FROM pengguna WHERE peran='ketua' AND status='aktif'");
export function tambahAwal(c, d) {
  pastikan(c.user.penyiap && meta(c.db, 'contoh') !== '1' && pengurusKosong(c), 'Pengguna baru lewat menu Pengaturan dan persetujuan Ketua.', 403);
  const peran = pilih(d.peran, ['ketua', 'bendahara', 'sekretaris', 'pengawas', 'petugas'], 'Peran'), id = buatPengguna(c, { nama: d.nama, email: d.email, peran });
  audit(c, 'Menambah pengguna saat penyiapan', d.nama, PERAN[peran]); return { id };
}
export { PENANGAN };
