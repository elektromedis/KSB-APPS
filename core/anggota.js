// Keanggotaan, simpanan, setoran, penarikan, pengunduran diri.
import { pastikan, teks, uang, pilih, tglSah, akhir4, samarEmail, rp, tambahBulan, namaPeriode } from './util.js';
import { audit, jurnal, param, ajukan, PENANGAN, simpanBerkas, beriTahuAnggota, siapa, PERAN, KANTOR, PEMBACA } from './inti.js';
import { buatPengguna } from './akses.js';
import { bayarAngsuran, sisaPinjaman, pelunasan } from './pinjaman.js';

export const saldo = (db, id) => {
  const s = { pokok: 0, wajib: 0, sukarela: 0 };
  for (const r of db.all('SELECT jenis,SUM(nominal) n FROM simpanan WHERE anggota_id=? GROUP BY jenis', id)) s[r.jenis] = r.n;
  return { ...s, total: s.pokok + s.wajib + s.sukarela };
};
const AKUN_SIMPANAN = { pokok: '3-1100', wajib: '3-1200', sukarela: '2-1100' };
export function catatSimpanan(c, anggota_id, jenis, nominal, keterangan, jurnal_id, tgl = c.tgl) {
  if (nominal) c.db.run('INSERT INTO simpanan(anggota_id,jenis,tgl,nominal,keterangan,jurnal_id) VALUES(?,?,?,?,?,?)', anggota_id, jenis, tgl, nominal, keterangan, jurnal_id);
}
// Bayar tagihan wajib dari yang paling lama; kelebihan dicatat untuk bulan berikutnya.
export function lunasiWajib(c, anggota_id, nominal) {
  let sisa = nominal;
  for (const t of c.db.all('SELECT * FROM wajib_tagihan WHERE anggota_id=? AND dibayar<nominal ORDER BY periode', anggota_id)) {
    const b = Math.min(sisa, t.nominal - t.dibayar); if (!b) break;
    c.db.run('UPDATE wajib_tagihan SET dibayar=dibayar+? WHERE id=?', b, t.id); sisa -= b;
  }
  const iuran = param(c, 'simpanan_wajib');
  let p = c.db.get('SELECT MAX(periode) p FROM wajib_tagihan WHERE anggota_id=?', anggota_id)?.p || tambahBulan(c.tgl.slice(0, 7), -1);
  while (sisa > 0) { p = tambahBulan(p, 1); const b = Math.min(sisa, iuran); c.db.run('INSERT INTO wajib_tagihan(anggota_id,periode,nominal,dibayar) VALUES(?,?,?,?)', anggota_id, p, iuran, b); sisa -= b; }
}
export const tunggakanWajib = (db, id) => db.get('SELECT COALESCE(SUM(nominal-dibayar),0) n FROM wajib_tagihan WHERE anggota_id=?', id).n;

