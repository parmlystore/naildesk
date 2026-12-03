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

export async function sendEmail(to, subject, html) {
  const { error } = await resend.emails.send({ from: FROM, to, subject, html, reply_to: ADMIN_EMAIL });
  if (error) throw new Error(error.message || 'send failed');
}

// Returns true the first time (kind, ref) is claimed for a studio.
export async function claim(studioId, kind, ref) {
  const { error } = await db.from('notices_sent').insert({ studio_id: studioId, kind, ref });
  return !error;
}
