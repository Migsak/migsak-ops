import type { Task, TaskComment, TaskPriority } from '@/lib/types';

/**
 * Groups tasks by what needs action now, so the task pages lead with today's work
 * instead of listing everything. Pure functions, unit tested in tests/task-groups.test.ts.
 */

export type LatestComment = Pick<TaskComment, 'task_id' | 'author_id' | 'created_at'>;

/** How long an unanswered comment keeps a task in a "reply" section. */
export const ADMIN_REPLY_WINDOW_DAYS = 7;
export const MEMBER_REPLY_WINDOW_DAYS = 3;

const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** Newest comment per task. Accepts comments in any order. */
export function latestCommentByTask(comments: readonly LatestComment[]): Map<string, LatestComment> {
  const latest = new Map<string, LatestComment>();
  for (const c of comments) {
    const current = latest.get(c.task_id);
    if (!current || c.created_at > current.created_at) latest.set(c.task_id, c);
  }
  return latest;
}

function withinDays(instant: string, days: number, now: Date): boolean {
  return now.getTime() - new Date(instant).getTime() <= days * 86_400_000;
}

/** Earliest due date first (no date last), then the more urgent task first. */
export function byDueThenPriority(a: Task, b: Task): number {
  if (a.due_date !== b.due_date) {
    if (a.due_date === null) return 1;
    if (b.due_date === null) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  }
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
}

const isOpen = (t: Task) => t.status === 'todo' || t.status === 'in_progress';

interface OpenGroups {
  overdue: Task[];
  today: Task[];
  upcoming: Task[];
}

function splitOpen(tasks: readonly Task[], today: string): OpenGroups {
  const groups: OpenGroups = { overdue: [], today: [], upcoming: [] };
  for (const t of tasks) {
    if (!isOpen(t)) continue;
    if (t.due_date !== null && t.due_date < today) groups.overdue.push(t);
    else if (t.due_date === today) groups.today.push(t);
    else groups.upcoming.push(t);
  }
  groups.overdue.sort(byDueThenPriority);
  groups.today.sort(byDueThenPriority);
  groups.upcoming.sort(byDueThenPriority);
  return groups;
}

export interface AdminGroups extends OpenGroups {
  /** The latest comment is from a member and nobody on the admin side has answered it. */
  reply: Task[];
  /** Submitted and waiting for approval, oldest submission first. */
  review: Task[];
}

export function groupForAdmin(
  tasks: readonly Task[],
  latest: ReadonlyMap<string, LatestComment>,
  adminIds: ReadonlySet<string>,
  today: string,
  now: Date = new Date()
): AdminGroups {
  const reply = tasks.filter((t) => {
    const c = latest.get(t.id);
    return Boolean(c?.author_id && !adminIds.has(c.author_id) && withinDays(c.created_at, ADMIN_REPLY_WINDOW_DAYS, now));
  });
  const replyIds = new Set(reply.map((t) => t.id));
  reply.sort((a, b) => (latest.get(a.id)!.created_at < latest.get(b.id)!.created_at ? -1 : 1));

  const rest = tasks.filter((t) => !replyIds.has(t.id));
  const review = rest
    .filter((t) => t.status === 'review')
    .sort((a, b) => (a.submitted_at ?? a.updated_at).localeCompare(b.submitted_at ?? b.updated_at));

  return { reply, review, ...splitOpen(rest, today) };
}

export interface MemberGroups extends OpenGroups {
  /** Someone else commented last, recently: usually the manager's reply or feedback. */
  replies: Task[];
  /** Submitted by the member, waiting for the manager. */
  waiting: Task[];
  /** Recently completed, newest first. */
  done: Task[];
}

export function groupForMember(
  tasks: readonly Task[],
  latest: ReadonlyMap<string, LatestComment>,
  viewerId: string,
  today: string,
  now: Date = new Date(),
  doneLimit = 10
): MemberGroups {
  const replies = tasks.filter((t) => {
    const c = latest.get(t.id);
    return Boolean(c?.author_id && c.author_id !== viewerId && withinDays(c.created_at, MEMBER_REPLY_WINDOW_DAYS, now));
  });
  replies.sort((a, b) => (latest.get(a.id)!.created_at > latest.get(b.id)!.created_at ? -1 : 1));
  const replyIds = new Set(replies.map((t) => t.id));

  const rest = tasks.filter((t) => !replyIds.has(t.id));
  const waiting = rest
    .filter((t) => t.status === 'review')
    .sort((a, b) => (a.submitted_at ?? a.updated_at).localeCompare(b.submitted_at ?? b.updated_at));
  const done = rest
    .filter((t) => t.status === 'done')
    .sort((a, b) => (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at))
    .slice(0, doneLimit);

  return { replies, waiting, done, ...splitOpen(rest, today) };
}