export function dataAnggota(c, id, { lengkap = false } = {}) {
  const a = c.db.get('SELECT a.*,u.nama unit FROM anggota a LEFT JOIN unit_kerja u ON u.id=a.unit_id WHERE a.id=?', id);
  pastikan(a, 'Anggota tidak ditemukan.', 404);
  const p = c.db.get('SELECT id,status,peran,masuk_terakhir FROM pengguna WHERE anggota_id=?', id);
  const { rek_rahasia, ...x } = a;
  const r = { ...x, email: samarEmail(a.email), hp: a.hp ? akhir4(a.hp) : null, nik: a.nik4 ? '•••• •••• •••• ' + a.nik4 : null, rekening: a.bank ? `${a.bank} ${akhir4(a.rek4)}` : null, akun: p, saldo: saldo(c.db, id) };
  if (lengkap) Object.assign(r, { email: a.email, hp: a.hp, rekening: a.bank ? `${a.bank} ${rek_rahasia ? c.env.buka(rek_rahasia) : a.rek4}` : null, rek_nama: a.rek_nama });
  return r;
}
export function bukaDataLengkap(c, id, alasan) {
  teks(alasan, 'Alasan membuka data', { min: 5 });
  const d = dataAnggota(c, id, { lengkap: true });
  c.db.run('INSERT INTO akses_data(anggota_id,oleh,peran,alasan,waktu) VALUES(?,?,?,?,?)', id, c.user.nama, PERAN[c.user.peran], alasan.trim(), c.waktu);
  audit(c, 'Membuka data lengkap', d.nama, alasan.trim());
  beriTahuAnggota(c, id, 'Data Anda dibuka pengurus', `${c.user.nama} (${PERAN[c.user.peran]}): ${alasan.trim()}`, '/anggota/akun');
  return d;
}
export function daftarAnggota(c, { cari = '', status = '', unit = '' } = {}) {
  const q = `%${String(cari).trim()}%`;
  return c.db.all(`SELECT a.id,a.nomor,a.nama,a.jenis,a.status,a.gabung,a.nik4,a.rek4,a.bank,a.relasi,a.saldo_awal_cek,u.nama unit,p.status akun,p.id pengguna_id,
    (SELECT COALESCE(SUM(nominal),0) FROM simpanan s WHERE s.anggota_id=a.id) simpanan,(SELECT COALESCE(SUM(nominal-dibayar),0) FROM wajib_tagihan w WHERE w.anggota_id=a.id) tunggakan,
    (SELECT COUNT(*) FROM dokumen d WHERE d.anggota_id=a.id AND d.jenis='Berkas anggota') berkas
    FROM anggota a LEFT JOIN unit_kerja u ON u.id=a.unit_id LEFT JOIN pengguna p ON p.anggota_id=a.id
    WHERE (a.nama LIKE ? OR a.nomor LIKE ? OR u.nama LIKE ?) AND (?='' OR a.status=?) AND (?='' OR u.nama=?) ORDER BY a.status='calon' DESC, a.nomor`, q, q, q, status, status, unit, unit);
}
const unitId = (c, nama) => { const n = teks(nama, 'Unit kerja', { maks: 60 }); return c.db.get('SELECT id FROM unit_kerja WHERE nama=? COLLATE NOCASE', n)?.id ?? c.db.run('INSERT INTO unit_kerja(nama) VALUES(?)', n).id; };
const nomorBaru = (db) => { const n = db.get("SELECT MAX(CAST(substr(nomor,5) AS INTEGER)) n FROM anggota WHERE nomor LIKE 'KSB-%'").n || 0; return 'KSB-' + String(n + 1).padStart(4, '0'); };
function isian(c, d) {
  const nik4 = teks(d.nik4, '4 angka terakhir NIK', { wajib: false, maks: 4 });
  pastikan(!nik4 || /^\d{4}$/.test(nik4), 'Isi 4 angka terakhir NIK saja.');
  const rek = teks(d.rekening, 'Nomor rekening', { wajib: false, maks: 30 })?.replace(/\D/g, '');
  pastikan(!rek || (rek.length >= 6 && rek.length <= 20), 'Nomor rekening belum benar.');
  pastikan(!rek || d.bank, 'Nama bank belum diisi.');
  const email = teks(d.email, 'Email', { wajib: false, maks: 120 });
  pastikan(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Alamat email belum benar.');
  return { nama: teks(d.nama, 'Nama', { maks: 100 }), jenis: pilih(d.jenis || 'biasa', ['biasa', 'luar_biasa'], 'Jenis anggota'), unit_id: unitId(c, d.unit), nik4, email, hp: teks(d.hp, 'Nomor HP', { wajib: false, maks: 20 }), bank: teks(d.bank, 'Bank', { wajib: false, maks: 40 }), rek, rek_nama: teks(d.rek_nama || d.nama, 'Nama di rekening', { maks: 100 }), relasi: teks(d.relasi, 'Hubungan keluarga', { wajib: false, maks: 120 }) };
}
export function daftarkan(c, d) {
  const i = isian(c, d);
  if (i.email) pastikan(!c.db.get('SELECT 1 x FROM pengguna WHERE email=?', i.email), 'Email ini sudah dipakai akun lain.');
  const cara = pilih(d.pokok_cara, ['tunai', 'transfer'], 'Cara bayar simpanan pokok');
  pastikan(d.setuju === true, 'Calon anggota harus sudah menyetujui AD/ART.');
  const { id } = c.db.run('INSERT INTO anggota(nama,jenis,unit_id,nik4,email,hp,bank,rek_rahasia,rek4,rek_nama,relasi,pokok_cara,dibuat) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', i.nama, i.jenis, i.unit_id, i.nik4, i.email, i.hp, i.bank, i.rek ? c.env.tutup(i.rek) : null, i.rek?.slice(-4) ?? null, i.rek_nama, i.relasi, cara, c.waktu);
  if (d.berkas?.isi) { const b = simpanBerkas(c, d.berkas, { anggota_id: id }); c.db.run("INSERT INTO dokumen(jenis,judul,anggota_id,berkas_id,tgl,oleh) VALUES('Berkas anggota',?,?,?,?,?)", 'Formulir dan identitas ' + i.nama, id, b, c.tgl, siapa(c)); }
  ajukan(c, 'anggota_baru', { ref: id, judul: `Anggota baru ${i.nama}`, rincian: { anggota_id: id, unit: d.unit, pokok: param(c, 'simpanan_pokok'), cara, berkas: !!d.berkas?.isi }, nominal: 0 });
  return { id };
}
PENANGAN.anggota_baru = {
  setuju(c, p) {
    const a = c.db.get('SELECT * FROM anggota WHERE id=?', p.ref_id), nomor = nomorBaru(c.db), pokok = param(c, 'simpanan_pokok');
    c.db.run("UPDATE anggota SET status='aktif',nomor=?,gabung=? WHERE id=?", nomor, c.tgl, a.id);
    const j = jurnal(c, { uraian: `Simpanan pokok ${a.nama} (${nomor})`, sumber: 'simpanan', ref: a.id, baris: [[a.pokok_cara === 'tunai' ? '1-1100' : '1-1200', pokok, 0], ['3-1100', 0, pokok]] });
    catatSimpanan(c, a.id, 'pokok', pokok, 'Simpanan pokok saat mendaftar', j);
    if (!c.db.get('SELECT 1 x FROM pengguna WHERE anggota_id=?', a.id)) buatPengguna(c, { nama: a.nama, email: a.email, peran: 'anggota', anggota_id: a.id });
  },
  tolak(c, p) { c.db.run("UPDATE anggota SET status='ditolak' WHERE id=?", p.ref_id); },
};
export function usulKoreksi(c, id, d) {
  const a = c.db.get("SELECT * FROM anggota WHERE id=? AND status IN('aktif','proses_keluar')", id); pastikan(a, 'Anggota tidak ditemukan.', 404);
  const ubah = {};
  if (d.unit) ubah.unit = teks(d.unit, 'Unit kerja', { maks: 60 });
  if (d.email) { ubah.email = teks(d.email, 'Email', { maks: 120 }); pastikan(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ubah.email), 'Alamat email belum benar.'); pastikan(!c.db.get('SELECT 1 x FROM pengguna WHERE email=? AND (anggota_id IS NULL OR anggota_id<>?)', ubah.email, id), 'Email ini sudah dipakai akun lain.'); }
  if (d.hp) ubah.hp = teks(d.hp, 'Nomor HP', { maks: 20 });
  if (d.rekening) { const r = String(d.rekening).replace(/\D/g, ''); pastikan(r.length >= 6 && r.length <= 20, 'Nomor rekening belum benar.'); ubah.bank = teks(d.bank, 'Bank', { maks: 40 }); ubah.rek_rahasia = c.env.tutup(r); ubah.rek4 = r.slice(-4); ubah.rek_nama = teks(d.rek_nama || a.nama, 'Nama di rekening', { maks: 100 }); }
  if (d.relasi !== undefined && c.user.peran !== 'anggota') ubah.relasi = teks(d.relasi, 'Hubungan keluarga', { wajib: false, maks: 120 });
  pastikan(Object.keys(ubah).length, 'Belum ada yang diubah.');
  const u = c.db.run("INSERT INTO usulan(jenis,isi) VALUES('koreksi',?)", JSON.stringify({ id, ubah }));
  ajukan(c, 'koreksi_anggota', { ref: u.id, judul: `Koreksi data ${a.nama}`, rincian: { ...(c.user.anggota_id === id ? {} : { anggota_id: id }), ubah: Object.entries(ubah).filter(([k]) => k !== 'rek_rahasia').map(([k, v]) => `${{ rek4: 'rekening berakhir', rek_nama: 'nama rekening', hp: 'nomor HP', bank: 'bank', unit: 'unit', email: 'email', relasi: 'hubungan keluarga' }[k]}: ${v ?? '-'}`).join(', ') } });
  return {};
}
PENANGAN.koreksi_anggota = {
  setuju(c, p) {
    const { id, ubah } = JSON.parse(c.db.get('SELECT isi FROM usulan WHERE id=?', p.ref_id).isi);
    const { unit, ...lain } = ubah; if (unit) lain.unit_id = unitId(c, unit);
    for (const [k, v] of Object.entries(lain)) if (['unit_id', 'email', 'hp', 'bank', 'rek_rahasia', 'rek4', 'rek_nama', 'relasi'].includes(k)) c.db.run(`UPDATE anggota SET ${k}=? WHERE id=?`, v, id);
    if (lain.email) c.db.run('UPDATE pengguna SET email=? WHERE anggota_id=?', lain.email, id);
    c.db.run("UPDATE usulan SET status='diterapkan' WHERE id=?", p.ref_id);
  },
  tolak(c, p) { c.db.run("UPDATE usulan SET status='ditolak' WHERE id=?", p.ref_id); },
};

