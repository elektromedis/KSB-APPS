// Toko, titip jual, tenant, kantin.
import { pastikan, teks, uang, bulat, pilih, rp, tambahBulan, namaPeriode, tglSah, tambahHari, akhir4, tglPendek } from './util.js';
import { audit, jurnal, param, ajukan, PENANGAN, simpanBerkas, beriTahu, siapa } from './inti.js';

export const KATEGORI = ['Minuman', 'Makanan', 'Kesehatan', 'Alat tulis', 'Lainnya'];
export const bulatkan500 = (n) => Math.ceil(n / 500) * 500;
export const hargaJual = (hpp, margin) => bulatkan500(hpp * (100 + margin) / 100);

// ---------- Barang ----------
export function daftarBarang(c, { cari = '', kategori = '' } = {}) {
  const q = `%${cari}%`;
  return c.db.all(`SELECT b.*,p.nama penitip,p.komisi FROM barang b LEFT JOIN penitip p ON p.id=b.penitip_id WHERE b.aktif=1 AND (b.nama LIKE ? OR b.kode LIKE ?) AND (?='' OR (?='Titipan' AND b.penitip_id IS NOT NULL) OR (b.kategori=? AND b.penitip_id IS NULL)) ORDER BY b.kategori,b.nama`, q, q, kategori, kategori, kategori);
}
export function tambahBarang(c, d) {
  const kode = teks(d.kode, 'Kode atau barcode', { maks: 40 }).toUpperCase(); pastikan(!c.db.get('SELECT 1 x FROM barang WHERE kode=?', kode), 'Kode ini sudah dipakai barang lain.');
  const penitip = d.penitip_id ? c.db.get('SELECT * FROM penitip WHERE id=? AND aktif=1', Number(d.penitip_id)) : null; pastikan(!d.penitip_id || penitip, 'Penitip tidak ditemukan.');
  const hpp = penitip ? 0 : uang(d.hpp, 'Harga beli'), margin = penitip ? 0 : bulat(d.margin, 'Margin', { min: 0, maks: 300 });
  const harga = penitip ? uang(d.harga, 'Harga jual') : hargaJual(hpp, margin);
  const { id } = c.db.run('INSERT INTO barang(kode,nama,varian,kategori,penitip_id,hpp,margin,harga,minimum) VALUES(?,?,?,?,?,?,?,?,?)', kode, teks(d.nama, 'Nama barang', { maks: 80 }), teks(d.varian, 'Ukuran', { wajib: false, maks: 40 }), pilih(d.kategori, KATEGORI, 'Kategori'), penitip?.id ?? null, hpp, margin, harga, bulat(d.minimum ?? 0, 'Stok minimum', { maks: 10000 }));
  audit(c, 'Menambah barang', d.nama, rp(harga)); return { id };
}
export function terimaBarang(c, { barang_id, qty, hpp, cara, pemasok }) {
  const b = c.db.get('SELECT * FROM barang WHERE id=? AND aktif=1', Number(barang_id)); pastikan(b, 'Barang tidak ditemukan.', 404); pastikan(!b.penitip_id, 'Barang titipan dicatat di menu Titipan.');
  const n = bulat(qty, 'Jumlah', { min: 1, maks: 100000 }), h = uang(hpp, 'Harga beli per satuan'), nilai = n * h;
  pilih(cara, ['tunai', 'utang'], 'Cara bayar'); const dari = teks(pemasok, 'Pemasok', { maks: 80 });
  if (cara === 'tunai') pastikan(kasBuku(c, '1-1100') >= nilai, `Kas koperasi di buku ${rp(kasBuku(c, '1-1100'))}, tidak cukup. Pilih utang pemasok.`);
  jurnal(c, { uraian: `Belanja ${b.nama} ${n} dari ${dari}`, sumber: 'toko', ref: b.id, baris: [['1-1500', nilai, 0], [cara === 'tunai' ? '1-1100' : '2-1200', 0, nilai]] });
  const harga = hargaJual(h, b.margin);
  c.db.run('UPDATE barang SET stok=stok+?,nilai=nilai+?,hpp=?,harga=? WHERE id=?', n, nilai, h, harga, b.id);
  c.db.run('INSERT INTO stok_mutasi(barang_id,tgl,jenis,qty,nilai,hpp,keterangan,oleh) VALUES(?,?,?,?,?,?,?,?)', b.id, c.tgl, 'beli', n, nilai, h, dari, siapa(c));
  audit(c, 'Menerima barang', `${b.nama} x${n}`, `${rp(nilai)}${harga !== b.harga ? `, harga jual ${rp(b.harga)} menjadi ${rp(harga)}` : ''}`);
  return { harga };
}
const kasBuku = (c, akun) => c.db.get('SELECT COALESCE(SUM(debit-kredit),0) n FROM jurnal_baris WHERE akun=?', akun).n;
export function usulMargin(c, { barang_id, margin }) {
  const b = c.db.get('SELECT * FROM barang WHERE id=? AND penitip_id IS NULL', Number(barang_id)); pastikan(b, 'Barang tidak ditemukan.', 404);
  const m = bulat(margin, 'Margin', { min: 0, maks: 300 });
  const { id } = c.db.run("INSERT INTO usulan(jenis,isi) VALUES('margin',?)", JSON.stringify({ id: b.id, margin: m }));
  ajukan(c, 'opname', { ref: -id, judul: `Margin ${b.nama} ${b.margin}% menjadi ${m}%`, rincian: { harga_baru: hargaJual(b.hpp, m) } });
}

