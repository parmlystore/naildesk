// NailDesk — Create Stripe Checkout Session
// Called from the dashboard's locked/payment screen. Ties the payment to one
// specific studio via client_reference_id, so the webhook can only ever
// unlock that exact account — never a different or duplicate signup.
// Requires STRIPE_SECRET_KEY as a Vercel environment variable.

import Stripe from 'stripe';
import { db, sydneyToday } from './_lib.js';

// One plain-English line for the Stripe payment page: which months today's bookkeeping payment covers.
function bookkeepingNote(period) {
  const [y, m, d] = sydneyToday().split('-').map(Number);
  const q = period === 'quarter';
  const mon = (yy, mm) => new Date(Date.UTC(yy, mm - 1, 1)).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const span = (yy, mm) => q ? `${mon(yy, mm)} to ${mon(yy, mm + 2)}` : mon(yy, mm);
  const add = q ? 3 : 1;
  const nm = m - 1 + add;
  const ny = y + Math.floor(nm / 12), nmon = (nm % 12) + 1;
  const nd = Math.min(d, new Date(Date.UTC(ny, nmon, 0)).getUTCDate());
  const nextDate = new Date(Date.UTC(ny, nmon - 1, nd)).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `Bookkeeping: today's payment is for ${span(y, m)}. Your next bookkeeping bill is on ${nextDate}, for ${span(ny, nmon)}. Cancel any time before then.`;
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const TIER_PRICES = {
basic: { amount: 9900, label: 'Basic' },
pro: { amount: 39900, label: 'Pro' },
};

export default async function handler(req, res) {
if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

const { studioId, tier, ownerEmail, addon, addonPeriod, addonOnly } = req.body || {};
const period = addonPeriod === 'quarter' ? 'quarter' : 'month';

// Add bookkeeping later from the Subscription page: bookkeeping only, never changes the plan or unlocks anything.
if (addonOnly === true && studioId) return addonOnlyCheckout(req, res, studioId, ownerEmail, period);

if (!studioId || !tier || !TIER_PRICES[tier]) {
return res.status(400).json({ error: 'Missing or invalid studioId/tier' });
}

const { amount, label } = TIER_PRICES[tier];
const origin = `https://${req.headers.host}`;
const wantsAddon = addon === true;

try {
const planLine = {
price_data: { currency: 'aud', product_data: { name: `NailDesk — ${label} plan` }, unit_amount: amount },
quantity: 1,
};
const base = {
client_reference_id: studioId,
customer_email: ownerEmail || undefined,
adaptive_pricing: { enabled: false }, // AUD only, no currency switch at checkout
metadata: { studioId, tier, addon: wantsAddon ? '1' : '' },
success_url: `${origin}/login?checkout=success`,
cancel_url: `${origin}/login?checkout=cancelled`,
};

if (!wantsAddon) {
const session = await stripe.checkout.sessions.create({ ...base, mode: 'payment', line_items: [planLine] });
return res.status(200).json({ url: session.url });
}

// With bookkeeping: one checkout, plan paid once + recurring bookkeeping (A$110 a month, or A$300 every 3 months).
const priceId = await addonPrice(period);
const session = await stripe.checkout.sessions.create({
...base,
mode: 'subscription',
line_items: [planLine, { price: priceId, quantity: 1 }],
subscription_data: { metadata: { studioId, tier, addon: '1', period } },
custom_text: { submit: { message: bookkeepingNote(period) } },
});
return res.status(200).json({ url: session.url });
} catch (e) {
console.error('Stripe checkout session error:', e);
return res.status(500).json({ error: 'Failed to start checkout' });
}
}

// Bookkeeping is a recurring Stripe subscription: A$110 every month, or A$300 every 3 months.
// The Stripe prices are created the first time they are needed (looked up by key after that).
const BOOKKEEPING = {
  month: { lookup: 'naildesk_bookkeeping_110_month', amount: 11000, every: 1, label: 'monthly' },
  quarter: { lookup: 'naildesk_bookkeeping_300_quarter', amount: 30000, every: 3, label: 'quarterly' },
};

async function addonPrice(period) {
  const b = BOOKKEEPING[period] || BOOKKEEPING.month;
  const found = await stripe.prices.list({ lookup_keys: [b.lookup], limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const product = await stripe.products.create({ name: `NailDesk bookkeeping (${b.label})` });
  const price = await stripe.prices.create({
    product: product.id, currency: 'aud', unit_amount: b.amount,
    recurring: { interval: 'month', interval_count: b.every }, lookup_key: b.lookup,
  });
  return price.id;
}

async function addonOnlyCheckout(req, res, studioId, ownerEmail, period) {
  try {
    const { data: st } = await db.from('studios').select('id, accounting_addon').eq('id', studioId).maybeSingle();
    if (!st) return res.status(404).json({ error: 'Studio not found' });
    if (st.accounting_addon) return res.status(400).json({ error: 'Already on' });
    const origin = `https://${req.headers.host}`;
    const priceId = await addonPrice(period);
    const session = await stripe.checkout.sessions.create({
      client_reference_id: studioId,
      customer_email: ownerEmail || undefined,
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      adaptive_pricing: { enabled: false },
      metadata: { studioId, addon: '1', addon_only: '1' },
      subscription_data: { metadata: { studioId, addon: '1', period } },
      custom_text: { submit: { message: bookkeepingNote(period) } },
      success_url: `${origin}/login?checkout=addon`,
      cancel_url: `${origin}/login?checkout=cancelled`,
    });
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('Stripe bookkeeping checkout error:', e);
    return res.status(500).json({ error: 'Failed to start checkout' });
  }
}