// ---------- Setoran ----------
export const TUJUAN = { wajib: 'Simpanan wajib', sukarela: 'Simpanan sukarela', angsuran: 'Angsuran pinjaman', pelunasan: 'Pelunasan pinjaman' };
export function setor(c, d) {
  const milik = c.user.peran === 'anggota' || d.sendiri === true;
  const anggota_id = milik ? c.user.anggota_id : Number(d.anggota_id);
  const a = c.db.get("SELECT * FROM anggota WHERE id=? AND status IN('aktif','proses_keluar')", anggota_id); pastikan(a, 'Anggota tidak ditemukan.', 404);
  const tujuan = pilih(d.tujuan, Object.keys(TUJUAN), 'Tujuan setoran'), cara = milik ? 'transfer' : pilih(d.cara, ['tunai', 'transfer'], 'Cara bayar');
  let nominal = uang(d.nominal, 'Nominal'), pinjaman_id = null;
  if (tujuan === 'angsuran' || tujuan === 'pelunasan') {
    const p = c.db.get("SELECT * FROM pinjaman WHERE id=? AND anggota_id=? AND status='berjalan'", Number(d.pinjaman_id), anggota_id); pastikan(p, 'Pilih pinjaman yang masih berjalan.');
    pinjaman_id = p.id; const l = pelunasan(c, p.id);
    if (tujuan === 'pelunasan') pastikan(nominal === l.total, `Nominal pelunasan hari ini ${rp(l.total)}.`);
    else pastikan(nominal <= sisaPinjaman(c.db, p.id).total, `Nominal melebihi sisa pinjaman.`);
  }
  if (tujuan === 'wajib') pastikan(nominal % param(c, 'simpanan_wajib') === 0 || nominal === tunggakanWajib(c.db, anggota_id), `Simpanan wajib dibayar kelipatan ${rp(param(c, 'simpanan_wajib'))}.`);
  const tgl = d.tgl && tglSah(d.tgl) && d.tgl <= c.tgl ? d.tgl : c.tgl;
  const berkas_id = simpanBerkas(c, d.berkas, { anggota_id, wajib: milik });
  const { id } = c.db.run('INSERT INTO bukti_bayar(anggota_id,tujuan,pinjaman_id,nominal,tgl,cara,berkas_id,oleh) VALUES(?,?,?,?,?,?,?,?)', anggota_id, tujuan, pinjaman_id, nominal, tgl, cara, berkas_id, siapa(c));
  ajukan(c, 'setoran', { ref: id, judul: `${TUJUAN[tujuan]} ${a.nama} (${a.nomor})`, nominal, rincian: { cara, tgl, berkas_id, ...(milik ? {} : { anggota_id }) } });
  return { id };
}
PENANGAN.setoran = {
  setuju(c, p) {
    const b = c.db.get('SELECT * FROM bukti_bayar WHERE id=?', p.ref_id), a = c.db.get('SELECT nama,nomor FROM anggota WHERE id=?', b.anggota_id), kas = b.cara === 'tunai' ? '1-1100' : '1-1200';
    if (b.tujuan === 'wajib' || b.tujuan === 'sukarela') {
      const j = jurnal(c, { uraian: `${TUJUAN[b.tujuan]} ${a.nama} (${b.cara})`, sumber: 'simpanan', ref: b.anggota_id, baris: [[kas, b.nominal, 0], [AKUN_SIMPANAN[b.tujuan], 0, b.nominal]] });
      catatSimpanan(c, b.anggota_id, b.tujuan, b.nominal, `Setor ${b.cara}`, j);
      if (b.tujuan === 'wajib') lunasiWajib(c, b.anggota_id, b.nominal);
    } else bayarAngsuran(c, b.pinjaman_id, b.nominal, { kas, uraian: `${TUJUAN[b.tujuan]} ${a.nama} (${b.cara})`, lunasi: b.tujuan === 'pelunasan' });
    c.db.run("UPDATE bukti_bayar SET status='diterima' WHERE id=?", b.id);
    beriTahuAnggota(c, b.anggota_id, 'Pembayaran diterima', `${TUJUAN[b.tujuan]} ${rp(b.nominal)} sudah dicatat.`, '/anggota/riwayat');
  },
  tolak(c, p) { c.db.run("UPDATE bukti_bayar SET status='ditolak' WHERE id=?", p.ref_id); },
};

