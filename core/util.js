// Alat bantu yang dipakai server dan peramban. Tanpa paket luar.

export class Galat extends Error {
  constructor(pesan, status = 400, info) { super(pesan); this.status = status; this.info = info; }
}
export const pastikan = (syarat, pesan, status = 400) => { if (!syarat) throw new Galat(pesan, status); };

// ---------- Waktu (selalu WIB) ----------
const p2 = (n) => String(n).padStart(2, '0');
export const wib = (d) => new Date(d.getTime() + 7 * 3600e3);
export const tglDari = (d) => wib(d).toISOString().slice(0, 10);
export const waktuDari = (d) => wib(d).toISOString().slice(0, 19).replace('T', ' ');
export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const tglPanjang = (t) => t ? `${+t.slice(8, 10)} ${BULAN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : '';
export const tglPendek = (t) => t ? `${+t.slice(8, 10)} ${BULAN[+t.slice(5, 7) - 1].slice(0, 3)} ${t.slice(0, 4)}` : '';
export const hariDari = (t) => HARI[new Date(t + 'T00:00:00Z').getUTCDay()];
export const namaPeriode = (p) => `${BULAN[+p.slice(5, 7) - 1]} ${p.slice(0, 4)}`;
export const tambahBulan = (periode, n) => {
  const i = +periode.slice(0, 4) * 12 + (+periode.slice(5, 7) - 1) + n;
  return `${Math.floor(i / 12)}-${p2((i % 12) + 1)}`;
};
export const tambahHari = (t, n) => { const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const selisihHari = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const akhirBulan = (periode) => tambahHari(tambahBulan(periode, 1) + '-01', -1);
export const tglSah = (t) => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(Date.parse(t)) && new Date(t + 'T00:00:00Z').toISOString().slice(0, 10) === t;

// ---------- Angka ----------
export const rp = (n) => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(Math.round(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const ribu = (n) => (n < 0 ? '-' : '') + Math.abs(Math.round(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const persen = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',') + '%';
export const jasaTeks = (bp) => persen(bp / 100, 2);
export function uang(v, nama = 'Nominal', { min = 1, maks = 1e12 } = {}) {
  const n = typeof v === 'string' ? Number(v.replace(/[^\d-]/g, '')) : v;
  pastikan(Number.isSafeInteger(n), `${nama} harus berupa angka bulat.`);
  pastikan(n >= min, min === 1 ? `${nama} harus lebih dari nol.` : `${nama} paling sedikit ${rp(min)}.`);
  pastikan(n <= maks, `${nama} terlalu besar.`);
  return n;
}
export function bulat(v, nama, { min = 0, maks = 1e9 } = {}) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  pastikan(Number.isInteger(n) && n >= min && n <= maks, `${nama} harus angka antara ${min} dan ${maks}.`);
  return n;
}
export function teks(v, nama, { min = 1, maks = 200, wajib = true } = {}) {
  const s = (v ?? '').toString().trim();
  if (!s && !wajib) return null;
  pastikan(s.length >= min, min > 1 ? `${nama} paling sedikit ${min} karakter.` : `${nama} wajib diisi.`);
  pastikan(s.length <= maks, `${nama} paling banyak ${maks} karakter.`);
  return s;
}
export function pilih(v, daftar, nama) { pastikan(daftar.includes(v), `${nama} tidak dikenal.`); return v; }
const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
export function terbilang(n) {
  n = Math.floor(n);
  const f = (x) => {
    if (x < 12) return SATUAN[x];
    if (x < 20) return f(x - 10) + ' belas';
    if (x < 100) return f(Math.floor(x / 10)) + ' puluh ' + f(x % 10);
    if (x < 200) return 'seratus ' + f(x - 100);
    if (x < 1000) return f(Math.floor(x / 100)) + ' ratus ' + f(x % 100);
    if (x < 2000) return 'seribu ' + f(x - 1000);
    if (x < 1e6) return f(Math.floor(x / 1000)) + ' ribu ' + f(x % 1000);
    if (x < 1e9) return f(Math.floor(x / 1e6)) + ' juta ' + f(x % 1e6);
    return f(Math.floor(x / 1e9)) + ' miliar ' + f(x % 1e9);
  };
  return (n === 0 ? 'nol' : f(n)).replace(/\s+/g, ' ').trim() + ' rupiah';
}

// ---------- SHA-256 (sinkron, sama di server dan peramban) ----------
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256(str) {
  const b = new TextEncoder().encode(str), l = b.length, n = ((l + 8) >> 6) + 1;
  const m = new Uint8Array(n * 64); m.set(b); m[l] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(n * 64 - 4, l * 8); dv.setUint32(n * 64 - 8, Math.floor(l / 0x20000000));
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64), r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let i = 0; i < n; i++) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i * 64 + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = r(w[t - 15], 7) ^ r(w[t - 15], 18) ^ (w[t - 15] >>> 3), s1 = r(w[t - 2], 17) ^ r(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = w[t - 16] + s0 + w[t - 7] + s1;
    }
    let [a, b2, c, d, e, f, g, hh] = h;
    for (let t = 0; t < 64; t++) {
      const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b2) ^ (a & c) ^ (b2 & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b2; b2 = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b2; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('');
}
export const samarEmail = (e) => e ? e[0] + '•••••' + e.slice(e.indexOf('@')) : '';
export const akhir4 = (s) => s ? '•••• ' + String(s).slice(-4) : '';
export const inisial = (n) => (n || '').replace(/^(dr|drg|ns|hj?)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
