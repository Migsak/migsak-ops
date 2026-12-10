import type { Metadata } from 'next';
import { requireViewer } from '@/lib/auth';
import { appTimezone } from '@/lib/env';
import { describeLeaveDates, formatLeaveDays, leaveDayCount } from '@/lib/leave';
import { listLeave } from '@/lib/queries';
import { formatDateKey, formatDateTime, todayKey } from '@/lib/time';
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Stat } from '@/components/ui';
import { LeaveRequestForm } from '@/components/leave/LeaveRequestForm';
import { LeaveStatusBadge } from '@/components/leave/LeaveBadge';
import { CancelLeaveButton } from '@/components/leave/CancelLeaveButton';
import { LiveRefresh } from '@/components/live/LiveRefresh';

export const metadata: Metadata = { title: 'Leave' };

const longDate = (key: string) => formatDateKey(key, { day: 'numeric', month: 'short', year: 'numeric' });

export default async function LeavePage() {
  const viewer = await requireViewer();
  const tz = appTimezone();
  const today = todayKey(tz);
  const requests = await listLeave({ userIds: [viewer.userId] });

  const approved = requests.filter((r) => r.status === 'approved');
  const taken = approved.filter((r) => r.start_date <= today).reduce((n, r) => n + leaveDayCount(r), 0);
  const upcoming = approved.filter((r) => r.end_date >= today);
  const pending = requests.filter((r) => r.status === 'pending');

  return (
    <>
      <PageHeader
        title="Leave"
        description="Request time off. Approved leave is taken out of your hours target and daily update for those days."
        actions={<LiveRefresh tables={['leave_requests']} />}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Waiting for approval" value={pending.length} />
        <Stat label="Upcoming approved" value={upcoming.length} tone="good" />
        <Stat label="Leave taken" value={formatLeaveDays(taken)} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Request leave" description="Ask at least a day ahead when you can." />
          <CardBody>
            <LeaveRequestForm today={today} />
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Your requests" />
          {requests.length === 0 ? (
            <EmptyState title="No leave requested yet" />
          ) : (
            <ul className="divide-y divide-line">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{describeLeaveDates(r, longDate)}</p>
                      <LeaveStatusBadge status={r.status} />
                      <span className="text-xs text-ink-muted">{formatLeaveDays(leaveDayCount(r))}</span>
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">{r.reason}</p>
                    {r.decision_note ? <p className="mt-1 text-xs text-ink">Manager&apos;s note: {r.decision_note}</p> : null}
                    {r.cancel_note ? <p className="mt-1 text-xs text-ink">Cancelled: {r.cancel_note}</p> : null}
                    <p className="mt-1 text-xs text-ink-subtle">
                      Requested {formatDateTime(r.created_at, tz)}
                      {r.decided_at ? ` · decided ${formatDateTime(r.decided_at, tz)}` : ''}
                      {r.cancelled_at ? ` · cancelled ${formatDateTime(r.cancelled_at, tz)}` : ''}
                    </p>
                  </div>
                  {r.status === 'pending' ? <CancelLeaveButton id={r.id} /> : null}
                  {r.status === 'approved' && r.start_date >= today ? <CancelLeaveButton id={r.id} label="Cancel leave" /> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
