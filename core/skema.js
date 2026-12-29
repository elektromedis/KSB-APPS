// Susunan basis data. Nominal selalu rupiah bulat; tanggal WIB "YYYY-MM-DD".
export const VERSI_SKEMA = 1;
export const SKEMA = `
CREATE TABLE IF NOT EXISTS meta(kunci TEXT PRIMARY KEY, nilai TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS unit_kerja(id INTEGER PRIMARY KEY, nama TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS anggota(
  id INTEGER PRIMARY KEY, nomor TEXT UNIQUE, nama TEXT NOT NULL, jenis TEXT NOT NULL DEFAULT 'biasa' CHECK(jenis IN('biasa','luar_biasa')),
  unit_id INTEGER REFERENCES unit_kerja(id), nik4 TEXT, email TEXT, hp TEXT, bank TEXT, rek_rahasia TEXT, rek4 TEXT, rek_nama TEXT,
  gabung TEXT, keluar TEXT, status TEXT NOT NULL DEFAULT 'calon' CHECK(status IN('calon','aktif','proses_keluar','keluar','ditolak')),
  relasi TEXT, sukarela_rutin INTEGER NOT NULL DEFAULT 0, pokok_cara TEXT, saldo_awal_cek TEXT, shu_ke TEXT NOT NULL DEFAULT 'sukarela', dibuat TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pengguna(
  id INTEGER PRIMARY KEY, nama TEXT NOT NULL, email TEXT UNIQUE COLLATE NOCASE, sandi TEXT, peran TEXT NOT NULL, anggota_id INTEGER UNIQUE REFERENCES anggota(id), tenant_id INTEGER,
  status TEXT NOT NULL DEFAULT 'belum_aktif' CHECK(status IN('belum_aktif','aktif','nonaktif')), berlaku_sampai TEXT, masuk_terakhir TEXT, sandi_diganti TEXT, gagal INTEGER NOT NULL DEFAULT 0, kunci_sampai INTEGER NOT NULL DEFAULT 0, penyiap INTEGER NOT NULL DEFAULT 0, dibuat TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sesi(token TEXT PRIMARY KEY, pengguna_id INTEGER NOT NULL REFERENCES pengguna(id), dibuat INTEGER NOT NULL, dipakai INTEGER NOT NULL, perangkat TEXT, asal INTEGER);
CREATE TABLE IF NOT EXISTS kode(id INTEGER PRIMARY KEY, pengguna_id INTEGER NOT NULL, tujuan TEXT NOT NULL, ref TEXT, kode TEXT NOT NULL, kedaluwarsa INTEGER NOT NULL, coba INTEGER NOT NULL DEFAULT 0, dipakai INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS berkas(id INTEGER PRIMARY KEY, nama TEXT NOT NULL, tipe TEXT NOT NULL, ukuran INTEGER NOT NULL, isi TEXT NOT NULL, anggota_id INTEGER, tenant_id INTEGER, oleh INTEGER, waktu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS akun(kode TEXT PRIMARY KEY, nama TEXT NOT NULL, kelompok TEXT NOT NULL, normal TEXT NOT NULL CHECK(normal IN('D','K')));
CREATE TABLE IF NOT EXISTS jurnal(id INTEGER PRIMARY KEY, nomor TEXT NOT NULL UNIQUE, tgl TEXT NOT NULL, uraian TEXT NOT NULL, sumber TEXT NOT NULL, ref_id INTEGER, manual INTEGER NOT NULL DEFAULT 0, oleh TEXT NOT NULL, waktu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jurnal_baris(id INTEGER PRIMARY KEY, jurnal_id INTEGER NOT NULL REFERENCES jurnal(id), akun TEXT NOT NULL REFERENCES akun(kode), debit INTEGER NOT NULL DEFAULT 0 CHECK(debit>=0), kredit INTEGER NOT NULL DEFAULT 0 CHECK(kredit>=0));
CREATE INDEX IF NOT EXISTS ix_jb ON jurnal_baris(akun, jurnal_id);
CREATE INDEX IF NOT EXISTS ix_jt ON jurnal(tgl);
CREATE TABLE IF NOT EXISTS kunci_periode(periode TEXT PRIMARY KEY, oleh TEXT NOT NULL, waktu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS simpanan(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL REFERENCES anggota(id), jenis TEXT NOT NULL CHECK(jenis IN('pokok','wajib','sukarela')), tgl TEXT NOT NULL, nominal INTEGER NOT NULL, keterangan TEXT NOT NULL, jurnal_id INTEGER);
CREATE INDEX IF NOT EXISTS ix_simp ON simpanan(anggota_id, jenis);
CREATE TABLE IF NOT EXISTS wajib_tagihan(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL, periode TEXT NOT NULL, nominal INTEGER NOT NULL, dibayar INTEGER NOT NULL DEFAULT 0, tagih_sendiri INTEGER NOT NULL DEFAULT 0, UNIQUE(anggota_id, periode));
CREATE TABLE IF NOT EXISTS paket(id INTEGER PRIMARY KEY, kode TEXT NOT NULL UNIQUE, nama TEXT NOT NULL, untuk TEXT NOT NULL, jasa_bp INTEGER NOT NULL, plafon INTEGER NOT NULL, tenor INTEGER NOT NULL, dana INTEGER NOT NULL, aktif INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS pinjaman(
  id INTEGER PRIMARY KEY, nomor TEXT NOT NULL UNIQUE, anggota_id INTEGER NOT NULL REFERENCES anggota(id), paket_id INTEGER NOT NULL REFERENCES paket(id), nominal INTEGER NOT NULL, tenor INTEGER NOT NULL, jasa_bp INTEGER NOT NULL,
  angsuran INTEGER NOT NULL, cara_bayar TEXT NOT NULL CHECK(cara_bayar IN('potong_gaji','sendiri')), keperluan TEXT, konflik TEXT,
  status TEXT NOT NULL CHECK(status IN('diajukan','disetujui','akad','siap_cair','berjalan','lunas','ditolak','dibatalkan')), diajukan TEXT NOT NULL, dicairkan TEXT, lunas TEXT, alasan TEXT, saldo_awal INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS angsuran(id INTEGER PRIMARY KEY, pinjaman_id INTEGER NOT NULL REFERENCES pinjaman(id), ke INTEGER NOT NULL, periode TEXT NOT NULL, tempo TEXT NOT NULL, pokok INTEGER NOT NULL, jasa INTEGER NOT NULL, bayar_pokok INTEGER NOT NULL DEFAULT 0, bayar_jasa INTEGER NOT NULL DEFAULT 0, dibayar TEXT, tagih_sendiri INTEGER NOT NULL DEFAULT 0, UNIQUE(pinjaman_id, ke));
CREATE TABLE IF NOT EXISTS plafon_gaji(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL, pinjaman_id INTEGER, ditanya TEXT, dijawab TEXT, penjawab TEXT, batas INTEGER, berlaku TEXT, catatan TEXT, oleh TEXT);
CREATE TABLE IF NOT EXISTS akad(id INTEGER PRIMARY KEY, pinjaman_id INTEGER NOT NULL UNIQUE REFERENCES pinjaman(id), nomor TEXT NOT NULL, isi TEXT NOT NULL, sidik TEXT NOT NULL, tipe TEXT, ttd TEXT, berkas_id INTEGER, status TEXT NOT NULL CHECK(status IN('menunggu','perlu_cek','sah')), waktu TEXT, verifikasi TEXT);
CREATE TABLE IF NOT EXISTS pencairan(id INTEGER PRIMARY KEY, jenis TEXT NOT NULL, ref_id INTEGER NOT NULL, anggota_id INTEGER, penerima TEXT NOT NULL, nominal INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN('menunggu','siap','cair','batal')), dibuat TEXT NOT NULL, ref_transfer TEXT, berkas_id INTEGER, oleh TEXT, waktu TEXT, jurnal_id INTEGER);
CREATE TABLE IF NOT EXISTS persetujuan(id INTEGER PRIMARY KEY, jenis TEXT NOT NULL, ref_id INTEGER, judul TEXT NOT NULL, rincian TEXT NOT NULL DEFAULT '{}', nominal INTEGER NOT NULL DEFAULT 0, pembuat_id INTEGER, pembuat TEXT NOT NULL, dibuat TEXT NOT NULL, langkah TEXT NOT NULL, posisi INTEGER NOT NULL DEFAULT 0, peran_kini TEXT, status TEXT NOT NULL DEFAULT 'menunggu', alasan TEXT, selesai TEXT);
CREATE INDEX IF NOT EXISTS ix_ps ON persetujuan(status, peran_kini);
CREATE TABLE IF NOT EXISTS matriks(id INTEGER PRIMARY KEY, jenis TEXT NOT NULL, nama TEXT NOT NULL, di_atas INTEGER NOT NULL DEFAULT 0, langkah TEXT NOT NULL, UNIQUE(jenis, di_atas));
CREATE TABLE IF NOT EXISTS parameter(kunci TEXT NOT NULL, nilai TEXT NOT NULL, berlaku TEXT NOT NULL, dasar TEXT NOT NULL, oleh TEXT NOT NULL, waktu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bukti_bayar(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL, tujuan TEXT NOT NULL, pinjaman_id INTEGER, nominal INTEGER NOT NULL, tgl TEXT NOT NULL, cara TEXT NOT NULL, berkas_id INTEGER, status TEXT NOT NULL DEFAULT 'menunggu', oleh TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tarik(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL, nominal INTEGER NOT NULL, tgl TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'menunggu');
CREATE TABLE IF NOT EXISTS keluar(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL, alasan TEXT NOT NULL, tgl TEXT NOT NULL, rincian TEXT NOT NULL, nominal INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'menunggu');
CREATE TABLE IF NOT EXISTS usulan(id INTEGER PRIMARY KEY, jenis TEXT NOT NULL, isi TEXT NOT NULL, dasar TEXT, status TEXT NOT NULL DEFAULT 'menunggu');
CREATE TABLE IF NOT EXISTS siklus(id INTEGER PRIMARY KEY, kode TEXT NOT NULL UNIQUE, periode TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN('menunggu','disetujui','dikirim','dicocokkan','ditutup','batal')), dibuat TEXT NOT NULL, oleh TEXT NOT NULL, dikirim TEXT, diimpor TEXT, ditutup TEXT, tertagih INTEGER NOT NULL DEFAULT 0, masuk INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS siklus_baris(id INTEGER PRIMARY KEY, siklus_id INTEGER NOT NULL REFERENCES siklus(id), anggota_id INTEGER NOT NULL, wajib INTEGER NOT NULL, sukarela INTEGER NOT NULL DEFAULT 0, angsuran INTEGER NOT NULL DEFAULT 0, rincian TEXT NOT NULL, total INTEGER NOT NULL, terpotong INTEGER, hasil TEXT, catatan TEXT, tindak TEXT, UNIQUE(siklus_id, anggota_id));
CREATE TABLE IF NOT EXISTS pengeluaran(id INTEGER PRIMARY KEY, tgl TEXT NOT NULL, akun TEXT NOT NULL, penerima TEXT NOT NULL, keterangan TEXT NOT NULL, nominal INTEGER NOT NULL, dari TEXT NOT NULL, berkas_id INTEGER, konflik TEXT, status TEXT NOT NULL DEFAULT 'menunggu', oleh TEXT NOT NULL, jurnal_id INTEGER);
CREATE TABLE IF NOT EXISTS penitip(id INTEGER PRIMARY KEY, nama TEXT NOT NULL, jenis TEXT NOT NULL CHECK(jenis IN('anggota','umum')), anggota_id INTEGER, kontak TEXT, komisi INTEGER NOT NULL, rekening TEXT, mulai TEXT NOT NULL, aktif INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS barang(id INTEGER PRIMARY KEY, kode TEXT NOT NULL UNIQUE, nama TEXT NOT NULL, varian TEXT, kategori TEXT NOT NULL, penitip_id INTEGER REFERENCES penitip(id), hpp INTEGER NOT NULL DEFAULT 0, margin INTEGER NOT NULL DEFAULT 0, harga INTEGER NOT NULL, stok INTEGER NOT NULL DEFAULT 0 CHECK(stok>=0), nilai INTEGER NOT NULL DEFAULT 0, minimum INTEGER NOT NULL DEFAULT 0, aktif INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS stok_mutasi(id INTEGER PRIMARY KEY, barang_id INTEGER NOT NULL, tgl TEXT NOT NULL, jenis TEXT NOT NULL, qty INTEGER NOT NULL, nilai INTEGER NOT NULL DEFAULT 0, hpp INTEGER, keterangan TEXT, oleh TEXT);
CREATE TABLE IF NOT EXISTS shift(id INTEGER PRIMARY KEY, kasir_id INTEGER NOT NULL, kasir TEXT NOT NULL, tgl TEXT NOT NULL, buka TEXT NOT NULL, modal INTEGER NOT NULL, tutup TEXT, seharusnya INTEGER, dihitung INTEGER, pecahan TEXT, alasan TEXT, status TEXT NOT NULL DEFAULT 'buka');
CREATE TABLE IF NOT EXISTS penjualan(id INTEGER PRIMARY KEY, nomor TEXT NOT NULL UNIQUE, shift_id INTEGER NOT NULL, tgl TEXT NOT NULL, waktu TEXT NOT NULL, anggota_id INTEGER, total INTEGER NOT NULL, cara TEXT NOT NULL CHECK(cara IN('tunai','transfer')), bayar INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'sah', jurnal_id INTEGER, alasan_batal TEXT);
CREATE INDEX IF NOT EXISTS ix_pj ON penjualan(tgl, anggota_id);
CREATE TABLE IF NOT EXISTS penjualan_baris(id INTEGER PRIMARY KEY, penjualan_id INTEGER NOT NULL REFERENCES penjualan(id), barang_id INTEGER NOT NULL, nama TEXT NOT NULL, qty INTEGER NOT NULL, harga INTEGER NOT NULL, hpp_total INTEGER NOT NULL DEFAULT 0, penitip_id INTEGER, komisi INTEGER NOT NULL DEFAULT 0, titipan_id INTEGER);
CREATE TABLE IF NOT EXISTS titipan_bayar(id INTEGER PRIMARY KEY, penitip_id INTEGER NOT NULL, tgl TEXT NOT NULL, terjual INTEGER NOT NULL, komisi INTEGER NOT NULL, hak INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'menunggu', oleh TEXT NOT NULL, dibayar TEXT);
CREATE TABLE IF NOT EXISTS opname(id INTEGER PRIMARY KEY, tgl TEXT NOT NULL, saksi TEXT NOT NULL, baris TEXT NOT NULL, selisih INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'menunggu', oleh TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tenant(id INTEGER PRIMARY KEY, nama TEXT NOT NULL, kios TEXT NOT NULL, pemilik TEXT NOT NULL, email TEXT, skema TEXT NOT NULL CHECK(skema IN('sewa','bagi_hasil')), nilai INTEGER NOT NULL, utilitas INTEGER NOT NULL DEFAULT 0, mulai TEXT NOT NULL, sampai TEXT NOT NULL, aktif INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS omzet(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, periode TEXT NOT NULL, nominal INTEGER NOT NULL, tgl TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'menunggu', UNIQUE(tenant_id, periode));
CREATE TABLE IF NOT EXISTS tagihan(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, periode TEXT NOT NULL, pokok INTEGER NOT NULL, utilitas INTEGER NOT NULL, total INTEGER NOT NULL, terbit TEXT NOT NULL, tempo TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'terbit', berkas_id INTEGER, cara TEXT, dibayar TEXT, UNIQUE(tenant_id, periode));
CREATE TABLE IF NOT EXISTS menu(id INTEGER PRIMARY KEY, nama TEXT NOT NULL, kategori TEXT NOT NULL, hpp INTEGER NOT NULL, margin INTEGER NOT NULL, harga INTEGER NOT NULL, aktif INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS kantin_hari(id INTEGER PRIMARY KEY, tgl TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'buka', tunai INTEGER NOT NULL DEFAULT 0, transfer INTEGER NOT NULL DEFAULT 0, penjualan INTEGER NOT NULL DEFAULT 0, hpp INTEGER NOT NULL DEFAULT 0, sisa_hpp INTEGER NOT NULL DEFAULT 0, setor INTEGER, alasan TEXT, oleh TEXT);
CREATE TABLE IF NOT EXISTS kantin_porsi(hari_id INTEGER NOT NULL, menu_id INTEGER NOT NULL, siap INTEGER NOT NULL DEFAULT 0, terjual INTEGER NOT NULL DEFAULT 0, transfer INTEGER NOT NULL DEFAULT 0, harga INTEGER NOT NULL, hpp INTEGER NOT NULL, PRIMARY KEY(hari_id, menu_id));
CREATE TABLE IF NOT EXISTS rapat(id INTEGER PRIMARY KEY, jenis TEXT NOT NULL CHECK(jenis IN('RAT','RALB')), judul TEXT NOT NULL, tahun INTEGER NOT NULL, tgl TEXT NOT NULL, jam TEXT NOT NULL, tempat TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'disiapkan' CHECK(status IN('disiapkan','diundang','registrasi','selesai')), diundang TEXT, kode TEXT, dpt INTEGER, pimpinan TEXT, sekretaris TEXT, catatan TEXT);
CREATE TABLE IF NOT EXISTS agenda(id INTEGER PRIMARY KEY, rapat_id INTEGER NOT NULL REFERENCES rapat(id), urut INTEGER NOT NULL, jam TEXT, judul TEXT NOT NULL, cara TEXT NOT NULL CHECK(cara IN('aklamasi','voting')), topik TEXT, status TEXT NOT NULL DEFAULT 'berikutnya', setuju INTEGER NOT NULL DEFAULT 0, tidak INTEGER NOT NULL DEFAULT 0, abstain INTEGER NOT NULL DEFAULT 0, hasil TEXT, catatan TEXT);
CREATE TABLE IF NOT EXISTS hadir(rapat_id INTEGER NOT NULL, anggota_id INTEGER NOT NULL, rencana TEXT, waktu TEXT, PRIMARY KEY(rapat_id, anggota_id));
CREATE TABLE IF NOT EXISTS sudah_memilih(agenda_id INTEGER NOT NULL, anggota_id INTEGER NOT NULL, PRIMARY KEY(agenda_id, anggota_id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS shu(id INTEGER PRIMARY KEY, tahun INTEGER NOT NULL UNIQUE, bersih INTEGER NOT NULL, alokasi TEXT NOT NULL, status TEXT NOT NULL, agenda_id INTEGER, waktu TEXT NOT NULL, oleh TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shu_anggota(shu_id INTEGER NOT NULL, anggota_id INTEGER NOT NULL, dasar_simpanan INTEGER NOT NULL, dasar_usaha INTEGER NOT NULL, jasa_simpanan INTEGER NOT NULL, jasa_usaha INTEGER NOT NULL, total INTEGER NOT NULL, ke TEXT NOT NULL, PRIMARY KEY(shu_id, anggota_id));
CREATE TABLE IF NOT EXISTS pengumuman(id INTEGER PRIMARY KEY, judul TEXT NOT NULL, isi TEXT NOT NULL, jenis TEXT NOT NULL DEFAULT 'umum', tgl TEXT NOT NULL, sampai TEXT, oleh TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dokumen(id INTEGER PRIMARY KEY, jenis TEXT NOT NULL, judul TEXT NOT NULL, anggota_id INTEGER, berkas_id INTEGER NOT NULL, versi INTEGER NOT NULL DEFAULT 1, ganti_dari INTEGER, tgl TEXT NOT NULL, oleh TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS notifikasi(id INTEGER PRIMARY KEY, pengguna_id INTEGER NOT NULL, judul TEXT NOT NULL, isi TEXT, rute TEXT, waktu TEXT NOT NULL, dibaca INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS ix_nt ON notifikasi(pengguna_id, dibaca);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, waktu TEXT NOT NULL, pengguna_id INTEGER, siapa TEXT NOT NULL, peran TEXT NOT NULL, aksi TEXT NOT NULL, objek TEXT NOT NULL, rincian TEXT, sebelum TEXT NOT NULL, sidik TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS audit_tak_ubah BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'Jejak audit tidak bisa diubah'); END;
CREATE TRIGGER IF NOT EXISTS audit_tak_hapus BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'Jejak audit tidak bisa dihapus'); END;
CREATE TRIGGER IF NOT EXISTS jurnal_tak_ubah BEFORE UPDATE ON jurnal_baris BEGIN SELECT RAISE(ABORT,'Jurnal tidak bisa diubah'); END;
CREATE TRIGGER IF NOT EXISTS jurnal_tak_hapus BEFORE DELETE ON jurnal_baris BEGIN SELECT RAISE(ABORT,'Jurnal tidak bisa dihapus'); END;
CREATE TABLE IF NOT EXISTS akses_data(id INTEGER PRIMARY KEY, anggota_id INTEGER NOT NULL, oleh TEXT NOT NULL, peran TEXT NOT NULL, alasan TEXT NOT NULL, waktu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS unduhan(id INTEGER PRIMARY KEY, kode TEXT NOT NULL, bentuk TEXT NOT NULL, oleh TEXT NOT NULL, waktu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS catatan_awas(id INTEGER PRIMARY KEY, tgl TEXT NOT NULL, aspek TEXT NOT NULL, isi TEXT NOT NULL, saran TEXT, oleh TEXT NOT NULL, tanggapan TEXT, penanggap TEXT, status TEXT NOT NULL DEFAULT 'terbuka');
CREATE TABLE IF NOT EXISTS kas_opname(id INTEGER PRIMARY KEY, tgl TEXT NOT NULL, akun TEXT NOT NULL, buku INTEGER NOT NULL, fisik INTEGER NOT NULL, pecahan TEXT NOT NULL, alasan TEXT, saksi TEXT NOT NULL, oleh TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rekon_bank(id INTEGER PRIMARY KEY, tgl TEXT NOT NULL, buku INTEGER NOT NULL, koran INTEGER NOT NULL, pos TEXT NOT NULL, oleh TEXT NOT NULL);
`;

