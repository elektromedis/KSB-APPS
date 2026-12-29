// Alat bersama untuk semua halaman.
import { rp as rp0, ribu, tglPendek as tglPendek0, tglPanjang, namaPeriode, inisial } from '/inti/util.js';
const lekat = (t) => String(t).replaceAll(' ', '\u00a0'); // nominal dan tanggal tidak terpotong di ujung baris
export const rp = (n) => lekat(rp0(n)), tglPendek = (t) => lekat(tglPendek0(t));
export { ribu, tglPanjang, namaPeriode, inisial };
export const S = { saya: null, umum: null };

class Mentah { constructor(s) { this.s = s; } toString() { return this.s; } }
const aman = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jadi = (v) => v == null || v === false || v === true ? '' : v instanceof Mentah ? v.s : Array.isArray(v) ? v.map(jadi).join('') : aman(v);
export const html = (t, ...v) => new Mentah(t.reduce((s, x, i) => s + x + (i < v.length ? jadi(v[i]) : ''), ''));
export const data = (o) => aman(JSON.stringify(o)); export const dat = (o) => new Mentah(data(o));
export const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];

// ---------- Ikon garis, digambar sendiri ----------
const I = { rumah: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', dompet: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7l11-3v3M16 13.5h.01', uang: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6 10v4M18 10v4', jam: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2', orang: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 20c.7-3.6 3.9-5.5 8-5.5s7.3 1.9 8 5.5', ramai: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 19c.6-3.2 3.2-5 6.5-5s5.9 1.8 6.5 5M16 4.5a3.5 3.5 0 0 1 0 6.2M18 14.3c1.8.7 3 2.4 3.5 4.7', cek: 'M5 12.5l4.5 4.5L19 7.5', silang: 'M6 6l12 12M18 6L6 18', lonceng: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4', dasbor: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z', gunting: 'M5 5h14v14H5zM5 10h14M9 14h6', kirim: 'M4 12l16-8-6 16-3-7z', buku: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 17a2 2 0 0 1 2-2h12M9 8h6', arsip: 'M3.5 5h17v4h-17zM5 9v10h14V9M10 13h4', suara: 'M4 14h3l8 5V5l-8 5H4zM18 9.5a4 4 0 0 1 0 5', atur: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2', toko: 'M4 9l1.5-5h13L20 9M4 9h16M5 9v11h14V9M9.5 20v-6h5v6', mangkuk: 'M4 11h16a8 8 0 0 1-16 0M8 20h8M9 7.5c0-1.5 1.5-1.5 1.5-3M13.5 7.5c0-1.5 1.5-1.5 1.5-3', gedung: 'M5 20V5h9v15M14 10h5v10M3 20h18M8 9h3M8 13h3', mata: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5', kotak: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', bagi: 'M12 3v9l7.5 4.5M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18', tambah: 'M12 5v14M5 12h14', kanan: 'M9 5l7 7-7 7', kiri: 'M15 5l-7 7 7 7', cari: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l4.5 4.5', unduh: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14', menu: 'M4 7h16M4 12h16M4 17h16', kurang: 'M5 12h14', awas: 'M12 4l9 16H3zM12 10v4M12 17h.01', perisai: 'M12 3l7.5 3v6c0 4.5-3 7.6-7.5 9-4.5-1.4-7.5-4.5-7.5-9V6zM8.8 12l2.2 2.2 4.2-4.4' };
export const ikon = (n, k = '') => new Mentah(`<svg class="ikon ${k}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`);

