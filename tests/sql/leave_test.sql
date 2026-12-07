-- Leave request tests. Run after rls_test.sql (reuses its users and the authenticated role).
\set ON_ERROR_STOP 1

reset role;
grant select, insert, update, delete on leave_requests to authenticated;
create or replace function pg_temp.act_as(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false);
$$;
set role authenticated;

-- Alice requests leave, then a half day.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select request_leave(current_date + 2, current_date + 3, 'full', 'Semester exam');
select request_leave(current_date + 5, current_date + 5, 'first_half', 'Doctor visit');

do $$ begin
  -- Overlapping a pending request is refused.
  begin
    perform request_leave(current_date + 3, current_date + 4, 'full', 'Another trip');
    raise exception 'overlap should fail';
  exception when others then
    if sqlerrm not like '%overlapping_leave%' then raise; end if;
  end;
  -- More than 7 days back is refused.
  begin
    perform request_leave(current_date - 10, current_date - 10, 'full', 'Late request');
    raise exception 'backdated should fail';
  exception when others then
    if sqlerrm not like '%too_far_back%' then raise; end if;
  end;
  -- A half day spanning two dates breaks the table check.
  begin
    perform request_leave(current_date + 9, current_date + 10, 'second_half', 'Half day over two dates');
    raise exception 'multi-day half should fail';
  exception when check_violation then null;
  end;
  -- Members cannot write directly or approve their own leave.
  begin
    insert into leave_requests (user_id, start_date, end_date, reason, status)
    values ('00000000-0000-0000-0000-00000000000b', current_date + 20, current_date + 20, 'Sneaky approve', 'approved');
    raise exception 'direct insert should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    perform decide_leave((select id from leave_requests where reason = 'Semester exam'), true, null);
    raise exception 'member decide should fail';
  exception when others then
    if sqlerrm not like '%not_allowed%' then raise; end if;
  end;
  if (select count(*) from leave_requests) <> 2 then raise exception 'alice should see her 2 requests'; end if;
end $$;

-- Alice cancels the half day.
select cancel_leave((select id from leave_requests where reason = 'Doctor visit'));

-- Bob, a teammate, cannot see Alice's leave or cancel it.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if (select count(*) from leave_requests) <> 0 then raise exception 'bob should not see alice leave'; end if;
end $$;

-- Admin sees everything and approves.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
do $$
declare r leave_requests;
begin
  if (select count(*) from leave_requests) <> 2 then raise exception 'admin should see 2 requests'; end if;
  select * into r from decide_leave((select id from leave_requests where reason = 'Semester exam'), true, 'All the best');
  if r.status <> 'approved' or r.decided_by is null or r.decision_note <> 'All the best' then raise exception 'approval not recorded'; end if;
  -- Deciding twice is refused.
  begin
    perform decide_leave(r.id, false, null);
    raise exception 'second decision should fail';
  exception when others then
    if sqlerrm not like '%not_pending%' then raise; end if;
  end;
end $$;

-- Alice can no longer cancel an approved request.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin
    perform cancel_leave((select id from leave_requests where reason = 'Semester exam'));
    raise exception 'cancel approved should fail';
  exception when others then
    if sqlerrm not like '%not_cancellable%' then raise; end if;
  end;
end $$;

reset role;
\echo 'leave tests passed'
