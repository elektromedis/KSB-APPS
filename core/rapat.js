// Rapat anggota, pemungutan suara, SHU, pengumuman, pengawasan.
import { pastikan, teks, bulat, pilih, rp, tglSah, selisihHari, tglPanjang, hariDari } from './util.js';
import { audit, jurnal, param, ajukan, PENANGAN, beriTahu, beriTahuAnggota, siapa, saldoAkun, PERAN } from './inti.js';
import { catatSimpanan, buatPencairan, saldo } from './anggota.js';

export const AGENDA_BAKU = [['08.00', 'Pembukaan dan pengesahan tata tertib', 'aklamasi', null], ['08.30', 'Laporan pertanggungjawaban Pengurus', 'voting', null], ['09.15', 'Laporan pertanggungjawaban Pengawas', 'aklamasi', null], ['09.45', 'Penggunaan dan pembagian SHU', 'voting', 'shu'], ['10.30', 'Rencana kerja dan RAPB', 'voting', null], ['11.45', 'Penutupan', 'aklamasi', null]];
export function buatRapat(c, d) {
  const jenis = pilih(d.jenis, ['RAT', 'RALB'], 'Jenis rapat'); pastikan(tglSah(d.tgl) && d.tgl >= c.tgl, 'Tanggal rapat belum benar.');
  const tahun = bulat(d.tahun, 'Tahun buku', { min: 2020, maks: 2100 });
  if (jenis === 'RAT') pastikan(d.tgl <= `${tahun + 1}-06-30`, `RAT tahun buku ${tahun} paling lambat bulan Juni ${tahun + 1} (AD Pasal 9 ayat 2).`);
  const { id } = c.db.run('INSERT INTO rapat(jenis,judul,tahun,tgl,jam,tempat,catatan) VALUES(?,?,?,?,?,?,?)', jenis, jenis === 'RAT' ? `Rapat Anggota Tahunan Tahun Buku ${tahun}` : `Rapat Anggota Luar Biasa ${tglPanjang(d.tgl)}`, tahun, d.tgl, teks(d.jam, 'Jam', { maks: 5 }), teks(d.tempat, 'Tempat', { maks: 120 }), d.kedua ? 'kedua' : null);
  const a = Array.isArray(d.agenda) && d.agenda.length ? d.agenda.map((x) => [x.jam || '', teks(x.judul, 'Judul agenda', { maks: 160 }), pilih(x.cara, ['aklamasi', 'voting'], 'Cara memutuskan'), x.topik === 'shu' ? 'shu' : null]) : AGENDA_BAKU;
  a.forEach((x, i) => c.db.run('INSERT INTO agenda(rapat_id,urut,jam,judul,cara,topik) VALUES(?,?,?,?,?,?)', id, i + 1, ...x)); audit(c, 'Menyiapkan rapat', `${jenis} ${tahun}`, `${d.tgl}, ${d.tempat}`); return { id };
}
const ambil = (c, id) => { const r = c.db.get('SELECT * FROM rapat WHERE id=?', id); pastikan(r, 'Rapat tidak ditemukan.', 404); return r; };
export function undang(c, id) {
  const r = ambil(c, id); pastikan(r.status === 'disiapkan', 'Undangan sudah dikirim.'); const h = param(c, 'undangan_hari'), sisa = selisihHari(c.tgl, r.tgl); pastikan(sisa >= h, `Undangan harus sampai paling lambat ${h} hari sebelum rapat (AD Pasal 7 ayat 5). Sisa ${sisa} hari, ubah tanggal rapat.`);
  c.db.run("UPDATE rapat SET status='diundang',diundang=? WHERE id=?", c.waktu, id);
  c.db.run('INSERT INTO pengumuman(judul,isi,jenis,tgl,sampai,oleh) VALUES(?,?,?,?,?,?)', r.judul, `${hariDari(r.tgl)}, ${tglPanjang(r.tgl)} pukul ${r.jam} di ${r.tempat}. Baca materi dan isi konfirmasi hadir di menu Rapat.`, 'rapat', c.tgl, r.tgl, siapa(c));
  for (const u of c.db.all("SELECT p.id FROM pengguna p JOIN anggota a ON a.id=p.anggota_id WHERE a.status='aktif'")) beriTahu(c, u.id, 'Undangan ' + r.judul, `${tglPanjang(r.tgl)} pukul ${r.jam}, ${r.tempat}.`, '/anggota/rapat'); audit(c, 'Mengirim undangan rapat', r.judul);
}
export function ubahJadwal(c, d) { const r = ambil(c, d.id); pastikan(r.status === 'disiapkan', 'Rapat yang sudah diundang tidak bisa diubah.'); pastikan(tglSah(d.tgl) && d.tgl >= c.tgl, 'Tanggal rapat belum benar.'); c.db.run('UPDATE rapat SET tgl=?,jam=?,tempat=? WHERE id=?', d.tgl, teks(d.jam, 'Jam', { maks: 5 }), teks(d.tempat, 'Tempat', { maks: 120 }), r.id); audit(c, 'Mengubah jadwal rapat', r.judul, `${d.tgl}, ${d.tempat}`); }
export const jumlahHadir = (c, id) => c.db.get("SELECT COUNT(*) n FROM hadir h JOIN anggota a ON a.id=h.anggota_id WHERE h.rapat_id=? AND h.waktu IS NOT NULL AND a.jenis='biasa'", id).n;
export function kuorum(c, r) { const dpt = r.dpt ?? c.db.get("SELECT COUNT(*) n FROM anggota WHERE status='aktif' AND jenis='biasa'").n, hadir = jumlahHadir(c, r.id), perlu = r.catatan === 'kedua' ? Math.ceil(dpt / 5) : Math.floor(dpt / 2) + 1; return { dpt, hadir, perlu, tercapai: hadir >= perlu }; }
export function bukaRegistrasi(c, id) {
  const r = ambil(c, id); pastikan(r.status === 'diundang', 'Kirim undangan dulu.'); pastikan(c.tgl >= r.tgl || c.env.contoh, 'Registrasi dibuka pada hari rapat.'); const H = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let k = ''; for (let i = 0; i < 6; i++) k += H[c.env.acakAngka(H.length)];
  c.db.run("UPDATE rapat SET status='registrasi',kode=?,dpt=(SELECT COUNT(*) FROM anggota WHERE status='aktif' AND jenis='biasa') WHERE id=?", k, id); audit(c, 'Membuka registrasi rapat', r.judul);
}
export function rencanaHadir(c, { id, rencana }) { const r = ambil(c, id); pastikan(['diundang', 'registrasi'].includes(r.status), 'Konfirmasi belum dibuka.'); pilih(rencana, ['hadir', 'tidak'], 'Pilihan'); c.db.run('INSERT INTO hadir(rapat_id,anggota_id,rencana) VALUES(?,?,?) ON CONFLICT(rapat_id,anggota_id) DO UPDATE SET rencana=excluded.rencana', id, c.user.anggota_id, rencana); }
export function hadir(c, { id, kode, nomor }) {
  const r = ambil(c, id); pastikan(r.status === 'registrasi', 'Registrasi belum dibuka atau rapat sudah selesai.'); let aid = c.user.anggota_id;
  if (nomor) { pastikan(c.user.peran === 'sekretaris', 'Hanya Sekretaris yang mencatat kehadiran orang lain.', 403); const a = c.db.get("SELECT id,nama FROM anggota WHERE nomor=? AND status='aktif'", String(nomor).trim().toUpperCase()); pastikan(a, 'Nomor anggota tidak ditemukan.'); aid = a.id; audit(c, 'Mencatat hadir', a.nama, r.judul); } else pastikan(String(kode || '').trim().toUpperCase() === r.kode, 'Kode hadir belum cocok. Lihat kode di layar aula.');
  pastikan(c.db.get("SELECT 1 x FROM anggota WHERE id=? AND status='aktif'", aid), 'Hanya anggota aktif.', 403); c.db.run('INSERT INTO hadir(rapat_id,anggota_id,waktu) VALUES(?,?,?) ON CONFLICT(rapat_id,anggota_id) DO UPDATE SET waktu=COALESCE(waktu,excluded.waktu)', id, aid, c.waktu);
}
export function mulaiAgenda(c, id) { const g = c.db.get('SELECT * FROM agenda WHERE id=?', id), r = ambil(c, g?.rapat_id); pastikan(r.status === 'registrasi', 'Rapat belum dibuka.'); pastikan(g.status === 'berikutnya', 'Agenda ini sudah dibahas.'); pastikan(!c.db.get("SELECT 1 x FROM agenda WHERE rapat_id=? AND status='berjalan'", r.id), 'Selesaikan agenda yang sedang berjalan dulu.'); const k = kuorum(c, r); pastikan(k.tercapai, `Kuorum belum tercapai: hadir ${k.hadir}, perlu ${k.perlu} dari ${k.dpt} anggota.`); c.db.run("UPDATE agenda SET status='berjalan' WHERE id=?", id); audit(c, 'Memulai agenda', g.judul); }
// Suara dihitung langsung ke jumlah. Yang disimpan hanya siapa yang sudah memilih, bukan pilihannya.
export function pilihSuara(c, { id, suara }) {
  const g = c.db.get("SELECT * FROM agenda WHERE id=? AND status='berjalan' AND cara='voting'", id); pastikan(g, 'Pemungutan suara belum dibuka atau sudah ditutup.'); const kol = pilih(suara, ['setuju', 'tidak', 'abstain'], 'Pilihan'); const a = c.db.get('SELECT * FROM anggota WHERE id=?', c.user.anggota_id);
  pastikan(a?.status === 'aktif' && a.jenis === 'biasa', 'Hak suara hanya untuk anggota biasa (ART Pasal 13 ayat 4).', 403); pastikan(c.db.get('SELECT 1 x FROM hadir WHERE rapat_id=? AND anggota_id=? AND waktu IS NOT NULL', g.rapat_id, a.id), 'Catat kehadiran Anda dulu.', 403); pastikan(!c.db.get('SELECT 1 x FROM sudah_memilih WHERE agenda_id=? AND anggota_id=?', id, a.id), 'Anda sudah memilih. Satu anggota satu suara.');
  c.db.run('INSERT INTO sudah_memilih VALUES(?,?)', id, a.id); c.db.run(`UPDATE agenda SET ${kol}=${kol}+1 WHERE id=?`, id);
}
export function tutupAgenda(c, { id, hasil, catatan }) {
  const g = c.db.get("SELECT * FROM agenda WHERE id=? AND status='berjalan'", id); pastikan(g, 'Agenda ini tidak sedang berjalan.'); const n = jumlahHadir(c, g.rapat_id); let h;
  if (g.cara === 'voting') h = g.setuju > n / 2 ? 'disetujui' : 'tidak disetujui'; else h = pilih(hasil, ['disetujui', 'tidak disetujui'], 'Hasil');
  c.db.run("UPDATE agenda SET status='selesai',hasil=?,catatan=? WHERE id=?", h, teks(catatan, 'Catatan', { wajib: false, maks: 1000 }), id); audit(c, 'Menutup agenda', g.judul, g.cara === 'voting' ? `Setuju ${g.setuju}, tidak ${g.tidak}, abstain ${g.abstain}, hadir ${n}: ${h}` : h); return { hasil: h };
}
export function selesaiRapat(c, { id, pimpinan, sekretaris }) { const r = ambil(c, id); pastikan(r.status === 'registrasi', 'Rapat belum berjalan.'); pastikan(!c.db.get("SELECT 1 x FROM agenda WHERE rapat_id=? AND status<>'selesai'", id), 'Masih ada agenda yang belum selesai.'); c.db.run("UPDATE rapat SET status='selesai',pimpinan=?,sekretaris=?,kode=NULL WHERE id=?", teks(pimpinan, 'Pimpinan sidang', { maks: 80 }), teks(sekretaris, 'Sekretaris sidang', { maks: 80 }), id); audit(c, 'Menyelesaikan rapat', r.judul); }

