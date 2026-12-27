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
