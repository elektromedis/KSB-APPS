import { Galat, pastikan, sha256, tglDari, waktuDari, akhirBulan, rp } from './util.js';
import { SKEMA, SKEMA_TAMBAHAN, AKUN, PARAMETER, MATRIKS, VERSI_SKEMA } from './skema.js';

export const PERAN = {
  anggota: 'Anggota', petugas: 'Petugas', kasir: 'Kasir toko', kantin: 'Pengelola kantin', tenant: 'Tenant',
  sekretaris: 'Sekretaris', bendahara: 'Bendahara', ketua: 'Ketua', pengawas: 'Pengawas', auditor: 'Auditor',
};
export const PENGURUS = ['ketua', 'bendahara', 'sekretaris'];
export const KANTOR = [...PENGURUS, 'petugas'];
export const PEMBACA = [...KANTOR, 'pengawas', 'auditor'];

export function siapkanBasis(db) {
  db.exec(SKEMA + SKEMA_TAMBAHAN);
  if (!db.get('SELECT 1 x FROM akun LIMIT 1')) for (const a of AKUN) db.run('INSERT INTO akun VALUES(?,?,?,?)', ...a);
  if (!db.get('SELECT 1 x FROM matriks LIMIT 1')) for (const [j, n, d, l] of MATRIKS) db.run('INSERT INTO matriks(jenis,nama,di_atas,langkah) VALUES(?,?,?,?)', j, n, d, JSON.stringify(l));
  if (!db.get('SELECT 1 x FROM parameter LIMIT 1')) for (const [k, p] of Object.entries(PARAMETER)) db.run('INSERT INTO parameter VALUES(?,?,?,?,?,?)', k, p.nilai, '2021-01-01', p.dasar, 'Sistem', '2021-01-01 00:00:00');
  if (!db.get("SELECT 1 x FROM meta WHERE kunci='versi'")) db.run("INSERT INTO meta VALUES('versi',?)", String(VERSI_SKEMA));
}

// Konteks satu permintaan. Semua layanan menerima objek ini.
export function konteks(db, env, user, waktu) {
  const kini = waktu || env.kini();
  return { db, env, user, kini, tgl: tglDari(kini), waktu: waktuDari(kini) };
}
export const siapa = (c) => c.user ? c.user.nama : 'Sistem';

export function param(c, kunci, tgl = c.tgl) {
  const r = c.db.get('SELECT nilai FROM parameter WHERE kunci=? AND berlaku<=? ORDER BY berlaku DESC, rowid DESC LIMIT 1', kunci, tgl);
  return r ? Number(r.nilai) : Number(PARAMETER[kunci]?.nilai);
}
export const meta = (db, k, d = null) => db.get('SELECT nilai FROM meta WHERE kunci=?', k)?.nilai ?? d;
export const aturMeta = (db, k, v) => db.run('INSERT INTO meta VALUES(?,?) ON CONFLICT(kunci) DO UPDATE SET nilai=excluded.nilai', k, String(v));

// ---------- Jejak audit berantai ----------
const isiAudit = (r) => [r.waktu, r.siapa, r.peran, r.aksi, r.objek, r.rincian ?? '', r.sebelum].join('\u0001');
export function audit(c, aksi, objek, rincian) {
  const akhir = c.db.get('SELECT sidik FROM audit ORDER BY id DESC LIMIT 1');
  const r = { waktu: c.waktu, siapa: siapa(c), peran: c.user ? PERAN[c.user.peran] : 'Otomatis', aksi, objek, rincian: rincian == null ? null : typeof rincian === 'string' ? rincian : JSON.stringify(rincian), sebelum: akhir?.sidik || '0' };
  c.db.run('INSERT INTO audit(waktu,pengguna_id,siapa,peran,aksi,objek,rincian,sebelum,sidik) VALUES(?,?,?,?,?,?,?,?,?)', r.waktu, c.user?.id ?? null, r.siapa, r.peran, r.aksi, r.objek, r.rincian, r.sebelum, sha256(isiAudit(r)));
}
export function cekAudit(db) {
  let sebelum = '0', n = 0;
  for (const r of db.all('SELECT * FROM audit ORDER BY id')) {
    if (r.sebelum !== sebelum || sha256(isiAudit(r)) !== r.sidik) return { utuh: false, jumlah: n, rusak: r.id };
    sebelum = r.sidik; n++;
  }
  return { utuh: true, jumlah: n };
}

