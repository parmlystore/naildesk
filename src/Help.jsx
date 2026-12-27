import React from 'react';

const TOPICS = [
  ['Share my booking link', 'Open Appointments and press "Copy booking link". Send it to clients or put it in your Instagram profile. Clients pick a service and a free time, and get a confirmation email. Online booking is part of Pro.'],
  ['Add a booking myself', 'Appointments > "+ Manual". Add the name, phone, service, date and time. Email is optional, but with it the client gets reminders.'],
  ['Block a day or a time', 'For a whole day (holiday), use Appointment settings > Blocked dates. For part of a day, use Appointments > "+ Add event" with a start and end time. Clients cannot book those times online.'],
  ['Take a deposit', 'Appointment settings: turn on deposits, add the amount and your bank details, then press "Save details". The client sees them when they book. You mark the deposit as paid on the appointment once it arrives.'],
  ['Record income after a visit', 'In Appointments, press "Mark complete" next to the booking and choose how the client paid. NailDesk adds it to Income & Expenses for you. Nothing is recorded until you press it.'],
  ['Add an expense or other income', 'Income & Expenses: pick Income or Expense, add the date, a short description, the payment method and the amount. For cash, card or bank transfer you can add the last 4 digits. "Petty cash" is there for small cash spends.'],
  ['Send my records to a bookkeeper', 'At the top of Income & Expenses, choose a period and press Download PDF or CSV. Send it to your bookkeeper or accountant.'],
  ['Use the Bookkeeping service', 'Subscribe in Subscription, then upload your bank statement each month in Bookkeeping. We reply within 5 business days of a complete statement. You can message us there too. This is bookkeeping only: we cannot give tax, GST or BAS advice.'],
  ['Change my studio name, address or colour', 'Settings. The address goes into your clients\' confirmation emails.'],
  ['Remind clients to rebook', 'Reminders: write the email in your own words. NailDesk sends it about a month after a visit, only to clients who agreed to hear from you.'],
  ['Still stuck?', 'Open Support and send us a message. We reply by email.'],
];

export function Help() {
  return (
    <>
      <div className="page-head"><span className="eyebrow">Help</span><h1>How do I...?</h1></div>
      <p style={{color:'var(--ink-soft)', marginTop:0}}>Short answers to the most common questions.</p>
      {TOPICS.map(([q, a]) => (
        <details key={q} className="settings-card" style={{marginBottom:10}}>
          <summary style={{fontWeight:600, cursor:'pointer', fontSize:'1.05rem'}}>{q}</summary>
          <p style={{margin:'12px 0 0', lineHeight:1.6}}>{a}</p>
        </details>
      ))}
    </>
  );
}
