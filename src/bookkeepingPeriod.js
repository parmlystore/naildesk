// Which months a bookkeeping payment covers. A payment covers the period that STARTS on the
// day it was paid and ends the day before "paid until" (the next billing date).
const f = d => d.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
const span = (start, plan) => plan === 'quarter'
  ? `${f(start)} to ${f(new Date(start.getFullYear(), start.getMonth() + 2, 1))}`
  : f(start);

// Months covered by the current payment, e.g. "November 2026" or "November 2026 to January 2027".
export function paidForLabel(untilIso, plan) {
  const until = new Date(untilIso);
  const months = plan === 'quarter' ? 3 : 1;
  const start = new Date(until.getFullYear(), until.getMonth() - months, 1);
  return span(start, plan);
}

// Months the next bill will cover.
export function nextBillLabel(untilIso, plan) {
  const until = new Date(untilIso);
  return span(new Date(until.getFullYear(), until.getMonth(), 1), plan);
}

// Preview for the checkout screens: what the first payment (made today) covers and when the next bill is.
export function billingPreview(plan, now = new Date()) {
  const months = plan === 'quarter' ? 3 : 1;
  const lastDay = new Date(now.getFullYear(), now.getMonth() + months + 1, 0).getDate();
  const next = new Date(now.getFullYear(), now.getMonth() + months, Math.min(now.getDate(), lastDay));
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const day = d => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  return {
    covers: span(start, plan),
    nextDate: day(next),
    nextCovers: span(new Date(next.getFullYear(), next.getMonth(), 1), plan),
  };
}