// ---------- Jurnal ----------
export function jurnal(c, { tgl = c.tgl, uraian, sumber, ref = null, manual = 0, baris }) {
  const isi = baris.filter((b) => b[1] || b[2]);
  const d = isi.reduce((s, b) => s + (b[1] || 0), 0), k = isi.reduce((s, b) => s + (b[2] || 0), 0);
  pastikan(d === k && d > 0, `Jurnal tidak seimbang (debit ${rp(d)}, kredit ${rp(k)}).`);
  const periode = tgl.slice(0, 7);
  pastikan(!c.db.get('SELECT 1 x FROM kunci_periode WHERE periode=?', periode), 'Bulan ini sudah dikunci. Catat di bulan yang masih terbuka.');
  pastikan(tgl <= c.tgl, 'Tanggal jurnal tidak boleh di masa depan.');
  const urut = c.db.get('SELECT COUNT(*) n FROM jurnal WHERE tgl BETWEEN ? AND ?', periode + '-01', periode + '-31').n + 1;
  const { id } = c.db.run('INSERT INTO jurnal(nomor,tgl,uraian,sumber,ref_id,manual,oleh,waktu) VALUES(?,?,?,?,?,?,?,?)', `JU-${periode.slice(2, 4)}${periode.slice(5)}-${String(urut).padStart(4, '0')}`, tgl, uraian, sumber, ref, manual, siapa(c), c.waktu);
  for (const [akun, db_, kr] of isi) {
    pastikan((db_ || 0) >= 0 && (kr || 0) >= 0, 'Nilai jurnal tidak boleh minus.');
    c.db.run('INSERT INTO jurnal_baris(jurnal_id,akun,debit,kredit) VALUES(?,?,?,?)', id, akun, db_ || 0, kr || 0);
  }
  return id;
}
export function saldoAkun(db, akun, sampai = '9999-12-31', dari = '0000-01-01') {
  const r = db.get('SELECT COALESCE(SUM(b.debit),0) d, COALESCE(SUM(b.kredit),0) k FROM jurnal_baris b JOIN jurnal j ON j.id=b.jurnal_id WHERE b.akun=? AND j.tgl BETWEEN ? AND ?', akun, dari, sampai);
  const a = db.get('SELECT normal FROM akun WHERE kode=?', akun);
  return a.normal === 'D' ? r.d - r.k : r.k - r.d;
}
export function kunciPeriode(c, periode) {
  pastikan(akhirBulan(periode) < c.tgl, 'Bulan yang belum berakhir belum bisa dikunci.');
  pastikan(!c.db.get('SELECT 1 x FROM kunci_periode WHERE periode=?', periode), 'Bulan ini sudah dikunci.');
  c.db.run('INSERT INTO kunci_periode VALUES(?,?,?)', periode, siapa(c), c.waktu);
  audit(c, 'Mengunci buku', periode);
}

// ---------- Pemberitahuan ----------
export function beriTahu(c, penggunaId, judul, isi, rute) {
  if (!penggunaId) return;
  c.db.run('INSERT INTO notifikasi(pengguna_id,judul,isi,rute,waktu) VALUES(?,?,?,?,?)', penggunaId, judul, isi || null, rute || null, c.waktu);
  const u = c.db.get('SELECT email,nama FROM pengguna WHERE id=?', penggunaId);
  if (u?.email) c.env.surat?.({ ke: u.email, judul: `Koperasi KSB: ${judul}`, isi: `Halo ${u.nama},\n\n${isi || judul}\n\nBuka aplikasi koperasi untuk melihat rinciannya.` });
}
export const beriTahuPeran = (c, peran, judul, isi, rute) => { for (const u of c.db.all("SELECT id FROM pengguna WHERE peran=? AND status='aktif'", peran)) if (u.id !== c.user?.id) beriTahu(c, u.id, judul, isi, rute); };
export const beriTahuAnggota = (c, anggotaId, judul, isi, rute) => beriTahu(c, c.db.get('SELECT id FROM pengguna WHERE anggota_id=?', anggotaId)?.id, judul, isi, rute);

