// Pekerjaan pada berkas basis data: membuka, mencadangkan, mengosongkan data contoh.
import { join } from 'node:path';
import { mkdirSync, existsSync, renameSync, readdirSync, unlinkSync } from 'node:fs';
import { bukaBasis } from './basis.mjs';
import { aturMeta, konteks, audit, meta } from '../core/inti.js';
import { isiPaket } from '../core/contoh.js';
import { waktuDari } from '../core/util.js';
export const DIR = process.env.KSB_DATA || join(process.cwd(), 'data');
const F = () => join(DIR, 'koperasi.db');
export function buka() { mkdirSync(DIR, { recursive: true }); return bukaBasis(F()); }
export function cadangkan(db, label = '') { const d = join(DIR, 'cadangan'); mkdirSync(d, { recursive: true }); const f = join(d, `koperasi-${waktuDari(new Date()).replace(/[: ]/g, '-')}${label}.db`); if (!existsSync(f)) db.salin(f); const semua = readdirSync(d).filter((x) => /^koperasi-[\d-]+\.db$/.test(x)).sort(); for (const x of semua.slice(0, -14)) unlinkSync(join(d, x)); return f; }
// Data contoh dipindahkan ke cadangan, lalu dimulai dengan basis data baru yang hanya berisi akun penyiap.
export function kosongkan(db, env, idPenyiap) {
  if (meta(db, 'contoh') !== '1') throw new Error('Basis data ini bukan data contoh. Tidak ada yang diubah.');
  const u = db.get('SELECT * FROM pengguna WHERE id=? AND penyiap=1', idPenyiap); if (!u) throw new Error('Akun penyiap tidak ditemukan.');
  // Verifikasi dua langkah penyiap dan kunci cadangan ikut dibawa.
  const dua = db.get('SELECT * FROM dua_langkah WHERE pengguna_id=?', u.id), kode = db.all('SELECT * FROM kode_pemulihan WHERE pengguna_id=?', u.id), ikut = ['kunci_cadangan', 'cadangan_disalin'].map((k) => [k, meta(db, k)]), f = cadangkan(db, '-contoh'); db.tutup(); for (const x of ['', '-wal', '-shm']) if (existsSync(F() + x)) x ? unlinkSync(F() + x) : renameSync(F(), F() + '.lama');
  const b = buka(); b.tx(() => { const id = b.run("INSERT INTO pengguna(nama,email,sandi,peran,status,penyiap,dibuat) VALUES(?,?,?,?,?,1,?)", u.nama, u.email, u.sandi, u.peran, u.status, u.dibuat).id; if (dua?.aktif) { b.run('INSERT INTO dua_langkah(pengguna_id,rahasia,aktif,langkah) VALUES(?,?,?,?)', id, dua.rahasia, dua.aktif, dua.langkah); for (const k of kode) b.run('INSERT INTO kode_pemulihan(pengguna_id,kode,dipakai) VALUES(?,?,?)', id, k.kode, k.dipakai); } for (const [k, n] of ikut) if (n) aturMeta(b, k, n); isiPaket(b); aturMeta(b, 'contoh', '0'); audit(konteks(b, env, null), 'Memulai data sebenarnya', 'Data contoh dikosongkan'); }); unlinkSync(F() + '.lama'); return { db: b, cadangan: f };
}
