# Cadangan terkunci

Server mengunci setiap cadangan dengan kunci publik (ECDH P-256 sekali pakai, HKDF-SHA256, AES-256-GCM). Kunci pembukanya hanya ada pada pemegangnya. Server tidak bisa membuka berkas `.ksbcad`, begitu juga orang yang menemukan berkasnya.

## 1. Membuat kunci (sekali, oleh Ketua atau akun penyiap)
1. Di aplikasi, buka menu akun, **Cadangan**, lalu **Buat kunci**.
2. Tekan **Unduh kunci**. Cetak, dan simpan satu salinan lagi di pengelola kata sandi.
3. Tekan **Lanjut**, pilih berkas kunci tadi, isi kata sandi, lalu **Pasang kunci**.
4. Pindahkan berkas kunci dari folder Unduhan. Jangan simpan di folder cadangan, folder yang tersinkron, chat, atau repositori.

Kalau kunci hilang, cadangan tidak bisa dibuka oleh siapa pun. Pakai **Uji kunci saya** beberapa bulan sekali.

## 2. Menyalin ke komputer Windows
Komputer mengambil berkas dari server lewat SSH. Server tidak memegang akses apa pun ke komputer itu.

Syarat: OpenSSH bawaan Windows, dan `ssh` ke server sudah berjalan tanpa bertanya sandi.

    powershell -NoProfile -ExecutionPolicy Bypass -File ambil-cadangan.ps1 -Server PENGGUNA@ALAMAT-SERVER -Tujuan C:\Koperasi-Cadangan

Skrip hanya mengunduh berkas yang belum ada, mencocokkan sidik SHA-256, lalu mencatat waktu salin di halaman Cadangan. Yang disimpan di komputer: 60 berkas terbaru dan satu berkas pertama dari setiap bulan. Hasilnya dicatat di `catatan.txt`.

Jadwal harian pukul 08.00, dikejar saat komputer menyala bila terlewat:

    $a = New-ScheduledTaskAction -Execute powershell.exe -Argument '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "C:\Koperasi-Cadangan\ambil-cadangan.ps1" -Server PENGGUNA@ALAMAT-SERVER -Tujuan C:\Koperasi-Cadangan'
    $t = New-ScheduledTaskTrigger -Daily -At 08:00
    $s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
    Register-ScheduledTask -TaskName 'Cadangan Koperasi KSB' -Action $a -Trigger $t -Settings $s

Menghapus jadwal: `Unregister-ScheduledTask -TaskName 'Cadangan Koperasi KSB'`

## 3. Memulihkan
Bisa di komputer mana pun yang punya Node 22 dan salinan kode aplikasi ini.

    node server/cli.mjs pulihkan --berkas koperasi-TANGGAL.ksbcad --kunci "Kunci cadangan Koperasi KSB.txt" --ke ./pulih

Perintah ini hanya menulis ke folder kosong, lalu memeriksa semua buku. Untuk memakai hasilnya di server: hentikan aplikasi, ganti nama folder `data` yang lama, salin `koperasi.db` dan `kunci-data` ke folder `data` baru (pemilik 1000:1000), lalu jalankan lagi.

Lakukan latihan pemulihan paling sedikit setahun sekali.