// ---------- Persetujuan: pembuat dan penyetuju selalu orang berbeda ----------
export const PENANGAN = {};
const GANTI = { bendahara: ['ketua', 'sekretaris'], sekretaris: ['ketua', 'bendahara'], ketua: ['sekretaris', 'bendahara'], pengawas: ['ketua', 'sekretaris'] };
export function langkahUntuk(c, jenis, nominal, { konflik } = {}) {
  const a = c.db.get('SELECT langkah FROM matriks WHERE jenis=? AND di_atas<=? ORDER BY di_atas DESC LIMIT 1', jenis, Math.max(0, nominal - 1));
  pastikan(a, 'Aturan persetujuan belum ada.');
  let l = JSON.parse(a.langkah);
  if (konflik && !l.includes('pengawas')) l.push('pengawas');
  // Bila pembuat memegang peran penyetuju, langkahnya dialihkan ke pengurus lain.
  const p = c.user?.peran;
  if (l.includes(p)) {
    const pengganti = (GANTI[p] || ['ketua']).find((x) => !l.includes(x));
    l = pengganti ? l.map((x) => x === p ? pengganti : x) : l.filter((x) => x !== p);
  }
  return l;
}
export function ajukan(c, jenis, { ref = null, judul, rincian = {}, nominal = 0, konflik }) {
  const l = langkahUntuk(c, jenis, nominal, { konflik });
  const { id } = c.db.run('INSERT INTO persetujuan(jenis,ref_id,judul,rincian,nominal,pembuat_id,pembuat,dibuat,langkah,peran_kini) VALUES(?,?,?,?,?,?,?,?,?,?)', jenis, ref, judul, JSON.stringify(rincian), nominal, c.user?.id ?? null, `${siapa(c)}${c.user ? ` (${PERAN[c.user.peran]})` : ''}`, c.waktu, JSON.stringify(l.map((peran) => ({ peran }))), l[0]);
  audit(c, 'Mengajukan', judul, nominal ? rp(nominal) : null);
  beriTahuPeran(c, l[0], 'Menunggu persetujuan Anda', `${judul}${nominal ? ` sebesar ${rp(nominal)}` : ''}.`, '/pengurus/persetujuan');
  return id;
}
export function bolehPutus(c, p) {
  if (p.status !== 'menunggu') return 'Sudah diputuskan.';
  if (p.pembuat_id != null && p.pembuat_id === c.user.id) return 'Anda yang membuat catatan ini. Persetujuannya dari orang lain.';
  if (p.peran_kini !== c.user.peran) return `Menunggu ${PERAN[p.peran_kini]}.`;
  if (JSON.parse(p.langkah).some((x) => x.oleh_id === c.user.id)) return 'Anda sudah menyetujui langkah sebelumnya.';
  const r = JSON.parse(p.rincian);
  if (r.anggota_id && c.user.anggota_id === r.anggota_id) return 'Ini menyangkut data Anda sendiri. Persetujuannya dari orang lain.';
  return PENANGAN[p.jenis]?.halangan?.(c, p) || null;
}
export function putuskan(c, id, setuju, alasan) {
  const p = c.db.get('SELECT * FROM persetujuan WHERE id=?', id);
  pastikan(p, 'Persetujuan tidak ditemukan.', 404);
  const h = PENANGAN[p.jenis];
  if (setuju) {
    const halang = bolehPutus(c, p);
    pastikan(!halang, halang, 403);
  } else {
    pastikan(p.status === 'menunggu', 'Sudah diputuskan.');
    pastikan(p.peran_kini === c.user.peran && p.pembuat_id !== c.user.id, 'Penolakan hanya oleh penyetuju pada langkah ini.', 403);
    pastikan(alasan && alasan.trim().length >= 5, 'Tulis alasan penolakan, paling sedikit 5 huruf.');
  }
  const l = JSON.parse(p.langkah);
  Object.assign(l[p.posisi], { oleh: c.user.nama, oleh_id: c.user.id, waktu: c.waktu, putusan: setuju ? 'setuju' : 'tolak' });
  if (!setuju) {
    c.db.run("UPDATE persetujuan SET langkah=?,status='ditolak',alasan=?,selesai=?,peran_kini=NULL WHERE id=?", JSON.stringify(l), alasan.trim(), c.waktu, id);
    audit(c, 'Menolak', p.judul, alasan.trim());
    h?.tolak?.(c, p, alasan.trim());
    beriTahu(c, p.pembuat_id, 'Pengajuan ditolak', `${p.judul}. Alasan: ${alasan.trim()}`, null);
    return { status: 'ditolak' };
  }
  const lanjut = p.posisi + 1 < l.length;
  if (lanjut) {
    const b = l[p.posisi + 1].peran;
    c.db.run('UPDATE persetujuan SET langkah=?,posisi=posisi+1,peran_kini=? WHERE id=?', JSON.stringify(l), b, id);
    audit(c, 'Menyetujui (tahap ' + (p.posisi + 1) + ')', p.judul, p.nominal ? rp(p.nominal) : null);
    h?.tahap?.(c, p);
    beriTahuPeran(c, b, 'Menunggu persetujuan Anda', p.judul, '/pengurus/persetujuan');
    return { status: 'menunggu', berikut: PERAN[b] };
  }
  c.db.run("UPDATE persetujuan SET langkah=?,status='disetujui',selesai=?,peran_kini=NULL WHERE id=?", JSON.stringify(l), c.waktu, id);
  audit(c, 'Menyetujui', p.judul, p.nominal ? rp(p.nominal) : null);
  h?.setuju?.(c, p);
  if (p.pembuat_id !== c.user.id) beriTahu(c, p.pembuat_id, 'Disetujui', p.judul, null);
  return { status: 'disetujui' };
}
export function tarikKembali(c, id) {
  const p = c.db.get('SELECT * FROM persetujuan WHERE id=?', id);
  pastikan(p && p.pembuat_id === c.user.id, 'Hanya pembuatnya yang bisa menarik kembali.', 403);
  pastikan(p.status === 'menunggu', 'Sudah diputuskan.');
  c.db.run("UPDATE persetujuan SET status='ditarik',selesai=?,peran_kini=NULL WHERE id=?", c.waktu, id);
  PENANGAN[p.jenis]?.tolak?.(c, p, 'Ditarik oleh pembuatnya');
  audit(c, 'Menarik kembali', p.judul);
}