// ---------- Kasir ----------
export const shiftBuka = (c) => c.db.get("SELECT * FROM shift WHERE kasir_id=? AND status='buka'", c.user.id);
export function ringkasShift(c, id) {
  const r = c.db.get("SELECT COALESCE(SUM(CASE WHEN cara='tunai' THEN total END),0) tunai,COALESCE(SUM(CASE WHEN cara='transfer' THEN total END),0) transfer,COUNT(*) n,COALESCE(SUM(cara='tunai'),0) n_tunai FROM penjualan WHERE shift_id=? AND status='sah'", id);
  return { ...r, total: r.tunai + r.transfer };
}
export function bukaKasir(c, { modal }) {
  pastikan(!shiftBuka(c), 'Kasir sudah dibuka.'); const m = uang(modal, 'Modal awal', { min: 0 });
  pastikan(kasBuku(c, '1-1100') >= m, `Kas koperasi di buku ${rp(kasBuku(c, '1-1100'))}, tidak cukup untuk modal awal.`);
  const { id } = c.db.run('INSERT INTO shift(kasir_id,kasir,tgl,buka,modal) VALUES(?,?,?,?,?)', c.user.id, c.user.nama, c.tgl, c.waktu, m);
  if (m) jurnal(c, { uraian: `Modal awal kasir ${c.user.nama}`, sumber: 'toko', ref: id, baris: [['1-1110', m, 0], ['1-1100', 0, m]] });
  audit(c, 'Membuka kasir', c.user.nama, rp(m)); return { id };
}
export function jual(c, { baris, cara, bayar, anggota_nomor }) {
  const s = shiftBuka(c); pastikan(s, 'Buka kasir dulu.');
  pastikan(Array.isArray(baris) && baris.length && baris.length <= 100, 'Belum ada barang.');
  pilih(cara, ['tunai', 'transfer'], 'Cara bayar');
  const a = anggota_nomor ? c.db.get("SELECT id,nama,nomor FROM anggota WHERE nomor=? AND status='aktif'", String(anggota_nomor).trim().toUpperCase()) : null; pastikan(!anggota_nomor || a, 'Nomor anggota tidak ditemukan.');
  const gabung = new Map(); for (const b of baris) gabung.set(Number(b.id), (gabung.get(Number(b.id)) || 0) + bulat(b.qty, 'Jumlah', { min: 1, maks: 1000 }));
  let total = 0, hppT = 0, jualSendiri = 0, komisiT = 0, hakT = 0; const isi = [];
  for (const [id, qty] of gabung) {
    const b = c.db.get('SELECT b.*,p.komisi FROM barang b LEFT JOIN penitip p ON p.id=b.penitip_id WHERE b.id=? AND b.aktif=1', id); pastikan(b, 'Barang tidak ditemukan.'); pastikan(b.stok >= qty, `Stok ${b.nama} tinggal ${b.stok}.`);
    const sub = b.harga * qty, hpp = b.penitip_id ? 0 : qty === b.stok ? b.nilai : Math.round(b.nilai * qty / b.stok), kom = b.penitip_id ? Math.round(b.harga * b.komisi / 100) * qty : 0;
    total += sub; hppT += hpp; if (b.penitip_id) { komisiT += kom; hakT += sub - kom; } else jualSendiri += sub;
    isi.push({ b, qty, hpp, kom }); c.db.run('UPDATE barang SET stok=stok-?,nilai=nilai-? WHERE id=?', qty, hpp, id);
  }
  const terima = cara === 'tunai' ? uang(bayar, 'Uang diterima') : total; pastikan(terima >= total, `Uang kurang ${rp(total - terima)}.`);
  const nomor = `TK-${c.tgl.slice(2).replace(/-/g, '')}-${String(c.db.get('SELECT COUNT(*) n FROM penjualan WHERE tgl=?', c.tgl).n + 1).padStart(4, '0')}`;
  const { id } = c.db.run('INSERT INTO penjualan(nomor,shift_id,tgl,waktu,anggota_id,total,cara,bayar) VALUES(?,?,?,?,?,?,?,?)', nomor, s.id, c.tgl, c.waktu, a?.id ?? null, total, cara, terima);
  for (const { b, qty, hpp, kom } of isi) c.db.run('INSERT INTO penjualan_baris(penjualan_id,barang_id,nama,qty,harga,hpp_total,penitip_id,komisi) VALUES(?,?,?,?,?,?,?,?)', id, b.id, b.nama + (b.varian ? ' ' + b.varian : ''), qty, b.harga, hpp, b.penitip_id, kom);
  const j = jurnal(c, { uraian: `Penjualan toko ${nomor}`, sumber: 'toko', ref: id, baris: [[cara === 'tunai' ? '1-1110' : '1-1200', total, 0], ['4-2100', 0, jualSendiri], ['2-1250', 0, hakT], ['4-2200', 0, komisiT], ['5-1100', hppT, 0], ['1-1500', 0, hppT]] });
  c.db.run('UPDATE penjualan SET jurnal_id=? WHERE id=?', j, id);
  return { id, ...struk(c, id) };
}
export function struk(c, id) {
  const p = c.db.get('SELECT p.*,a.nama anggota,a.nomor no_anggota,s.kasir FROM penjualan p LEFT JOIN anggota a ON a.id=p.anggota_id JOIN shift s ON s.id=p.shift_id WHERE p.id=?', id); pastikan(p, 'Transaksi tidak ditemukan.', 404);
  return { ...p, kembali: p.bayar - p.total, baris: c.db.all('SELECT nama,qty,harga FROM penjualan_baris WHERE penjualan_id=?', id) };
}
export function batalJual(c, { id, alasan }) {
  const p = c.db.get("SELECT p.*,s.status ss,s.kasir_id FROM penjualan p JOIN shift s ON s.id=p.shift_id WHERE p.id=? AND p.status='sah'", id); pastikan(p, 'Transaksi tidak ditemukan.', 404);
  pastikan(p.ss === 'buka' && p.kasir_id === c.user.id, 'Transaksi hanya bisa dibatalkan sebelum kasir ditutup.'); const al = teks(alasan, 'Alasan', { min: 5 });
  for (const b of c.db.all('SELECT * FROM penjualan_baris WHERE penjualan_id=?', id)) c.db.run('UPDATE barang SET stok=stok+?,nilai=nilai+? WHERE id=?', b.qty, b.hpp_total, b.barang_id);
  const asal = c.db.all('SELECT akun,debit,kredit FROM jurnal_baris WHERE jurnal_id=?', p.jurnal_id);
  jurnal(c, { uraian: `Pembatalan ${p.nomor}: ${al}`, sumber: 'toko', ref: id, baris: asal.map((x) => [x.akun, x.kredit, x.debit]) });
  c.db.run("UPDATE penjualan SET status='batal',alasan_batal=? WHERE id=?", al, id); audit(c, 'Membatalkan penjualan', p.nomor, `${rp(p.total)}. ${al}`);
}
export const PECAHAN = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];
export const hitungPecahan = (p) => PECAHAN.reduce((s, x) => s + x * bulat(p?.[x] ?? 0, 'Jumlah lembar', { maks: 100000 }), 0);
export function tutupKasir(c, { pecahan, alasan }) {
  const s = shiftBuka(c); pastikan(s, 'Kasir belum dibuka.'); const r = ringkasShift(c, s.id), harus = s.modal + r.tunai, hitung = hitungPecahan(pecahan);
  const al = hitung !== harus ? teks(alasan, 'Alasan selisih', { min: 5 }) : null;
  c.db.run("UPDATE shift SET tutup=?,seharusnya=?,dihitung=?,pecahan=?,alasan=?,status='diserahkan' WHERE id=?", c.waktu, harus, hitung, JSON.stringify(pecahan), al, s.id);
  ajukan(c, 'tutup_kasir', { ref: s.id, judul: `Setoran kasir ${s.kasir}, ${tglPendek(s.tgl)}`, nominal: hitung, rincian: { seharusnya: harus, selisih: hitung - harus, alasan: al, transfer: r.transfer, transaksi: r.n } });
  return { harus, hitung, selisih: hitung - harus };
}
PENANGAN.tutup_kasir = {
  setuju(c, p) { const s = c.db.get('SELECT * FROM shift WHERE id=?', p.ref_id), d = s.dihitung - s.seharusnya; if (s.dihitung || s.seharusnya) jurnal(c, { uraian: `Setoran kasir ${s.kasir} ${tglPendek(s.tgl)}`, sumber: 'toko', ref: s.id, baris: [['1-1100', s.dihitung, 0], ['6-1800', d < 0 ? -d : 0, d > 0 ? d : 0], ['1-1110', 0, s.seharusnya]] }); c.db.run("UPDATE shift SET status='diterima' WHERE id=?", s.id); },
  tolak(c, p) { c.db.run("UPDATE shift SET status='buka',tutup=NULL,seharusnya=NULL,dihitung=NULL WHERE id=?", p.ref_id); },
};
export function ajukanOpname(c, { baris, saksi }) {
  pastikan(!c.db.get("SELECT 1 x FROM opname WHERE status='menunggu'"), 'Opname sebelumnya masih menunggu Bendahara.');
  pastikan(Array.isArray(baris) && baris.length, 'Belum ada barang yang dihitung.'); const isi = []; let selisih = 0;
  for (const x of baris) {
    const b = c.db.get('SELECT * FROM barang WHERE id=? AND penitip_id IS NULL', Number(x.id)); pastikan(b, 'Barang tidak ditemukan.');
    const f = bulat(x.fisik, `Hitungan ${b.nama}`, { maks: 100000 }), d = f - b.stok; if (d) { const al = teks(x.alasan, `Alasan selisih ${b.nama}`, { min: 3 }); const n = d < 0 ? -(f === 0 ? b.nilai : Math.round(b.nilai * -d / b.stok)) : d * (b.stok ? Math.round(b.nilai / b.stok) : b.hpp); selisih += n; isi.push({ id: b.id, nama: b.nama, sistem: b.stok, fisik: f, nilai: n, alasan: al }); } else isi.push({ id: b.id, nama: b.nama, sistem: b.stok, fisik: f, nilai: 0 });
  }
  const { id } = c.db.run('INSERT INTO opname(tgl,saksi,baris,selisih,oleh) VALUES(?,?,?,?,?)', c.tgl, teks(saksi, 'Nama saksi', { maks: 80 }), JSON.stringify(isi), selisih, siapa(c));
  const beda = isi.filter((x) => x.fisik !== x.sistem).length;
  ajukan(c, 'opname', { ref: id, judul: `Stok opname ${tglPendek(c.tgl)}`, nominal: Math.abs(selisih), rincian: { dihitung: isi.length, berbeda: beda, selisih, saksi } }); return { id, selisih };
}
PENANGAN.opname = {
  setuju(c, p) {
    if (p.ref_id < 0) { const u = JSON.parse(c.db.get('SELECT isi FROM usulan WHERE id=?', -p.ref_id).isi), b = c.db.get('SELECT hpp FROM barang WHERE id=?', u.id); c.db.run('UPDATE barang SET margin=?,harga=? WHERE id=?', u.margin, hargaJual(b.hpp, u.margin), u.id); return; }
    const o = c.db.get('SELECT * FROM opname WHERE id=?', p.ref_id); let n = 0;
    for (const x of JSON.parse(o.baris)) if (x.fisik !== x.sistem) { const b = c.db.get('SELECT stok,nilai FROM barang WHERE id=?', x.id), d = x.fisik - x.sistem; pastikan(b.stok + d >= 0, `Stok ${x.nama} sudah berubah sejak dihitung. Tolak dan hitung ulang.`); const v = b.stok + d === 0 ? -b.nilai : Math.max(x.nilai, -b.nilai); c.db.run('UPDATE barang SET stok=stok+?,nilai=nilai+? WHERE id=?', d, v, x.id); c.db.run('INSERT INTO stok_mutasi(barang_id,tgl,jenis,qty,nilai,keterangan,oleh) VALUES(?,?,?,?,?,?,?)', x.id, c.tgl, 'opname', d, v, x.alasan, siapa(c)); n += v; }
    if (n) jurnal(c, { uraian: `Penyesuaian stok opname ${tglPendek(o.tgl)}`, sumber: 'toko', ref: o.id, baris: n < 0 ? [['6-1800', -n, 0], ['1-1500', 0, -n]] : [['1-1500', n, 0], ['6-1800', 0, n]] });
    c.db.run("UPDATE opname SET status='disetujui' WHERE id=?", o.id);
  },
  tolak(c, p) { if (p.ref_id > 0) c.db.run("UPDATE opname SET status='ditolak' WHERE id=?", p.ref_id); },
};

