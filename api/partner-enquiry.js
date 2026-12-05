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
  const email = String(b.email || '').trim().slice(0, 200);
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Missing details' });
  const isStudio = b.kind === 'studio';
  if (isStudio && (!String(b.name || '').trim() || b.consent !== true)) return res.status(400).json({ error: 'Missing details' });
  const OPTIONS = ['ABN and company registration', 'Payroll and accounting software setup', 'Bookkeeping support', 'Tax and BAS referral to a registered agent'];
  const wants = isStudio && Array.isArray(b.services) ? b.services.filter(x => OPTIONS.includes(x)) : [];
  const name = isStudio ? String(b.name).trim().slice(0, 120) : '', role = 'other';
  const message = isStudio ? `Studio enquiry. Wants: ${wants.join('; ') || '(nothing ticked)'}` : '';

  const { error } = await db.from('partner_enquiries').insert({ name, email, role, message: message || null, consent: true });
  if (error) return res.status(500).json({ error: 'Could not save' });

  const label = { pilot: 'Pilot partner', school: 'School or tutor', other: 'Other' }[role];
  try {
    await sendEmail(ADMIN_EMAIL, isStudio ? `Studio enquiry: ${name}` : `Work with us: ${email}`, wrap('New "Work with us" enquiry',
      isStudio ? `<p><strong>${esc(name)}</strong> (${esc(email)}) sent a Studio enquiry.</p><p>${wants.length ? wants.map(esc).join('<br>') : 'Nothing ticked.'}</p><p>Reply to them.</p>` : `<p>${esc(email)} left their email on the Work with us box.</p><p>Reply to them.</p>`),
      { replyTo: email });
  } catch (e) { /* stored already; alert is best-effort */ }
  return res.status(200).json({ ok: true });
}
