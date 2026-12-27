-- To-do deadline; payment method on expenses (income already has "method")
alter table todos add column if not exists due_date date;
alter table expenses add column if not exists method text;
alter table income add column if not exists last4 text; alter table expenses add column if not exists last4 text;
alter table studios add column if not exists abn text; alter table studios add column if not exists address text;
