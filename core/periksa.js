// Pemeriksaan buku: dipakai uji otomatis dan perintah "periksa".
import { saldoAkun, cekAudit } from './inti.js';
export function periksa(db) {
  const n = (q) => db.get(q).n, g = (k) => saldoAkun(db, k), h = [];
  const uji = (nama, a, b) => h.push({ nama, buku: a, kartu: b, cocok: a === b });
  uji('Debit sama dengan kredit', n('SELECT COALESCE(SUM(debit),0) n FROM jurnal_baris'), n('SELECT COALESCE(SUM(kredit),0) n FROM jurnal_baris'));
  uji('Jurnal tidak seimbang', n('SELECT COUNT(*) n FROM (SELECT jurnal_id FROM jurnal_baris GROUP BY jurnal_id HAVING SUM(debit)<>SUM(kredit))'), 0);
  for (const [k, j] of [['3-1100', 'pokok'], ['3-1200', 'wajib'], ['2-1100', 'sukarela']]) uji('Simpanan ' + j, g(k), db.get('SELECT COALESCE(SUM(nominal),0) n FROM simpanan WHERE jenis=?', j).n);
  uji('Piutang pinjaman', g('1-1300'), n("SELECT COALESCE(SUM(a.pokok-a.bayar_pokok),0) n FROM angsuran a JOIN pinjaman p ON p.id=a.pinjaman_id WHERE p.status IN('berjalan','lunas')"));
  uji('Persediaan toko', g('1-1500'), n('SELECT COALESCE(SUM(nilai),0) n FROM barang'));
  uji('Utang titipan', g('2-1250'), n("SELECT COALESCE(SUM(b.qty*b.harga-b.komisi),0) n FROM penjualan_baris b JOIN penjualan p ON p.id=b.penjualan_id WHERE p.status='sah' AND b.penitip_id IS NOT NULL AND (b.titipan_id IS NULL OR b.titipan_id IN(SELECT id FROM titipan_bayar WHERE status='menunggu'))"));
  uji('Piutang tenant', g('1-1400'), n("SELECT COALESCE(SUM(total),0) n FROM tagihan WHERE status<>'lunas'"));
  uji('Kelebihan potong gaji', g('2-1150'), n("SELECT COALESCE(SUM(nominal),0) n FROM pencairan WHERE jenis='lebih' AND status IN('siap','menunggu')"));
  uji('Pengembalian simpanan', g('2-1600'), n("SELECT COALESCE(SUM(nominal),0) n FROM pencairan WHERE jenis='keluar' AND status IN('siap','menunggu')"));
  uji('SHU anggota belum dibayar', g('2-1450'), n("SELECT COALESCE(SUM(nominal),0) n FROM pencairan WHERE jenis='shu' AND status IN('siap','menunggu')"));
  uji('Saldo simpanan minus', n('SELECT COUNT(*) n FROM (SELECT 1 FROM simpanan GROUP BY anggota_id,jenis HAVING SUM(nominal)<0)'), 0);
  for (const k of ['1-1100', '1-1110', '1-1120', '1-1200']) uji('Saldo tidak minus ' + k, Math.min(0, g(k)), 0);
  const a = cekAudit(db); h.push({ nama: 'Jejak audit utuh', buku: a.jumlah, kartu: a.jumlah, cocok: a.utuh });
  return h;
}
