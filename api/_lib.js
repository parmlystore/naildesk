// Shared helpers for the accounting emails and jobs.
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

export const ADMIN_EMAIL = 'account@ollieconsult.com';
export const FROM = 'NailDesk <hello@naildesk.shop>';
export const APP_URL = 'https://app.naildesk.shop';

export const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const resend = new Resend(process.env.RESEND_API_KEY);

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function sydneyToday() {
  // YYYY-MM-DD in Sydney time
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function monthName(iso) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function secret() { return process.env.UNSUB_SECRET || process.env.SUPABASE_SERVICE_KEY; }
export function unsubToken(studioId) {
  return crypto.createHmac('sha256', secret()).update(String(studioId)).digest('hex').slice(0, 32);
}
export function unsubLink(studioId) {
  return `${APP_URL}/api/unsubscribe?s=${studioId}&t=${unsubToken(studioId)}`;
}

export function wrap(title, bodyHtml, footerHtml = '') {
  return `<div style="font-family:sans-serif;max-width:540px;margin:0 auto;padding:20px;background:#FAF8F6">
  <div style="background:#2C2420;padding:16px;border-radius:10px;text-align:center;margin-bottom:16px">
    <div style="font-size:20px;color:#fff;font-style:italic;font-family:Georgia,serif">NailDesk</div></div>
  <div style="background:#fff;border:1px solid #E8E0D8;border-radius:10px;padding:20px;color:#2C2420;font-size:14px;line-height:1.6">
    <h2 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:500">${esc(title)}</h2>${bodyHtml}</div>
  <div style="font-size:11px;color:#9C8E84;text-align:center;margin-top:14px">Ollie Consult · account@ollieconsult.com ${footerHtml}</div></div>`;
}

export async function sendEmail(to, subject, html, opts = {}) {
  const { error } = await resend.emails.send({ from: opts.from || FROM, to, subject, html, reply_to: opts.replyTo || ADMIN_EMAIL });
  if (error) throw new Error(error.message || 'send failed');
}

// Returns true the first time (kind, ref) is claimed for a studio.
export async function claim(studioId, kind, ref) {
  const { error } = await db.from('notices_sent').insert({ studio_id: studioId, kind, ref });
  return !error;
}

// ── Rebooking reminder (sent to a studio's own clients) ──────────────
export const REBOOK_SUBJECT = 'Ready for your next appointment?';
export const REBOOK_BODY = "Hi {name},\n\nIt's time for your next appointment! We'd love to see you again at {studio}. Ready for your next visit? Use the button below to book.";

export function clientUnsubToken(studioId, email) {
  return crypto.createHmac('sha256', secret()).update(`rebook:${studioId}:${String(email).toLowerCase()}`).digest('hex').slice(0, 32);
}
export function clientUnsubLink(studioId, email) {
  return `${APP_URL}/api/unsubscribe-client?s=${studioId}&e=${encodeURIComponent(String(email).toLowerCase())}&t=${clientUnsubToken(studioId, email)}`;
}
const fill = (t, vars) => String(t).replace(/\{(name|studio)\}/g, (_, k) => vars[k]);

export function renderRebook(studio, client) {
  const first = String(client.name || '').trim().split(/\s+/)[0] || 'there';
  const vars = { name: first, studio: studio.name };
  const subject = fill(studio.rebook_subject || REBOOK_SUBJECT, vars);
  const bodyText = fill(studio.rebook_body || REBOOK_BODY, vars);
  const bookUrl = studio.booking_slug ? `${APP_URL}/book/${studio.booking_slug}` : null;
  const body = esc(bodyText).replace(/\n/g, '<br>');
  const button = bookUrl
    ? `<p style="margin:26px 0 8px"><a href="${bookUrl}" style="background:#111;color:#fff;text-decoration:none;padding:13px 26px;border-radius:999px;font-weight:600;display:inline-block">Book new appointment</a></p>`
    : `<p style="margin:20px 0 0">To book, just reply to this email.</p>`;
  const html = `<div style="background:#f1f1f1;padding:24px 12px;font-family:Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:18px;padding:34px 30px;color:#111;font-size:15px;line-height:1.6">
    <div style="font-size:22px;font-weight:700;margin-bottom:18px">${esc(studio.name)}</div>${body}${button}
  </div>
  <div style="max-width:520px;margin:14px auto 0;font-size:11px;color:#777;text-align:center;line-height:1.5">
    You are getting this because you are a client of ${esc(studio.name)}${studio.address ? ', ' + esc(studio.address) : ''}.
    <a href="${clientUnsubLink(studio.id, client.email)}" style="color:#777">Unsubscribe</a> · Sent with NailDesk
  </div></div>`;
  return { subject, html };
}
