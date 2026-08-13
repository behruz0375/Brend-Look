// ==========================================================================
//  EMAIL JO'NATGICH — minimal SMTP mijoz (node:tls, implicit TLS / port 465)
//  Gmail uchun: host=smtp.gmail.com, port=465, user=email, pass=APP PAROL
//  (oddiy parol emas — Google "App password" kerak)
// ==========================================================================
import tls from 'node:tls';

function smtpTalk(socket, command, expectStart) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const onData = (d) => {
      buf += d.toString();
      // to'liq javob qatori (oxirgi qatorda "NNN " bo'sh joy bilan)
      const lines = buf.split('\r\n').filter(Boolean);
      const last = lines[lines.length - 1] || '';
      if (/^\d{3} /.test(last)) {
        socket.removeListener('data', onData);
        const code = last.slice(0, 3);
        if (expectStart && !expectStart.includes(code[0])) return reject(new Error('SMTP: ' + last));
        resolve(buf);
      }
    };
    socket.on('data', onData);
    if (command !== null) socket.write(command + '\r\n');
  });
}

export async function sendMail(cfg, { to, subject, text, html }) {
  if (!cfg.host || !cfg.user || !cfg.pass) throw new Error('SMTP sozlanmagan');
  const port = +cfg.port || 465;
  const from = cfg.from || cfg.user;
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: cfg.host, port, servername: cfg.host }, async () => {
      try {
        await smtpTalk(socket, null, '2');                              // greeting
        await smtpTalk(socket, 'EHLO kiyimbozor', '2');
        await smtpTalk(socket, 'AUTH LOGIN', '3');
        await smtpTalk(socket, Buffer.from(cfg.user).toString('base64'), '3');
        await smtpTalk(socket, Buffer.from(cfg.pass).toString('base64'), '2'); // 235
        await smtpTalk(socket, `MAIL FROM:<${from}>`, '2');
        await smtpTalk(socket, `RCPT TO:<${to}>`, '2');
        await smtpTalk(socket, 'DATA', '3');
        const body =
          `From: "Kiyim Bozor" <${from}>\r\n` +
          `To: <${to}>\r\n` +
          `Subject: ${subject}\r\n` +
          `MIME-Version: 1.0\r\n` +
          `Content-Type: ${html ? 'text/html' : 'text/plain'}; charset=UTF-8\r\n\r\n` +
          (html || text) + `\r\n.`;
        await smtpTalk(socket, body, '2');
        await smtpTalk(socket, 'QUIT', '2').catch(() => {});
        socket.end();
        resolve(true);
      } catch (e) { socket.end(); reject(e); }
    });
    socket.setTimeout(15000, () => { socket.destroy(); reject(new Error('SMTP vaqti tugadi')); });
    socket.on('error', reject);
  });
}

// SMS jo'natgich (umumiy HTTP API) — sozlansa ishlaydi (masalan Eskiz.uz)
export async function sendSms(cfg, { phone, text }) {
  if (!cfg.url || !cfg.token) throw new Error('SMS sozlanmagan');
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.token },
    body: JSON.stringify({ mobile_phone: phone.replace(/\D/g, ''), message: text, from: cfg.from || '4546' }),
  });
  if (!res.ok) throw new Error('SMS yuborilmadi (' + res.status + ')');
  return true;
}