// ---------- SHU ----------
export const POS_SHU = [['shu_cadangan', 'Dana cadangan', '3-1300'], ['shu_anggota', 'Dana anggota', null], ['shu_pengurus', 'Dana pengurus', '2-1410'], ['shu_sosial', 'Dana sosial', '2-1440'], ['shu_karyawan', 'Dana karyawan', '2-1430'], ['shu_pengawas', 'Dana pengawas', '2-1420']];
export function hasilUsaha(c, dari, sampai) { let pend = 0, beban = 0; const r = c.db.all("SELECT a.kode,a.nama,a.kelompok,SUM(b.debit) d,SUM(b.kredit) k FROM jurnal_baris b JOIN jurnal j ON j.id=b.jurnal_id JOIN akun a ON a.kode=b.akun WHERE substr(a.kode,1,1) IN('4','5','6') AND j.sumber<>'tutup_buku' AND j.tgl BETWEEN ? AND ? GROUP BY a.kode ORDER BY a.kode", dari, sampai).map((x) => { const n = x.kode[0] === '4' ? x.k - x.d : x.d - x.k; if (x.kode[0] === '4') pend += n; else beban += n; return { kode: x.kode, nama: x.nama, kelompok: x.kelompok, nilai: n }; }); return { baris: r, pendapatan: pend, beban, bersih: pend - beban }; }
export function hitungShu(c, tahun) {
  const jadi = c.db.get('SELECT * FROM shu WHERE tahun=?', tahun), h = hasilUsaha(c, `${tahun}-01-01`, `${tahun}-12-31`), bersih = jadi ? jadi.bersih : h.bersih, dasar = Math.max(0, bersih);
  const alokasi = jadi ? JSON.parse(jadi.alokasi) : POS_SHU.map(([k, nama, akun]) => ({ k, nama, akun, persen: param(c, k), nominal: Math.floor(dasar * param(c, k) / 100) })); if (!jadi) alokasi[0].nominal += dasar - alokasi.reduce((s, x) => s + x.nominal, 0);
  const dana = alokasi[1].nominal, pB = param(c, 'shu_jasa_pembelian'), untukUsaha = Math.floor(dana * pB / 100), untukSimpanan = dana - untukUsaha, minBulan = param(c, 'shu_min_bulan'), akhir = `${tahun}-12-31`; let anggota;
  if (jadi?.status === 'dibagikan') anggota = c.db.all('SELECT s.*,a.nama,a.nomor FROM shu_anggota s JOIN anggota a ON a.id=s.anggota_id WHERE shu_id=? ORDER BY a.nomor', jadi.id);
  else {
    const batas = new Date(akhir + 'T00:00:00Z'); batas.setUTCMonth(batas.getUTCMonth() - minBulan); const b = batas.toISOString().slice(0, 10);
    anggota = c.db.all("SELECT a.id anggota_id,a.nama,a.nomor,a.gabung,a.shu_ke ke,(SELECT COALESCE(SUM(nominal),0) FROM simpanan s WHERE s.anggota_id=a.id AND s.jenis IN('pokok','wajib') AND s.tgl<=?) dasar_simpanan,(SELECT COALESCE(SUM(total),0) FROM penjualan p WHERE p.anggota_id=a.id AND p.status='sah' AND p.tgl BETWEEN ? AND ?) dasar_usaha FROM anggota a WHERE a.status IN('aktif','proses_keluar') AND a.gabung<=? ORDER BY a.nomor", akhir, `${tahun}-01-01`, akhir, b);
    const S = anggota.reduce((s, x) => s + x.dasar_simpanan, 0), U = anggota.reduce((s, x) => s + x.dasar_usaha, 0); for (const a of anggota) { a.jasa_simpanan = S ? Math.floor(untukSimpanan * a.dasar_simpanan / S) : 0; a.jasa_usaha = U ? Math.floor(untukUsaha * a.dasar_usaha / U) : 0; a.total = a.jasa_simpanan + a.jasa_usaha; }
  }
  const terbagi = anggota.reduce((s, x) => s + x.total, 0);
  const agenda = c.db.get("SELECT g.*,r.tgl,r.status rs FROM agenda g JOIN rapat r ON r.id=g.rapat_id WHERE g.topik='shu' AND r.tahun=? AND g.status='selesai' ORDER BY g.id DESC LIMIT 1", tahun);
  return { tahun, bersih, pendapatan: h.pendapatan, beban: h.beban, alokasi, untukUsaha, untukSimpanan, anggota, terbagi, sisa: dana - terbagi, status: jadi?.status || 'perkiraan', sah: agenda?.hasil === 'disetujui', agenda: agenda ? { judul: agenda.judul, hasil: agenda.hasil, tgl: agenda.tgl } : null, minBulan };
}
export function ajukanShu(c, tahun) {
  tahun = bulat(tahun, 'Tahun', { min: 2020, maks: 2100 }); pastikan(c.tgl > `${tahun}-12-31` || c.env.contoh, 'Tahun buku belum berakhir.'); const h = hitungShu(c, tahun); pastikan(h.status === 'perkiraan', 'SHU tahun ini sudah diajukan atau dibagikan.'); pastikan(h.bersih > 0, 'Tidak ada SHU untuk dibagi. Kerugian ditutup dengan dana cadangan atas keputusan rapat (ART Pasal 23).'); pastikan(h.sah, 'Pembagian SHU harus disetujui rapat anggota dulu (ART Pasal 21 ayat 1).');
  const g = c.db.get("SELECT g.id FROM agenda g JOIN rapat r ON r.id=g.rapat_id WHERE g.topik='shu' AND r.tahun=? AND g.hasil='disetujui' ORDER BY g.id DESC LIMIT 1", tahun);
  const { id } = c.db.run("INSERT INTO shu(tahun,bersih,alokasi,status,agenda_id,waktu,oleh) VALUES(?,?,?,'menunggu',?,?,?)", tahun, h.bersih, JSON.stringify(h.alokasi), g.id, c.waktu, siapa(c));
  for (const a of h.anggota) c.db.run('INSERT INTO shu_anggota VALUES(?,?,?,?,?,?,?,?)', id, a.anggota_id, a.dasar_simpanan, a.dasar_usaha, a.jasa_simpanan, a.jasa_usaha, a.total, a.ke); ajukan(c, 'shu', { ref: id, judul: `Pembagian SHU tahun buku ${tahun}`, nominal: h.bersih, rincian: { anggota: h.anggota.length, untuk_anggota: h.terbagi } });
}
PENANGAN.shu = {
  setuju(c, p) {
    const s = c.db.get('SELECT * FROM shu WHERE id=?', p.ref_id), al = JSON.parse(s.alokasi), h = hasilUsaha(c, `${s.tahun}-01-01`, `${s.tahun}-12-31`); pastikan(h.bersih === s.bersih, 'Buku tahun ini berubah setelah diajukan. Tolak dan hitung ulang.');
    jurnal(c, { uraian: `Tutup buku tahun ${s.tahun}`, sumber: 'tutup_buku', ref: s.id, baris: [...h.baris.map((x) => { const debit = (x.kode[0] === '4') === (x.nilai >= 0), v = Math.abs(x.nilai); return [x.kode, debit ? v : 0, debit ? 0 : v]; }), ['3-1400', 0, s.bersih]] });
    const daftar = c.db.all('SELECT * FROM shu_anggota WHERE shu_id=? AND total>0', s.id), suk = daftar.filter((x) => x.ke === 'sukarela'), rek = daftar.filter((x) => x.ke !== 'sukarela'), jS = suk.reduce((t, x) => t + x.total, 0), jR = rek.reduce((t, x) => t + x.total, 0), sisa = al.find((x) => x.k === 'shu_anggota').nominal - jS - jR, baris = al.filter((x) => x.akun).map((x) => [x.akun, 0, x.nominal + (x.k === 'shu_cadangan' ? sisa : 0)]), T = baris.reduce((t, x) => t + x[2], 0) + jS + jR;
    const j = jurnal(c, { uraian: `Pembagian SHU tahun ${s.tahun}`, sumber: 'shu', ref: s.id, baris: [['3-1400', T, 0], ...baris, ['2-1100', 0, jS], ['2-1450', 0, jR]] });
    for (const x of suk) { catatSimpanan(c, x.anggota_id, 'sukarela', x.total, `SHU tahun buku ${s.tahun}`, j); beriTahuAnggota(c, x.anggota_id, `SHU ${s.tahun} sudah masuk`, `${rp(x.total)} ditambahkan ke simpanan sukarela.`, '/anggota/shu'); }
    for (const x of rek) { buatPencairan(c, { jenis: 'shu', ref: s.id, anggota_id: x.anggota_id, penerima: c.db.get('SELECT nama FROM anggota WHERE id=?', x.anggota_id).nama, nominal: x.total }); beriTahuAnggota(c, x.anggota_id, `SHU ${s.tahun} segera ditransfer`, rp(x.total), '/anggota/shu'); }
    c.db.run("UPDATE shu SET status='dibagikan',waktu=? WHERE id=?", c.waktu, s.id);
  },
  tolak(c, p) { c.db.run('DELETE FROM shu_anggota WHERE shu_id=?', p.ref_id); c.db.run('DELETE FROM shu WHERE id=?', p.ref_id); },
};

