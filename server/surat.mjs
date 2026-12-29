// Pengirim email SMTP kecil (TLS langsung port 465, atau STARTTLS port 587). Aktif bila KSB_SMTP_HOST diisi.
import tls from 'node:tls';
import net from 'node:net';
import { randomUUID } from 'node:crypto';
export function pembuatSurat(e) {
  if (!e.KSB_SMTP_HOST) return null; const host = e.KSB_SMTP_HOST, port = +(e.KSB_SMTP_PORT || 465), dari = e.KSB_SMTP_DARI || e.KSB_SMTP_USER; let antre = Promise.resolve();
  const kirim = ({ ke, judul, isi }) => new Promise((ok, gagal) => {
    let s = port === 465 ? tls.connect({ host, port, servername: host }) : net.connect({ host, port }), sisa = '', tunggu = null; const b64 = (x) => Buffer.from(x).toString('base64');
    const pasang = () => { s.setEncoding('utf8'); s.setTimeout(20000, () => s.destroy(new Error('SMTP tidak menjawab'))); s.on('error', gagal); s.on('data', (d) => { sisa += d; const m = /^(\d{3}) .*\r?\n$/m.exec(sisa); if (m && /\r?\n$/.test(sisa)) { sisa = ''; tunggu?.(+m[1]); } }); };
    pasang(); const jawab = (harap) => new Promise((y, t) => { tunggu = (k) => { tunggu = null; harap.includes(k) ? y(k) : t(new Error('SMTP menjawab ' + k)); }; }), kata = (x, h) => { const j = jawab(h); s.write(x + '\r\n'); return j; };
    (async () => { await jawab([220]); await kata('EHLO koperasi', [250]); if (port !== 465) { await kata('STARTTLS', [220]); s.removeAllListeners(); s = tls.connect({ socket: s, servername: host }); await new Promise((y) => s.once('secureConnect', y)); pasang(); await kata('EHLO koperasi', [250]); }
      await kata('AUTH LOGIN', [334]); await kata(b64(e.KSB_SMTP_USER), [334]); await kata(b64(e.KSB_SMTP_SANDI), [235]); await kata(`MAIL FROM:<${dari}>`, [250]); await kata(`RCPT TO:<${ke}>`, [250, 251]); await kata('DATA', [354]);
      await kata([`From: =?UTF-8?B?${b64('Koperasi KSB RSUD Cipayung')}?= <${dari}>`, `To: <${ke}>`, `Subject: =?UTF-8?B?${b64(judul)}?=`, `Date: ${new Date().toUTCString()}`, `Message-ID: <${randomUUID()}@${dari.split('@')[1]}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(isi).replace(/.{76}/g, '$&\r\n'), '.'].join('\r\n'), [250]); s.write('QUIT\r\n'); s.end(); ok(); })().catch((x) => { s.destroy(); gagal(x); });
  });
  return (x) => { if (!/^[^\s<>@]+@[^\s<>@]+$/.test(x.ke || '') || /@contoh\.test$/.test(x.ke)) return; antre = antre.then(() => kirim(x)).catch((g) => console.error('Email gagal:', g.message)); };
}