// ---------- Penarikan sukarela ----------
export function tarikSukarela(c, d) {
  const anggota_id = d.sendiri || c.user.peran === 'anggota' ? c.user.anggota_id : Number(d.anggota_id);
  const a = c.db.get("SELECT * FROM anggota WHERE id=? AND status='aktif'", anggota_id); pastikan(a, 'Anggota tidak ditemukan.', 404);
  pastikan(a.rek4, 'Rekening pencairan belum terdaftar. Minta koreksi data dulu.');
  const nominal = uang(d.nominal, 'Nominal', { min: 10000 });
  const jalan = c.db.get("SELECT COALESCE(SUM(nominal),0) n FROM tarik WHERE anggota_id=? AND status IN('menunggu','disetujui')", anggota_id).n;
  pastikan(nominal <= saldo(c.db, anggota_id).sukarela - jalan, `Saldo sukarela yang bisa ditarik ${rp(saldo(c.db, anggota_id).sukarela - jalan)}.`);
  const { id } = c.db.run('INSERT INTO tarik(anggota_id,nominal,tgl) VALUES(?,?,?)', anggota_id, nominal, c.tgl);
  ajukan(c, 'tarik', { ref: id, judul: `Tarik sukarela ${a.nama} (${a.nomor})`, nominal, rincian: { rekening: `${a.bank} ${akhir4(a.rek4)}`, ...(c.user.anggota_id === anggota_id ? {} : { anggota_id }) } });
  return { id };
}
export function buatPencairan(c, { jenis, ref, anggota_id = null, penerima, nominal }) {
  const besar = nominal > param(c, 'batas_cair_ketua');
  const { id } = c.db.run('INSERT INTO pencairan(jenis,ref_id,anggota_id,penerima,nominal,status,dibuat) VALUES(?,?,?,?,?,?,?)', jenis, ref, anggota_id, penerima, nominal, besar ? 'menunggu' : 'siap', c.waktu);
  if (besar) ajukan({ ...c, user: null }, 'pencairan', { ref: id, judul: `Pencairan ke ${penerima}`, nominal, rincian: { anggota_id } });
  return id;
}
PENANGAN.pencairan = {
  setuju(c, p) { c.db.run("UPDATE pencairan SET status='siap' WHERE id=?", p.ref_id); },
  tolak(c, p) { const x = c.db.get('SELECT * FROM pencairan WHERE id=?', p.ref_id); c.db.run("UPDATE pencairan SET status='batal' WHERE id=?", p.ref_id); if (x.jenis === 'pinjaman') c.db.run("UPDATE pinjaman SET status='dibatalkan',alasan='Pencairan ditolak Ketua' WHERE id=?", x.ref_id); if (x.jenis === 'sukarela') c.db.run("UPDATE tarik SET status='ditolak' WHERE id=?", x.ref_id); },
};
PENANGAN.tarik = {
  setuju(c, p) { const t = c.db.get('SELECT t.*,a.nama FROM tarik t JOIN anggota a ON a.id=t.anggota_id WHERE t.id=?', p.ref_id); pastikan(t.nominal <= saldo(c.db, t.anggota_id).sukarela, 'Saldo sukarela sudah tidak cukup.'); c.db.run("UPDATE tarik SET status='disetujui' WHERE id=?", t.id); buatPencairan(c, { jenis: 'sukarela', ref: t.id, anggota_id: t.anggota_id, penerima: t.nama, nominal: t.nominal }); },
  tolak(c, p) { c.db.run("UPDATE tarik SET status='ditolak' WHERE id=?", p.ref_id); },
};

