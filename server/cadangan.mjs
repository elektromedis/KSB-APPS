// Cadangan terkunci: ECDH P-256 sekali pakai, HKDF-SHA256, lalu AES-256-GCM.
// Server hanya memegang kunci publik, jadi berkas ini tidak bisa dibuka dari server sendiri.
import { createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readSync, closeSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, createECDH, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { createGzip, createGunzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { join, basename } from 'node:path';

const TANDA = Buffer.from('KSBCAD1\n'), KEPALA = 8 + 65 + 12, NAMA = /^koperasi-[\d-]+(-contoh)?\.ksbcad$/, SIMPAN = 14;
const turunkan = (rahasia, eph, publik) => Buffer.from(hkdfSync('sha256', rahasia, eph, Buffer.concat([Buffer.from('koperasi-ksb-cadangan-1'), publik]), 32));
export const folder = (dir) => join(dir, 'cadangan-terkunci');
export function sahPublik(hex) { if (typeof hex !== 'string' || !/^04[0-9a-f]{128}$/.test(hex)) return false; try { const e = createECDH('prime256v1'); e.generateKeys(); e.computeSecret(Buffer.from(hex, 'hex')); return true; } catch { return false; } }
function kepalaBaru(publikHex) {
  const publik = Buffer.from(publikHex, 'hex'), e = createECDH('prime256v1'), eph = e.generateKeys(), iv = randomBytes(12);
  return { eph, iv, kunci: turunkan(e.computeSecret(publik), eph, publik) };
}
export function daftar(dir) { const d = folder(dir); if (!existsSync(d)) return []; return readdirSync(d).filter((x) => NAMA.test(x)).sort().reverse().map((nama) => ({ nama, ukuran: statSync(join(d, nama)).size })); }
// Teks acak yang dikunci dengan kunci publik, untuk membuktikan kunci milik pemegangnya masih cocok.
export function tantangan(publikHex) { const { eph, iv, kunci } = kepalaBaru(publikHex), isi = randomBytes(24).toString('hex'), c = createCipheriv('aes-256-gcm', kunci, iv), d = Buffer.concat([c.update(isi), c.final(), c.getAuthTag()]); return { publik: publikHex, eph: eph.toString('hex'), iv: iv.toString('hex'), isi: d.toString('hex'), sidik: createHash('sha256').update(isi).digest('hex') }; }

// asal: berkas basis data hasil VACUUM INTO. Kunci data ikut dikunci supaya nomor rekening bisa dibuka lagi setelah pemulihan.
export async function kunciCadangan({ dir, asal, publik, kunciData, dibuat }) {
  const d = folder(dir); mkdirSync(d, { recursive: true, mode: 0o700 }); const nama = basename(asal).replace(/\.db$/, '.ksbcad'), tuju = join(d, nama), sementara = tuju + '.tulis', { eph, iv, kunci } = kepalaBaru(publik), kepala = Buffer.concat([TANDA, eph, iv]);
  const c = createCipheriv('aes-256-gcm', kunci, iv); c.setAAD(kepala); const w = createWriteStream(sementara, { mode: 0o600 }); w.write(kepala); let ada = false;
  const awal = Buffer.from(JSON.stringify({ format: 1, dibuat, ukuran: statSync(asal).size, kunci_data: kunciData }) + '\n'); const depan = new Transform({ transform(x, _, y) { if (!ada) { ada = true; this.push(awal); } y(null, x); } });
  await pipeline(createReadStream(asal), depan, createGzip({ level: 6 }), c, new Transform({ transform(x, _, y) { y(null, x); }, flush(y) { this.push(c.getAuthTag()); y(); } }), w);
  renameSync(sementara, tuju); for (const x of daftar(dir).slice(SIMPAN)) unlinkSync(join(d, x.nama)); return nama;
}
// Kunci di berkas simpanan: 64 huruf heksa dalam kelompok empat, ditambah empat huruf pemeriksa.
export function bacaKunci(teks) {
  const m = /((?:[0-9A-F]{4}[\s-]+){16}[0-9A-F]{4})(?![0-9A-F])/i.exec(teks); if (!m) throw new Error('Kunci tidak ditemukan di berkas itu.');
  const h = m[1].replace(/[^0-9a-f]/gi, '').toLowerCase(), k = h.slice(0, 64); if (createHash('sha256').update(k).digest('hex').slice(0, 4) !== h.slice(64)) throw new Error('Kunci salah ketik. Periksa lagi setiap kelompok hurufnya.');
  return k;
}
// Membuka cadangan ke folder kosong. Tidak pernah menimpa berkas yang sudah ada.
export async function pulihkan({ berkas, kunciTeks, ke }) {
  mkdirSync(ke, { recursive: true, mode: 0o700 }); for (const x of ['koperasi.db', 'kunci-data']) if (existsSync(join(ke, x))) throw new Error(`Folder tujuan sudah berisi ${x}. Pakai folder kosong.`);
  const besar = statSync(berkas).size; if (besar < KEPALA + 16) throw new Error('Berkas cadangan tidak lengkap.'); const f = openSync(berkas, 'r'), kepala = Buffer.alloc(KEPALA), tag = Buffer.alloc(16); readSync(f, kepala, 0, KEPALA, 0); readSync(f, tag, 0, 16, besar - 16); closeSync(f);
  if (!kepala.subarray(0, 8).equals(TANDA)) throw new Error('Ini bukan berkas cadangan Koperasi KSB.'); const eph = kepala.subarray(8, 73), iv = kepala.subarray(73), e = createECDH('prime256v1'); e.setPrivateKey(Buffer.from(bacaKunci(kunciTeks), 'hex'));
  const c = createDecipheriv('aes-256-gcm', turunkan(e.computeSecret(eph), eph, e.getPublicKey()), iv); c.setAAD(kepala); c.setAuthTag(tag); const sementara = join(ke, 'koperasi.db.tulis'); let awal = Buffer.alloc(0), info = null;
  try {
    await pipeline(createReadStream(berkas, { start: KEPALA, end: besar - 17 }), c, createGunzip(), new Transform({ transform(x, _, y) { if (info) return y(null, x); awal = Buffer.concat([awal, x]); const i = awal.indexOf(10); if (i < 0) return y(); info = JSON.parse(awal.subarray(0, i).toString()); y(null, awal.subarray(i + 1)); } }), createWriteStream(sementara, { mode: 0o600 }));
  } catch { if (existsSync(sementara)) unlinkSync(sementara); throw new Error('Cadangan tidak bisa dibuka. Kuncinya bukan pasangan berkas ini, atau berkasnya rusak.'); }
  if (statSync(sementara).size !== info.ukuran) { unlinkSync(sementara); throw new Error('Isi cadangan tidak lengkap.'); }
  renameSync(sementara, join(ke, 'koperasi.db')); writeFileSync(join(ke, 'kunci-data'), info.kunci_data, { mode: 0o600 }); return { dibuat: info.dibuat, ukuran: info.ukuran };
}
export const bacaTeks = (f) => readFileSync(f, 'utf8');