// ---------- Titip jual ----------
export function tambahPenitip(c, d) {
  const jenis = pilih(d.jenis, ['anggota', 'umum'], 'Jenis penitip'); const a = jenis === 'anggota' ? c.db.get("SELECT id,nama FROM anggota WHERE nomor=? AND status='aktif'", String(d.nomor || '').trim().toUpperCase()) : null; pastikan(jenis === 'umum' || a, 'Nomor anggota tidak ditemukan.');
  const { id } = c.db.run('INSERT INTO penitip(nama,jenis,anggota_id,kontak,komisi,rekening,mulai) VALUES(?,?,?,?,?,?,?)', a?.nama || teks(d.nama, 'Nama penitip', { maks: 80 }), jenis, a?.id ?? null, teks(d.kontak, 'Kontak', { wajib: false, maks: 60 }), bulat(d.komisi, 'Komisi', { min: 0, maks: 60 }), teks(d.rekening, 'Rekening', { maks: 60 }), c.tgl);
  audit(c, 'Menambah penitip', a?.nama || d.nama, `Komisi ${d.komisi}%`); return { id };
}
export function mutasiTitipan(c, { barang_id, qty, jenis }) {
  const b = c.db.get('SELECT b.*,p.nama penitip FROM barang b JOIN penitip p ON p.id=b.penitip_id WHERE b.id=?', Number(barang_id)); pastikan(b, 'Barang titipan tidak ditemukan.', 404); pilih(jenis, ['masuk', 'kembali'], 'Jenis catatan');
  const n = bulat(qty, 'Jumlah', { min: 1, maks: 100000 }); pastikan(jenis === 'masuk' || n <= b.stok, `Sisa barang tinggal ${b.stok}.`);
  c.db.run('UPDATE barang SET stok=stok+? WHERE id=?', jenis === 'masuk' ? n : -n, b.id); c.db.run('INSERT INTO stok_mutasi(barang_id,tgl,jenis,qty,keterangan,oleh) VALUES(?,?,?,?,?,?)', b.id, c.tgl, jenis, jenis === 'masuk' ? n : -n, b.penitip, siapa(c));
  audit(c, jenis === 'masuk' ? 'Menerima barang titipan' : 'Mengembalikan barang titipan', `${b.nama} x${n}`, b.penitip);
}
export function rekapTitipan(c) {
  return c.db.all('SELECT * FROM penitip WHERE aktif=1 ORDER BY nama').map((p) => {
    const r = c.db.get("SELECT COALESCE(SUM(b.qty*b.harga),0) terjual,COALESCE(SUM(b.komisi),0) komisi FROM penjualan_baris b JOIN penjualan j ON j.id=b.penjualan_id WHERE b.penitip_id=? AND j.status='sah' AND b.titipan_id IS NULL", p.id);
    const t = c.db.get("SELECT * FROM titipan_bayar WHERE penitip_id=? AND status='menunggu'", p.id);
    return { ...p, rekening: p.rekening ? p.rekening.replace(/\d{6,}/g, (x) => akhir4(x)) : null, ...r, hak: r.terjual - r.komisi, menunggu: t || null, barang: c.db.all("SELECT b.id,b.kode,b.nama,b.harga,b.stok,(SELECT COALESCE(SUM(x.qty),0) FROM penjualan_baris x JOIN penjualan j ON j.id=x.penjualan_id WHERE x.barang_id=b.id AND j.status='sah' AND x.titipan_id IS NULL) terjual,(SELECT COALESCE(SUM(qty),0) FROM stok_mutasi m WHERE m.barang_id=b.id AND jenis='masuk') masuk,(SELECT COALESCE(-SUM(qty),0) FROM stok_mutasi m WHERE m.barang_id=b.id AND jenis='kembali') kembali FROM barang b WHERE b.penitip_id=? AND b.aktif=1", p.id), dibayar: c.db.all("SELECT * FROM titipan_bayar WHERE penitip_id=? AND status='dibayar' ORDER BY id DESC LIMIT 5", p.id) };
  });
}
export function ajukanTitipan(c, { penitip_id }) {
  const p = rekapTitipan(c).find((x) => x.id === Number(penitip_id)); pastikan(p, 'Penitip tidak ditemukan.', 404); pastikan(!p.menunggu, 'Pembayaran sebelumnya masih menunggu Bendahara.'); pastikan(p.hak > 0, 'Belum ada barang yang terjual.');
  const { id } = c.db.run('INSERT INTO titipan_bayar(penitip_id,tgl,terjual,komisi,hak,oleh) VALUES(?,?,?,?,?,?)', p.id, c.tgl, p.terjual, p.komisi, p.hak, siapa(c));
  c.db.run("UPDATE penjualan_baris SET titipan_id=? WHERE penitip_id=? AND titipan_id IS NULL AND penjualan_id IN(SELECT id FROM penjualan WHERE status='sah')", id, p.id);
  ajukan(c, 'titipan', { ref: id, judul: `Bayar penitip ${p.nama}`, nominal: p.hak, rincian: { terjual: p.terjual, komisi: p.komisi, rekening: p.rekening } });
}
PENANGAN.titipan = {
  setuju(c, p) { const t = c.db.get('SELECT t.*,p.nama FROM titipan_bayar t JOIN penitip p ON p.id=t.penitip_id WHERE t.id=?', p.ref_id); jurnal(c, { uraian: `Bayar penitip ${t.nama}`, sumber: 'titipan', ref: t.id, baris: [['2-1250', t.hak, 0], ['1-1200', 0, t.hak]] }); c.db.run("UPDATE titipan_bayar SET status='dibayar',dibayar=? WHERE id=?", c.tgl, t.id); },
  tolak(c, p) { c.db.run("UPDATE titipan_bayar SET status='ditolak' WHERE id=?", p.ref_id); c.db.run('UPDATE penjualan_baris SET titipan_id=NULL WHERE titipan_id=?', p.ref_id); },
};

