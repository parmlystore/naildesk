// Partner page data and actions (signed-in partner). DRAFT.
import { db, esc, sendEmail, wrap, ADMIN_EMAIL, APP_URL } from './_lib.js';
import { partnerFromReq, summarise, signLink, MIN_PAYOUT_CENTS } from './_partner.js';
import { PARTNER_VERSION } from '../src/partnerText.js';

const aud = c => 'A$' + (c / 100).toFixed(2);

async function load(p) {
  const [{ data: sales }, { data: payouts }] = await Promise.all([
    db.from('partner_sales').select('*').eq('partner_id', p.id),
    db.from('partner_payouts').select('*').eq('partner_id', p.id).order('requested_at', { ascending: false }),
  ]);
  const s = summarise(sales || [], payouts || []);
  return {
    partner: {
      name: p.name, email: p.email, code: p.code, status: p.status,
      agreed: p.agreed_version === PARTNER_VERSION, version: PARTNER_VERSION,
      bank: p.bank_account_number ? { name: p.bank_account_name, bsb: p.bank_bsb, last: p.bank_account_number.slice(-3) } : null,
    },
    link: p.code ? `https://naildesk.shop/?ref=${p.code}` : null,
    minPayoutCents: MIN_PAYOUT_CENTS,
    ...s,
    payouts: (payouts || []).map(x => ({ id: x.id, amount_cents: x.amount_cents, status: x.status, requested_at: x.requested_at, paid_at: x.paid_at })),
  };
}

export default async function handler(req, res) {
  const p = await partnerFromReq(req);
  if (!p) return res.status(401).json({ error: 'not_partner' });
  if (req.method === 'GET') return res.status(200).json(await load(p));
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (p.status !== 'active') return res.status(403).json({ error: 'Not approved yet' });

  const b = req.body || {};
  if (b.action === 'agree') {
    if (b.agree !== true) return res.status(400).json({ error: 'Tick the box to agree' });
    await db.from('partners').update({ agreed_version: PARTNER_VERSION, agreed_at: new Date().toISOString() }).eq('id', p.id);
    return res.status(200).json(await load({ ...p, agreed_version: PARTNER_VERSION }));
  }
  if (p.agreed_version !== PARTNER_VERSION) return res.status(403).json({ error: 'Please agree to the Partner Agreement first' });

  if (b.action === 'save_bank') {
    const name = String(b.name || '').trim().slice(0, 80);
    const bsb = String(b.bsb || '').replace(/\D/g, '');
    const acc = String(b.account || '').replace(/\D/g, '');
    if (!name || bsb.length !== 6 || acc.length < 6 || acc.length > 10) return res.status(400).json({ error: 'Check the account name, BSB (6 digits) and account number (6 to 10 digits)' });
    await db.from('partners').update({ bank_account_name: name, bank_bsb: bsb, bank_account_number: acc }).eq('id', p.id);
    return res.status(200).json(await load({ ...p, bank_account_name: name, bank_bsb: bsb, bank_account_number: acc }));
  }

  if (b.action === 'payout_request') {
    if (!p.bank_account_number) return res.status(400).json({ error: 'Save your bank details first' });
    const { data: open } = await db.from('partner_payouts').select('id').eq('partner_id', p.id).eq('status', 'requested').maybeSingle();
    if (open) return res.status(400).json({ error: 'You already have a payout request waiting' });
    const state = await load(p);
    const want = Math.round(Number(b.amount) * 100);
    if (!want || want < MIN_PAYOUT_CENTS) return res.status(400).json({ error: 'The minimum payout is A$50' });
    if (want > state.payable_cents) return res.status(400).json({ error: 'That is more than your payable balance' });
    const { data: row, error } = await db.from('partner_payouts').insert({ partner_id: p.id, amount_cents: want }).select().single();
    if (error) return res.status(500).json({ error: 'Could not save the request' });
    try {
      const link = `${APP_URL}/api/partner-public?a=paid&id=${row.id}&${signLink('paid', row.id, 30)}`;
      await sendEmail(ADMIN_EMAIL, `Payout request: ${p.name} ${aud(want)}`, wrap('Partner payout request',
        `<p><strong>${esc(p.name)}</strong> (${esc(p.email)}, code ${esc(p.code)}) asks for <strong>${aud(want)}</strong>.</p>
         <p>Account name: ${esc(p.bank_account_name)}<br>BSB: ${esc(p.bank_bsb)}<br>Account: ${esc(p.bank_account_number)}</p>
         <p>Pay it by bank transfer within 14 days, then click once:</p>
         <p><a href="${link}">Mark as paid</a></p>`));
    } catch (e) { console.error('payout email failed', e.message); }
    return res.status(200).json(await load(p));
  }
  return res.status(400).json({ error: 'Unknown action' });
}