export const AKUN = [
  ['1-1100', 'Kas koperasi', 'Aset lancar', 'D'], ['1-1110', 'Kas toko', 'Aset lancar', 'D'], ['1-1120', 'Kas kantin', 'Aset lancar', 'D'], ['1-1200', 'Bank', 'Aset lancar', 'D'],
  ['1-1300', 'Piutang pinjaman anggota', 'Aset lancar', 'D'], ['1-1390', 'Cadangan kerugian piutang', 'Aset lancar', 'K'], ['1-1400', 'Piutang tenant', 'Aset lancar', 'D'],
  ['1-1500', 'Persediaan toko', 'Aset lancar', 'D'], ['1-1510', 'Persediaan bahan kantin', 'Aset lancar', 'D'], ['1-1700', 'Biaya dibayar di muka', 'Aset lancar', 'D'],
  ['1-2100', 'Bangunan dan kios', 'Aset tetap', 'D'], ['1-2300', 'Inventaris dan peralatan', 'Aset tetap', 'D'], ['1-2900', 'Akumulasi penyusutan', 'Aset tetap', 'K'],
  ['2-1100', 'Simpanan sukarela anggota', 'Kewajiban', 'K'], ['2-1150', 'Kelebihan potong gaji', 'Kewajiban', 'K'], ['2-1200', 'Utang pemasok', 'Kewajiban', 'K'], ['2-1250', 'Utang titipan', 'Kewajiban', 'K'],
  ['2-1410', 'Dana pengurus', 'Kewajiban', 'K'], ['2-1420', 'Dana pengawas', 'Kewajiban', 'K'], ['2-1430', 'Dana karyawan', 'Kewajiban', 'K'], ['2-1440', 'Dana sosial', 'Kewajiban', 'K'], ['2-1450', 'SHU anggota belum dibayar', 'Kewajiban', 'K'],
  ['2-1500', 'Utang pajak', 'Kewajiban', 'K'], ['2-1600', 'Pengembalian simpanan belum dibayar', 'Kewajiban', 'K'],
  ['3-1100', 'Simpanan pokok', 'Ekuitas', 'K'], ['3-1200', 'Simpanan wajib', 'Ekuitas', 'K'], ['3-1300', 'Dana cadangan', 'Ekuitas', 'K'], ['3-1400', 'SHU belum dibagi', 'Ekuitas', 'K'], ['3-1900', 'Penampung saldo awal', 'Ekuitas', 'K'],
  ['4-1100', 'Pendapatan jasa pinjaman', 'Pendapatan', 'K'], ['4-2100', 'Penjualan toko', 'Pendapatan', 'K'], ['4-2200', 'Komisi titip jual', 'Pendapatan', 'K'], ['4-3100', 'Penjualan kantin', 'Pendapatan', 'K'], ['4-4100', 'Pendapatan tenant', 'Pendapatan', 'K'], ['4-9100', 'Pendapatan lain', 'Pendapatan', 'K'],
  ['5-1100', 'Harga pokok penjualan toko', 'Beban pokok', 'D'], ['5-1200', 'Bahan kantin terpakai', 'Beban pokok', 'D'],
  ['6-1100', 'Beban gaji dan honor', 'Beban usaha', 'D'], ['6-1200', 'Beban listrik, air, internet', 'Beban usaha', 'D'], ['6-1300', 'Beban ATK dan cetak', 'Beban usaha', 'D'], ['6-1400', 'Beban rapat', 'Beban usaha', 'D'], ['6-1500', 'Beban pemeliharaan', 'Beban usaha', 'D'], ['6-1600', 'Beban penyusutan', 'Beban usaha', 'D'], ['6-1700', 'Beban kerugian piutang', 'Beban usaha', 'D'], ['6-1800', 'Selisih kas dan persediaan', 'Beban usaha', 'D'], ['6-1900', 'Beban lain', 'Beban usaha', 'D'],
];

