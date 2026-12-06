import type { Metadata } from 'next';
import { requireViewer } from '@/lib/auth';
import { appTimezone } from '@/lib/env';
import { taskStats } from '@/lib/metrics';
import { listCommentHeads, listTasks } from '@/lib/queries';
import { groupForMember, latestCommentByTask } from '@/lib/task-groups';
import { todayKey } from '@/lib/time';
import type { Task } from '@/lib/types';
import { Card, CardHeader, EmptyState, PageHeader, Stat } from '@/components/ui';
import { TaskList } from '@/components/work/TaskList';
import { LiveRefresh } from '@/components/live/LiveRefresh';

export const metadata: Metadata = { title: 'My tasks' };

export default async function MyTasksPage() {
  const viewer = await requireViewer();
  const today = todayKey(appTimezone());
  const mine = await listTasks({ assigneeId: viewer.userId });
  const heads = await listCommentHeads(mine.map((t) => t.id));
  const g = groupForMember(mine, latestCommentByTask(heads), viewer.userId, today);
  const stats = taskStats(mine, today);

  const actionSections: { title: string; description: string; tasks: Task[] }[] = [
    { title: 'New replies', description: 'Your manager commented. Open the task to read it.', tasks: g.replies },
    { title: 'Overdue', description: 'Past the due date. Finish these first, or ask for help.', tasks: g.overdue },
    { title: 'Due today', description: 'Finish these before you check out.', tasks: g.today },
    { title: 'Coming up', description: 'Due later, or with no due date.', tasks: g.upcoming }
  ].filter((s) => s.tasks.length > 0);

  return (
    <>
      <PageHeader
        title="My tasks"
        description="What to work on now. Open a task to update it or attach your work."
        actions={<LiveRefresh tables={['tasks', 'task_comments']} />}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="To do now" value={stats.todo + stats.in_progress} />
        <Stat label="Waiting for review" value={stats.review} />
        <Stat label="Completed" value={stats.done} tone="good" />
        <Stat label="Overdue" value={stats.overdue} tone={stats.overdue > 0 ? 'warn' : 'default'} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {actionSections.length === 0 ? (
            <Card>
              <EmptyState title="Nothing to do right now" description="New tasks from your manager will appear here." />
            </Card>
          ) : (
            actionSections.map((s) => (
              <Card key={s.title}>
                <CardHeader title={`${s.title} (${s.tasks.length})`} description={s.description} />
                <TaskList tasks={s.tasks} today={today} />
              </Card>
            ))
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title={`Waiting for review (${g.waiting.length})`} description="Submitted. Your manager will approve or send back." />
            <TaskList tasks={g.waiting} today={today} emptyTitle="Nothing waiting" />
          </Card>
          <Card>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-ink">
                <span>Recently completed ({g.done.length})</span>
                <span className="text-xs font-normal text-ink-muted group-open:hidden">Show</span>
                <span className="hidden text-xs font-normal text-ink-muted group-open:inline">Hide</span>
              </summary>
              <div className="border-t border-line">
                <TaskList tasks={g.done} today={today} emptyTitle="Nothing completed yet" />
              </div>
            </details>
          </Card>
        </div>
      </div>
    </>
  );
}
