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
  const kind = b.kind === 'studio' || b.kind === 'question' ? b.kind : 'work';
  const name = String(b.name || '').trim().slice(0, 120);
  if (kind !== 'work' && (!name || b.consent !== true)) return res.status(400).json({ error: 'Missing details' });
  const OPTIONS = {
    studio: ['ABN and company registration', 'Payroll and accounting software setup', 'Bookkeeping support', 'Tax and BAS referral to a registered agent'],
    question: ['Pricing and what is included', 'Basic or Pro: which one', 'How the booking link works', 'Moving my client list across', 'Bank reconciliation add-on', 'Something else'],
  };
  const wants = kind !== 'work' && Array.isArray(b.services) ? b.services.filter(x => OPTIONS[kind].includes(x)) : [];
  const note = kind === 'question' ? String(b.note || '').trim().slice(0, 1000) : '';
  const heading = kind === 'studio' ? 'Studio enquiry' : 'Question';
  const message = kind === 'work' ? null : `${heading}. Topics: ${wants.join('; ') || '(none ticked)'}${note ? `. Note: ${note}` : ''}`;

  const { error } = await db.from('partner_enquiries').insert({ name, email, role: 'other', message, consent: true });
  if (error) return res.status(500).json({ error: 'Could not save' });

  try {
    const body = kind === 'work'
      ? `<p>${esc(email)} left their email on the Work with us box.</p><p>Reply to them.</p>`
      : `<p><strong>${esc(name)}</strong> (${esc(email)}) sent a ${kind === 'studio' ? 'Studio enquiry' : 'question'}.</p><p>${wants.length ? wants.map(esc).join('<br>') : 'Nothing ticked.'}</p>${note ? `<p>${esc(note)}</p>` : ''}<p>Reply to them.</p>`;
    await sendEmail(ADMIN_EMAIL, kind === 'work' ? `Work with us: ${email}` : `${heading}: ${name}`, wrap(kind === 'work' ? 'New "Work with us" enquiry' : `New ${heading.toLowerCase()}`, body), { replyTo: email });
  } catch (e) { /* stored already; alert is best-effort */ }
  return res.status(200).json({ ok: true });
}