// Nilai awal mengikuti AD/ART 2021. Yang tidak diatur AD/ART ditandai "Perlu ditetapkan Pengurus/RAT".
export const PARAMETER = {
  simpanan_pokok: { nama: 'Simpanan pokok', nilai: '100000', satuan: 'rp', dasar: 'AD Pasal 35, ART Pasal 19' },
  simpanan_wajib: { nama: 'Simpanan wajib per bulan', nilai: '50000', satuan: 'rp', dasar: 'ART Pasal 4 ayat (2) huruf e' },
  batas_total_pinjaman: { nama: 'Batas pinjaman per anggota, semua paket', nilai: '50000000', satuan: 'rp', dasar: 'Contoh, perlu ditetapkan Pengurus dan RAT' },
  batas_cair_ketua: { nama: 'Pencairan di atas nilai ini perlu Ketua', nilai: '20000000', satuan: 'rp', dasar: 'Contoh, perlu ditetapkan Pengurus' },
  masa_plafon_bulan: { nama: 'Masa berlaku jawaban plafon gaji', nilai: '6', satuan: 'bulan', dasar: 'Contoh, perlu ditetapkan Pengurus' },
  tgl_potong: { nama: 'Tanggal potong gaji', nilai: '24', satuan: 'tanggal', dasar: 'Contoh, sesuaikan dengan Keuangan RSUD' },
  tunai_besar: { nama: 'Transaksi tunai besar yang dipantau', nilai: '10000000', satuan: 'rp', dasar: 'Contoh, perlu ditetapkan Pengurus' },
  jatuh_tempo_tenant: { nama: 'Jatuh tempo tagihan tenant', nilai: '15', satuan: 'tanggal', dasar: 'Contoh, ikuti kontrak' },
  shu_cadangan: { nama: 'SHU: dana cadangan', nilai: '25', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf a' },
  shu_anggota: { nama: 'SHU: dana anggota', nilai: '64', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf b' },
  shu_pengurus: { nama: 'SHU: dana pengurus', nilai: '5', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf c' },
  shu_sosial: { nama: 'SHU: dana sosial', nilai: '2', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf d' },
  shu_karyawan: { nama: 'SHU: dana karyawan', nilai: '1', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf e' },
  shu_pengawas: { nama: 'SHU: dana pengawas', nilai: '3', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf f' },
  shu_jasa_pembelian: { nama: 'Dana anggota: bagian jasa pembelian', nilai: '80', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf b' },
  shu_jasa_simpanan: { nama: 'Dana anggota: bagian jasa simpanan', nilai: '20', satuan: '%', dasar: 'ART Pasal 21 ayat (3) huruf b' },
  shu_min_bulan: { nama: 'Lama keanggotaan agar mendapat SHU', nilai: '3', satuan: 'bulan', dasar: 'ART Pasal 21 ayat (4)' },
  undangan_hari: { nama: 'Undangan rapat paling lambat', nilai: '14', satuan: 'hari sebelum', dasar: 'AD Pasal 7 ayat (5)' },
};

export const MATRIKS = [
  ['anggota_baru', 'Anggota baru', 0, ['sekretaris']],
  ['anggota_keluar', 'Anggota keluar', 0, ['ketua']],
  ['koreksi_anggota', 'Koreksi data anggota', 0, ['sekretaris']],
  ['setoran', 'Setoran dan pembayaran anggota', 0, ['bendahara']],
  ['tarik', 'Penarikan simpanan sukarela', 0, ['bendahara']],
  ['pinjaman', 'Pinjaman', 0, ['bendahara', 'ketua']],
  ['pinjaman', 'Pinjaman besar', 25000000, ['bendahara', 'ketua', 'pengawas']],
  ['pencairan', 'Pencairan besar', 0, ['ketua']],
  ['potong_gaji', 'Daftar potong gaji', 0, ['ketua']],
  ['pengeluaran', 'Pengeluaran', 0, ['bendahara']],
  ['pengeluaran', 'Pengeluaran besar', 1000000, ['bendahara', 'ketua']],
  ['jurnal', 'Jurnal manual', 0, ['ketua']],
  ['tutup_kasir', 'Setoran kasir toko', 0, ['bendahara']],
  ['opname', 'Penyesuaian stok', 0, ['bendahara']],
  ['titipan', 'Pembayaran penitip', 0, ['bendahara']],
  ['kantin', 'Setoran kantin', 0, ['bendahara']],
  ['tenant_bayar', 'Pembayaran tenant', 0, ['bendahara']],
  ['shu', 'Pembagian SHU', 0, ['ketua']],
  ['pengaturan', 'Perubahan aturan dan pengguna', 0, ['ketua']],
];
export const SKEMA_TAMBAHAN = `CREATE TABLE IF NOT EXISTS perangkat(token TEXT NOT NULL, pengguna_id INTEGER NOT NULL, dibuat TEXT NOT NULL, PRIMARY KEY(token,pengguna_id));
CREATE TABLE IF NOT EXISTS dua_langkah(pengguna_id INTEGER PRIMARY KEY REFERENCES pengguna(id), rahasia TEXT, baru TEXT, baru_sampai INTEGER, aktif TEXT, langkah INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS kode_pemulihan(id INTEGER PRIMARY KEY, pengguna_id INTEGER NOT NULL REFERENCES pengguna(id), kode TEXT NOT NULL, dipakai TEXT);`;
