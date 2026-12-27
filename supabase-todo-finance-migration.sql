-- To-do deadline; payment method on expenses (income already has "method")
alter table todos add column if not exists due_date date;
alter table expenses add column if not exists method text;
alter table income add column if not exists last4 text; alter table expenses add column if not exists last4 text;
alter table studios add column if not exists abn text; alter table studios add column if not exists address text;
alter table studios add column if not exists accounting_paid_until timestamptz; alter table studios add column if not exists accounting_plan text;
create table if not exists calendar_events (id uuid primary key default gen_random_uuid(), studio_id uuid references studios(id) on delete cascade, title text not null, event_date date not null, start_time time, end_time time, notes text, created_at timestamptz default now());
alter table calendar_events enable row level security;
create policy calendar_events_owner on calendar_events for all using (studio_id in (select id from studios where owner_email = auth.jwt() ->> 'email')) with check (studio_id in (select id from studios where owner_email = auth.jwt() ->> 'email'));
alter table services add column if not exists details text;
alter table studios add column if not exists theme text;