// ---------- Server ----------
export async function api(jalur, isi) {
  let r; try { r = await fetch('/api' + jalur, isi === undefined ? { headers: { Accept: 'application/json' } } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KSB': '1' }, body: JSON.stringify(isi) }); } catch { throw new Error('Tidak tersambung. Periksa internet, lalu coba lagi.'); }
  const d = await r.json().catch(() => ({ pesan: 'Jawaban server tidak terbaca.' })); if (!r.ok) { if (r.status === 401 && S.saya) { S.saya = null; pergi('/masuk'); } throw Object.assign(new Error(d.pesan || 'Gagal.'), { status: r.status }); } return d;
}
const tanya = (o = {}) => { const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString(); return q ? '?' + q : ''; };
export { tanya };
export const bukaBerkas = (id) => window.open('/api/berkas/' + id, '_blank', 'noopener');

// ---------- Perutean ----------
const R = []; export const hal = (jalur, fn, o = {}) => { const nm = []; R.push({ re: new RegExp('^' + jalur.replace(/:(\w+)/g, (_, n) => { nm.push(n); return '([^/]+)'; }) + '/?$'), nm, fn, ...o }); };
export const cariHal = (p) => { for (const r of R) { const m = r.re.exec(p); if (m) return { ...r, p: Object.fromEntries(r.nm.map((n, i) => [n, decodeURIComponent(m[i + 1])])) }; } return null; };
let pemuat = () => {}; export const aturPemuat = (f) => { pemuat = f; }; export const muatUlang = () => pemuat(true);
export const pergi = (ke, ganti) => { history[ganti ? 'replaceState' : 'pushState']({}, '', ke); pemuat(); };
export const AKSI = {}; export const aksi = (o) => Object.assign(AKSI, o);

// ---------- Umpan balik ----------
let tm; export function kabari(t, jenis = 'baik') { const e = $('#kabari'); e.innerHTML = String(html`${ikon(jenis === 'baik' ? 'cek' : 'awas')}<span>${t}</span>`); e.className = 'tampil ' + jenis; clearTimeout(tm); tm = setTimeout(() => { e.className = ''; }, jenis === 'baik' ? 3500 : 6000); }
export async function jalankan(tombol, f) { if (tombol?.disabled) return; if (tombol) { tombol.disabled = true; tombol.classList.add('sibuk'); } try { return await f(); } catch (e) { kabari(e.message, 'buruk'); } finally { if (tombol) { tombol.disabled = false; tombol.classList.remove('sibuk'); } } }

// ---------- Lembar (dialog) dan formulir ----------
let fokusLalu; export function tutupLembar() { const d = $('#lembar'); if (d.open) d.close(); d.innerHTML = ''; fokusLalu?.focus?.(); }
export function lembar({ judul, isi, lebar = '', siap }) { const d = $('#lembar'); if (!d.open) fokusLalu = document.activeElement; d.className = lebar; d.innerHTML = String(html`<div class="lembar-kepala"><h2>${judul}</h2><button type="button" class="bulat" data-do="tutupLembar" aria-label="Tutup">${ikon('silang')}</button></div><div class="lembar-isi">${isi}</div>`); if (!d.open) d.showModal(); d.querySelector('.lembar-isi').scrollTop = 0; siap?.(d); return d; }
aksi({ tutupLembar });
const nilaiUang = (s) => s.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); export const formatUang = (s) => nilaiUang(String(s)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export function kolom(k) {
  const id = 'k-' + k.n, u = html`id="${id}" name="${k.n}" ${k.wajib === false || k.t === 'cek' ? '' : new Mentah('required')} ${k.atr ? new Mentah(k.atr) : ''}`, v = k.v ?? ''; let m;
  if (k.t === 'cek') return html`<label class="cek"><input type="checkbox" ${u} ${v ? new Mentah('checked') : ''}><span>${k.l}</span></label>`;
  if (k.t === 'info') return html`<p class="info">${k.l}</p>`; if (k.t === 'html') return k.isi;
  if (k.t === 'pilih') m = html`<select ${u}>${k.kosong ? html`<option value="">${k.kosong}</option>` : ''}${k.opsi.map((o) => { const [a, b] = Array.isArray(o) ? o : [o, o]; return html`<option value="${a}" ${String(a) === String(v) ? new Mentah('selected') : ''}>${b}</option>`; })}</select>`;
  else if (k.t === 'area') m = html`<textarea ${u} rows="4" maxlength="${k.maks || 3000}">${v}</textarea>`;
  else if (k.t === 'uang') m = html`<div class="awalan"><span>Rp</span><input ${u} data-uang inputmode="numeric" autocomplete="off" value="${v === '' ? '' : formatUang(v)}"></div>`;
  else if (k.t === 'berkas') m = html`<input type="file" ${u} accept="${k.terima || 'image/jpeg,image/png,image/webp,application/pdf'}">`;
  else if (k.t === 'daftar') m = html`<input ${u} list="${id}-d" value="${v}" autocomplete="off"><datalist id="${id}-d">${k.opsi.map((o) => html`<option value="${Array.isArray(o) ? o[0] : o}">${Array.isArray(o) ? o[1] : ''}</option>`)}</datalist>`;
  else m = html`<input type="${{ angka: 'number', tgl: 'date', bulan: 'month', sandi: 'password', email: 'email' }[k.t] || 'text'}" ${u} value="${v}" ${k.t === 'angka' ? new Mentah(`inputmode="numeric" min="${k.min ?? 0}" ${k.maks != null ? `max="${k.maks}"` : ''}`) : ''} ${k.auto ? html`autocomplete="${k.auto}"` : ''} maxlength="${k.maksHuruf || 200}">`;
  return html`<div class="kolom ${k.sempit ? 'sempit' : ''}"><label for="${id}">${k.l}${k.wajib === false ? html` <small>boleh kosong</small>` : ''}</label>${m}${k.ket ? html`<small class="ket">${k.ket}</small>` : ''}</div>`;
}
async function kecilkan(f) { // Foto besar diperkecil di perangkat sebelum dikirim.
  const url = (b) => new Promise((y, t) => { const r = new FileReader(); r.onload = () => y(r.result); r.onerror = () => t(new Error('Berkas tidak terbaca.')); r.readAsDataURL(b); });
  if (/^image\//.test(f.type) && f.size > 900e3) { const b = await createImageBitmap(f), s = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * s; c.height = b.height * s; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return { nama: f.name.replace(/\.\w+$/, '') + '.jpg', isi: c.toDataURL('image/jpeg', 0.82) }; }
  if (f.size > 4 * 1024 * 1024) throw new Error('Berkas paling besar 4 MB.'); return { nama: f.name, isi: await url(f) };
}
export async function bacaForm(f, kol) { const o = {}; for (const k of kol) { const e = f.elements[k.n]; if (!e) continue; if (k.t === 'cek') o[k.n] = e.checked; else if (k.t === 'uang') o[k.n] = e.value === '' ? null : Number(nilaiUang(e.value)); else if (k.t === 'angka') o[k.n] = e.value === '' ? null : Number(e.value); else if (k.t === 'berkas') { if (e.files[0]) o[k.n] = k.mentah ? e.files[0] : await kecilkan(e.files[0]); } else o[k.n] = e.value; } return o; }
// Formulir umum: menampilkan kolom, mengirim, lalu memuat ulang halaman.
export function formulir({ judul, awal, kolom: kol, tombol = 'Simpan', url, tubuh, sesudah, pesan, bahaya, lebar, siap }) {
  return lembar({ judul, lebar, isi: html`<form id="f" novalidate>${awal ? html`<div class="awal">${awal}</div>` : ''}<div class="medan">${kol.map(kolom)}</div><p class="galat" role="alert" hidden></p><div class="kaki"><button type="button" class="tombol abu" data-do="tutupLembar">Batal</button><button class="tombol ${bahaya ? 'merah' : ''}">${tombol}</button></div></form>`, siap(d) {
    const f = $('#f', d), g = $('.galat', f); f.addEventListener('submit', async (e) => { e.preventDefault(); g.hidden = true; const s = $('.kaki .tombol:last-child', f); if (s.disabled) return; const buruk = $$('[required]', f).find((x) => !x.checkValidity()); if (buruk) { g.textContent = buruk.validity.valueMissing ? `${$(`label[for="${buruk.id}"]`)?.firstChild.textContent.trim() || 'Isian'} belum diisi.` : buruk.validationMessage; g.hidden = false; buruk.focus(); return; } s.disabled = true; s.classList.add('sibuk');
      try { let b = await bacaForm(f, kol); if (tubuh) b = await tubuh(b); const h = typeof url === 'function' ? await url(b) : await api(url, b); if (sesudah) { if (await sesudah(h, b) !== true) tutupLembar(); } else tutupLembar(); if (pesan) kabari(typeof pesan === 'function' ? pesan(h, b) : pesan); if (!sesudah) muatUlang(); } catch (x) { g.textContent = x.message; g.hidden = false; g.scrollIntoView({ block: 'nearest' }); } finally { s.disabled = false; s.classList.remove('sibuk'); } }); siap?.(f, d); } });
}
export const yakin = (judul, awal, tombol, url, o = {}) => formulir({ judul, awal: html`<p>${awal}</p>`, kolom: o.kolom || [], tombol, url, ...o });

// ---------- Potongan tampilan ----------
const LENCANA = { menunggu: ['Menunggu', 'kuning'], disetujui: ['Disetujui', 'hijau'], ditolak: ['Ditolak', 'merah'], ditarik: ['Ditarik', 'abu'], aktif: ['Aktif', 'hijau'], calon: ['Calon', 'kuning'], proses_keluar: ['Proses keluar', 'kuning'], keluar: ['Keluar', 'abu'], belum_aktif: ['Belum aktif', 'kuning'], nonaktif: ['Nonaktif', 'abu'], diajukan: ['Diperiksa', 'kuning'], akad: ['Tanda tangan akad', 'kuning'], siap_cair: ['Siap dicairkan', 'hijau'], berjalan: ['Berjalan', 'hijau'], lunas: ['Lunas', 'abu'], dibatalkan: ['Dibatalkan', 'abu'], siap: ['Siap ditransfer', 'hijau'], cair: ['Ditransfer', 'abu'], batal: ['Batal', 'merah'], diterima: ['Diterima', 'hijau'], dikirim: ['Di RSUD', 'kuning'], dicocokkan: ['Dicocokkan', 'kuning'], ditutup: ['Ditutup', 'abu'], sesuai: ['Sesuai', 'hijau'], kurang: ['Kurang', 'kuning'], gagal: ['Gagal', 'merah'], lebih: ['Lebih', 'kuning'], sah: ['Sah', 'hijau'], perlu_cek: ['Perlu dicek', 'kuning'], dibayar: ['Dibayar', 'hijau'], terbit: ['Belum dibayar', 'kuning'], dikembalikan: ['Dikembalikan', 'merah'], terbuka: ['Terbuka', 'kuning'], selesai: ['Selesai', 'hijau'], disiapkan: ['Disiapkan', 'abu'], diundang: ['Undangan terkirim', 'kuning'], registrasi: ['Sedang berlangsung', 'hijau'], diserahkan: ['Menunggu', 'kuning'], disetor: ['Menunggu', 'kuning'], buka: ['Buka', 'hijau'], Lancar: ['Lancar', 'hijau'], 'Kurang lancar': ['Kurang lancar', 'kuning'], Diragukan: ['Diragukan', 'merah'], Macet: ['Macet', 'merah'] };
export const lencana = (s, t) => { const [a, b] = LENCANA[s] || [s, 'abu']; return html`<span class="lencana ${b}">${t || a}</span>`; };
export const kepala = (judul, ket, kanan) => html`<header class="judul"><div><h1>${judul}</h1>${ket ? html`<p>${ket}</p>` : ''}</div>${kanan ? html`<div class="aksi">${kanan}</div>` : ''}</header>`;
export const tmb = (t, d, x, k = '', i) => html`<button type="button" class="tombol ${k}" data-do="${d}" data-x="${x == null ? '' : JSON.stringify(x)}">${i ? ikon(i) : ''}${t}</button>`;
export const taut = (t, ke, k = '') => html`<a class="${k}" href="${ke}">${t}</a>`;
export const kosong = (t, ket, a) => html`<div class="kosong"><strong>${t}</strong>${ket ? html`<p>${ket}</p>` : ''}${a || ''}</div>`;
export function tabel(kol, baris, o = {}) {
  if (!baris.length) return kosong(o.kosong || 'Belum ada catatan.', o.kosongKet);
  return html`<div class="tabel ${o.k || ''}"><table><thead><tr>${kol.map((k) => html`<th class="${k.a || ''}" scope="col">${k.t}</th>`)}</tr></thead><tbody>${baris.map((b) => { const ke = o.ke?.(b); return html`<tr ${ke ? html`data-ke="${ke}"` : ''} class="${ke ? 'klik' : ''} ${o.tanda?.(b) || ''}">${kol.map((k, i) => html`<td class="${k.a || ''} ${k.u ? 'utama' : ''}" data-l="${k.t}">${ke && i === (kol.findIndex((q) => q.u) + 1 || 1) - 1 ? html`<a href="${ke}">${k.v(b)}</a>` : k.v(b)}</td>`)}</tr>`; })}</tbody>${o.jumlah ? html`<tfoot><tr>${o.jumlah.map((x, i) => html`<td class="${kol[i].a || ''}" data-l="${kol[i].t}">${x}</td>`)}</tr></tfoot>` : ''}</table></div>`;
}
export const ubin = (label, nilai, ket, ke, k = '') => { const i = html`<span class="u-label">${label}</span><strong class="u-nilai">${nilai}</strong>${ket ? html`<span class="u-ket">${ket}</span>` : ''}`; return ke ? html`<a class="ubin ${k}" href="${ke}">${i}</a>` : html`<div class="ubin ${k}">${i}</div>`; };
export const kartu = (judul, isi, kanan, k = '') => html`<section class="kartu ${k}">${judul ? html`<div class="kartu-kepala"><h2>${judul}</h2>${kanan || ''}</div>` : ''}${isi}</section>`;
export const rinci = (r) => html`<dl class="rinci">${r.filter((x) => x && x[1] != null && x[1] !== '').map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>`;
export const batang = (v, maks, k = '') => html`<div class="batang ${k}" role="img" aria-label="${Math.round(v * 100 / (maks || 1))} persen"><i style="width:${Math.min(100, Math.max(0, v * 100 / (maks || 1)))}%"></i></div>`;
export const segmen = (nama, daftar, kini) => html`<div class="segmen" role="tablist">${daftar.map(([k, t, n]) => html`<button type="button" role="tab" aria-selected="${String(k === kini)}" data-do="tab" data-x="${JSON.stringify([nama, k])}">${t}${n ? html`<b>${n}</b>` : ''}</button>`)}</div>`;
const TAB = {}; export const tab = (nama, awal) => { const q = new URLSearchParams(location.search).get('tab'); return q || TAB[location.pathname + nama] || awal; };
aksi({ tab([nama, k]) { const u = new URL(location.href); u.searchParams.delete('tab'); history.replaceState({}, '', u.pathname + u.search); TAB[location.pathname + nama] = k; muatUlang(); }, berkas: (id) => bukaBerkas(id), pergi: (ke) => pergi(ke), unduh: (u) => { location.href = '/api' + u; }, lihat: (u) => window.open('/api' + u, '_blank', 'noopener') });
export const langkahan = (l, st) => html`<ol class="langkah">${l.map((x) => html`<li class="${x.putusan === 'tolak' ? 'tolak' : x.oleh ? 'sudah' : st === 'menunggu' ? 'tunggu' : ''}"><span>${x.nama || x.t}</span><small>${x.oleh ? `${x.oleh}, ${tglPendek(x.waktu.slice(0, 10))}` : x.ket || (st === 'menunggu' ? 'Menunggu' : '')}</small></li>`)}</ol>`;
export function pecahanForm(p) { return html`<div class="pecahan">${p.map((x) => html`<label><span>${rp(x)}</span><input type="number" min="0" inputmode="numeric" data-pecah="${x}" value=""></label>`)}</div><p class="hitung">Uang dihitung <strong id="hitung">Rp 0</strong></p>`; }
export const bacaPecahan = (e) => Object.fromEntries($$('[data-pecah]', e).map((i) => [i.dataset.pecah, +i.value || 0])); export const jumlahPecahan = (o) => Object.entries(o).reduce((s, [a, b]) => s + a * b, 0);
export async function bacaTabel(f, wajib) { const { bacaXlsx, bacaCsv } = await import('/inti/xlsx.js'); const b = /\.csv$/i.test(f.name) ? bacaCsv(await f.text()) : await bacaXlsx(await f.arrayBuffer()); if (!b.length) throw new Error('Berkas kosong.'); const h = b[0].map((x) => String(x).trim().toLowerCase().replace(/[\s-]+/g, '_')), kurang = wajib.filter((x) => !h.includes(x)); if (kurang.length) throw new Error('Kolom ini belum ada di baris pertama: ' + kurang.join(', ') + '.'); return b.slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); }
export const simpanTeks = (nama, isi) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + isi], { type: 'text/csv' })); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); };