// ---------- Tenant ----------
export function tambahTenant(c, d) {
  const skema = pilih(d.skema, ['sewa', 'bagi_hasil'], 'Skema'), nilai = skema === 'sewa' ? uang(d.nilai, 'Sewa per bulan') : bulat(d.nilai, 'Bagi hasil', { min: 1, maks: 100 });
  pastikan(tglSah(d.mulai) && tglSah(d.sampai) && d.sampai > d.mulai, 'Tanggal kontrak belum benar.');
  const { id } = c.db.run('INSERT INTO tenant(nama,kios,pemilik,email,skema,nilai,utilitas,mulai,sampai) VALUES(?,?,?,?,?,?,?,?,?)', teks(d.nama, 'Nama usaha', { maks: 80 }), teks(d.kios, 'Kios', { maks: 40 }), teks(d.pemilik, 'Pemilik', { maks: 80 }), teks(d.email, 'Email', { wajib: false }), skema, nilai, uang(d.utilitas || 0, 'Listrik dan air', { min: 0 }), d.mulai, d.sampai);
  c.db.run("INSERT INTO pengguna(nama,email,peran,tenant_id,dibuat) VALUES(?,?,'tenant',?,?)", d.pemilik, d.email || null, id, c.waktu); audit(c, 'Menambah tenant', d.nama, d.kios); return { id };
}
export function laporOmzet(c, { periode, nominal, tenant_id }) {
  const id = c.user.peran === 'tenant' ? c.user.tenant_id : Number(tenant_id), t = c.db.get('SELECT * FROM tenant WHERE id=?', id); pastikan(t?.skema === 'bagi_hasil', 'Laporan omzet hanya untuk skema bagi hasil.');
  pastikan(/^\d{4}-\d{2}$/.test(periode || '') && periode < c.tgl.slice(0, 7), 'Pilih bulan yang sudah selesai.'); pastikan(!c.db.get('SELECT 1 x FROM tagihan WHERE tenant_id=? AND periode=?', id, tambahBulan(periode, 1)), 'Tagihan untuk omzet bulan itu sudah terbit.');
  c.db.run("INSERT INTO omzet(tenant_id,periode,nominal,tgl) VALUES(?,?,?,?) ON CONFLICT(tenant_id,periode) DO UPDATE SET nominal=excluded.nominal,tgl=excluded.tgl,status='menunggu'", id, periode, uang(nominal, 'Omzet', { min: 0 }), c.tgl); audit(c, 'Melaporkan omzet', t.nama, `${namaPeriode(periode)} ${rp(uang(nominal, 'Omzet', { min: 0 }))}`);
}
export function cekOmzet(c, { id, setuju }) { const o = c.db.get('SELECT o.*,t.nama FROM omzet o JOIN tenant t ON t.id=o.tenant_id WHERE o.id=?', id); pastikan(o, 'Laporan tidak ditemukan.', 404); c.db.run('UPDATE omzet SET status=? WHERE id=?', setuju ? 'disetujui' : 'dikembalikan', id); audit(c, setuju ? 'Menyetujui omzet tenant' : 'Mengembalikan omzet tenant', o.nama, rp(o.nominal)); }
// Tagihan bulan P memuat sewa bulan P, atau bagi hasil dari omzet bulan sebelumnya.
export function terbitkanTagihan(c, { periode }) {
  pastikan(/^\d{4}-\d{2}$/.test(periode || '') && periode <= c.tgl.slice(0, 7), 'Tagihan hanya untuk bulan berjalan atau sebelumnya.'); let n = 0; const lewat = [];
  for (const t of c.db.all('SELECT * FROM tenant WHERE aktif=1 AND substr(mulai,1,7)<=? AND substr(sampai,1,7)>=?', periode, periode)) {
    if (c.db.get('SELECT 1 x FROM tagihan WHERE tenant_id=? AND periode=?', t.id, periode)) continue; let pokok = t.nilai;
    if (t.skema === 'bagi_hasil') { const o = c.db.get("SELECT * FROM omzet WHERE tenant_id=? AND periode=? AND status='disetujui'", t.id, tambahBulan(periode, -1)); if (!o) { lewat.push(t.nama); continue; } pokok = Math.round(o.nominal * t.nilai / 100); }
    const total = pokok + t.utilitas; const { id } = c.db.run('INSERT INTO tagihan(tenant_id,periode,pokok,utilitas,total,terbit,tempo) VALUES(?,?,?,?,?,?,?)', t.id, periode, pokok, t.utilitas, total, c.tgl, `${periode}-${String(param(c, 'jatuh_tempo_tenant')).padStart(2, '0')}`);
    if (total) jurnal(c, { uraian: `Tagihan ${t.nama} ${namaPeriode(periode)}`, sumber: 'tenant', ref: id, baris: [['1-1400', total, 0], ['4-4100', 0, pokok], ['6-1200', 0, t.utilitas]] });
    for (const u of c.db.all('SELECT id FROM pengguna WHERE tenant_id=?', t.id)) beriTahu(c, u.id, `Tagihan ${namaPeriode(periode)}`, `Total ${rp(total)}.`, '/tenant'); n++;
  }
  pastikan(n || lewat.length, 'Semua tagihan bulan ini sudah terbit.'); audit(c, 'Menerbitkan tagihan tenant', namaPeriode(periode), `${n} tagihan`); return { terbit: n, lewat };
}
export function bayarTenant(c, d) {
  const g = c.db.get("SELECT g.*,t.nama FROM tagihan g JOIN tenant t ON t.id=g.tenant_id WHERE g.id=? AND g.status IN('terbit')", d.id); pastikan(g, 'Tagihan tidak ditemukan atau sudah diproses.', 404); const tenant = c.user.peran === 'tenant'; pastikan(!tenant || g.tenant_id === c.user.tenant_id, 'Tagihan ini bukan milik Anda.', 403);
  const cara = tenant ? 'transfer' : pilih(d.cara, ['tunai', 'transfer'], 'Cara bayar'), b = simpanBerkas(c, d.berkas, { tenant_id: g.tenant_id, wajib: tenant });
  c.db.run("UPDATE tagihan SET status='menunggu',berkas_id=?,cara=?,dibayar=? WHERE id=?", b, cara, c.tgl, g.id); ajukan(c, 'tenant_bayar', { ref: g.id, judul: `Pembayaran ${g.nama} ${namaPeriode(g.periode)}`, nominal: g.total, rincian: { cara, berkas_id: b } });
}
PENANGAN.tenant_bayar = {
  setuju(c, p) { const g = c.db.get('SELECT g.*,t.nama FROM tagihan g JOIN tenant t ON t.id=g.tenant_id WHERE g.id=?', p.ref_id); jurnal(c, { uraian: `Pembayaran ${g.nama} ${namaPeriode(g.periode)}`, sumber: 'tenant', ref: g.id, baris: [[g.cara === 'tunai' ? '1-1100' : '1-1200', g.total, 0], ['1-1400', 0, g.total]] }); c.db.run("UPDATE tagihan SET status='lunas' WHERE id=?", g.id); },
  tolak(c, p) { c.db.run("UPDATE tagihan SET status='terbit',berkas_id=NULL,dibayar=NULL WHERE id=?", p.ref_id); },
};

