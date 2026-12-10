// Partner programme: commission maths and sign-in helpers. DRAFT.
// Everything is worked out from the sales list each time, so a refund fixes the numbers by itself.
import crypto from 'crypto';
import { db } from './_lib.js';

export const PAYABLE_DAYS = 14;
export const MIN_PAYOUT_CENTS = 5000;

const rateFor = n => (n >= 25 ? 40 : n >= 11 ? 35 : 30);

// Calendar quarter (Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec) in Sydney time, as a number that goes up by 1 each quarter.
export function quarterOf(date) {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(date)).split('-').map(Number);
  return y * 4 + Math.floor((m - 1) / 3);
}
export function quarterLabel(q) {
  const y = Math.floor(q / 4), i = q % 4;
  return ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Oct-Dec'][i] + ' ' + y;
}

// Gives each sale its rate and commission. Refunded sales do not count and earn nothing.
export function priceSales(sales) {
  const sorted = [...sales].sort((a, b) => new Date(a.paid_at) - new Date(b.paid_at));
  const counted = {}; // quarter -> number of non-refunded sales so far
  const finalCount = q => sorted.filter(s => !s.refunded_at && quarterOf(s.paid_at) === q).length;
  return sorted.map(s => {
    const q = quarterOf(s.paid_at);
    if (!s.refunded_at) counted[q] = (counted[q] || 0) + 1;
    const soFar = (counted[q] || 0) + (s.refunded_at ? 1 : 0);
    let rate = Math.max(rateFor(soFar), rateFor(finalCount(q - 1))); // rate reached last quarter carries over
    if (s.tier === 'basic') rate = Math.min(rate, 35);
    return { ...s, quarter: q, rate, commission_cents: s.refunded_at ? 0 : Math.round(s.amount_cents * rate / 100) };
  });
}

export function summarise(sales, payouts, now = new Date()) {
  const priced = priceSales(sales);
  const payableAt = s => new Date(new Date(s.paid_at).getTime() + PAYABLE_DAYS * 86400000);
  let earned = 0, pending = 0;
  const rows = priced.map(s => {
    let status = 'pending';
    if (s.refunded_at) status = 'refunded';
    else if (payableAt(s) <= now) { status = 'payable'; earned += s.commission_cents; }
    else pending += s.commission_cents;
    return { id: s.id, tier: s.tier, paid_at: s.paid_at, payable_at: payableAt(s).toISOString(), amount_cents: s.amount_cents, rate: s.rate, commission_cents: s.commission_cents, status };
  });
  const taken = payouts.reduce((t, p) => t + p.amount_cents, 0); // requested + paid
  const balance = earned - taken;
  const q = quarterOf(now);
  const thisQuarter = priced.filter(s => !s.refunded_at && s.quarter === q).length;
  const carried = rateFor(priced.filter(s => !s.refunded_at && s.quarter === q - 1).length);
  const currentRate = Math.max(rateFor(thisQuarter), carried);
  return {
    sales: rows.reverse(),
    quarter: quarterLabel(q), thisQuarterCount: thisQuarter, currentRate,
    nextTierAt: thisQuarter < 11 ? 11 : thisQuarter < 25 ? 25 : null,
    pending_cents: pending, payable_cents: Math.max(balance, 0), paid_cents: payouts.filter(p => p.status === 'paid').reduce((t, p) => t + p.amount_cents, 0),
    adjustment_cents: balance < 0 ? balance : 0, // a refund after payout; comes off the next payout
  };
}

export async function partnerFromReq(req) {
  const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (!tok) return null;
  const { data } = await db.auth.getUser(tok);
  const email = data?.user?.email?.toLowerCase();
  if (!email) return null;
  const { data: p } = await db.from('partners').select('*').eq('email', email).maybeSingle();
  return p || null;
}

// Links in emails to Leona: single use is enforced by the status check, expiry by the timestamp.
const secret = () => process.env.UNSUB_SECRET || process.env.SUPABASE_SERVICE_KEY;
export function signLink(kind, id, days) {
  const exp = Date.now() + days * 86400000;
  const t = crypto.createHmac('sha256', secret()).update(`${kind}:${id}:${exp}`).digest('hex').slice(0, 32);
  return `exp=${exp}&t=${t}`;
}
export function checkLink(kind, id, exp, t) {
  if (!id || !exp || !t || Number(exp) < Date.now()) return false;
  const want = crypto.createHmac('sha256', secret()).update(`${kind}:${id}:${exp}`).digest('hex').slice(0, 32);
  return want.length === String(t).length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(String(t)));
}

export async function newCode(name) {
  const base = (name.toUpperCase().replace(/[^A-Z]/g, '') + 'NAIL').slice(0, 5);
  for (let i = 0; i < 10; i++) {
    const code = base + String(Math.floor(100 + Math.random() * 900));
    const { data } = await db.from('partners').select('id').eq('code', code).maybeSingle();
    if (!data) return code;
  }
  return base + Date.now().toString().slice(-5);
}
