// Emails Eric every "Suggest an update" submission through Resend.
// Needs one Netlify environment variable: RESEND_API_KEY.
// Bypasses Netlify's spam filter, so real family updates are never silently dropped.

const TO = 'etwendt@gmail.com';
const FROM = 'Wendt Family Site <onboarding@resend.dev>';
const MAX_PHOTO = 8 * 1024 * 1024;

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Styled like the site's reunion name tags: colored band, marker-lettered name, white card.
const MARKER = "'Permanent Marker','Marker Felt',Figtree,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const SANS = "Figtree,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const INK = '#1b1d21', MUTE = '#5d636b', LINE = '#e3e5e8', SOFT = '#f4f5f7', TAG = '#e2492f';

// Opens a Claude Code session on the site's repo with the update prefilled (not sent).
function claudeLink({ from, about, details, photos }) {
  const prompt = `Add this update to my family tree site (family.ericwendt.com, repo etwendt/family-tree). Edit the people data in index.html, keep everything else as is, then push to main so it deploys.

Submitted through the site's update form:
From: ${from}
About: ${about || '(not given)'}
What should change:
${details.slice(0, 3000)}
${photos ? `\n${photos} photo(s) came with it. I'll add them here.` : ''}
If anything is unclear (who someone is, how they're related), ask me before changing it.`;
  const u = new URL('https://claude.ai/code/new');
  u.searchParams.set('repo', 'etwendt/family-tree');
  u.searchParams.set('branch', 'main');
  u.searchParams.set('q', prompt);
  return esc(u.toString());
}

function email({ from, about, details, photos }) {
  const who = about || 'Someone new';
  const label = (t) => `<div style="font:600 13px/1.3 ${SANS};color:${MUTE};margin:0 0 4px">${t}</div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;800&family=Permanent+Marker&display=swap" rel="stylesheet">
<meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${SOFT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SOFT}"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
  <tr><td style="padding:0 4px 14px;font:800 15px/1 ${SANS};color:${INK}">The Wendt Family</td></tr>
  <tr><td style="background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 0 ${LINE},0 8px 24px -12px rgba(0,0,0,.25)">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="background:${TAG};color:#ffffff;font:800 15px/1.2 ${SANS};padding:10px 20px;border-radius:14px 14px 0 0">Suggested update</td></tr>
      <tr><td style="padding:20px 20px 6px">
        <div style="font:800 34px/1.1 ${MARKER};color:${INK}">${esc(who)}</div>
        <div style="font:400 15px/1.4 ${SANS};color:${MUTE};margin-top:6px">Sent by <strong style="color:${INK}">${esc(from)}</strong></div>
      </td></tr>
      <tr><td style="padding:14px 20px 4px">
        ${label('What should change')}
        <div style="font:400 17px/1.55 ${SANS};color:${INK};white-space:pre-wrap;background:${SOFT};border-radius:10px;padding:14px 16px">${esc(details)}</div>
      </td></tr>
      ${photos ? `<tr><td style="padding:14px 20px 0">${label('Photos')}<div style="font:400 15px/1.4 ${SANS};color:${INK}">${photos} attached to this email</div></td></tr>` : ''}
      <tr><td style="padding:22px 20px 24px">
        <a href="${claudeLink({ from, about, details, photos })}" style="display:inline-block;background:${INK};color:#ffffff;font:800 15px/1 ${SANS};text-decoration:none;padding:14px 20px;border-radius:10px;margin:0 8px 8px 0">Send to Claude</a>
        <a href="https://family.ericwendt.com/" style="display:inline-block;background:#ffffff;color:${INK};font:800 15px/1 ${SANS};text-decoration:none;padding:12px 18px;border:2px solid ${LINE};border-radius:10px;margin:0 0 8px">Open the family tree</a>
        ${photos ? `<div style="font:400 13px/1.5 ${SANS};color:${MUTE};margin-top:6px">Photos don't carry over to Claude. Forward this email or drop them into the chat.</div>` : ''}
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:14px 4px 0;font:400 13px/1.5 ${SANS};color:${MUTE}">Sent from the update form on family.ericwendt.com. Nothing changes on the site until you add it.</td></tr>
</table>
</td></tr></table></body></html>`;
}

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
  const html = email({ from, about, details, photos: attachments.length });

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
