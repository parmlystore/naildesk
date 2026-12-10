// NailDesk — Stripe Webhook
// Listens for checkout.session.completed and unlocks the exact studio that
// paid — identified by client_reference_id set when the session was created.
// One payment can only ever unlock the one studio it was created for.
// Requires STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_URL and
// SUPABASE_SERVICE_KEY as Vercel environment variables.

import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { sendEmail, wrap, esc, ADMIN_EMAIL } from './_lib.js';

export const config = {
api: { bodyParser: false },
};

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

function buffer(readable) {
return new Promise((resolve, reject) => {
const chunks = [];
readable.on('data', (chunk) => chunks.push(chunk));
readable.on('end', () => resolve(Buffer.concat(chunks)));
readable.on('error', reject);
});
}

export default async function handler(req, res) {
if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

const sig = req.headers['stripe-signature'];
let event;

try {
const rawBody = await buffer(req);
event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
} catch (e) {
console.error('Webhook signature verification failed:', e.message);
return res.status(400).json({ error: `Webhook Error: ${e.message}` });
}

if (event.type === 'checkout.session.completed') {
const session = event.data.object;
// Only act on money actually received.
if (session.payment_status && session.payment_status !== 'paid') return res.status(200).json({ received: true, skipped: 'unpaid' });
const studioId = session.client_reference_id;
const stripeCustomerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
const tier = session.metadata?.tier || null;

if (!studioId) {
console.error('Webhook: checkout session had no client_reference_id, skipping.');
return res.status(200).json({ received: true, skipped: true });
}

const update = { unlocked: true, stripe_customer_id: stripeCustomerId, tier, paid_at: new Date().toISOString() };
if (session.metadata?.addon === '1') {
// Bought together with the plan: add-on on, $110 for 12 months (reminder email goes out a month before it ends).
const ends = new Date(); ends.setFullYear(ends.getFullYear() + 1);
update.accounting_addon = true;
update.accounting_discount_ends = ends.toISOString().slice(0, 10);
}
const { error } = await supabase.from('studios').update(update).eq('id', studioId);

if (error) {
console.error('Webhook: failed to unlock studio', studioId, error);
return res.status(500).json({ error: 'Failed to unlock studio' });
}
// Partner programme: credit the partner whose link or code was used. Never blocks the unlock.
try { await recordPartnerSale(session, studioId, tier); } catch (e) { console.error('Webhook: partner sale failed', e.message); }
}

// A refund removes the partner's sale (so it stops counting and earning).
if (event.type === 'charge.refunded') {
try {
const ch = event.data.object;
if (ch.refunded && ch.customer) {
const { data: st } = await supabase.from('studios').select('id').eq('stripe_customer_id', ch.customer).maybeSingle();
if (st) {
const { data: sale } = await supabase.from('partner_sales').select('*').eq('studio_id', st.id).is('refunded_at', null).maybeSingle();
// Only the plan payment: a charge made within a day of the sale and at least its size.
if (sale && Math.abs(ch.created * 1000 - new Date(sale.paid_at).getTime()) < 86400000 && ch.amount >= sale.amount_cents) {
await supabase.from('partner_sales').update({ refunded_at: new Date().toISOString() }).eq('id', sale.id);
}
}
}
} catch (e) { console.error('Webhook: partner refund failed', e.message); }
}

// Add-on renewals: a failed monthly payment switches the add-on off (no bookkeeping until it is paid);
// a later successful payment switches it back on. A cancelled subscription switches it off.
if (['invoice.payment_failed', 'invoice.paid', 'customer.subscription.deleted'].includes(event.type)) {
const obj = event.data.object;
const subId = event.type === 'customer.subscription.deleted' ? obj.id : (obj.subscription || obj.parent?.subscription_details?.subscription);
if (subId) {
const sub = event.type === 'customer.subscription.deleted' ? obj : await stripe.subscriptions.retrieve(subId);
const studioId = sub.metadata?.studioId;
if (studioId && sub.metadata?.addon === '1') {
const on = event.type === 'invoice.paid';
// The first payment is handled at checkout; renewals are what switch it on and off here.
if (event.type !== 'invoice.paid' || obj.billing_reason === 'subscription_cycle') {
await supabase.from('studios').update({ accounting_addon: on }).eq('id', studioId);
}
if (!on) {
const { data: st } = await supabase.from('studios').select('name,owner_email').eq('id', studioId).maybeSingle();
try {
await sendEmail(ADMIN_EMAIL, `Add-on ${event.type === 'invoice.payment_failed' ? 'payment failed' : 'cancelled'}: ${st?.name || studioId}`,
wrap('Reconciliation add-on switched off', `<p>${esc(st?.name || studioId)} (${esc(st?.owner_email || '')}) is switched off: ${event.type === 'invoice.payment_failed' ? 'the monthly payment failed' : 'the subscription was cancelled'}. Do not do their bookkeeping until it is paid.</p>`));
} catch (e) { console.error('Webhook: alert email failed', e.message); }
}
}
}
}

return res.status(200).json({ received: true });
}

async function recordPartnerSale(session, studioId, tier) {
const ref = String(session.metadata?.ref || '').trim().toUpperCase();
if (!ref || !['basic', 'pro'].includes(tier)) return;
const { data: partner } = await supabase.from('partners').select('id,email').eq('code', ref).eq('status', 'active').maybeSingle();
if (!partner) return;
const { data: st } = await supabase.from('studios').select('owner_email').eq('id', studioId).maybeSingle();
if (st?.owner_email && st.owner_email.toLowerCase() === partner.email) return; // no self-referrals
// The plan line only (the add-on is not commissionable).
const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 10 });
const plan = items.data.find(i => /plan/i.test(i.description || ''));
const amount = plan ? plan.amount_total : session.amount_total;
if (!amount) return;
await supabase.from('partner_sales').insert({ partner_id: partner.id, studio_id: studioId, tier, amount_cents: amount, paid_at: new Date().toISOString() });
}