// ---------- Kantin ----------
export function simpanMenu(c, d) {
  const hpp = uang(d.hpp, 'Biaya bahan per porsi'), margin = bulat(d.margin, 'Margin', { min: 0, maks: 300 }), v = [teks(d.nama, 'Nama menu', { maks: 60 }), pilih(d.kategori, ['Nasi dan lauk', 'Camilan', 'Minuman'], 'Kategori'), hpp, margin, hargaJual(hpp, margin)];
  if (d.id) c.db.run('UPDATE menu SET nama=?,kategori=?,hpp=?,margin=?,harga=? WHERE id=?', ...v, d.id); else c.db.run('INSERT INTO menu(nama,kategori,hpp,margin,harga) VALUES(?,?,?,?,?)', ...v); audit(c, 'Menyimpan menu kantin', v[0], rp(v[4]));
}
export const hariKantin = (c) => c.db.get('SELECT * FROM kantin_hari WHERE tgl=?', c.tgl);
export function porsiKantin(c, { menu_id, siap = 0, terjual = 0, cara = 'tunai' }) {
  let h = hariKantin(c); if (!h) { c.db.run('INSERT INTO kantin_hari(tgl,oleh) VALUES(?,?)', c.tgl, siapa(c)); h = hariKantin(c); } pastikan(h.status === 'buka', 'Kantin hari ini sudah ditutup.');
  const m = c.db.get('SELECT * FROM menu WHERE id=? AND aktif=1', Number(menu_id)); pastikan(m, 'Menu tidak ditemukan.', 404); c.db.run('INSERT OR IGNORE INTO kantin_porsi(hari_id,menu_id,harga,hpp) VALUES(?,?,?,?)', h.id, m.id, m.harga, m.hpp);
  const p = c.db.get('SELECT * FROM kantin_porsi WHERE hari_id=? AND menu_id=?', h.id, m.id), s = p.siap + bulat(siap, 'Porsi', { min: -1000, maks: 1000 }), t = p.terjual + bulat(terjual, 'Porsi terjual', { min: -1000, maks: 1000 });
  pastikan(s >= 0 && t >= 0, 'Jumlah porsi tidak boleh minus.'); pastikan(t <= s, `Sisa ${m.nama} tinggal ${p.siap - p.terjual} porsi.`); const tr = p.transfer + (cara === 'transfer' ? Number(terjual) : 0); pastikan(tr >= 0 && tr <= t, 'Jumlah transfer tidak cocok.');
  c.db.run('UPDATE kantin_porsi SET siap=?,terjual=?,transfer=? WHERE hari_id=? AND menu_id=?', s, t, tr, h.id, m.id);
}
export function ringkasKantin(c, id) { const r = c.db.get('SELECT COALESCE(SUM(terjual*harga),0) penjualan,COALESCE(SUM(transfer*harga),0) transfer,COALESCE(SUM(siap*hpp),0) hpp,COALESCE(SUM((siap-terjual)*hpp),0) sisa_hpp,COALESCE(SUM(terjual),0) porsi,COALESCE(SUM(siap-terjual),0) sisa,COALESCE(SUM(siap),0) siap FROM kantin_porsi WHERE hari_id=?', id); return { ...r, tunai: r.penjualan - r.transfer }; }
export function tutupKantin(c, { setor, alasan }) {
  const h = hariKantin(c); pastikan(h?.status === 'buka', 'Belum ada penjualan hari ini, atau kantin sudah ditutup.'); const r = ringkasKantin(c, h.id), s = uang(setor, 'Uang disetor', { min: 0 }), al = s !== r.tunai ? teks(alasan, 'Alasan selisih', { min: 5 }) : null; pastikan(r.siap, 'Belum ada porsi yang dicatat.');
  c.db.run("UPDATE kantin_hari SET status='disetor',tunai=?,transfer=?,penjualan=?,hpp=?,sisa_hpp=?,setor=?,alasan=? WHERE id=?", r.tunai, r.transfer, r.penjualan, r.hpp, r.sisa_hpp, s, al, h.id);
  jurnal(c, { uraian: `Kantin ${tglPendek(h.tgl)}`, sumber: 'kantin', ref: h.id, baris: [['1-1120', r.tunai, 0], ['1-1200', r.transfer, 0], ['4-3100', 0, r.penjualan], ['5-1200', r.hpp, 0], ['1-1510', 0, r.hpp]] });
  ajukan(c, 'kantin', { ref: h.id, judul: `Setoran kantin ${tglPendek(h.tgl)}`, nominal: s, rincian: { seharusnya: r.tunai, selisih: s - r.tunai, alasan: al, transfer: r.transfer, porsi: r.porsi, sisa: r.sisa } });
}
PENANGAN.kantin = {
  setuju(c, p) { const h = c.db.get('SELECT * FROM kantin_hari WHERE id=?', p.ref_id), d = h.setor - h.tunai; if (h.setor || h.tunai) jurnal(c, { uraian: `Setoran kantin ${tglPendek(h.tgl)}`, sumber: 'kantin', ref: h.id, baris: [['1-1100', h.setor, 0], ['6-1800', d < 0 ? -d : 0, d > 0 ? d : 0], ['1-1120', 0, h.tunai]] }); c.db.run("UPDATE kantin_hari SET status='diterima' WHERE id=?", h.id); },
  tolak(c, p) { const h = c.db.get('SELECT * FROM kantin_hari WHERE id=?', p.ref_id); jurnal(c, { uraian: `Koreksi kantin ${tglPendek(h.tgl)}, setoran ditolak`, sumber: 'kantin', ref: h.id, baris: [['1-1120', 0, h.tunai], ['1-1200', 0, h.transfer], ['4-3100', h.penjualan, 0], ['5-1200', 0, h.hpp], ['1-1510', h.hpp, 0]] }); c.db.run("UPDATE kantin_hari SET status='buka' WHERE id=?", h.id); },
};
export { tambahHari };