// ---------- Pengumuman dan pengawasan ----------
export function umumkan(c, d) { const j = teks(d.judul, 'Judul', { maks: 120 }); c.db.run('INSERT INTO pengumuman(judul,isi,jenis,tgl,sampai,oleh) VALUES(?,?,?,?,?,?)', j, teks(d.isi, 'Isi', { min: 10, maks: 3000 }), 'umum', c.tgl, tglSah(d.sampai) ? d.sampai : null, siapa(c)); audit(c, 'Menerbitkan pengumuman', j); }
export function catatAwas(c, d) { c.db.run('INSERT INTO catatan_awas(tgl,aspek,isi,saran,oleh) VALUES(?,?,?,?,?)', c.tgl, pilih(d.aspek, ['Organisasi', 'Ketatalaksanaan', 'Usaha', 'Akuntansi dan keuangan', 'Kepatuhan'], 'Aspek'), teks(d.isi, 'Temuan', { min: 10, maks: 3000 }), teks(d.saran, 'Saran', { wajib: false, maks: 2000 }), siapa(c)); audit(c, 'Menulis catatan pengawasan', d.aspek); for (const p of ['ketua', 'bendahara', 'sekretaris']) for (const u of c.db.all("SELECT id FROM pengguna WHERE peran=? AND status='aktif'", p)) beriTahu(c, u.id, 'Catatan pengawasan baru', `${d.aspek}: ${d.isi.slice(0, 140)}`, '/pengurus/transparansi'); }
export function tanggapiAwas(c, { id, tanggapan }) { const r = c.db.get("SELECT * FROM catatan_awas WHERE id=? AND status='terbuka'", id); pastikan(r, 'Catatan tidak ditemukan atau sudah selesai.', 404); c.db.run('UPDATE catatan_awas SET tanggapan=?,penanggap=? WHERE id=?', teks(tanggapan, 'Tanggapan', { min: 5, maks: 2000 }), `${siapa(c)} (${PERAN[c.user.peran]})`, id); audit(c, 'Menanggapi catatan pengawasan', r.aspek); }
export function selesaiAwas(c, id) { c.db.run("UPDATE catatan_awas SET status='selesai' WHERE id=?", id); audit(c, 'Menyelesaikan catatan pengawasan', String(id)); }
export { saldo, saldoAkun };
