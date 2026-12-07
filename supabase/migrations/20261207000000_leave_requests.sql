-- Migsak Ops: leave requests
-- Members request leave for a date range (or half a day); admins approve or decline.
-- Approved leave lowers that day's hours target, so leave never shows as a shortfall.
-- Safe to run more than once. Run after 20261108000000_ops_core.sql.

do $$ begin
  create type leave_day_part as enum ('full', 'first_half', 'second_half');
exception when duplicate_object then null; end $$;

do $$ begin
  create type leave_status as enum ('pending', 'approved', 'declined', 'cancelled');
exception when duplicate_object then null; end $$;

create table if not exists leave_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  day_part leave_day_part not null default 'full',
  reason text not null check (char_length(reason) between 5 and 1000),
  status leave_status not null default 'pending',
  decided_by uuid references profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_dates_ordered check (end_date >= start_date),
  constraint leave_max_length check (end_date - start_date <= 30),
  constraint leave_half_day_single check (day_part = 'full' or start_date = end_date)
);
create index if not exists leave_requests_user_idx on leave_requests (user_id, start_date desc);
create index if not exists leave_requests_status_idx on leave_requests (status, created_at);

drop trigger if exists leave_requests_touch on leave_requests;
create trigger leave_requests_touch before update on leave_requests for each row execute function touch_updated_at();

-- Reasons can be personal, so only the person and admins can read a request.
alter table leave_requests enable row level security;
drop policy if exists leave_select on leave_requests;
create policy leave_select on leave_requests for select to authenticated using (user_id = auth.uid() or is_admin());
drop policy if exists leave_admin_write on leave_requests;
create policy leave_admin_write on leave_requests for all to authenticated using (is_admin()) with check (is_admin());

-- Members create and cancel their own requests through these functions only.
create or replace function request_leave(
  p_start date,
  p_end date,
  p_day_part leave_day_part,
  p_reason text
) returns leave_requests
language plpgsql security definer set search_path = public as $$
declare
  result leave_requests;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_start < today - 7 then
    raise exception 'too_far_back' using errcode = '22023';
  end if;
  if exists (
    select 1 from leave_requests
    where user_id = auth.uid()
      and status in ('pending', 'approved')
      and daterange(start_date, end_date, '[]') && daterange(p_start, p_end, '[]')
  ) then
    raise exception 'overlapping_leave' using errcode = '23P01';
  end if;

  insert into leave_requests (user_id, start_date, end_date, day_part, reason)
  values (auth.uid(), p_start, p_end, p_day_part, trim(p_reason))
  returning * into result;
  return result;
end $$;

create or replace function cancel_leave(p_id uuid) returns leave_requests
language plpgsql security definer set search_path = public as $$
declare
  result leave_requests;
begin
  update leave_requests set status = 'cancelled'
  where id = p_id and user_id = auth.uid() and status = 'pending'
  returning * into result;
  if result.id is null then
    raise exception 'not_cancellable' using errcode = '42501';
  end if;
  return result;
end $$;

create or replace function decide_leave(p_id uuid, p_approve boolean, p_note text default null) returns leave_requests
language plpgsql security definer set search_path = public as $$
declare
  result leave_requests;
begin
  if not is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update leave_requests set
    status = case when p_approve then 'approved'::leave_status else 'declined'::leave_status end,
    decided_by = auth.uid(),
    decided_at = now(),
    decision_note = nullif(trim(coalesce(p_note, '')), '')
  where id = p_id and status = 'pending'
  returning * into result;
  if result.id is null then
    raise exception 'not_pending' using errcode = 'P0002';
  end if;
  return result;
end $$;

revoke all on function request_leave(date, date, leave_day_part, text) from public;
revoke all on function cancel_leave(uuid) from public;
revoke all on function decide_leave(uuid, boolean, text) from public;
grant execute on function request_leave(date, date, leave_day_part, text) to authenticated;
grant execute on function cancel_leave(uuid) to authenticated;
grant execute on function decide_leave(uuid, boolean, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table leave_requests;
    exception when duplicate_object then null; end;
  end if;
end $$;
