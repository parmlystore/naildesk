// Receives the "Work with us" form from naildesk.shop, stores it and emails an alert.
import { db, esc, sendEmail, wrap, ADMIN_EMAIL } from './_lib.js';

const ORIGINS = ['https://naildesk.shop', 'https://www.naildesk.shop'];

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const b = req.body || {};
  if (b.website) return res.status(200).json({ ok: true }); // honeypot: silently drop bots
  const name = String(b.name || '').trim().slice(0, 120);
  const email = String(b.email || '').trim().slice(0, 200);
  const role = ['pilot', 'school', 'other'].includes(b.role) ? b.role : 'other';
  const message = String(b.message || '').trim().slice(0, 2000);
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || b.consent !== true) return res.status(400).json({ error: 'Missing details' });

  const { error } = await db.from('partner_enquiries').insert({ name, email, role, message: message || null, consent: true });
  if (error) return res.status(500).json({ error: 'Could not save' });

  const label = { pilot: 'Pilot partner', school: 'School or tutor', other: 'Other' }[role];
  try {
    await sendEmail(ADMIN_EMAIL, `New enquiry: ${label} - ${name}`, wrap('New "Work with us" enquiry',
      `<p><strong>${esc(name)}</strong> (${esc(email)})<br>I am a: ${esc(label)}</p><p>${esc(message).replace(/\n/g, '<br>') || '(no message)'}</p><p>Reply to them within the promised time.</p>`),
      { replyTo: email });
  } catch (e) { /* stored already; alert is best-effort */ }
  return res.status(200).json({ ok: true });
}
