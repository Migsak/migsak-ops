-- Migsak Ops: cancelling approved leave
-- Plans change after leave is approved. A member can cancel their own approved leave
-- up to and including its first day; after that, or for anyone, an admin can mark it cancelled with a note
-- (for example "Worked that day"). Cancelled leave stops counting towards targets.
-- Safe to run more than once. Run after 20261207000000_leave_requests.sql.

alter table leave_requests add column if not exists cancelled_by uuid references profiles (id) on delete set null;
alter table leave_requests add column if not exists cancelled_at timestamptz;
alter table leave_requests add column if not exists cancel_note text;

do $$ begin
  alter table leave_requests add constraint leave_cancel_note_length check (char_length(cancel_note) <= 1000);
exception when duplicate_object then null; end $$;

-- Replaces cancel_leave(uuid), which only allowed cancelling a pending request.
drop function if exists cancel_leave(uuid);

create or replace function cancel_leave(p_id uuid, p_note text default null) returns leave_requests
language plpgsql security definer set search_path = public as $$
declare
  result leave_requests;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  update leave_requests set
    status = 'cancelled',
    cancelled_by = auth.uid(),
    cancelled_at = now(),
    cancel_note = nullif(trim(coalesce(p_note, '')), '')
  where id = p_id
    and (
      -- Admins can cancel any request that is still pending or approved.
      (is_admin() and status in ('pending', 'approved'))
      -- Members can cancel their own pending request, or approved leave up to and including its first day.
      or (user_id = auth.uid() and (status = 'pending' or (status = 'approved' and start_date >= today)))
    )
  returning * into result;

  if result.id is null then
    raise exception 'not_cancellable' using errcode = '42501';
  end if;
  return result;
end $$;

revoke all on function cancel_leave(uuid, text) from public;
grant execute on function cancel_leave(uuid, text) to authenticated;