// ---------- Keluar ----------
export function hitungKeluar(c, id) {
  const s = saldo(c.db, id); const pinjaman = c.db.all("SELECT id,nomor FROM pinjaman WHERE anggota_id=? AND status='berjalan'", id).map((p) => ({ ...p, ...pelunasan(c, p.id) }));
  const utang = pinjaman.reduce((x, p) => x + p.total, 0);
  return { ...s, pinjaman, utang, kembali: s.total - utang };
}
export function ajukanKeluar(c, d) {
  const id = d.sendiri || c.user.peran === 'anggota' ? c.user.anggota_id : Number(d.anggota_id);
  const a = c.db.get("SELECT * FROM anggota WHERE id=? AND status='aktif'", id); pastikan(a, 'Anggota tidak ditemukan atau sedang diproses.', 404);
  pastikan(!c.db.get("SELECT 1 x FROM pinjaman WHERE anggota_id=? AND status IN('diajukan','disetujui','akad','siap_cair')", id), 'Masih ada pengajuan pinjaman yang diproses.');
  pastikan(!c.db.get("SELECT 1 x FROM tarik WHERE anggota_id=? AND status IN('menunggu','disetujui')", id), 'Masih ada penarikan sukarela yang diproses.');
  const alasan = teks(d.alasan, 'Alasan keluar', { min: 5 }), h = hitungKeluar(c, id);
  pastikan(h.kembali >= 0, `Sisa pinjaman melebihi simpanan sebesar ${rp(-h.kembali)}. Lunasi dulu kekurangannya.`);
  const r = c.db.run('INSERT INTO keluar(anggota_id,alasan,tgl,rincian,nominal) VALUES(?,?,?,?,?)', id, alasan, c.tgl, JSON.stringify(h), h.kembali);
  c.db.run("UPDATE anggota SET status='proses_keluar' WHERE id=?", id);
  ajukan(c, 'anggota_keluar', { ref: r.id, judul: `Anggota keluar ${a.nama} (${a.nomor})`, nominal: h.kembali, rincian: { alasan, simpanan: h.total, sisa_pinjaman: h.utang, ...(c.user.anggota_id === id ? {} : { anggota_id: id }) } });
  return h;
}
PENANGAN.anggota_keluar = {
  setuju(c, p) {
    const k = c.db.get('SELECT * FROM keluar WHERE id=?', p.ref_id), a = c.db.get('SELECT * FROM anggota WHERE id=?', k.anggota_id), h = hitungKeluar(c, a.id);
    pastikan(h.kembali >= 0, 'Sisa pinjaman kini melebihi simpanan.');
    if (h.total) {
      const j = jurnal(c, { uraian: `Pengembalian simpanan ${a.nama} (${a.nomor})`, sumber: 'keluar', ref: k.id, baris: [['3-1100', h.pokok, 0], ['3-1200', h.wajib, 0], ['2-1100', h.sukarela, 0], ['2-1600', 0, h.total]] });
      for (const s of ['pokok', 'wajib', 'sukarela']) catatSimpanan(c, a.id, s, -h[s], 'Dikembalikan karena keluar', j);
    }
    for (const q of h.pinjaman) bayarAngsuran(c, q.id, q.total, { kas: '2-1600', uraian: `Pinjaman ${a.nama} dilunasi dari simpanan`, lunasi: true });
    c.db.run("UPDATE keluar SET status='disetujui',rincian=?,nominal=? WHERE id=?", JSON.stringify(h), h.kembali, k.id);
    c.db.run("UPDATE anggota SET status='keluar',keluar=? WHERE id=?", c.tgl, a.id);
    c.db.run("UPDATE pengguna SET status='nonaktif' WHERE anggota_id=? AND peran='anggota'", a.id);
    if (h.kembali > 0) buatPencairan(c, { jenis: 'keluar', ref: k.id, anggota_id: a.id, penerima: a.nama, nominal: h.kembali });
  },
  tolak(c, p) { const k = c.db.get('SELECT anggota_id FROM keluar WHERE id=?', p.ref_id); c.db.run("UPDATE keluar SET status='ditolak' WHERE id=?", p.ref_id); c.db.run("UPDATE anggota SET status='aktif' WHERE id=?", k.anggota_id); },
};

