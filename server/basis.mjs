// Sambungan SQLite bawaan Node dan lingkungan (sandi, enkripsi, waktu, surat).
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt, scryptSync, timingSafeEqual, createCipheriv, createDecipheriv, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siapkanBasis } from '../core/inti.js';
import { ukuranJpeg } from '../core/pdf.js';
import { pembuatSurat } from './surat.mjs';

export const AKAR = join(dirname(fileURLToPath(import.meta.url)), '..');
export function bukaBasis(jalur) {
  const d = new DatabaseSync(jalur); d.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  const st = new Map(), siap = (q) => { let s = st.get(q); if (!s) { s = d.prepare(q); if (st.size < 800) st.set(q, s); } return s; }; let dalam = 0;
  const v = (a) => a.map((x) => x === undefined ? null : typeof x === 'boolean' ? +x : x);
  const db = { all: (q, ...a) => siap(q).all(...v(a)), get: (q, ...a) => siap(q).get(...v(a)), run: (q, ...a) => { const r = siap(q).run(...v(a)); return { id: Number(r.lastInsertRowid), changes: Number(r.changes) }; }, exec: (q) => d.exec(q),
    tx(f) { if (dalam) return f(); dalam = 1; d.exec('BEGIN IMMEDIATE'); try { const r = f(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } finally { dalam = 0; } }, tutup() { st.clear(); d.close(); }, salin: (ke) => d.prepare('VACUUM INTO ?').run(ke) };
  siapkanBasis(db); return db;
}
export function kunci(dir) { if (process.env.KSB_KUNCI) return Buffer.from(process.env.KSB_KUNCI, 'hex'); const f = join(dir, 'kunci-data'); if (!existsSync(f)) { mkdirSync(dir, { recursive: true }); writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 }); } try { chmodSync(f, 0o600); } catch {} return Buffer.from(readFileSync(f, 'utf8').trim(), 'hex'); }
const N = 16384;
export function lingkungan(dir) {
  const k = kunci(dir), surat = pembuatSurat(process.env), logoData = new Uint8Array(readFileSync(join(AKAR, 'web', 'logo.jpg')));
  const sandi = (s) => { const g = randomBytes(16); return 's1$' + g.toString('base64') + '$' + scryptSync(s.normalize('NFKC'), g, 32, { N, r: 8, p: 1, maxmem: 64e6 }).toString('base64'); };
  return { kini: () => new Date(), acak: (n) => randomBytes(n).toString('base64url'), acakAngka: (m) => randomInt(m), sandi, sandiSemu: sandi(randomBytes(12).toString('hex')),
    cocok(s, h) { if (!h) return false; const [, g, x] = h.split('$'), a = Buffer.from(x, 'base64'), b = scryptSync(s.slice(0, 200).normalize('NFKC'), Buffer.from(g, 'base64'), 32, { N, r: 8, p: 1, maxmem: 64e6 }); return a.length === b.length && timingSafeEqual(a, b); },
    tutup(t) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv), d = Buffer.concat([c.update(t, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); },
    buka(t) { const b = Buffer.from(t, 'base64'), c = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); c.setAuthTag(b.subarray(12, 28)); return Buffer.concat([c.update(b.subarray(28)), c.final()]).toString('utf8'); },
    // Kode 6 angka dari rahasia base32 untuk satu langkah 30 detik (RFC 6238, SHA-1, seperti yang dipakai aplikasi autentikator).
    totp(b32, langkah) { let b = 0, n = 0; const r = []; for (const h of b32) { b = b << 5 | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(h); n += 5; if (n >= 8) { n -= 8; r.push(b >> n & 255); b &= (1 << n) - 1; } } const w = Buffer.alloc(8); w.writeBigUInt64BE(BigInt(langkah)); const m = createHmac('sha1', Buffer.from(r)).update(w).digest(), o = m[19] & 15; return String((m.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); },
    suratAktif: !!surat, surat, logo: { data: logoData, ...ukuranJpeg(logoData) }, catat: (e, di) => console.error(new Date().toISOString(), di, e.stack || e) };
}
