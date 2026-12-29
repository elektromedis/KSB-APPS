// Semua alamat API dan siapa yang boleh memakainya. Hak akses dicek di sini, bukan di layar.
import { Galat, pastikan, tambahBulan, akhir4, rp, teks, uang, sha256, namaPeriode, bulat, pilih, akhirBulan } from './util.js';
import { konteks, PERAN, PENGURUS, KANTOR, PEMBACA, audit, bolehPutus, putuskan, tarikKembali, meta, aturMeta, param, saldoAkun, simpanBerkas, kunciPeriode, siapa, cekAudit, beriTahuPeran } from './inti.js';
import * as X from './akses.js';
import * as D from './dua.js';
import * as A from './anggota.js';
import * as P from './pinjaman.js';
import * as T from './usaha.js';
import * as K from './keuangan.js';
import * as R from './rapat.js';
import { LAPORAN, buatLaporan, posisi, JENIS_CAIR } from './laporan.js';
import { laporanPdf, laporanXlsx, akadPdf, buktiPdf, suratAnggotaPdf } from './cetak.js';
import { PARAMETER } from './skema.js';
import { ukuranJpeg } from './pdf.js';

const rute = [];
const def = (cara, jalur, boleh, fn, o = {}) => { const nm = []; rute.push({ cara, re: new RegExp('^' + jalur.replace(/:(\w+)/g, (_, n) => { nm.push(n); return '([^/]+)'; }) + '$'), nm, boleh, fn, jalur, ...o }); };
const G = (j, b, f, o) => def('GET', j, b, f, o), S = (j, b, f, o) => def('POST', j, b, f, o);
const BEBAS = { bebas: true }, SEMUA = null, UMUM = 'umum', ANG = (u) => !!u.anggota_id, AWAS = ['pengawas'], LIHAT = [...PENGURUS, 'pengawas', 'auditor'];
const pdf = (nama, isi) => ({ berkas: { nama: nama + '.pdf', tipe: 'application/pdf', isi } }), xls = (nama, isi) => ({ berkas: { nama: nama + '.xlsx', tipe: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', isi } });
const gambar = (t) => { if (!t?.startsWith('data:image/jpeg')) return null; const b = atob(t.slice(t.indexOf(',') + 1)), data = Uint8Array.from(b, (x) => x.charCodeAt(0)); return { data, ...ukuranJpeg(data) }; };
const cth = (c) => meta(c.db, 'contoh') === '1';

// ---------- Umum ----------
G('/keadaan', UMUM, (c) => ({ contoh: cth(c), surat: !!c.env.suratAktif, masuk: !!c.user, paket: c.db.all('SELECT nama,jasa_bp,plafon,tenor FROM paket WHERE aktif=1 ORDER BY id') }));
S('/masuk', UMUM, (c, p, b) => X.masuk(c, b), { laju: 'masuk' });
S('/masuk-kode', UMUM, (c, p, b) => X.masukKode(c, b), { laju: 'masuk' });
S('/aktivasi/minta', UMUM, (c, p, b) => X.mintaAktivasi(c, b), { laju: 'masuk' });
S('/aktivasi', UMUM, (c, p, b) => X.aktivasi(c, b), { laju: 'masuk' });
S('/keluar', SEMUA, (c, p, b, r) => { c.db.run('DELETE FROM sesi WHERE token=?', sha256(r.token || '')); audit(c, 'Keluar', siapa(c)); return { hapusSesi: true }; }, BEBAS);
S('/sandi', SEMUA, (c, p, b) => X.gantiSandi(c, b), { laju: 'masuk', ...BEBAS });
G('/dua', SEMUA, (c) => D.keadaanDua(c), BEBAS); S('/dua/mulai', SEMUA, (c, p, b) => D.mulaiDua(c, b), { laju: 'masuk', ...BEBAS }); S('/dua/aktifkan', SEMUA, (c, p, b, r) => D.aktifkanDua(c, b, r.token), { laju: 'masuk', ...BEBAS });
S('/dua/kode', SEMUA, (c, p, b) => D.kodeBaru(c, b), { laju: 'masuk' }); S('/dua/matikan', SEMUA, (c, p, b) => D.matikanDua(c, b), { laju: 'masuk' }); S('/pengguna/:id/lepas-dua', ['ketua'], (c, p, b) => D.lepasDua(c, +p.id, b.alasan));
// Cadangan terkunci: server hanya menyimpan kunci publik. Pekerjaan berkasnya ada di server/cadangan.mjs.
const KELOLA = (u) => !u.asal && (u.peran === 'ketua' || !!u.penyiap), OPSI = { pesan: 'Cadangan diatur oleh Ketua atau akun penyiap.' };
G('/cadangan', KELOLA, (c) => ({ kunci: JSON.parse(meta(c.db, 'kunci_cadangan', 'null')), daftar: c.env.cadangan?.daftar() || [], dua: D.duaAktif(c, c.user.id), disalin: meta(c.db, 'cadangan_disalin') }), OPSI);
S('/cadangan/kunci', KELOLA, (c, p, b) => { pastikan(c.env.cadangan?.sahPublik(b.publik), 'Kunci publik belum benar.'); const s = D.buktikan(c, b); if (s) return { gagal: s }; const lama = JSON.parse(meta(c.db, 'kunci_cadangan', 'null')); aturMeta(c.db, 'kunci_cadangan', JSON.stringify({ publik: b.publik, sidik: sha256(b.publik).slice(0, 8), dibuat: c.waktu, oleh: siapa(c) })); audit(c, lama ? 'Mengganti kunci cadangan' : 'Memasang kunci cadangan', 'Cadangan terkunci', `Sidik ${sha256(b.publik).slice(0, 8)}`); for (const r of PENGURUS) beriTahuPeran(c, r, lama ? 'Kunci cadangan diganti' : 'Kunci cadangan dipasang', `Oleh ${siapa(c)}. Cadangan berikutnya hanya bisa dibuka dengan kunci ini.`); return { cadangkan: true }; }, { laju: 'masuk', ...OPSI });
S('/cadangan/uji', KELOLA, (c) => { const k = JSON.parse(meta(c.db, 'kunci_cadangan', 'null')); pastikan(k, 'Kunci cadangan belum dipasang.'); return c.env.cadangan.tantangan(k.publik); }, OPSI);
S('/cadangan/buat', KELOLA, (c) => { pastikan(meta(c.db, 'kunci_cadangan'), 'Pasang kunci cadangan dulu.'); audit(c, 'Membuat cadangan terkunci', 'Manual'); return { cadangkan: true }; }, { laju: 'masuk', ...OPSI });
G('/cadangan/berkas/:nama', KELOLA, (c, p) => { pastikan(c.env.cadangan?.daftar().some((x) => x.nama === p.nama), 'Berkas cadangan tidak ditemukan.', 404); aturMeta(c.db, 'cadangan_disalin', c.waktu); audit(c, 'Mengunduh cadangan terkunci', p.nama); return { unduhCadangan: p.nama }; }, OPSI);
G('/saya', SEMUA, (c) => { const a = c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.asal || c.user.id); return { ...c.user, namaPeran: PERAN[c.user.peran], contoh: cth(c), surat: !!c.env.suratAktif, penyiap: !!a?.penyiap, menyamar: !!c.user.asal, kelola: KELOLA(c.user), dua: { aktif: D.duaAktif(c, c.user.id), wajib: D.harusAktifkan(c), pengurus: PENGURUS.includes(c.user.peran) }, siapkan: !!a?.penyiap && !cth(c) && X.pengurusKosong(c), kabar: c.db.get('SELECT COUNT(*) n FROM notifikasi WHERE pengguna_id=? AND dibaca=0', c.user.id).n, tunggu: c.db.get("SELECT COUNT(*) n FROM persetujuan WHERE status='menunggu' AND peran_kini=? AND (pembuat_id IS NULL OR pembuat_id<>?)", c.user.peran, c.user.id).n, tgl: c.tgl, waktu: c.waktu }; }, BEBAS);
G('/contoh/akun', SEMUA, (c) => { const a = c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.asal || c.user.id); pastikan(cth(c) && a?.penyiap, 'Hanya tersedia selama data contoh dipakai.', 403); return { akun: c.db.all("SELECT p.id,p.nama,p.peran,a.nomor FROM pengguna p LEFT JOIN anggota a ON a.id=p.anggota_id WHERE p.status='aktif' AND p.email LIKE '%@contoh.test' AND (p.peran<>'anggota' OR a.nomor IN('KSB-0009','KSB-0012','KSB-0020')) ORDER BY p.id").map((x) => ({ ...x, namaPeran: PERAN[x.peran] })), asal: a.id }; });
S('/contoh/jadi', SEMUA, (c, p, b) => X.jadiPeran(c, b));
S('/contoh/kosongkan', SEMUA, (c, p, b) => { const a = c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.asal || c.user.id); pastikan(cth(c) && a?.penyiap, 'Hanya akun penyiap yang bisa mengosongkan data contoh.', 403); pastikan(b.ketik === 'KOSONGKAN', 'Ketik KOSONGKAN untuk melanjutkan.'); return { kosongkan: a.id }; });
S('/siapkan', SEMUA, (c, p, b) => { const { id } = X.tambahAwal(c, b); return X.kodeKartu({ ...c, user: { ...c.user, peran: 'ketua' } }, id); });
G('/kabar', SEMUA, (c) => ({ kabar: c.db.all('SELECT * FROM notifikasi WHERE pengguna_id=? ORDER BY id DESC LIMIT 50', c.user.id) }));
S('/kabar/baca', SEMUA, (c) => { c.db.run('UPDATE notifikasi SET dibaca=1 WHERE pengguna_id=?', c.user.id); return {}; });
G('/pengumuman', SEMUA, (c) => ({ daftar: c.db.all('SELECT * FROM pengumuman ORDER BY id DESC LIMIT 60') }));
S('/pengumuman', PENGURUS, (c, p, b) => { R.umumkan(c, b); return {}; });
G('/berkas/:id', SEMUA, (c, p) => {
  const f = c.db.get('SELECT * FROM berkas WHERE id=?', +p.id); pastikan(f, 'Berkas tidak ditemukan.', 404); const u = c.user;
  pastikan((f.anggota_id && f.anggota_id === u.anggota_id) || (f.tenant_id && f.tenant_id === u.tenant_id) || f.oleh === u.id || LIHAT.includes(u.peran), 'Anda tidak boleh membuka berkas ini.', 403);
  const b = atob(f.isi.slice(f.isi.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return { berkas: { nama: f.nama, tipe: f.tipe, isi: a, tampil: true } };
});

// ---------- Portal anggota (juga untuk pengurus yang menjadi anggota) ----------
const iringan = (c, id) => c.db.all("SELECT b.*,s.periode,s.status,s.kode FROM siklus_baris b JOIN siklus s ON s.id=b.siklus_id WHERE b.anggota_id=? AND s.status<>'batal' ORDER BY s.periode DESC LIMIT 12", id).map((b) => ({ ...b, rincian: JSON.parse(b.rincian) }));
const pinjamanSaya = (c, id) => c.db.all('SELECT id FROM pinjaman WHERE anggota_id=? ORDER BY id DESC', id).map((x) => { const d = P.detailPinjaman(c, x.id); return { ...d, jadwal: undefined, berikut: d.jadwal.find((j) => j.bayar_pokok < j.pokok || j.bayar_jasa < j.jasa) || null, lewat: d.jadwal.filter((j) => j.tempo < c.tgl && (j.bayar_pokok < j.pokok || j.bayar_jasa < j.jasa)).length }; });
const rapatAktif = (c) => c.db.get("SELECT * FROM rapat WHERE status IN('diundang','registrasi') ORDER BY tgl LIMIT 1");
G('/a/beranda', ANG, (c) => { const id = c.user.anggota_id, a = A.dataAnggota(c, id), pj = pinjamanSaya(c, id), r = rapatAktif(c); return { anggota: a, saldo: a.saldo, potongan: P.potonganBulanan(c, id), iringan: iringan(c, id)[0] || null, pinjaman: pj.filter((x) => !['lunas', 'ditolak', 'dibatalkan'].includes(x.status)), pengumuman: c.db.all('SELECT * FROM pengumuman WHERE sampai IS NULL OR sampai>=? ORDER BY id DESC LIMIT 3', c.tgl), tunggakan: { wajib: c.db.get('SELECT COALESCE(SUM(nominal-dibayar),0) n FROM wajib_tagihan WHERE anggota_id=? AND tagih_sendiri=1', id).n, angsuran: c.db.get("SELECT COALESCE(SUM(g.pokok-g.bayar_pokok+g.jasa-g.bayar_jasa),0) n FROM angsuran g JOIN pinjaman p ON p.id=g.pinjaman_id WHERE p.anggota_id=? AND p.status='berjalan' AND (g.tagih_sendiri=1 OR (p.cara_bayar='sendiri' AND g.periode<=?))", id, c.tgl.slice(0, 7)).n }, rapat: r && { ...r, kode: undefined, saya: c.db.get('SELECT * FROM hadir WHERE rapat_id=? AND anggota_id=?', r.id, id) || null }, saldo_awal: a.saldo_awal_cek === 'belum', tgl_potong: param(c, 'tgl_potong') }; });
G('/a/simpanan', ANG, (c) => ({ saldo: A.saldo(c.db, c.user.anggota_id), iuran: param(c, 'simpanan_wajib'), rutin: c.db.get('SELECT sukarela_rutin n FROM anggota WHERE id=?', c.user.anggota_id).n, tunggakan: A.tunggakanWajib(c.db, c.user.anggota_id), mutasi: c.db.all('SELECT id,jenis,tgl,nominal,keterangan FROM simpanan WHERE anggota_id=? ORDER BY tgl DESC,id DESC LIMIT 400', c.user.anggota_id) }));
G('/a/kartu', ANG, (c, p, q) => pdf('Kartu simpanan', laporanPdf(buatLaporan(c, 'L05', { ...q, anggota: c.user.anggota_id }), c.env.logo)));
G('/a/pinjaman', ANG, (c) => ({ pinjaman: pinjamanSaya(c, c.user.anggota_id), paket: P.daftarPaket(c, c.user.anggota_id), batas: param(c, 'batas_total_pinjaman'), plafon: P.plafonBerlaku(c, c.user.anggota_id) || null, potongan: P.potonganBulanan(c, c.user.anggota_id), rekening: A.dataAnggota(c, c.user.anggota_id).rekening }));
const milik = (c, id) => { const x = P.detailPinjaman(c, +id); pastikan(x.anggota_id === c.user.anggota_id, 'Pinjaman ini bukan milik Anda.', 403); return x; };
G('/a/pinjaman/:id', ANG, (c, p) => milik(c, p.id));
S('/a/pinjaman', ANG, (c, p, b) => P.ajukanPinjaman(c, { ...b, sendiri: true }));
S('/a/pinjaman/:id/batal', ANG, (c, p) => { P.batalkanPinjaman(c, +p.id); return {}; });
G('/a/akad/:id', ANG, (c, p) => { milik(c, p.id); const k = c.db.get('SELECT * FROM akad WHERE pinjaman_id=?', +p.id); pastikan(k, 'Akad belum dibuat.', 404); return { ...k, isi: JSON.parse(k.isi), surat: !!c.env.suratAktif && !!c.user.email }; });
S('/a/akad/:id/kode', ANG, (c, p) => { milik(c, p.id); pastikan(c.env.suratAktif, 'Email sistem belum diatur. Pakai kata sandi.'); X.kirimKode(c, c.db.get('SELECT * FROM pengguna WHERE id=?', c.user.id), 'akad', +p.id); return {}; });
S('/a/akad/:id', ANG, (c, p, b) => P.tandaTangan(c, { ...b, pinjaman_id: +p.id }), { laju: 'masuk' });
S('/a/setor', ANG, (c, p, b) => A.setor(c, { ...b, sendiri: true }));
S('/a/tarik', ANG, (c, p, b) => A.tarikSukarela(c, { ...b, sendiri: true }));
S('/a/rutin', ANG, (c, p, b) => { const n = uang(b.nominal, 'Nominal rutin', { min: 0, maks: 10000000 }); pastikan(n % 10000 === 0, 'Nominal kelipatan Rp 10.000.'); c.db.run('UPDATE anggota SET sukarela_rutin=? WHERE id=?', n, c.user.anggota_id); audit(c, 'Mengubah sukarela rutin', siapa(c), rp(n)); return {}; });
S('/a/koreksi', ANG, (c, p, b) => { A.usulKoreksi(c, c.user.anggota_id, b); return {}; });
S('/a/saldo-awal', ANG, (c, p, b) => { A.cekSaldoAwal(c, b); beriTahuPeran(c, 'bendahara', 'Jawaban saldo awal', `${siapa(c)}: ${b.sesuai ? 'sesuai' : 'berbeda. ' + b.catatan}`, '/pengurus/anggota'); return {}; });
G('/a/keluar', ANG, (c) => A.hitungKeluar(c, c.user.anggota_id));
S('/a/keluar', ANG, (c, p, b) => A.ajukanKeluar(c, { ...b, sendiri: true }));
G('/a/riwayat', ANG, (c) => { const id = c.user.anggota_id; return { potongan: iringan(c, id), setoran: c.db.all('SELECT b.*,(SELECT alasan FROM persetujuan p WHERE p.jenis=\'setoran\' AND p.ref_id=b.id ORDER BY p.id DESC LIMIT 1) alasan FROM bukti_bayar b WHERE anggota_id=? ORDER BY id DESC LIMIT 60', id).map((x) => ({ ...x, untuk: A.TUJUAN[x.tujuan] })), tarik: c.db.all('SELECT * FROM tarik WHERE anggota_id=? ORDER BY id DESC LIMIT 30', id), cair: c.db.all("SELECT id,jenis,nominal,status,ref_transfer,waktu,dibuat FROM pencairan WHERE anggota_id=? ORDER BY id DESC LIMIT 40", id).map((x) => ({ ...x, untuk: JENIS_CAIR[x.jenis] })) }; });
G('/a/akun', ANG, (c) => ({ ...A.dataAnggota(c, c.user.anggota_id), email: c.user.email, dibuka: c.db.all('SELECT oleh,peran,alasan,waktu FROM akses_data WHERE anggota_id=? ORDER BY id DESC LIMIT 20', c.user.anggota_id), unitSemua: c.db.all('SELECT nama FROM unit_kerja ORDER BY nama').map((x) => x.nama) }));
G('/a/shu', ANG, (c) => { const id = c.user.anggota_id, th = +c.tgl.slice(0, 4), h = R.hitungShu(c, th), s = h.anggota.find((x) => x.anggota_id === id); return { ke: c.db.get('SELECT shu_ke k FROM anggota WHERE id=?', id).k, tahun: th, perkiraan: s || null, minBulan: h.minBulan, lalu: c.db.all("SELECT s.tahun,x.* FROM shu_anggota x JOIN shu s ON s.id=x.shu_id WHERE x.anggota_id=? AND s.status='dibagikan' ORDER BY s.tahun DESC", id) }; });
S('/a/shu', ANG, (c, p, b) => { c.db.run('UPDATE anggota SET shu_ke=? WHERE id=?', pilih(b.ke, ['sukarela', 'rekening'], 'Pilihan'), c.user.anggota_id); audit(c, 'Memilih tujuan SHU', siapa(c), b.ke); return {}; });
G('/a/rapat', ANG, (c) => ({ rapat: c.db.all("SELECT * FROM rapat WHERE status<>'disiapkan' ORDER BY id DESC LIMIT 5").map((r) => ({ ...r, kode: undefined, kuorum: R.kuorum(c, r), agenda: c.db.all('SELECT * FROM agenda WHERE rapat_id=? ORDER BY urut', r.id).map((g) => ({ ...g, ...(g.status === 'selesai' ? {} : { setuju: null, tidak: null, abstain: null }), sudah: !!c.db.get('SELECT 1 x FROM sudah_memilih WHERE agenda_id=? AND anggota_id=?', g.id, c.user.anggota_id) })), saya: c.db.get('SELECT * FROM hadir WHERE rapat_id=? AND anggota_id=?', r.id, c.user.anggota_id) || null })), jenis: c.db.get('SELECT jenis FROM anggota WHERE id=?', c.user.anggota_id).jenis }));
S('/a/rapat/rencana', ANG, (c, p, b) => { R.rencanaHadir(c, b); return {}; });
S('/a/rapat/hadir', ANG, (c, p, b) => { R.hadir(c, { id: b.id, kode: b.kode }); return {}; }, { laju: 'masuk' });
S('/a/rapat/suara', ANG, (c, p, b) => { R.pilihSuara(c, b); return {}; });

// ---------- Dasbor dan persetujuan ----------
G('/dasbor', PEMBACA, (c) => {
  const s = (k) => saldoAkun(c.db, k), kol = P.kolektibilitas(c), th = c.tgl.slice(0, 4), bln = []; for (let i = 5; i >= 0; i--) { const p = tambahBulan(c.tgl.slice(0, 7), -i), h = R.hasilUsaha(c, p + '-01', akhirBulan(p)); bln.push({ periode: p, nama: namaPeriode(p).slice(0, 3), pendapatan: h.pendapatan, beban: h.beban }); }
  const h = R.hasilUsaha(c, `${th}-01-01`, c.tgl), n = (q, ...a) => c.db.get(q, ...a).n;
  return { anggota: n("SELECT COUNT(*) n FROM anggota WHERE status='aktif'"), baru: n('SELECT COUNT(*) n FROM anggota WHERE substr(gabung,1,7)=?', c.tgl.slice(0, 7)), simpanan: s('3-1100') + s('3-1200') + s('2-1100'), pokok: s('3-1100'), wajib: s('3-1200'), sukarela: s('2-1100'), pinjaman: s('1-1300'), peminjam: kol.length, kas: s('1-1100') + s('1-1110') + s('1-1120'), bank: s('1-1200'), macet: kol.filter((x) => x.gol !== 'Lancar').reduce((a, x) => a + x.sisa, 0), nmacet: kol.filter((x) => x.gol !== 'Lancar').length, shu: h.bersih, bulan: bln, paket: P.daftarPaket(c).map((p) => ({ id: p.id, nama: p.nama, dana: p.dana, beredar: p.beredar })), menunggu: c.db.all("SELECT peran_kini peran,COUNT(*) n FROM persetujuan WHERE status='menunggu' GROUP BY 1").map((x) => ({ ...x, nama: PERAN[x.peran] })), siap: n("SELECT COUNT(*) n FROM pencairan WHERE status='siap'"), siklus: c.db.get("SELECT * FROM siklus WHERE status<>'batal' ORDER BY periode DESC LIMIT 1") || null, plafon: n('SELECT COUNT(*) n FROM plafon_gaji WHERE dijawab IS NULL'), akad: n("SELECT COUNT(*) n FROM akad WHERE status='perlu_cek'"), calon: n("SELECT COUNT(*) n FROM anggota WHERE status='calon'"), awas: n("SELECT COUNT(*) n FROM catatan_awas WHERE status='terbuka'"), jejak: PENGURUS.concat('pengawas', 'auditor').includes(c.user.peran) ? c.db.all('SELECT waktu,siapa,peran,aksi,objek FROM audit ORDER BY id DESC LIMIT 8') : [], seimbang: (() => { const x = posisi(c, c.tgl); return x.aset === x.kewajiban + x.ekuitas; })() };
});
const JENIS = { anggota_baru: 'Keanggotaan', anggota_keluar: 'Keanggotaan', koreksi_anggota: 'Keanggotaan', setoran: 'Setoran', tarik: 'Penarikan', pinjaman: 'Pinjaman', pencairan: 'Pencairan', potong_gaji: 'Potong gaji', pengeluaran: 'Pengeluaran', jurnal: 'Jurnal', tutup_kasir: 'Toko', opname: 'Toko', titipan: 'Titipan', kantin: 'Kantin', tenant_bayar: 'Tenant', shu: 'SHU', pengaturan: 'Pengaturan' };
const PEMUTUS = [...PENGURUS, 'pengawas'];
const kartuP = (c) => (p) => ({ ...p, kelompok: JENIS[p.jenis], rincian: JSON.parse(p.rincian), langkah: JSON.parse(p.langkah).map((l) => ({ ...l, nama: PERAN[l.peran], oleh_id: undefined })), halang: PEMUTUS.includes(c.user.peran) ? bolehPutus(c, p) : 'Hanya melihat.', milik: p.pembuat_id === c.user.id, giliran: p.status === 'menunggu' && p.peran_kini === c.user.peran && p.pembuat_id !== c.user.id, pembuat_id: undefined });
G('/persetujuan', [...PEMBACA, 'kasir', 'kantin'], (c, p, q) => { const luas = [...LIHAT].includes(c.user.peran), w = luas ? '1=1' : 'pembuat_id=' + c.user.id; return { menunggu: c.db.all(`SELECT * FROM persetujuan WHERE status='menunggu' AND ${w} ORDER BY id`).map(kartuP(c)), selesai: c.db.all(`SELECT * FROM persetujuan WHERE status<>'menunggu' AND ${w} ORDER BY selesai DESC,id DESC LIMIT 60`).map(kartuP(c)) }; });
S('/persetujuan/:id', PEMUTUS, (c, p, b) => putuskan(c, +p.id, b.setuju === true, b.alasan));
S('/persetujuan/:id/tarik', SEMUA, (c, p) => { tarikKembali(c, +p.id); return {}; });

// ---------- Keanggotaan ----------
G('/anggota', PEMBACA, (c, p, q) => ({ daftar: A.daftarAnggota(c, q), unit: c.db.all('SELECT nama FROM unit_kerja ORDER BY nama').map((x) => x.nama), pokok: param(c, 'simpanan_pokok'), wajib: param(c, 'simpanan_wajib') }));
S('/anggota', KANTOR, (c, p, b) => A.daftarkan(c, b));
S('/anggota/impor', ['bendahara', 'sekretaris'], (c, p, b) => A.imporSaldoAwal(c, b.baris));
S('/anggota/impor-pinjaman', ['bendahara'], (c, p, b) => P.imporPinjamanAwal(c, b.baris));
G('/anggota/cari', [...KANTOR, 'kasir'], (c, p, q) => ({ daftar: c.db.all("SELECT a.id,a.nomor,a.nama,u.nama unit FROM anggota a LEFT JOIN unit_kerja u ON u.id=a.unit_id WHERE a.status='aktif' AND (a.nomor LIKE ? OR a.nama LIKE ?) ORDER BY a.nomor LIMIT 12", `%${q.cari || ''}%`, `%${q.cari || ''}%`) }));
G('/anggota/:id', PEMBACA, (c, p) => { const a = A.dataAnggota(c, +p.id); return { ...a, pinjaman: pinjamanSaya(c, a.id), mutasi: c.db.all('SELECT jenis,tgl,nominal,keterangan FROM simpanan WHERE anggota_id=? ORDER BY tgl DESC,id DESC LIMIT 40', a.id), tunggakan: A.tunggakanWajib(c.db, a.id), plafon: P.plafonBerlaku(c, a.id) || null, dokumen: c.db.all('SELECT * FROM dokumen WHERE anggota_id=? ORDER BY id DESC', a.id), pengguna: c.db.get('SELECT id,status,peran,email IS NOT NULL ada_email FROM pengguna WHERE anggota_id=?', a.id) || null, keluarHitung: a.status === 'aktif' ? A.hitungKeluar(c, a.id) : null }; });
S('/anggota/:id/buka', [...PENGURUS, 'pengawas'], (c, p, b) => A.bukaDataLengkap(c, +p.id, b.alasan));
S('/anggota/:id/koreksi', KANTOR, (c, p, b) => { A.usulKoreksi(c, +p.id, b); return {}; });
S('/anggota/:id/keluar', KANTOR, (c, p, b) => A.ajukanKeluar(c, { ...b, anggota_id: +p.id }));
G('/anggota/:id/surat', PENGURUS, (c, p) => { const a = A.dataAnggota(c, +p.id); pastikan(a.nomor, 'Calon anggota belum punya nomor.'); audit(c, 'Mencetak surat keterangan', a.nama); return pdf('Surat keterangan ' + a.nomor, suratAnggotaPdf(a, c.db.get("SELECT nama FROM pengguna WHERE peran='ketua' AND status='aktif'")?.nama, c.env.logo, cth(c), c.tgl)); }, { tulis: 1 });
S('/pengguna/:id/kode', ['sekretaris', 'ketua'], (c, p) => X.kodeKartu(c, +p.id));
S('/setoran', KANTOR, (c, p, b) => A.setor(c, b));
S('/penarikan', KANTOR, (c, p, b) => A.tarikSukarela(c, b));

// ---------- Pinjaman, plafon, akad, pencairan ----------
G('/pinjaman', PEMBACA, (c) => ({ daftar: c.db.all('SELECT p.id,p.nomor,p.nominal,p.tenor,p.angsuran,p.cara_bayar,p.status,p.diajukan,p.dicairkan,p.konflik,a.nama,a.nomor no_anggota,k.nama paket FROM pinjaman p JOIN anggota a ON a.id=p.anggota_id JOIN paket k ON k.id=p.paket_id ORDER BY p.id DESC'), kolek: P.kolektibilitas(c), paket: P.daftarPaket(c) }));
G('/pinjaman/:id', PEMBACA, (c, p) => { const d = P.detailPinjaman(c, +p.id); return { ...d, cek: P.cekPlafon(c, d), persetujuan: c.db.all("SELECT * FROM persetujuan WHERE jenis='pinjaman' AND ref_id=?", d.id).map(kartuP(c)) }; });
S('/pinjaman', KANTOR, (c, p, b) => P.ajukanPinjaman(c, { ...b, sendiri: false }));
G('/akad', LIHAT, (c) => ({ daftar: c.db.all('SELECT k.id,k.pinjaman_id,k.nomor,k.tipe,k.status,k.waktu,k.berkas_id,k.verifikasi,a.nama,p.nominal FROM akad k JOIN pinjaman p ON p.id=k.pinjaman_id JOIN anggota a ON a.id=p.anggota_id ORDER BY k.id DESC') }));
G('/akad/:id/pdf', SEMUA, (c, p) => { const k = c.db.get('SELECT k.*,q.anggota_id FROM akad k JOIN pinjaman q ON q.id=k.pinjaman_id WHERE k.pinjaman_id=?', +p.id); pastikan(k, 'Akad tidak ditemukan.', 404); pastikan(k.anggota_id === c.user.anggota_id || LIHAT.includes(c.user.peran), 'Akad ini bukan milik Anda.', 403); return pdf('Akad ' + k.nomor.replace(/\//g, '-'), akadPdf(k, c.env.logo, cth(c), gambar(k.ttd))); });
S('/akad/:id/cek', ['sekretaris', 'ketua'], (c, p, b) => { P.cekAkad(c, { ...b, pinjaman_id: +p.id }); return {}; });
G('/plafon', PEMBACA, (c) => ({ terbuka: c.db.all('SELECT g.*,a.nama,a.nomor,p.nomor no_pinjaman,p.angsuran FROM plafon_gaji g JOIN anggota a ON a.id=g.anggota_id LEFT JOIN pinjaman p ON p.id=g.pinjaman_id WHERE g.dijawab IS NULL ORDER BY g.id'), perlu: c.db.all("SELECT p.id,p.nomor,p.angsuran,p.nominal,a.nama,a.nomor no_anggota,p.anggota_id,p.status,p.cara_bayar FROM pinjaman p JOIN anggota a ON a.id=p.anggota_id WHERE p.status='diajukan' AND p.cara_bayar='potong_gaji'").map((x) => ({ ...x, cek: P.cekPlafon(c, x) })), jawaban: c.db.all('SELECT g.*,a.nama,a.nomor FROM plafon_gaji g JOIN anggota a ON a.id=g.anggota_id WHERE g.dijawab IS NOT NULL ORDER BY g.dijawab DESC LIMIT 80').map((g) => ({ ...g, pakai: P.potonganBulanan(c, g.anggota_id).total })) , masa: param(c, 'masa_plafon_bulan') }));
S('/plafon', KANTOR, (c, p, b) => P.tanyaPlafon(c, b));
S('/plafon/:id', KANTOR, (c, p, b) => { P.jawabPlafon(c, { ...b, id: +p.id }); return {}; });
G('/pencairan', LIHAT, (c) => ({ daftar: c.db.all('SELECT x.*,a.bank,a.rek4,a.rek_nama,a.nomor FROM pencairan x LEFT JOIN anggota a ON a.id=x.anggota_id ORDER BY x.status=\'cair\',x.id DESC LIMIT 300').map((x) => ({ ...x, untuk: JENIS_CAIR[x.jenis], rekening: x.bank ? `${x.bank} ${akhir4(x.rek4)}` : null })), bank: saldoAkun(c.db, '1-1200'), batas: param(c, 'batas_cair_ketua') }));
S('/pencairan/:id', ['bendahara'], (c, p, b) => { P.cairkan(c, { ...b, id: +p.id }); return {}; });
S('/pencairan/:id/rekening', ['bendahara'], (c, p) => { const x = c.db.get("SELECT * FROM pencairan WHERE id=? AND status='siap'", +p.id); pastikan(x?.anggota_id, 'Pencairan ini tidak siap.'); const d = A.bukaDataLengkap(c, x.anggota_id, `Transfer ${JENIS_CAIR[x.jenis].toLowerCase()} ${rp(x.nominal)}`); return { rekening: d.rekening, atas_nama: d.rek_nama }; });
G('/pencairan/:id/bukti', SEMUA, (c, p) => { const x = c.db.get("SELECT x.*,a.bank,a.rek4 FROM pencairan x LEFT JOIN anggota a ON a.id=x.anggota_id WHERE x.id=? AND x.status='cair'", +p.id); pastikan(x, 'Bukti belum ada.', 404); pastikan(x.anggota_id === c.user.anggota_id && x.anggota_id || LIHAT.includes(c.user.peran), 'Bukan milik Anda.', 403); return pdf('Bukti pencairan ' + x.ref_transfer.replace(/[^\w-]/g, '-'), buktiPdf({ ...x, rekening: x.bank ? `${x.bank} ${akhir4(x.rek4)}` : null }, c.env.logo, cth(c), x.oleh)); });

// ---------- Potong gaji ----------
const siklusLengkap = (c, s) => ({ ...s, baris: c.db.all('SELECT b.*,a.nomor,a.nama,u.nama unit FROM siklus_baris b JOIN anggota a ON a.id=b.anggota_id LEFT JOIN unit_kerja u ON u.id=a.unit_id WHERE siklus_id=? ORDER BY a.nomor', s.id).map((b) => ({ ...b, rincian: JSON.parse(b.rincian) })), pilihan: P.TINDAK });
G('/potong', PEMBACA, (c) => { const d = c.db.all("SELECT s.*,(SELECT COUNT(*) FROM siklus_baris b WHERE b.siklus_id=s.id) n FROM siklus s WHERE status<>'batal' ORDER BY periode DESC"), a = d.find((x) => x.status !== 'ditutup'), akhir = d[0]?.periode; return { daftar: d, aktif: a ? siklusLengkap(c, a) : null, berikut: akhir ? tambahBulan(akhir, 1) : c.tgl.slice(0, 7), tgl_potong: param(c, 'tgl_potong') }; });
G('/potong/:id', PEMBACA, (c, p) => { const s = c.db.get('SELECT * FROM siklus WHERE id=?', +p.id); pastikan(s, 'Daftar tidak ditemukan.', 404); return siklusLengkap(c, s); });
G('/potong/:id/berkas', KANTOR, (c, p) => { const s = c.db.get('SELECT * FROM siklus WHERE id=?', +p.id); pastikan(s && !['menunggu', 'batal'].includes(s.status), 'Daftar belum disetujui Ketua.'); audit(c, 'Mengunduh daftar potong gaji', s.kode); return xls(s.kode, laporanXlsxPotong(siklusLengkap(c, s))); }, { tulis: 1 });
S('/potong', ['bendahara', 'petugas'], (c, p, b) => P.buatSiklus(c, b));
S('/potong/:id/kirim', ['bendahara', 'petugas'], (c, p) => { P.kirimSiklus(c, +p.id); return {}; });
S('/potong/:id/impor', ['bendahara', 'petugas'], (c, p, b) => { P.imporHasil(c, { ...b, id: +p.id }); return {}; });
S('/potong/tindak/:id', ['bendahara', 'petugas'], (c, p, b) => { P.tindakSelisih(c, { id: +p.id, tindak: b.tindak }); return {}; });
S('/potong/:id/tutup', ['bendahara'], (c, p) => { P.tutupSiklus(c, +p.id); return {}; });
import { buatXlsx } from './xlsx.js';
const laporanXlsxPotong = (s) => buatXlsx([{ nama: s.kode, lebar: [14, 32, 24, 14, 14, 14, 16, 16, 24], baris: [{ g: 1, s: ['nomor', 'nama', 'unit', 'wajib', 'sukarela', 'angsuran', 'total', 'terpotong', 'catatan'] }, ...s.baris.map((b) => ({ s: [b.nomor, b.nama, b.unit, b.wajib, b.sukarela, b.angsuran, b.total, b.terpotong ?? '', b.catatan || ''] }))] }]);

// ---------- Keuangan ----------
const UANG = ['bendahara', 'ketua', 'pengawas', 'auditor'];
G('/keuangan', UANG, (c) => ({ saldo: ['1-1100', '1-1110', '1-1120', '1-1200'].map((k) => ({ kode: k, nama: c.db.get('SELECT nama FROM akun WHERE kode=?', k).nama, saldo: saldoAkun(c.db, k) })), akunKeluar: K.AKUN_KELUAR.map((k) => ({ ...c.db.get('SELECT kode,nama FROM akun WHERE kode=?', k), saldo: k[0] === '2' ? saldoAkun(c.db, k) : null })), akun: c.db.all('SELECT * FROM akun ORDER BY kode'), pengeluaran: c.db.all('SELECT x.*,a.nama nama_akun FROM pengeluaran x JOIN akun a ON a.kode=x.akun ORDER BY x.id DESC LIMIT 100'), jurnal: c.db.all('SELECT j.*,(SELECT SUM(debit) FROM jurnal_baris b WHERE b.jurnal_id=j.id) nominal FROM jurnal j ORDER BY j.tgl DESC,j.id DESC LIMIT 150'), opname: c.db.all('SELECT * FROM kas_opname ORDER BY id DESC LIMIT 20'), rekon: c.db.all('SELECT * FROM rekon_bank ORDER BY id DESC LIMIT 20').map((r) => ({ ...r, pos: JSON.parse(r.pos) })), kunci: c.db.all('SELECT * FROM kunci_periode ORDER BY periode DESC'), pecahan: T.PECAHAN, bisaKunci: tambahBulan(c.tgl.slice(0, 7), -1) }));
G('/jurnal/:id', UANG, (c, p) => ({ ...c.db.get('SELECT * FROM jurnal WHERE id=?', +p.id), baris: c.db.all('SELECT b.akun,a.nama,b.debit,b.kredit FROM jurnal_baris b JOIN akun a ON a.kode=b.akun WHERE jurnal_id=? ORDER BY b.id', +p.id) }));
S('/pengeluaran', ['bendahara', 'petugas'], (c, p, b) => K.ajukanPengeluaran(c, b));
S('/jurnal', ['bendahara'], (c, p, b) => { K.usulJurnal(c, b); return {}; });
S('/kas-opname', ['bendahara'], (c, p, b) => K.catatKasOpname(c, b));
S('/rekon', ['bendahara'], (c, p, b) => { K.catatRekon(c, b); return {}; });
S('/kunci', ['bendahara', 'ketua'], (c, p, b) => { kunciPeriode(c, teks(b.periode, 'Bulan', { maks: 7 })); return {}; });

// ---------- Laporan ----------
const bolehL = (u, k) => LAPORAN[k][2].includes(u.peran);
G('/laporan', SEMUA, (c) => { const d = Object.entries(LAPORAN).filter(([k]) => bolehL(c.user, k)).map(([kode, [judul, kelompok, , pilih_]]) => ({ kode, judul, kelompok, pilih: pilih_ })); return { daftar: d, akun: d.some((x) => x.kode === 'L19') ? c.db.all('SELECT kode,nama FROM akun ORDER BY kode') : [], rapat: c.db.all('SELECT id,judul FROM rapat ORDER BY id DESC'), unduhan: LIHAT.includes(c.user.peran) ? c.db.all('SELECT * FROM unduhan ORDER BY id DESC LIMIT 15').map((x) => ({ ...x, judul: LAPORAN[x.kode]?.[0] || 'Semua laporan' })) : [] }; });
G('/laporan/semua/xlsx', LIHAT, (c, p, q) => { const ls = Object.entries(LAPORAN).filter(([k, d]) => bolehL(c.user, k) && !['anggota', 'pinjaman'].includes(d[3])).map(([k]) => buatLaporan(c, k, q)); c.db.run('INSERT INTO unduhan(kode,bentuk,oleh,waktu) VALUES(?,?,?,?)', 'SEMUA', 'Excel', siapa(c), c.waktu); audit(c, 'Mengunduh laporan', 'Semua laporan', 'Excel'); return xls('Laporan koperasi ' + c.tgl, laporanXlsx(ls)); }, { tulis: 1 });
G('/laporan/:kode', SEMUA, (c, p) => { pastikan(LAPORAN[p.kode], 'Laporan tidak dikenal.', 404); pastikan(bolehL(c.user, p.kode), 'Peran Anda tidak boleh membuka laporan ini.', 403); return buatLaporan(c, p.kode, arguments_q(c)); }, { q: 1 });
G('/laporan/:kode/:bentuk', SEMUA, (c, p, q) => { pastikan(LAPORAN[p.kode], 'Laporan tidak dikenal.', 404); pastikan(bolehL(c.user, p.kode), 'Peran Anda tidak boleh membuka laporan ini.', 403); pilih(p.bentuk, ['pdf', 'xlsx'], 'Bentuk'); const l = buatLaporan(c, p.kode, q); c.db.run('INSERT INTO unduhan(kode,bentuk,oleh,waktu) VALUES(?,?,?,?)', p.kode, p.bentuk === 'pdf' ? 'PDF' : 'Excel', siapa(c), c.waktu); audit(c, 'Mengunduh laporan', `${p.kode} ${l.judul}`, p.bentuk.toUpperCase()); return p.bentuk === 'pdf' ? pdf(`${p.kode} ${l.judul}`, laporanPdf(l, c.env.logo)) : xls(`${p.kode} ${l.judul}`, laporanXlsx(l)); }, { tulis: 1 });

// ---------- Arsip ----------
const JENIS_DOK = ['Berkas anggota', 'AD/ART', 'Surat keputusan', 'Perjanjian', 'Notulen', 'Laporan', 'Lainnya'];
G('/arsip', LIHAT, (c) => ({ jenis: JENIS_DOK.slice(1), daftar: c.db.all('SELECT d.*,b.nama berkas,b.ukuran,b.tipe,a.nama anggota,(SELECT 1 FROM dokumen x WHERE x.ganti_dari=d.id) diganti FROM dokumen d JOIN berkas b ON b.id=d.berkas_id LEFT JOIN anggota a ON a.id=d.anggota_id ORDER BY d.id DESC') }));
S('/arsip', PENGURUS, (c, p, b) => { const lama = b.ganti ? c.db.get('SELECT * FROM dokumen WHERE id=?', +b.ganti) : null; pastikan(!b.ganti || lama, 'Dokumen lama tidak ditemukan.'); const f = simpanBerkas(c, b.berkas), j = lama?.judul || teks(b.judul, 'Judul', { maks: 160 }); const r = c.db.run('INSERT INTO dokumen(jenis,judul,anggota_id,berkas_id,versi,ganti_dari,tgl,oleh) VALUES(?,?,?,?,?,?,?,?)', lama?.jenis || pilih(b.jenis, JENIS_DOK, 'Jenis dokumen'), j, lama?.anggota_id ?? null, f, (lama?.versi || 0) + 1, lama?.id ?? null, c.tgl, siapa(c)); audit(c, lama ? 'Mengganti versi dokumen' : 'Menyimpan dokumen', j); return r; });

// ---------- Rapat dan SHU ----------
G('/rapat', LIHAT, (c) => ({ rapat: c.db.all('SELECT * FROM rapat ORDER BY id DESC').map((r) => ({ ...r, kode: c.user.peran === 'sekretaris' ? r.kode : null, kuorum: R.kuorum(c, r), rencana: c.db.get("SELECT COALESCE(SUM(rencana='hadir'),0) hadir,COALESCE(SUM(rencana='tidak'),0) tidak FROM hadir WHERE rapat_id=?", r.id), agenda: c.db.all('SELECT g.*,(SELECT COUNT(*) FROM sudah_memilih s WHERE s.agenda_id=g.id) suara FROM agenda g WHERE rapat_id=? ORDER BY urut', r.id).map((g) => g.status === 'selesai' ? g : { ...g, setuju: null, tidak: null, abstain: null }), hadir: c.db.all('SELECT a.nomor,a.nama,h.waktu,h.rencana FROM hadir h JOIN anggota a ON a.id=h.anggota_id WHERE h.rapat_id=? AND h.waktu IS NOT NULL ORDER BY h.waktu DESC', r.id) })), baku: R.AGENDA_BAKU, hari: param(c, 'undangan_hari') }));
const SEK = ['sekretaris'];
S('/rapat', SEK, (c, p, b) => R.buatRapat(c, b)); S('/rapat/:id/jadwal', SEK, (c, p, b) => { R.ubahJadwal(c, { ...b, id: +p.id }); return {}; }); S('/rapat/:id/undang', SEK, (c, p) => { R.undang(c, +p.id); return {}; }); S('/rapat/:id/registrasi', SEK, (c, p) => { R.bukaRegistrasi(c, +p.id); return {}; });
S('/rapat/:id/hadir', SEK, (c, p, b) => { R.hadir(c, { id: +p.id, nomor: teks(b.nomor, 'Nomor anggota') }); return {}; }); S('/rapat/:id/selesai', SEK, (c, p, b) => { R.selesaiRapat(c, { ...b, id: +p.id }); return {}; });
S('/agenda/:id/mulai', SEK, (c, p) => { R.mulaiAgenda(c, +p.id); return {}; }); S('/agenda/:id/tutup', SEK, (c, p, b) => R.tutupAgenda(c, { ...b, id: +p.id }));
G('/shu', LIHAT, (c, p, q) => { const t = Number(q.tahun) || +c.tgl.slice(0, 4); return R.hitungShu(c, t); });
S('/shu', ['bendahara'], (c, p, b) => { R.ajukanShu(c, b.tahun); return {}; });

// ---------- Transparansi dan pengaturan ----------
G('/transparansi', LIHAT, (c) => ({ audit: cekAudit(c.db), jejak: c.db.all('SELECT * FROM audit ORDER BY id DESC LIMIT 200').map((x) => ({ ...x, sidik: x.sidik.slice(0, 10), sebelum: undefined })), akses: c.db.all('SELECT x.*,a.nama FROM akses_data x JOIN anggota a ON a.id=x.anggota_id ORDER BY x.id DESC LIMIT 60'), konflik: c.db.all('SELECT p.nomor,p.nominal,p.konflik,p.status,p.diajukan,a.nama FROM pinjaman p JOIN anggota a ON a.id=p.anggota_id WHERE p.konflik IS NOT NULL ORDER BY p.id DESC').concat(c.db.all("SELECT 'Pengeluaran' nomor,nominal,konflik,status,tgl diajukan,penerima nama FROM pengeluaran WHERE konflik IS NOT NULL ORDER BY id DESC")), cair: c.db.all("SELECT * FROM pencairan WHERE status='cair' ORDER BY waktu DESC LIMIT 100").map((x) => ({ ...x, untuk: JENIS_CAIR[x.jenis] })), catatan: c.db.all('SELECT * FROM catatan_awas ORDER BY status DESC,id DESC') }));
S('/awas', AWAS, (c, p, b) => { R.catatAwas(c, b); return {}; }); S('/awas/:id/tanggapi', PENGURUS, (c, p, b) => { R.tanggapiAwas(c, { ...b, id: +p.id }); return {}; }); S('/awas/:id/selesai', AWAS, (c, p) => { R.selesaiAwas(c, +p.id); return {}; });
G('/pengaturan', LIHAT, (c) => ({ parameter: Object.entries(PARAMETER).map(([k, p]) => { const r = c.db.get('SELECT * FROM parameter WHERE kunci=? AND berlaku<=? ORDER BY berlaku DESC,rowid DESC LIMIT 1', k, c.tgl); return { kunci: k, nama: p.nama, satuan: p.satuan, ...r, nilai: +r.nilai, riwayat: c.db.all('SELECT nilai,berlaku,dasar,oleh FROM parameter WHERE kunci=? ORDER BY berlaku DESC,rowid DESC', k) }; }), paket: c.db.all('SELECT * FROM paket ORDER BY id'), matriks: c.db.all('SELECT * FROM matriks ORDER BY id').map((m) => ({ ...m, langkah: JSON.parse(m.langkah) })), pengguna: c.db.all("SELECT p.id,p.nama,p.email,p.peran,p.status,p.berlaku_sampai,p.masuk_terakhir,a.nomor,(SELECT 1 FROM dua_langkah d WHERE d.pengguna_id=p.id AND d.aktif IS NOT NULL) dua FROM pengguna p LEFT JOIN anggota a ON a.id=p.anggota_id ORDER BY p.peran='anggota',p.peran,p.nama").map((u) => ({ ...u, namaPeran: PERAN[u.peran], email: u.email && ['ketua', 'sekretaris'].includes(c.user.peran) ? u.email : u.email ? 'terdaftar' : null })), peran: PERAN, surat: !!c.env.suratAktif }));
S('/pengaturan', PENGURUS, (c, p, b) => { K.usulAturan(c, b); return {}; });
S('/pengguna', PENGURUS, (c, p, b) => X.usulPengguna(c, b));

// ---------- Tenant ----------
G('/tenant', [...PEMBACA], (c) => ({ tenant: c.db.all('SELECT * FROM tenant ORDER BY kios'), tagihan: c.db.all('SELECT g.*,t.nama,t.kios FROM tagihan g JOIN tenant t ON t.id=g.tenant_id ORDER BY g.periode DESC,t.kios LIMIT 120'), omzet: c.db.all('SELECT o.*,t.nama,t.nilai FROM omzet o JOIN tenant t ON t.id=o.tenant_id ORDER BY o.periode DESC LIMIT 60'), bulan: c.tgl.slice(0, 7), tgl: c.tgl }));
S('/tenant', PENGURUS, (c, p, b) => T.tambahTenant(c, b)); S('/tenant/tagihan', ['bendahara', 'petugas'], (c, p, b) => T.terbitkanTagihan(c, b)); S('/tenant/omzet/:id', ['bendahara'], (c, p, b) => { T.cekOmzet(c, { id: +p.id, setuju: b.setuju === true }); return {}; }); S('/tenant/bayar/:id', ['petugas', 'sekretaris'], (c, p, b) => { T.bayarTenant(c, { ...b, id: +p.id }); return {}; });
G('/t/beranda', ['tenant'], (c) => { const t = c.db.get('SELECT * FROM tenant WHERE id=?', c.user.tenant_id); return { tenant: t, tagihan: c.db.all('SELECT * FROM tagihan WHERE tenant_id=? ORDER BY periode DESC', t.id), omzet: c.db.all('SELECT * FROM omzet WHERE tenant_id=? ORDER BY periode DESC', t.id), tgl: c.tgl, lalu: tambahBulan(c.tgl.slice(0, 7), -1) }; });
S('/t/bayar/:id', ['tenant'], (c, p, b) => { T.bayarTenant(c, { ...b, id: +p.id }); return {}; }); S('/t/omzet', ['tenant'], (c, p, b) => { T.laporOmzet(c, b); return {}; });

// ---------- Toko ----------
const TOKO = ['kasir'], TOKOL = ['kasir', 'bendahara', 'ketua', 'pengawas', 'auditor'];
G('/toko', TOKOL, (c) => { const s = T.shiftBuka(c); return { shift: s ? { ...s, ringkas: T.ringkasShift(c, s.id) } : null, barang: T.daftarBarang(c), kategori: T.KATEGORI, pecahan: T.PECAHAN, transaksi: c.db.all('SELECT p.*,a.nama anggota,s.kasir,s.status ss,s.kasir_id FROM penjualan p LEFT JOIN anggota a ON a.id=p.anggota_id JOIN shift s ON s.id=p.shift_id ORDER BY p.id DESC LIMIT 80').map((x) => ({ ...x, bisaBatal: x.status === 'sah' && x.ss === 'buka' && x.kasir_id === c.user.id, kasir_id: undefined })), shiftLalu: c.db.all("SELECT * FROM shift WHERE status<>'buka' ORDER BY id DESC LIMIT 20"), opname: c.db.all('SELECT * FROM opname ORDER BY id DESC LIMIT 10').map((o) => ({ ...o, baris: JSON.parse(o.baris) })), pasok: c.db.all("SELECT m.*,b.nama FROM stok_mutasi m JOIN barang b ON b.id=m.barang_id WHERE m.jenis='beli' ORDER BY m.id DESC LIMIT 30") }; });
S('/toko/buka', TOKO, (c, p, b) => T.bukaKasir(c, b)); S('/toko/jual', TOKO, (c, p, b) => T.jual(c, b)); S('/toko/batal/:id', TOKO, (c, p, b) => { T.batalJual(c, { ...b, id: +p.id }); return {}; }); S('/toko/tutup', TOKO, (c, p, b) => T.tutupKasir(c, b)); G('/toko/struk/:id', TOKOL, (c, p) => T.struk(c, +p.id));
S('/toko/barang', ['kasir', 'bendahara'], (c, p, b) => T.tambahBarang(c, b)); S('/toko/terima', ['kasir', 'bendahara'], (c, p, b) => T.terimaBarang(c, b)); S('/toko/margin', TOKO, (c, p, b) => { T.usulMargin(c, b); return {}; }); S('/toko/opname', TOKO, (c, p, b) => T.ajukanOpname(c, b));
G('/titipan', [...TOKOL, 'petugas'], (c) => ({ penitip: T.rekapTitipan(c), kategori: T.KATEGORI })); S('/titipan', ['kasir', 'petugas'], (c, p, b) => T.tambahPenitip(c, b)); S('/titipan/mutasi', ['kasir', 'petugas'], (c, p, b) => { T.mutasiTitipan(c, b); return {}; }); S('/titipan/barang', ['kasir', 'petugas'], (c, p, b) => { pastikan(b.penitip_id, 'Pilih penitip.'); return T.tambahBarang(c, b); }); S('/titipan/:id/bayar', ['kasir', 'petugas'], (c, p) => { T.ajukanTitipan(c, { penitip_id: +p.id }); return {}; });

// ---------- Kantin ----------
G('/kantin', ['kantin', 'bendahara', 'ketua', 'pengawas', 'auditor'], (c) => { const h = T.hariKantin(c); return { hari: h || { tgl: c.tgl, status: 'buka' }, ringkas: h ? T.ringkasKantin(c, h.id) : { penjualan: 0, tunai: 0, transfer: 0, hpp: 0, sisa_hpp: 0, porsi: 0, sisa: 0, siap: 0 }, menu: c.db.all('SELECT m.*,COALESCE(p.siap,0) siap,COALESCE(p.terjual,0) terjual,COALESCE(p.transfer,0) transfer FROM menu m LEFT JOIN kantin_porsi p ON p.menu_id=m.id AND p.hari_id=? WHERE m.aktif=1 ORDER BY m.kategori,m.nama', h?.id || 0), riwayat: c.db.all("SELECT * FROM kantin_hari WHERE status<>'buka' ORDER BY tgl DESC LIMIT 30"), bahan: saldoAkun(c.db, '1-1510') }; });
S('/kantin/porsi', ['kantin'], (c, p, b) => { T.porsiKantin(c, b); return {}; }); S('/kantin/menu', ['kantin'], (c, p, b) => { T.simpanMenu(c, b); return {}; }); S('/kantin/tutup', ['kantin'], (c, p, b) => { T.tutupKantin(c, b); return {}; });
S('/kantin/bahan', ['kantin'], (c, p, b) => K.ajukanPengeluaran(c, { ...b, akun: '1-1510' }));

function arguments_q(c) { return c.q; }
export const daftarRute = rute;
// Pelaksana satu permintaan. Kembaliannya { status, data } atau { status, berkas }.
export function layani({ db, env, cara, jalur, q = {}, b = {}, token, tokenPerangkat, perangkat }) {
  env = { ...env, contoh: meta(db, 'contoh') === '1' }; const kini = env.kini(), user = X.sesiDari(db, token, kini.getTime()), c = konteks(db, env, user, kini); c.q = q;
  const r = rute.find((x) => x.cara === cara && x.re.test(jalur));
  try {
    pastikan(r, 'Alamat tidak ditemukan.', 404);
    if (r.boleh !== UMUM) { pastikan(user, 'Sesi berakhir. Masuk lagi.', 401); if (typeof r.boleh === 'function') pastikan(r.boleh(user), r.pesan || 'Halaman ini untuk anggota.', 403); else if (r.boleh) pastikan(r.boleh.includes(user.peran), `Peran ${PERAN[user.peran]} tidak boleh melakukan ini.`, 403); if (!r.bebas) pastikan(!D.harusAktifkan(c), 'Aktifkan verifikasi dua langkah dulu di Keamanan akun.', 403); }
    const m = r.re.exec(jalur), p = Object.fromEntries(r.nm.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
    const isi = cara === 'GET' ? q : { ...(b && typeof b === 'object' ? b : {}), perangkat, tokenPerangkat };
    const h = db.tx(() => r.fn(c, p, isi, { token })) || {};
    if (h.berkas) return { status: 200, berkas: h.berkas }; if (h.gagal) return { status: h.status || 400, data: { pesan: h.gagal } }; return { status: 200, data: h };
  } catch (e) { if (e instanceof Galat) return { status: e.status, data: { pesan: e.message } }; env.catat?.(e, jalur); return { status: 500, data: { pesan: 'Ada kesalahan di server. Coba lagi, atau hubungi pengurus.' } }; }
}
export { ukuranJpeg, bulat };
