// Partner sign-up and the two one-click links Leona gets by email. DRAFT.
import { db, esc, sendEmail, wrap, ADMIN_EMAIL, APP_URL } from './_lib.js';
import { signLink, checkLink, newCode } from './_partner.js';
import { PARTNER_VERSION } from '../src/partnerText.js';

const aud = c => 'A$' + (c / 100).toFixed(2);
const page = (res, msg) => res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;max-width:480px;margin:60px auto;padding:0 20px;color:#2A2118"><h2>${esc(msg)}</h2></body>`);

export default async function handler(req, res) {
  // Leona clicks "Approve" in her email.
  if (req.method === 'GET' && req.query.a === 'approve') {
    const { id, exp, t } = req.query;
    if (!checkLink('approve', id, exp, t)) return page(res, 'This link has expired or is not valid.');
    const { data: p } = await db.from('partners').select('*').eq('id', id).maybeSingle();
    if (!p) return page(res, 'Partner not found.');
    if (p.status === 'active') return page(res, `${p.name} is already approved.`);
    const code = p.code || await newCode(p.name);
    await db.from('partners').update({ status: 'active', code }).eq('id', id);
    try {
      await sendEmail(p.email, 'Your NailDesk partner page is ready', wrap('Welcome, ' + p.name,
        `<p>Your partner page is ready. Sign in with this email address to get your link and code.</p>
         <p><a href="${APP_URL}/partner">Open my partner page</a></p><p>Your code: <strong>${esc(code)}</strong></p>`));
    } catch (e) { console.error('welcome email failed', e.message); }
    return page(res, `Approved. ${p.name} has been emailed.`);
  }
  // Leona clicks "Mark as paid" after the bank transfer.
  if (req.method === 'GET' && req.query.a === 'paid') {
    const { id, exp, t } = req.query;
    if (!checkLink('paid', id, exp, t)) return page(res, 'This link has expired or is not valid.');
    const { data: row } = await db.from('partner_payouts').select('*, partners(name,email)').eq('id', id).maybeSingle();
    if (!row) return page(res, 'Payout not found.');
    if (row.status === 'paid') return page(res, 'Already marked as paid.');
    await db.from('partner_payouts').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id);
    try {
      await sendEmail(row.partners.email, `Your NailDesk payout of ${aud(row.amount_cents)} is on its way`, wrap('Payout sent',
        `<p>We have paid ${aud(row.amount_cents)} to your bank account. It can take a business day to show.</p>`));
    } catch (e) { console.error('paid email failed', e.message); }
    return page(res, `Marked as paid: ${aud(row.amount_cents)} to ${row.partners.name}.`);
  }
  // Someone applies to be a partner.
  if (req.method === 'POST') {
    const b = req.body || {};
    if (b.website) return res.status(200).json({ ok: true });
    const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
    const name = String(b.name || '').trim().slice(0, 120);
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || b.agree !== true) return res.status(400).json({ error: 'Missing details' });
    const { data: ex } = await db.from('partners').select('id').eq('email', email).maybeSingle();
    if (ex) return res.status(200).json({ ok: true });
    const { data: row, error } = await db.from('partners').insert({ email, name, agreed_version: PARTNER_VERSION, agreed_at: new Date().toISOString() }).select().single();
    if (error) return res.status(500).json({ error: 'Could not save' });
    try {
      const link = `${APP_URL}/api/partner-public?a=approve&id=${row.id}&${signLink('approve', row.id, 7)}`;
      await sendEmail(ADMIN_EMAIL, `Partner application: ${name}`, wrap('New partner application',
        `<p><strong>${esc(name)}</strong> (${esc(email)}) wants to be a partner and agreed to the Partner Agreement.</p><p><a href="${link}">Approve</a> (link works for 7 days)</p>`), { replyTo: email });
    } catch (e) { console.error('apply email failed', e.message); }
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'Method not allowed' });
}
