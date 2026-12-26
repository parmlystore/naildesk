// NailDesk — Create Stripe Checkout Session
// Called from the dashboard's locked/payment screen. Ties the payment to one
// specific studio via client_reference_id, so the webhook can only ever
// unlock that exact account — never a different or duplicate signup.
// Requires STRIPE_SECRET_KEY as a Vercel environment variable.

import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const TIER_PRICES = {
basic: { amount: 9900, label: 'Basic' },
pro: { amount: 39900, label: 'Pro' },
};

export default async function handler(req, res) {
if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

const { studioId, tier, ownerEmail, addon, addonPeriod } = req.body || {};
const period = addonPeriod === 'quarter' ? 'quarter' : 'month';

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
