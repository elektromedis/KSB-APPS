// Pembuat PDF kecil: teks Helvetica, tabel, garis, gambar JPEG. Tanpa paket luar.
const LEBAR = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const TEBAL = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);
const WIN = { '•': '\x95', '–': '\x96', '—': '\x97', '‘': '\x91', '’': '\x92', '“': '\x93', '”': '\x94', '…': '\x85', '€': '\x80' };
const bersih = (s) => String(s ?? '').replace(/[•–—‘’“”…€]/g, (x) => WIN[x]).replace(/[^\x20-\x7e\x80-\xff]/g, ' ');
const lolos = (s) => bersih(s).replace(/[\\()]/g, '\\$&');
export const lebarTeks = (s, u, b) => { let w = 0; for (const ch of bersih(s)) { const i = ch.charCodeAt(0) - 32; w += (b ? TEBAL : LEBAR)[i] ?? 556; } return w * u / 1000; };
export function bungkus(s, w, u, b) {
  const h = []; for (const par of String(s ?? '').split('\n')) { let g = ''; for (const k of par.split(' ')) { const t = g ? g + ' ' + k : k; if (lebarTeks(t, u, b) <= w || !g) g = t; else { h.push(g); g = k; } while (lebarTeks(g, u, b) > w && g.length > 1) { let i = g.length; while (lebarTeks(g.slice(0, i), u, b) > w && i > 1) i--; h.push(g.slice(0, i)); g = g.slice(i); } } h.push(g); } return h;
}
export class Pdf {
  constructor({ mendatar = false, logo = null, judul = 'Koperasi KSB' } = {}) { [this.L, this.T] = mendatar ? [841.89, 595.28] : [595.28, 841.89]; this.m = 42; this.hal = []; this.logo = logo; this.judul = judul; this.gambar = []; if (logo) this.gambar.push(logo); this.halaman(); }
  halaman(L, T) { if (L) { this.L = L; this.T = T; } this.isi = []; this.hal.push({ isi: this.isi, L: this.L, T: this.T }); this.y = this.m; }
  teks(s, x, y, { u = 9, b = false, a = 'kiri', w = 0, c = 0 } = {}) { const l = a === 'kiri' ? 0 : lebarTeks(s, u, b); const X = a === 'kanan' ? x + w - l : a === 'tengah' ? x + (w - l) / 2 : x; const g = Array.isArray(c) ? c.join(' ') + ' rg' : c + ' g'; this.isi.push(`BT /F${b ? 2 : 1} ${u} Tf ${g} ${X.toFixed(2)} ${(this.T - y - u * 0.8).toFixed(2)} Td (${lolos(s)}) Tj ET`); }
  garis(x1, y1, x2, y2, t = 0.5, c = 0.75) { this.isi.push(`${c} G ${t} w ${x1.toFixed(2)} ${(this.T - y1).toFixed(2)} m ${x2.toFixed(2)} ${(this.T - y2).toFixed(2)} l S`); }
  kotak(x, y, w, h, c = 0.96) { this.isi.push(`${c} g ${x.toFixed(2)} ${(this.T - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); }
  pasang(g, x, y, w, h) { let i = this.gambar.indexOf(g); if (i < 0) i = this.gambar.push(g) - 1; this.isi.push(`q ${w} 0 0 ${h} ${x} ${(this.T - y - h).toFixed(2)} cm /G${i} Do Q`); }
  perlu(h) { if (this.y + h > this.T - this.m - 14) { this.halaman(); return true; } return false; }
  paragraf(s, { u = 9.5, b = false, x = this.m, w = this.L - this.m * 2, jarak = 1.45, a = 'kiri', c = 0 } = {}) { for (const l of bungkus(s, w, u, b)) { this.perlu(u * jarak); this.teks(l, x, this.y, { u, b, a, w, c }); this.y += u * jarak; } }
  tabel(kolom, baris, { u = 8 } = {}) {
    const W = this.L - this.m * 2, tot = kolom.reduce((s, k) => s + (k.w || 1), 0), lb = kolom.map((k) => W * (k.w || 1) / tot), p = 4;
    const kepala = () => { const br = kolom.map((k, i) => bungkus(k.t, lb[i] - p * 2, u, true)), h = Math.max(...br.map((x) => x.length)) * u * 1.3 + 8; this.kotak(this.m, this.y, W, h, 0.93); let x = this.m; kolom.forEach((k, i) => { br[i].forEach((l, n) => this.teks(l, x + p, this.y + 4 + n * u * 1.3, { u, b: true, a: k.a === 'kanan' ? 'kanan' : 'kiri', w: lb[i] - p * 2, c: 0.25 })); x += lb[i]; }); this.y += h; };
    this.perlu(40); kepala();
    for (const r of baris) {
      const g = r.g, s = r.s || r, tb = !!g; const br = kolom.map((k, i) => bungkus(formatSel(s[i], k), g === 'judul' && i === 0 ? W : lb[i] - p * 2, u, tb)), h = Math.max(...br.map((x) => x.length)) * u * 1.35 + 6;
      if (this.y + h > this.T - this.m - 14) { this.halaman(); kepala(); } if (g === 'total') this.garis(this.m, this.y, this.L - this.m, this.y, 0.8, 0.3); let x = this.m;
      kolom.forEach((k, i) => { br[i].forEach((l, n) => { if (l) this.teks(l, x + p, this.y + 3 + n * u * 1.35, { u, b: tb, a: k.a === 'kanan' ? 'kanan' : 'kiri', w: lb[i] - p * 2 }); }); x += lb[i]; }); this.y += h; this.garis(this.m, this.y, this.L - this.m, this.y, 0.3, 0.88);
    }
  }
  selesai() {
    const o = []; const enc = (s) => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }; const N = this.hal.length, G = this.gambar.length;
    const idHal = (i) => 5 + G + i * 2; o[1] = '<< /Type /Catalog /Pages 2 0 R >>'; o[2] = `<< /Type /Pages /Count ${N} /Kids [${this.hal.map((_, i) => idHal(i) + ' 0 R').join(' ')}] >>`;
    o[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'; o[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    this.gambar.forEach((g, i) => { o[5 + i] = { d: `<< /Type /XObject /Subtype /Image /Width ${g.w} /Height ${g.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${g.data.length} >>`, s: g.data }; });
    this.hal.forEach((h, i) => { const kaki = `BT /F1 7 Tf 0.5 g ${this.m} 22 Td (${lolos(this.judul)}) Tj ET BT /F1 7 Tf 0.5 g ${(h.L - this.m - 60).toFixed(2)} 22 Td (Halaman ${i + 1} dari ${N}) Tj ET`; const s = enc(h.isi.join('\n') + '\n' + kaki); o[idHal(i)] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${h.L} ${h.T}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${this.gambar.map((_, k) => `/G${k} ${5 + k} 0 R`).join(' ')} >> >> /Contents ${idHal(i) + 1} 0 R >>`; o[idHal(i) + 1] = { d: `<< /Length ${s.length} >>`, s }; });
    const bag = [enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')]; let pos = bag[0].length; const off = []; const tulis = (x) => { const a = typeof x === 'string' ? enc(x) : x; bag.push(a); pos += a.length; };
    for (let i = 1; i < o.length; i++) { off[i] = pos; const x = o[i]; if (typeof x === 'string') tulis(`${i} 0 obj\n${x}\nendobj\n`); else { tulis(`${i} 0 obj\n${x.d}\nstream\n`); tulis(x.s); tulis('\nendstream\nendobj\n'); } }
    const x0 = pos; tulis(`xref\n0 ${o.length}\n0000000000 65535 f \n${off.slice(1).map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${o.length} /Root 1 0 R >>\nstartxref\n${x0}\n%%EOF`);
    const out = new Uint8Array(pos); let p = 0; for (const b of bag) { out.set(b, p); p += b.length; } return out;
  }
}
export const formatSel = (v, k) => v == null ? '' : typeof v === 'number' && k?.a === 'kanan' && !k.polos ? (v < 0 ? `(${Math.abs(v).toLocaleString('id-ID')})` : v.toLocaleString('id-ID')) : String(v);
export function ukuranJpeg(d) { let i = 2; while (i < d.length) { if (d[i] !== 0xff) { i++; continue; } const m = d[i + 1]; if (m >= 0xc0 && m <= 0xc3) return { h: d[i + 5] << 8 | d[i + 6], w: d[i + 7] << 8 | d[i + 8] }; i += 2 + (d[i + 2] << 8 | d[i + 3]); } return { w: 1, h: 1 }; }
