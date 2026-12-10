import type { Metadata } from 'next';
import Link from 'next/link';
import { appTimezone } from '@/lib/env';
import { describeLeaveDates, formatLeaveDays, leaveDayCount } from '@/lib/leave';
import { listLeave, listProfiles } from '@/lib/queries';
import { formatDateKey, formatDateTime, todayKey } from '@/lib/time';
import { Avatar, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from '@/components/ui';
import { AdminCancelLeaveForm } from '@/components/leave/AdminCancelLeaveForm';
import { LeaveDecisionForm } from '@/components/leave/LeaveDecisionForm';
import { LeaveStatusBadge } from '@/components/leave/LeaveBadge';
import { LiveRefresh } from '@/components/live/LiveRefresh';

export const metadata: Metadata = { title: 'Leave' };

const longDate = (key: string) => formatDateKey(key, { day: 'numeric', month: 'short', year: 'numeric' });

export default async function AdminLeavePage() {
  const tz = appTimezone();
  const today = todayKey(tz);
  const [requests, people] = await Promise.all([listLeave(), listProfiles()]);
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const name = (id: string) => peopleMap.get(id)?.full_name ?? 'Unknown';

  const pending = requests.filter((r) => r.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at));
  const current = requests
    .filter((r) => r.status === 'approved' && r.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const history = requests.filter((r) => r.status !== 'pending' && !(r.status === 'approved' && r.end_date >= today));

  const takenByPerson = new Map<string, number>();
  for (const r of requests) {
    if (r.status === 'approved' && r.start_date <= today) takenByPerson.set(r.user_id, (takenByPerson.get(r.user_id) ?? 0) + leaveDayCount(r));
  }

  return (
    <>
      <PageHeader title="Leave" description="Approve or decline leave requests. Approved leave is taken out of hours targets and update reminders. If someone worked on an approved day, mark that leave cancelled." actions={<LiveRefresh tables={['leave_requests']} />} />

      <Card className="mb-6">
        <CardHeader title={`Waiting for your decision (${pending.length})`} description="Oldest request first." />
        {pending.length === 0 ? (
          <EmptyState title="No requests waiting" />
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((r) => (
              <li key={r.id} className="grid grid-cols-1 gap-4 px-5 py-4 lg:grid-cols-[1fr_320px]">
                <div className="flex min-w-0 gap-3">
                  <Avatar name={name(r.user_id)} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      <Link href={`/admin/people/${r.user_id}`} className="hover:underline">
                        {name(r.user_id)}
                      </Link>
                      <span className="font-normal text-ink-muted"> · {describeLeaveDates(r, longDate)} · {formatLeaveDays(leaveDayCount(r))}</span>
                    </p>
                    <p className="mt-1 text-sm text-ink">{r.reason}</p>
                    <p className="mt-1 text-xs text-ink-subtle">
                      Requested {formatDateTime(r.created_at, tz)} · {formatLeaveDays(takenByPerson.get(r.user_id) ?? 0)} taken so far
                    </p>
                  </div>
                </div>
                <LeaveDecisionForm id={r.id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mb-6">
        <CardHeader title={`On leave now or coming up (${current.length})`} />
        {current.length === 0 ? (
          <EmptyState title="Nobody is on leave" />
        ) : (
          <LeaveTable rows={current} name={name} tz={tz} />
        )}
      </Card>

      <Card>
        <CardHeader title="History" description="Past, declined and cancelled requests." />
        {history.length === 0 ? <EmptyState title="Nothing yet" /> : <LeaveTable rows={history} name={name} tz={tz} />}
      </Card>
    </>
  );
}

function LeaveTable({ rows, name, tz }: { rows: Awaited<ReturnType<typeof listLeave>>; name: (id: string) => string; tz: string }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Person</Th>
          <Th>Dates</Th>
          <Th>Days</Th>
          <Th>Status</Th>
          <Th>Reason and note</Th>
          <Th className="text-right">Action</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((r) => (
          <tr key={r.id}>
            <Td className="align-top text-xs">{name(r.user_id)}</Td>
            <Td className="align-top text-xs">{describeLeaveDates(r, longDate)}</Td>
            <Td className="align-top text-xs">{formatLeaveDays(leaveDayCount(r))}</Td>
            <Td className="align-top">
              <LeaveStatusBadge status={r.status} />
            </Td>
            <Td className="w-full align-top">
              {/* Td never wraps; this block does, so long reasons stay inside their column. */}
              <div className="min-w-48 max-w-xl whitespace-normal break-words text-xs text-ink-muted">
                <p>{r.reason}</p>
                {r.decision_note ? <p className="mt-1 text-ink">Note: {r.decision_note}</p> : null}
                {r.decided_at ? <p className="mt-1 text-ink-subtle">Decided {formatDateTime(r.decided_at, tz)}</p> : null}
                {r.cancel_note ? <p className="mt-1 text-ink">Cancelled: {r.cancel_note}</p> : null}
                {r.cancelled_at ? (
                  <p className="mt-1 text-ink-subtle">
                    Cancelled {formatDateTime(r.cancelled_at, tz)}
                    {r.cancelled_by === r.user_id ? ' by the person' : r.cancelled_by ? ` by ${name(r.cancelled_by)}` : ''}
                  </p>
                ) : null}
              </div>
            </Td>
            <Td className="align-top">
              <div className="flex justify-end">{r.status === 'approved' ? <AdminCancelLeaveForm id={r.id} /> : null}</div>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
