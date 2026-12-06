import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import clsx from 'clsx';
import { appTimezone } from '@/lib/env';
import { isOverdue } from '@/lib/metrics';
import { listCommentHeads, listProfiles, listTasks } from '@/lib/queries';
import { byDueThenPriority, groupForAdmin, latestCommentByTask } from '@/lib/task-groups';
import { formatDateTime, todayKey } from '@/lib/time';
import { TASK_STATUSES, type Task } from '@/lib/types';
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui';
import { AdminTaskTable } from '@/components/work/AdminTaskTable';
import { LiveRefresh } from '@/components/live/LiveRefresh';

export const metadata: Metadata = { title: 'All tasks' };

const VIEWS = [
  { key: 'focus', label: 'Needs attention' },
  { key: 'open', label: 'Open' },
  { key: 'review', label: 'In review' },
  { key: 'done', label: 'Done' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'all', label: 'All' }
] as const;

type ViewKey = (typeof VIEWS)[number]['key'] | 'todo' | 'in_progress';

function parseView(value: string | undefined): ViewKey {
  if (value && (VIEWS.some((v) => v.key === value) || (TASK_STATUSES as readonly string[]).includes(value))) return value as ViewKey;
  return 'focus';
}

export default async function AdminTasksPage({ searchParams }: { searchParams: Promise<{ status?: string; person?: string }> }) {
  const { status, person } = await searchParams;
  const view = parseView(status);
  const tz = appTimezone();
  const today = todayKey(tz);
  const [allTasks, people] = await Promise.all([listTasks(), listProfiles()]);
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const tasks = person ? allTasks.filter((t) => t.assignee_id === person) : allTasks;

  const href = (v: string) => `/admin/tasks?status=${v}${person ? `&person=${person}` : ''}`;
  const personHref = (id: string) => `/admin/tasks?status=${view}&person=${id}`;

  const header = (
    <>
      <PageHeader
        title="All tasks"
        description="Assign, track and review work across the team."
        actions={
          <>
            <LiveRefresh tables={['tasks', 'task_comments']} />
            <ButtonLink href="/admin/tasks/new">
              <Plus size={15} aria-hidden="true" />
              New task
            </ButtonLink>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={href(v.key)}
            aria-current={view === v.key ? 'page' : undefined}
            className={clsx(
              'rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset',
              view === v.key ? 'bg-brand-50 text-brand-700 ring-brand-100' : 'bg-white text-ink-muted ring-line hover:text-ink'
            )}
          >
            {v.label}
          </Link>
        ))}
        {person ? (
          <Link href={`/admin/tasks?status=${view}`} className="text-xs text-brand-600 hover:underline">
            Clear person filter ({peopleMap.get(person)?.full_name})
          </Link>
        ) : null}
      </div>
    </>
  );

  if (view === 'focus') {
    const heads = await listCommentHeads(tasks.map((t) => t.id));
    const latest = latestCommentByTask(heads);
    const adminIds = new Set(people.filter((p) => p.app_role === 'admin').map((p) => p.id));
    const g = groupForAdmin(tasks, latest, adminIds, today);

    const sections: { title: string; description: string; tasks: Task[]; meta?: (t: Task) => string }[] = [
      {
        title: 'Questions to answer',
        description: 'The latest comment is from the assignee and has no reply yet.',
        tasks: g.reply,
        meta: (t) => {
          const c = latest.get(t.id);
          return c ? `New comment from ${peopleMap.get(c.author_id ?? '')?.full_name ?? 'someone'} · ${formatDateTime(c.created_at, tz)}` : '';
        }
      },
      {
        title: 'Waiting for your review',
        description: 'Submitted work to approve or send back. Oldest first.',
        tasks: g.review,
        meta: (t) => (t.submitted_at ? `Submitted ${formatDateTime(t.submitted_at, tz)}` : '')
      },
      { title: 'Overdue', description: 'Past their due date and not finished.', tasks: g.overdue },
      { title: 'Due today', description: 'Should be finished by the end of today.', tasks: g.today },
      { title: 'Coming up', description: 'Due later, or with no due date.', tasks: g.upcoming }
    ];
    const visible = sections.filter((s) => s.tasks.length > 0);

    return (
      <>
        {header}
        {visible.length === 0 ? (
          <Card>
            <EmptyState
              title="You're all caught up"
              description="Nothing to review, answer or chase right now."
              action={<ButtonLink href="/admin/tasks/new">New task</ButtonLink>}
            />
          </Card>
        ) : (
          <div className="space-y-6">
            {visible.map((s) => (
              <Card key={s.title}>
                <CardHeader title={`${s.title} (${s.tasks.length})`} description={s.description} />
                <AdminTaskTable tasks={s.tasks} people={peopleMap} today={today} personHref={personHref} meta={s.meta} />
              </Card>
            ))}
          </div>
        )}
      </>
    );
  }

  let filtered: Task[];
  if (view === 'open') filtered = tasks.filter((t) => t.status !== 'done').sort(byDueThenPriority);
  else if (view === 'overdue') filtered = tasks.filter((t) => isOverdue(t, today)).sort(byDueThenPriority);
  else if (view === 'done')
    filtered = tasks
      .filter((t) => t.status === 'done')
      .sort((a, b) => (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at));
  else if (view === 'all') filtered = tasks;
  else filtered = tasks.filter((t) => t.status === view).sort(byDueThenPriority);

  return (
    <>
      {header}
      <Card>
        {filtered.length === 0 ? (
          <EmptyState title="No tasks match" action={<ButtonLink href="/admin/tasks/new">New task</ButtonLink>} />
        ) : (
          <AdminTaskTable
            tasks={filtered}
            people={peopleMap}
            today={today}
            personHref={personHref}
            meta={view === 'done' ? (t) => (t.completed_at ? `Completed ${formatDateTime(t.completed_at, tz)}` : '') : undefined}
          />
        )}
      </Card>
    </>
  );
}
