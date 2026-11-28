// Emails Eric every "Suggest an update" submission through Resend.
// Needs one Netlify environment variable: RESEND_API_KEY.
// Bypasses Netlify's spam filter, so real family updates are never silently dropped.

const TO = 'etwendt@gmail.com';
const FROM = 'Wendt Family Site <onboarding@resend.dev>';
const MAX_PHOTO = 8 * 1024 * 1024;

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let fd;
  try { fd = await req.formData(); } catch { return new Response('Bad form', { status: 400 }); }

  // Honeypot: real people never fill this in. Pretend it worked.
  if (fd.get('bot-field')) return new Response('ok');

  const from = String(fd.get('from') || '').trim().slice(0, 200);
  const about = String(fd.get('about') || '').trim().slice(0, 200);
  const details = String(fd.get('details') || '').trim().slice(0, 10000);
  if (!from || !details) return new Response('Missing fields', { status: 400 });

  const attachments = [];
  for (const n of ['photo1', 'photo2', 'photo3']) {
    const f = fd.get(n);
    if (f && typeof f === 'object' && f.size && f.size <= MAX_PHOTO) {
      attachments.push({
        filename: f.name || `${n}.jpg`,
        content: Buffer.from(await f.arrayBuffer()).toString('base64'),
      });
    }
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error('RESEND_API_KEY is not set');
    return new Response('Email not configured', { status: 500 });
  }

  const subject = `Family tree update: ${about || 'someone new'} (from ${from})`;
  const text = `From: ${from}\nAbout: ${about || '(not given)'}\n\n${details}\n\nPhotos attached: ${attachments.length}`;
  const html = `<p><strong>From:</strong> ${esc(from)}<br><strong>About:</strong> ${esc(about || '(not given)')}</p>
<p style="white-space:pre-wrap">${esc(details)}</p>
<p style="color:#666">Photos attached: ${attachments.length}</p>`;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [TO], subject, text, html, attachments }),
  });

  if (!r.ok) {
    console.error('Resend error', r.status, await r.text());
    return new Response('Email failed', { status: 502 });
  }
  return new Response('ok');
};
