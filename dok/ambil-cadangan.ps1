# Mengambil cadangan terkunci Koperasi KSB dari server ke komputer ini. Penjelasan ada di dok/CADANGAN.md.
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$')][string]$Server,
  [string]$Tujuan = 'C:\Koperasi-Cadangan',
  [string]$Asal = '/opt/koperasi/data/cadangan-terkunci',
  [int]$Simpan = 60
)
$ErrorActionPreference = 'Stop'
$pola = '^koperasi-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}(-contoh)?\.ksbcad$'
$opsi = @('-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=20')
New-Item -ItemType Directory -Force -Path $Tujuan | Out-Null
function Catat([string]$teks) {
  $baris = '{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $teks
  Write-Output $baris
  Add-Content -Path (Join-Path $Tujuan 'catatan.txt') -Value $baris -Encoding UTF8
}
function Jalankan([string]$program, [string[]]$argumen) {
  # Pesan peringatan ssh di stderr tidak dianggap gagal. Yang dilihat adalah kode keluarnya.
  $lama = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $hasil = & $program @argumen 2>$null } finally { $ErrorActionPreference = $lama }
  if ($LASTEXITCODE -ne 0) { throw "$program gagal dengan kode $LASTEXITCODE" }
  return $hasil
}
try {
  $daftar = @()
  foreach ($b in @(Jalankan 'ssh' ($opsi + @($Server, "cd $Asal && sha256sum koperasi-*.ksbcad")))) {
    if ($b -match '^([0-9a-f]{64})\s+\*?(\S+)$') {
      $sidik = $Matches[1]; $nama = $Matches[2]
      if ($nama -match $pola) { $daftar += [pscustomobject]@{ Nama = $nama; Sidik = $sidik } }
    }
  }
  if ($daftar.Count -eq 0) { throw 'Belum ada cadangan terkunci di server. Pasang kuncinya dulu di halaman Cadangan.' }
  $baru = 0
  foreach ($c in $daftar) {
    $akhir = Join-Path $Tujuan $c.Nama
    if ((Test-Path $akhir) -and ((Get-FileHash -Algorithm SHA256 -Path $akhir).Hash -eq $c.Sidik)) { continue }
    $sementara = "$akhir.tmp"
    if (Test-Path $sementara) { Remove-Item -LiteralPath $sementara -Force }
    Jalankan 'scp' ($opsi + @('-q', "${Server}:$Asal/$($c.Nama)", $sementara)) | Out-Null
    if ((Get-FileHash -Algorithm SHA256 -Path $sementara).Hash -ne $c.Sidik) { Remove-Item -LiteralPath $sementara -Force; throw "Sidik $($c.Nama) tidak cocok" }
    Move-Item -LiteralPath $sementara -Destination $akhir -Force
    $baru++
  }
  # Hanya berkas dengan pola nama cadangan yang dirapikan: 60 terbaru dan yang pertama dari setiap bulan disimpan.
  $lokal = @(Get-ChildItem -LiteralPath $Tujuan -File | Where-Object { $_.Name -match $pola } | Sort-Object Name)
  $jaga = @{}
  $lokal | Select-Object -Last $Simpan | ForEach-Object { $jaga[$_.Name] = $true }
  $lokal | Group-Object { $_.Name.Substring(9, 7) } | ForEach-Object { $jaga[$_.Group[0].Name] = $true }
  $lokal | Where-Object { -not $jaga[$_.Name] } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force }
  Jalankan 'ssh' ($opsi + @($Server, 'docker exec koperasi-app node server/cli.mjs catat-salinan')) | Out-Null
  $terbaru = ($daftar | Sort-Object Nama | Select-Object -Last 1).Nama
  Catat "Selesai. Baru: $baru. Terbaru: $terbaru"
  $tgl = [datetime]::ParseExact($terbaru.Substring(9, 10), 'yyyy-MM-dd', $null)
  if ($tgl -lt (Get-Date).Date.AddDays(-2)) { Catat 'PERHATIAN: cadangan terbaru di server sudah lebih dari 2 hari.'; exit 3 }
  exit 0
} catch {
  Catat "GAGAL: $($_.Exception.Message)"
  exit 1
}