// ---------- Saldo awal dari buku lama ----------
export function imporSaldoAwal(c, baris) {
  pastikan(Array.isArray(baris) && baris.length && baris.length <= 2000, 'Belum ada baris untuk diimpor.');
  const galat = [], siap = [];
  baris.forEach((b, i) => {
    try {
      const pokok = uang(b.pokok || 0, 'Simpanan pokok', { min: 0 }), wajib = uang(b.wajib || 0, 'Simpanan wajib', { min: 0 }), sukarela = uang(b.sukarela || 0, 'Simpanan sukarela', { min: 0 });
      if (b.gabung) pastikan(tglSah(b.gabung), 'Tanggal bergabung ditulis seperti 2024-03-15.');
      const nomor = teks(b.nomor, 'Nomor anggota', { wajib: false, maks: 20 })?.toUpperCase();
      pastikan(!nomor || !c.db.get('SELECT 1 x FROM anggota WHERE nomor=?', nomor), `Nomor ${nomor} sudah ada.`);
      pastikan(!nomor || !siap.some((x) => x.nomor === nomor), `Nomor ${nomor} ganda di berkas.`);
      const i2 = isian(c, b);
      pastikan(!i2.email || (!c.db.get('SELECT 1 x FROM pengguna WHERE email=?', i2.email) && !siap.some((x) => x.i.email?.toLowerCase() === i2.email.toLowerCase())), `Email ${i2.email} sudah dipakai.`);
      siap.push({ nomor, i: i2, pokok, wajib, sukarela, gabung: b.gabung || c.tgl });
    } catch (e) { galat.push(`Baris ${i + 2}: ${e.message}`); }
  });
  pastikan(!galat.length, galat.slice(0, 8).join('\n') + (galat.length > 8 ? `\ndan ${galat.length - 8} baris lain.` : ''));
  let total = 0;
  for (const s of siap) {
    const nomor = s.nomor || nomorBaru(c.db), i = s.i, t = s.pokok + s.wajib + s.sukarela; total += t;
    const { id } = c.db.run("INSERT INTO anggota(nomor,nama,jenis,unit_id,nik4,email,hp,bank,rek_rahasia,rek4,rek_nama,relasi,gabung,status,saldo_awal_cek,dibuat) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'aktif','belum',?)", nomor, i.nama, i.jenis, i.unit_id, i.nik4, i.email, i.hp, i.bank, i.rek ? c.env.tutup(i.rek) : null, i.rek?.slice(-4) ?? null, i.rek_nama, i.relasi, s.gabung, c.waktu);
    buatPengguna(c, { nama: i.nama, email: i.email, peran: 'anggota', anggota_id: id });
    if (t) {
      const j = jurnal(c, { uraian: `Saldo awal ${i.nama} (${nomor})`, sumber: 'saldo_awal', ref: id, baris: [['3-1900', t, 0], ['3-1100', 0, s.pokok], ['3-1200', 0, s.wajib], ['2-1100', 0, s.sukarela]] });
      for (const k of ['pokok', 'wajib', 'sukarela']) catatSimpanan(c, id, k, s[k], 'Saldo awal dari buku lama', j);
    }
  }
  audit(c, 'Mengimpor anggota dan saldo awal', `${siap.length} anggota`, rp(total));
  return { jumlah: siap.length, total };
}
export function cekSaldoAwal(c, { sesuai, catatan }) {
  const a = c.db.get('SELECT * FROM anggota WHERE id=?', c.user.anggota_id);
  pastikan(a?.saldo_awal_cek === 'belum', 'Saldo awal sudah pernah dijawab.');
  if (!sesuai) teks(catatan, 'Yang berbeda', { min: 5 });
  c.db.run('UPDATE anggota SET saldo_awal_cek=? WHERE id=?', sesuai ? 'sesuai' : 'berbeda: ' + catatan.trim(), a.id);
  audit(c, sesuai ? 'Menyatakan saldo awal sesuai' : 'Menyatakan saldo awal berbeda', a.nama, sesuai ? null : catatan.trim());
}
export { KANTOR, PEMBACA, namaPeriode };
