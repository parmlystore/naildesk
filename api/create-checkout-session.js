// NailDesk — Create Stripe Checkout Session
// Called from the dashboard's locked/payment screen. Ties the payment to one
// specific studio via client_reference_id, so the webhook can only ever
// unlock that exact account — never a different or duplicate signup.
// Requires STRIPE_SECRET_KEY as a Vercel environment variable.

import Stripe from 'stripe';
import { db } from './_lib.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const TIER_PRICES = {
basic: { amount: 9900, label: 'Basic' },
pro: { amount: 39900, label: 'Pro' },
};

export default async function handler(req, res) {
if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

const { studioId, tier, ownerEmail, addon, addonOnly } = req.body || {};

// Add bookkeeping later from the Subscription page: add-on only, never changes the plan or unlocks anything.
if (addonOnly === true && studioId) return addonOnlyCheckout(req, res, studioId, ownerEmail);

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
metadata: { studioId, tier, addon: wantsAddon ? '1' : '' },
success_url: `${origin}/login?checkout=success`,
cancel_url: `${origin}/login?checkout=cancelled`,
};

if (!wantsAddon) {
const session = await stripe.checkout.sessions.create({ ...base, mode: 'payment', line_items: [planLine] });
return res.status(200).json({ url: session.url });
}

// With the add-on: one checkout, plan paid once + $150/month add-on with $40 off for 12 months ($110).
const { priceId, productId } = await addonPrice();
await addonCoupon(productId);
const session = await stripe.checkout.sessions.create({
...base,
mode: 'subscription',
line_items: [planLine, { price: priceId, quantity: 1 }],
discounts: [{ coupon: ADDON_COUPON_ID }],
subscription_data: { metadata: { studioId, tier, addon: '1' } },
});
return res.status(200).json({ url: session.url });
} catch (e) {
console.error('Stripe checkout session error:', e);
return res.status(500).json({ error: 'Failed to start checkout' });
}
}

// The add-on price and the 12-month discount are created in Stripe the first time they are needed.
const ADDON_LOOKUP = 'naildesk_recon_150_month';
const ADDON_COUPON_ID = 'naildesk-recon-40-off-12m';

async function addonPrice() {
const found = await stripe.prices.list({ lookup_keys: [ADDON_LOOKUP], limit: 1 });
if (found.data[0]) return { priceId: found.data[0].id, productId: found.data[0].product };
const product = await stripe.products.create({ name: 'NailDesk monthly bank reconciliation' });
const price = await stripe.prices.create({
product: product.id, currency: 'aud', unit_amount: 15000, recurring: { interval: 'month' }, lookup_key: ADDON_LOOKUP,
});
return { priceId: price.id, productId: product.id };
}

async function addonCoupon(productId) {
try { await stripe.coupons.retrieve(ADDON_COUPON_ID); return; } catch (e) { /* create it below */ }
await stripe.coupons.create({
id: ADDON_COUPON_ID, name: 'Reconciliation: first 12 months', amount_off: 4000, currency: 'aud',
duration: 'repeating', duration_in_months: 12, applies_to: { products: [productId] },
});
}

async function addonOnlyCheckout(req, res, studioId, ownerEmail) {
  try {
    const { data: st } = await db.from('studios').select('id, tier, unlocked, accounting_addon').eq('id', studioId).maybeSingle();
    if (!st) return res.status(404).json({ error: 'Studio not found' });
    if (st.accounting_addon) return res.status(400).json({ error: 'Already on' });
    const origin = `https://${req.headers.host}`;
    const { priceId, productId } = await addonPrice();
    // NailDesk plan holders (paid or free pilot) get the $110 rate for 12 months; the $150 rate is standard.
    const discounted = !!st.unlocked;
    if (discounted) await addonCoupon(productId);
    const session = await stripe.checkout.sessions.create({
      client_reference_id: studioId,
      customer_email: ownerEmail || undefined,
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      ...(discounted ? { discounts: [{ coupon: ADDON_COUPON_ID }] } : {}),
      metadata: { studioId, addon: '1', addon_only: '1', discounted: discounted ? '1' : '' },
      subscription_data: { metadata: { studioId, addon: '1' } },
      success_url: `${origin}/login?checkout=addon`,
      cancel_url: `${origin}/login?checkout=cancelled`,
    });
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('Stripe add-on checkout error:', e);
    return res.status(500).json({ error: 'Failed to start checkout' });
  }
}
