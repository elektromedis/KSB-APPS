// Verifikasi dua langkah: kode dari aplikasi autentikator (TOTP, RFC 6238) dan kode pemulihan sekali pakai.
import { pastikan, sha256, teks } from './util.js';
import { audit, beriTahu, beriTahuPeran, PENGURUS } from './inti.js';

const MENIT = 60e3, B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', HURUF = 'abcdefghjkmnpqrstuvwxyz23456789', JUMLAH = 10;
const baris = (c, id) => c.db.get('SELECT * FROM dua_langkah WHERE pengguna_id=?', id);
export const duaAktif = (c, id) => !!baris(c, id)?.aktif;
// Wajib untuk Ketua, Bendahara, dan Sekretaris begitu data contoh dikosongkan.
export const peranWajib = (c, peran) => PENGURUS.includes(peran) && !c.env.contoh;
export const harusAktifkan = (c) => !!c.user && !c.user.asal && peranWajib(c, c.user.peran) && !duaAktif(c, c.user.id);
const sidikKode = (k) => sha256('pemulihan:' + k), rapikan = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const sisaKode = (c, id) => c.db.get('SELECT COUNT(*) n FROM kode_pemulihan WHERE pengguna_id=? AND dipakai IS NULL', id).n;

// Lima kali salah mengunci akun 15 menit, sama seperti salah kata sandi.
export function catatSalah(c, u) {
  const g = (c.db.get('SELECT gagal FROM pengguna WHERE id=?', u.id).gagal || 0) + 1;
  c.db.run('UPDATE pengguna SET gagal=?,kunci_sampai=? WHERE id=?', g >= 5 ? 0 : g, g >= 5 ? c.kini.getTime() + 15 * MENIT : 0, u.id);
  if (g >= 5) { audit(c, 'Akun dikunci sementara', u.nama); beriTahu(c, u.id, 'Akun dikunci 15 menit', 'Ada 5 kali percobaan masuk dengan sandi atau kode yang salah.'); }
}
// Kode berlaku 30 detik. Satu langkah sebelum dan sesudahnya diterima, dan kode yang sama tidak bisa dipakai dua kali.
function cocokTotp(c, rahasia, kode, setelah) {
  const k = String(kode || '').replace(/\D/g, ''), t = Math.floor(c.kini.getTime() / 30e3); if (k.length !== 6) return 0;
  for (const x of [t, t - 1, t + 1]) if (x > setelah && c.env.totp(c.env.buka(rahasia), x) === k) return x;
  return 0;
}
// null bila cocok, teks kesalahan bila tidak. Pemanggil mengembalikan { gagal } supaya hitungan salah tetap tersimpan.
export function cekDua(c, u, kode) {
  const d = baris(c, u.id), k = rapikan(kode);
  if (/^\d{6}$/.test(k)) { const x = cocokTotp(c, d.rahasia, k, d.langkah); if (x) { c.db.run('UPDATE dua_langkah SET langkah=? WHERE pengguna_id=?', x, u.id); return null; } }
  else if (k.length === 10) {
    const r = c.db.get('SELECT id FROM kode_pemulihan WHERE pengguna_id=? AND kode=? AND dipakai IS NULL', u.id, sidikKode(k));
    if (r) { c.db.run('UPDATE kode_pemulihan SET dipakai=? WHERE id=?', c.waktu, r.id); const s = sisaKode(c, u.id); audit({ ...c, user: c.user || { ...u } }, 'Memakai kode pemulihan', u.nama, `Sisa ${s}`); beriTahu(c, u.id, 'Kode pemulihan dipakai', `Akun Anda dibuka dengan kode pemulihan. Sisa ${s} kode. Bila bukan Anda, segera ganti kata sandi.`, '/keamanan'); return null; }
  }
  catatSalah(c, u); return 'Kode belum cocok. Tunggu kode berikutnya di aplikasi, atau pakai kode pemulihan.';
}
// Membuktikan ulang pemilik akun sebelum perubahan keamanan.
export function buktikan(c, { sandi, kode }) {
  pastikan(!c.user.asal, 'Kembali ke akun Anda dulu.');
  const u = c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.id); pastikan(!(u.kunci_sampai > c.kini.getTime()), 'Akun dikunci sementara. Coba lagi 15 menit lagi.', 429);
  if (!c.env.cocok(String(sandi || ''), u.sandi)) { catatSalah(c, u); return 'Kata sandi belum cocok.'; }
  return duaAktif(c, u.id) ? cekDua(c, u, kode) : null;
}
function buatKode(c, id) {
  c.db.run('DELETE FROM kode_pemulihan WHERE pengguna_id=?', id); const hasil = [];
  for (let i = 0; i < JUMLAH; i++) { let k = ''; for (let j = 0; j < 10; j++) k += HURUF[c.env.acakAngka(HURUF.length)]; c.db.run('INSERT INTO kode_pemulihan(pengguna_id,kode) VALUES(?,?)', id, sidikKode(k)); hasil.push(k.slice(0, 5) + '-' + k.slice(5)); }
  return hasil;
}
export function keadaanDua(c) {
  const d = baris(c, c.user.id); return { aktif: d?.aktif || null, sisa: d?.aktif ? sisaKode(c, c.user.id) : 0, wajib: peranWajib(c, c.user.peran), wajibNanti: PENGURUS.includes(c.user.peran), menyamar: !!c.user.asal };
}
export function mulaiDua(c, b) {
  const salah = buktikan(c, b); if (salah) return { gagal: salah };
  let r = ''; for (let i = 0; i < 32; i++) r += B32[c.env.acakAngka(32)]; const u = c.user, sampai = c.kini.getTime() + 15 * MENIT;
  c.db.run('INSERT INTO dua_langkah(pengguna_id,baru,baru_sampai) VALUES(?,?,?) ON CONFLICT(pengguna_id) DO UPDATE SET baru=excluded.baru,baru_sampai=excluded.baru_sampai', u.id, c.env.tutup(r), sampai);
  const nama = String(u.email || c.db.get('SELECT nomor FROM anggota WHERE id=?', u.anggota_id)?.nomor || 'akun').replace(/[^\w@.-]/g, '').slice(0, 40);
  return { rahasia: r, uri: `otpauth://totp/KoperasiKSB:${nama}?secret=${r}&issuer=KoperasiKSB` };
}
export function aktifkanDua(c, { kode }, token) {
  pastikan(!c.user.asal, 'Kembali ke akun Anda dulu.'); const d = baris(c, c.user.id), t = c.kini.getTime();
  pastikan(d?.baru && d.baru_sampai > t, 'Waktu penyiapan habis. Mulai lagi dari awal.'); const x = cocokTotp(c, d.baru, kode, 0);
  pastikan(x, 'Kode belum cocok. Pastikan jam ponsel diatur otomatis, lalu isi kode yang sedang tampil.');
  c.db.run('UPDATE dua_langkah SET rahasia=baru,baru=NULL,baru_sampai=NULL,aktif=?,langkah=? WHERE pengguna_id=?', c.waktu, x, c.user.id);
  c.db.run('DELETE FROM sesi WHERE pengguna_id=? AND token<>?', c.user.id, sha256(token || '')); c.db.run('DELETE FROM perangkat WHERE pengguna_id=?', c.user.id);
  audit(c, d.aktif ? 'Mengganti ponsel verifikasi dua langkah' : 'Mengaktifkan verifikasi dua langkah', c.user.nama);
  beriTahu(c, c.user.id, d.aktif ? 'Ponsel verifikasi diganti' : 'Verifikasi dua langkah aktif', 'Bila bukan Anda yang melakukannya, segera hubungi Ketua.', '/keamanan');
  return { kode: buatKode(c, c.user.id) };
}
export function kodeBaru(c, b) { pastikan(duaAktif(c, c.user.id), 'Verifikasi dua langkah belum aktif.'); const s = buktikan(c, b); if (s) return { gagal: s }; audit(c, 'Membuat kode pemulihan baru', c.user.nama); return { kode: buatKode(c, c.user.id) }; }
const hapus = (c, id) => { c.db.run('DELETE FROM dua_langkah WHERE pengguna_id=?', id); c.db.run('DELETE FROM kode_pemulihan WHERE pengguna_id=?', id); };
export function matikanDua(c, b) {
  pastikan(duaAktif(c, c.user.id), 'Verifikasi dua langkah belum aktif.'); pastikan(!peranWajib(c, c.user.peran), 'Verifikasi dua langkah wajib untuk pengurus dan tidak bisa dimatikan.');
  const s = buktikan(c, b); if (s) return { gagal: s }; hapus(c, c.user.id); audit(c, 'Mematikan verifikasi dua langkah', c.user.nama); return {};
}
// Untuk pengurus yang kehilangan ponsel dan kode pemulihan. Setelah dilepas, ia masuk dengan sandi lalu memasang lagi.
export function lepasDua(c, id, alasan) {
  pastikan(id !== c.user?.id, 'Verifikasi untuk akun sendiri tidak bisa dilepas di sini.'); const u = c.db.get('SELECT * FROM pengguna WHERE id=?', id); pastikan(u, 'Pengguna tidak ditemukan.', 404); pastikan(duaAktif(c, id), 'Akun ini belum memakai verifikasi dua langkah.');
  const a = teks(alasan, 'Alasan', { maks: 200 }); hapus(c, id); c.db.run('DELETE FROM sesi WHERE pengguna_id=?', id); audit(c, 'Melepas verifikasi dua langkah', u.nama, a);
  beriTahu(c, id, 'Verifikasi dua langkah dilepas', `Alasan: ${a}. Pasang lagi saat masuk berikutnya.`, '/keamanan'); beriTahuPeran(c, 'pengawas', 'Verifikasi dua langkah dilepas', `Akun ${u.nama}. Alasan: ${a}`, '/pengurus/transparansi'); return {};
}
