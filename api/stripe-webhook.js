// NailDesk — Stripe Webhook
// Listens for checkout.session.completed and unlocks the exact studio that
// paid — identified by client_reference_id set when the session was created.
// One payment can only ever unlock the one studio it was created for.
// Requires STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_URL and
// SUPABASE_SERVICE_KEY as Vercel environment variables.

import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { sendEmail, wrap, esc, ADMIN_EMAIL } from './_lib.js';

// When the bookkeeping subscription is paid up to, and which plan it is (month or quarter).
function paidInfo(sub) {
  const end = sub?.current_period_end || sub?.items?.data?.[0]?.current_period_end;
  return {
    accounting_paid_until: end ? new Date(end * 1000).toISOString() : null,
    accounting_plan: sub?.metadata?.period === 'quarter' ? 'quarter' : 'month',
  };
}
async function paidInfoFromSession(session) {
  try {
    if (!session.subscription) return {};
    const sub = await stripe.subscriptions.retrieve(typeof session.subscription === 'string' ? session.subscription : session.subscription.id);
    return paidInfo(sub);
  } catch (e) { console.error('Webhook: could not read subscription period', e.message); return {}; }
}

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

if (session.metadata?.addon_only === '1') {
// Bookkeeping bought on its own from the Subscription page: switch the add-on on, change nothing else.
const upd = { accounting_addon: true, stripe_customer_id: stripeCustomerId, ...(await paidInfoFromSession(session)) };
const { error: addErr } = await supabase.from('studios').update(upd).eq('id', studioId);
if (addErr) { console.error('Webhook: add-on switch-on failed', studioId, addErr); return res.status(500).json({ error: 'Failed to switch add-on on' }); }
return res.status(200).json({ received: true });
}

const update = { unlocked: true, stripe_customer_id: stripeCustomerId, tier, paid_at: new Date().toISOString() };
if (session.metadata?.addon === '1') {
// Bought together with the plan: bookkeeping on (recurring A$110 a month or A$300 a quarter, no discount period).
update.accounting_addon = true;
Object.assign(update, await paidInfoFromSession(session));
}
const { error } = await supabase.from('studios').update(update).eq('id', studioId);

if (error) {
console.error('Webhook: failed to unlock studio', studioId, error);
return res.status(500).json({ error: 'Failed to unlock studio' });
}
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
await supabase.from('studios').update({ accounting_addon: on, ...(on ? paidInfo(sub) : {}) }).eq('id', studioId);
} else if (event.type === 'invoice.paid') {
await supabase.from('studios').update(paidInfo(sub)).eq('id', studioId);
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
