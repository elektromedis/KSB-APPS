# Aplikasi Koperasi KSB RSUD Cipayung

Aplikasi web untuk simpanan, pinjaman, potong gaji, toko, titip jual, kantin, tenant, pembukuan, rapat anggota, dan SHU. Dibuat dengan Node 22 dan SQLite, tanpa paket luar.

## Susunan
- `core/` aturan koperasi, jurnal, persetujuan, laporan, dan semua rute
- `server/` server web, basis data, email, dan perintah
- `web/` tampilan
- `uji/` uji otomatis: `node uji/api.mjs`, `node uji/shu.mjs`, `node uji/coba.mjs`
- `dok/` panduan ini dan `compose.yml`

## Menjalankan di komputer sendiri
    KSB_HTTP=1 KSB_DATA=./data node server/cli.mjs isi-contoh
    KSB_HTTP=1 KSB_DATA=./data node server/cli.mjs buat-pengguna --nama "Nama" --email nama@contoh.test --peran sekretaris --penyiap
    KSB_HTTP=1 KSB_DATA=./data node server/index.mjs
Buka http://localhost:8080/aktivasi lalu masukkan email dan kode 6 angka yang muncul.

## Di server
Folder `/opt/koperasi`: `app/` kode, `data/` basis data dan kunci, `compose.yml`. Perintah dijalankan dari folder itu.
- Status: `docker compose ps`
- Catatan: `docker compose logs --tail 50`
- Periksa buku: `docker compose exec koperasi node server/cli.mjs periksa`
- Kode masuk baru: `docker compose exec koperasi node server/cli.mjs kode --email alamat@email`
- Cadangan sekarang: `docker compose exec koperasi node server/cli.mjs cadangkan`

Cadangan harian dibuat pukul 02.00 WIB di `data/cadangan` dan disimpan 14 hari. Salin juga ke tempat lain bersama `data/kunci-data`. Tanpa berkas kunci itu, nomor rekening anggota di cadangan tidak bisa dibuka.

## Pindah server
Hentikan kontainer, salin seluruh `/opt/koperasi` ke server baru, jalankan `docker compose up -d`, lalu arahkan DNS.

## Dari data contoh ke data asli
1. Masuk dengan akun penyiap, buka menu akun, pilih Kosongkan data contoh.
2. Tambahkan Ketua, Bendahara, dan pengurus lain. Mereka mengaktifkan akun sendiri.
3. Cocokkan paket pinjaman, simpanan, dan pembagian SHU di Pengaturan dengan keputusan rapat.
4. Impor anggota dan saldo awal dari Excel, lalu impor pinjaman yang masih berjalan.
5. Minta setiap anggota mencocokkan saldo awalnya.