// ---------- Berkas ----------
const TIPE = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export function simpanBerkas(c, f, { anggota_id = null, tenant_id = null, wajib = true } = {}) {
  if (!f?.isi) { pastikan(!wajib, 'Berkas belum dipilih.'); return null; }
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(f.isi);
  pastikan(m && TIPE.includes(m[1]), 'Berkas harus foto (JPG, PNG, WebP) atau PDF.');
  const ukuran = Math.floor(m[2].length * 0.75);
  pastikan(ukuran <= 4 * 1024 * 1024, 'Berkas paling besar 4 MB.');
  const awal = { 'image/jpeg': '/9j/', 'image/png': 'iVBORw0KGgo', 'image/webp': 'UklGR', 'application/pdf': 'JVBERi' }[m[1]];
  pastikan(m[2].startsWith(awal), 'Isi berkas tidak cocok dengan jenisnya.');
  const nama = String(f.nama || 'berkas').replace(/[^\w .()-]/g, '_').slice(-80);
  return c.db.run('INSERT INTO berkas(nama,tipe,ukuran,isi,anggota_id,tenant_id,oleh,waktu) VALUES(?,?,?,?,?,?,?,?)', nama, m[1], ukuran, f.isi, anggota_id, tenant_id, c.user?.id ?? null, c.waktu).id;
}
export { Galat };
