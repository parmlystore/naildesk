import React, { useMemo, useState } from 'react';
import { supabase } from './supabaseClient.js';

export const PACK_FOOTER = 'Summary of the records you entered. Not tax, GST or BAS advice.';

const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const money = n => 'A$' + Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Australian financial year: 1 July to 30 June. Year label = year it starts, e.g. 2026 = FY2026-27.
function periodOptions(kind, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const out = [];
  if (kind === 'month') {
    for (let i = 0; i < 12; i++) {
      const d = new Date(y, m - 1 - i, 1);
      const yy = d.getFullYear(), mm = d.getMonth() + 1;
      out.push({ key: `${yy}-${pad(mm)}`, label: `${MONTHS[mm - 1]} ${yy}`, from: iso(yy, mm, 1), to: iso(yy, mm, lastDay(yy, mm)) });
    }
  } else if (kind === 'quarter') {
    const fy = m >= 7 ? y : y - 1;
    for (let i = 0; i < 8; i++) {
      const idx = (fy * 4 + (m >= 7 ? (m - 7) / 3 | 0 : (m + 5) / 3 | 0)) - i; // running quarter index
      const f = Math.floor(idx / 4), q = ((idx % 4) + 4) % 4;
      const startMonth = 7 + q * 3;
      const sy = startMonth > 12 ? f + 1 : f, sm = startMonth > 12 ? startMonth - 12 : startMonth;
      const em = sm + 2 > 12 ? sm + 2 - 12 : sm + 2, ey = sm + 2 > 12 ? sy + 1 : sy;
      out.push({ key: `${f}-q${q + 1}`, label: `Quarter ${q + 1}, FY${f}-${String(f + 1).slice(2)} (${MONTHS[sm - 1]}-${MONTHS[em - 1]} ${ey})`, from: iso(sy, sm, 1), to: iso(ey, em, lastDay(ey, em)) });
    }
  } else {
    const fy = m >= 7 ? y : y - 1;
    for (let i = 0; i < 3; i++) {
      const f = fy - i;
      out.push({ key: `fy${f}`, label: `Financial year ${f}-${String(f + 1).slice(2)} (1 Jul ${f} to 30 Jun ${f + 1})`, from: iso(f, 7, 1), to: iso(f + 1, 6, 30) });
    }
  }
  return out;
}

async function buildPack(studio, period) {
  const [{ data: inc }, { data: exp }, { data: per }] = await Promise.all([
    supabase.from('income').select('date,type,amount').eq('studio_id', studio.id).gte('date', period.from).lte('date', period.to).order('date'),
    supabase.from('expenses').select('date,category,description,amount').eq('studio_id', studio.id).gte('date', period.from).lte('date', period.to).order('date'),
    supabase.from('accounting_periods').select('month,status').eq('studio_id', studio.id).gte('month', period.from).lte('month', period.to).order('month'),
  ]);
  const incomeRows = {}; // 'YYYY-MM|category' -> total
  let totalIncome = 0;
  for (const r of inc || []) {
    const k = `${r.date.slice(0, 7)}|${(r.type || 'Uncategorised').trim()}`;
    incomeRows[k] = (incomeRows[k] || 0) + Number(r.amount); totalIncome += Number(r.amount);
  }
  const expCats = {}; let totalExpenses = 0;
  for (const r of exp || []) {
    const c = (r.category || 'Uncategorised').trim();
    expCats[c] = (expCats[c] || 0) + Number(r.amount); totalExpenses += Number(r.amount);
  }
  const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
  const statusLabel = { due: 'Waiting for statement', received: 'Received', in_progress: 'In progress', done: 'Reconciled' };
  return {
    studio: studio.name, period: period.label, from: period.from, to: period.to,
    summary: [['Income', totalIncome], ['Expenses', totalExpenses], ['Net', totalIncome - totalExpenses]],
    income: Object.entries(incomeRows).sort().map(([k, v]) => { const [ym, cat] = k.split('|'); return [monthLabel(ym), cat, v]; }),
    expenseCats: Object.entries(expCats).sort((a, b) => b[1] - a[1]),
    expenseList: (exp || []).map(r => [r.date, r.category || '', r.description || '', Number(r.amount)]),
    statements: (per || []).map(r => [monthLabel(r.month.slice(0, 7)), statusLabel[r.status] || r.status]),
  };
}

