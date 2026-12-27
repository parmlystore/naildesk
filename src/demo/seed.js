// Sample data for the demo studio. Dates are relative to today, so the demo always looks current.
import { TERMS_VERSION } from '../legalText.js';

const SID = 'demo-studio';
const sydney = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const shift = (n) => { const d = new Date(sydney() + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const monthStart = (offset) => { const d = new Date(sydney() + 'T00:00:00'); d.setDate(1); d.setMonth(d.getMonth() + offset); return d.toLocaleDateString('en-CA'); };
const iso = (n) => new Date(Date.now() + n * 86400000).toISOString();

export function makeSeed() {
  const services = [
    { id: 's1', name: 'Gel manicure', price: 65, duration_mins: 60, details: 'Shaping, cuticle care and gel colour.' },
    { id: 's2', name: 'Gel removal and new set', price: 85, duration_mins: 90, details: 'Soak-off, then a fresh gel set.' },
    { id: 's3', name: 'Acrylic full set', price: 95, duration_mins: 90, details: 'Sculpted acrylic with your choice of colour.' },
    { id: 's4', name: 'Acrylic infill', price: 70, duration_mins: 75, details: null },
    { id: 's5', name: 'Gel pedicure', price: 80, duration_mins: 60, details: 'Foot soak, scrub and gel colour.' },
    { id: 's6', name: 'Nail art (per nail)', price: 5, duration_mins: 15, details: null },
  ].map((s, i) => ({ ...s, studio_id: SID, active: true, deposit_info: null, created_at: iso(-60 + i) }));

  const people = [
    ['Mia Chen', '0412 345 678', 'mia.chen@example.com'], ['Olivia Nguyen', '0423 456 789', 'olivia.n@example.com'],
    ['Sophie Brown', '0434 567 890', 'sophie.b@example.com'], ['Emma Wilson', '0445 678 901', 'emma.w@example.com'],
    ['Lily Tran', '0456 789 012', 'lily.tran@example.com'], ['Grace Kim', '0467 890 123', 'grace.kim@example.com'],
    ['Zoe Patel', '0478 901 234', 'zoe.patel@example.com'], ['Ava Martin', '0489 012 345', 'ava.m@example.com'],
  ];
  // [day offset, time, service index, person index, deposit paid]
  const plan = [
    [-6, '10:00', 0, 0, true], [-5, '13:30', 2, 1, true], [-3, '11:00', 3, 2, true], [-2, '15:00', 4, 3, true], [-1, '09:30', 0, 4, true],
    [0, '10:30', 1, 5, true], [0, '14:00', 0, 6, false], [1, '11:00', 2, 7, true], [2, '09:30', 3, 0, false], [3, '13:00', 0, 1, true],
    [4, '10:00', 4, 2, false], [6, '15:30', 2, 3, true], [8, '11:30', 0, 4, false], [9, '09:00', 1, 5, true], [12, '14:30', 3, 6, false],
    [15, '10:00', 0, 7, false], [19, '13:00', 2, 0, false],
  ];
  const appointments = plan.map(([d, t, si, pi, paid], i) => {
    const s = services[si]; const p = people[pi];
    return {
      id: 'a' + i, studio_id: SID, service_id: s.id, reference: 'ND-DEMO' + String(i + 1).padStart(2, '0'),
      appointment_date: shift(d), appointment_time: t + ':00', duration_mins: s.duration_mins, price: s.price, service_name: s.name,
      client_name: p[0], client_phone: p[1], client_email: p[2], source: i % 3 === 0 ? 'manual' : 'online', status: d < -1 ? 'completed' : 'confirmed',
      deposit_paid: paid, created_at: iso(d - 5),
    };
  });

  const clients = people.map((p, i) => ({ id: 'c' + i, studio_id: SID, name: p[0], phone: p[1], email: p[2], notes: i === 0 ? 'Prefers short, natural nails.' : i === 3 ? 'Allergic to some acrylic liquids. Use the gentle one.' : null, created_at: iso(-30 + i) }));

  // Dates stay inside this month and last month, so the month totals always look busy and profitable.
  const cur = monthStart(0), prev = monthStart(-1);
  const inMonth = (n) => { const d = shift(-n); return d < cur ? cur : d; };
  const prevDay = (n) => { const d = new Date(prev + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  const incRows = [];
  const kinds = [['Gel manicure', 65, 'Card', '4821'], ['Acrylic full set', 95, 'Card', '4821'], ['Gel removal and new set', 85, 'Bank transfer', '7733'], ['Acrylic infill', 70, 'Cash', null], ['Gel pedicure', 80, 'Card', '4821'], ['Nail art', 25, 'Cash', null]];
  for (let i = 0; i < 16; i++) { const k = kinds[i % kinds.length]; incRows.push([inMonth(i), ...k]); }
  for (let i = 0; i < 26; i++) { const k = kinds[(i + 2) % kinds.length]; incRows.push([prevDay(i), ...k]); }
  const income = incRows.map((r, i) => ({ id: 'i' + i, studio_id: SID, date: r[0], type: r[1], amount: r[2], method: r[3], last4: r[4], client_name: null, created_at: iso(-i) }));
  const expRows = [
    [inMonth(4), 'Supplies', 'Gel polish and tips', 120, 'Card', '4821'], [inMonth(9), 'Rent', 'Studio chair rental', 250, 'Bank transfer', '7733'], [inMonth(12), 'Marketing', 'Instagram ads', 40, 'Card', '4821'],
    [prevDay(3), 'Rent', 'Studio chair rental', 250, 'Bank transfer', '7733'], [prevDay(8), 'Supplies', 'Acrylic powder', 85, 'Card', '4821'], [prevDay(15), 'Supplies', 'Disposable files and wipes', 60, 'Card', '4821'],
  ];
  const expenses = expRows.map((r, i) => ({ id: 'e' + i, studio_id: SID, date: r[0], category: r[1], description: r[2], amount: r[3], method: r[4], last4: r[5], receipt: false, created_at: iso(-i) }));

  const todos = [
    ['Order gel polish and top coat', 3], ['Post this week\'s nail art on Instagram', 1], ['Pay the studio rent', 6], ['Clean and sterilise tools', 0], ['Send Mia her aftercare tips', null],
  ].map((r, i) => ({ id: 't' + i, studio_id: SID, text: r[0], done: i === 3 ? true : false, due_date: r[1] == null ? null : shift(r[1]), created_at: iso(-5 + i) }));

  const stock_items = [['Gel top coat', 6, 3], ['Acrylic powder (clear)', 2, 3], ['Cuticle oil', 8, 4], ['Disposable files', 40, 20], ['Gel remover wipes', 1, 5]]
    .map((r, i) => ({ id: 'st' + i, studio_id: SID, name: r[0], qty: r[1], reorder_at: r[2], created_at: iso(-20 + i) }));

  const calendar_events = [
    { id: 'ev1', studio_id: SID, title: 'Supplier visit', event_date: shift(5), start_time: '09:00:00', end_time: '10:00:00', notes: 'Colour range preview', created_at: iso(-3) },
    { id: 'ev2', studio_id: SID, title: 'Day off', event_date: shift(10), start_time: null, end_time: null, notes: null, created_at: iso(-3) },
  ];

  const mo = (o) => monthStart(o);
  const accounting_periods = [
    { id: 'p1', studio_id: SID, month: mo(-2), status: 'done', uploaded_at: iso(-45), completed_at: iso(-40), delete_after: shift(50), files_deleted: false },
    { id: 'p2', studio_id: SID, month: mo(-1), status: 'in_progress', uploaded_at: iso(-3), completed_at: null, delete_after: null, files_deleted: false },
  ];
  const accounting_files = [
    { id: 'f1', studio_id: SID, period_id: 'p1', kind: 'statement', path: 'demo/statement-1.pdf', filename: 'bank-statement.pdf', size_bytes: 120000, created_at: iso(-45) },
    { id: 'f2', studio_id: SID, period_id: 'p1', kind: 'result', path: 'demo/result-1.pdf', filename: 'bookkeeping-summary.pdf', size_bytes: 90000, created_at: iso(-40) },
    { id: 'f3', studio_id: SID, period_id: 'p2', kind: 'statement', path: 'demo/statement-2.pdf', filename: 'bank-statement.pdf', size_bytes: 118000, created_at: iso(-3) },
  ];
  const accounting_messages = [
    { id: 'm1', studio_id: SID, sender: 'client', body: 'Hi, when will my statement be ready?', read_by_client: true, read_by_admin: true, created_at: iso(-2) },
    { id: 'm2', studio_id: SID, sender: 'admin', body: 'Hi Bloom Nails, we are working on it. It will be ready within 5 business days.', read_by_client: true, read_by_admin: true, created_at: iso(-1) },
  ];

  const next = new Date(sydney() + 'T00:00:00'); next.setDate(next.getDate() + 12);
  const studios = [{
    id: SID, name: 'Bloom Nails', owner_email: 'demo@naildesk.shop', owner_phone: '0400 000 000', address: '12 Example Street\nSydney NSW 2000', abn: null,
    timezone: 'Australia/Sydney', booking_slug: 'bloom-nails', unlocked: true, tier: 'pro', theme: 'gold', paid_at: iso(-30),
    accounting_addon: true, accounting_plan: 'month', accounting_paid_until: next.toISOString(), created_at: iso(-60),
  }];
  const booking_settings = [{
    studio_id: SID, slot_length_mins: 30, require_deposit: true, deposit_amount: 20, bank_account_name: 'Bloom Nails', bank_bsb: '000-000', bank_account_number: '00000000',
    custom_message: 'Deposit holds your time. It comes off your final price.', cancel_cutoff_hours: 24, late_cancel_rule: 'fee_kept', reschedule_rule: 'free_before_cutoff',
  }];
  const blocked_dates = [{ id: 'b1', studio_id: SID, date: shift(14), reason: 'Closed', all_day: true }];
  const consents = [
    { id: 'k1', studio_id: SID, kind: 'terms', granted: true, version: TERMS_VERSION, created_at: iso(-30) },
    { id: 'k2', studio_id: SID, kind: 'marketing', granted: false, version: TERMS_VERSION, created_at: iso(-30) },
  ];
  return { studios, services, appointments, clients, income, expenses, todos, stock_items, calendar_events, accounting_periods, accounting_files, accounting_messages, booking_settings, blocked_dates, consents };
}