const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function packCsv(p) {
  const rows = [
    ['Accountant pack', p.studio], ['Period', p.period], [],
    ['Summary'], ...p.summary.map(([a, b]) => [a, b.toFixed(2)]), [],
    ['Income by month and category'], ['Month', 'Category', 'Amount'], ...p.income.map(r => [r[0], r[1], r[2].toFixed(2)]), [],
    ['Expenses by category'], ['Category', 'Amount'], ...p.expenseCats.map(r => [r[0], r[1].toFixed(2)]), [],
    ['Expense list'], ['Date', 'Category', 'Description', 'Amount'], ...p.expenseList.map(r => [r[0], r[1], r[2], r[3].toFixed(2)]), [],
    ['Reconciled statements'], ['Month', 'Status'], ...p.statements, [],
    [PACK_FOOTER],
  ];
  return rows.map(r => r.map(csvCell).join(',')).join('\r\n');
}

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileBase = (studio, period) => `${studio.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}-${period.key}`.toLowerCase();

async function packPdf(p) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  doc.setFontSize(18); doc.text('Accountant pack', 40, 50);
  doc.setFontSize(11); doc.setTextColor(90); doc.text(`${p.studio}`, 40, 70); doc.text(`${p.period}`, 40, 86);
  doc.text(`Prepared ${new Date().toLocaleDateString('en-AU')}`, W - 40, 70, { align: 'right' });
  doc.setTextColor(0);
  let y = 110;
  const section = (title, head, body, opts = {}) => {
    if (!body.length) body = [[...Array(head.length - 1).fill(''), 'None']].map(r => r.map((c, i) => i === 0 ? 'None for this period' : ''));
    doc.setFontSize(12); doc.setFont(undefined, 'bold'); doc.text(title, 40, y); doc.setFont(undefined, 'normal');
    autoTable(doc, { startY: y + 8, head: [head], body, theme: 'grid', styles: { fontSize: 9, cellPadding: 4 }, headStyles: { fillColor: [42, 33, 24] },
      columnStyles: opts.right ? Object.fromEntries(opts.right.map(i => [i, { halign: 'right' }])) : {}, margin: { left: 40, right: 40, bottom: 50 } });
    y = doc.lastAutoTable.finalY + 22;
  };
  section('Summary', ['', 'Amount'], p.summary.map(([a, b]) => [a, money(b)]), { right: [1] });
  section('Income by month and category', ['Month', 'Category', 'Amount'], p.income.map(r => [r[0], r[1], money(r[2])]), { right: [2] });
  section('Expenses by category', ['Category', 'Amount'], p.expenseCats.map(r => [r[0], money(r[1])]), { right: [1] });
  section('Expense list', ['Date', 'Category', 'Description', 'Amount'], p.expenseList.map(r => [r[0], r[1], r[2], money(r[3])]), { right: [3] });
  section('Reconciled statements', ['Month', 'Status'], p.statements);
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(PACK_FOOTER, 40, H - 24); doc.text(`Page ${i} of ${pages}`, W - 40, H - 24, { align: 'right' });
  }
  return doc.output('blob');
}

export function AccountantPack({ studio }) {
  const [kind, setKind] = useState('month');
  const options = useMemo(() => periodOptions(kind), [kind]);
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const period = options[Math.min(pick, options.length - 1)];

  async function run(type) {
    setBusy(type); setError('');
    try {
      const pack = await buildPack(studio, period);
      if (type === 'csv') download(new Blob(['﻿' + packCsv(pack)], { type: 'text/csv;charset=utf-8' }), `${fileBase(studio, period)}.csv`);
      else download(await packPdf(pack), `${fileBase(studio, period)}.pdf`);
    } catch (e) { setError('Could not create the file. Please try again.'); }
    setBusy('');
  }

  return (
    <div className="acc-card" style={{ marginBottom: 20 }}>
      <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 4px' }}>Accountant pack</h2>
      <p className="sub" style={{ margin: '0 0 14px' }}>Your income, expenses and statements for one period, ready to send to your accountant.</p>
      <div className="two-col">
        <div className="field"><label>Period</label>
          <select value={kind} onChange={e => { setKind(e.target.value); setPick(0); }}>
            <option value="month">Month</option><option value="quarter">Quarter</option><option value="fy">Financial year (Jul-Jun)</option>
          </select></div>
        <div className="field"><label>&nbsp;</label>
          <select value={pick} onChange={e => setPick(Number(e.target.value))}>{options.map((o, i) => <option key={o.key} value={i}>{o.label}</option>)}</select></div>
      </div>
      {error && <div className="error-msg">{error}</div>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn btn-solid" disabled={!!busy} onClick={() => run('pdf')}>{busy === 'pdf' ? 'Creating…' : 'Download PDF'}</button>
        <button className="btn btn-outline" disabled={!!busy} onClick={() => run('csv')}>{busy === 'csv' ? 'Creating…' : 'Download CSV'}</button>
      </div>
      <p className="sub" style={{ fontSize: '0.78rem', margin: '12px 0 0' }}>{PACK_FOOTER}</p>
    </div>
  );
}
