import { describe, expect, it } from 'vitest';
import { groupForAdmin, groupForMember, latestCommentByTask, type LatestComment } from '@/lib/task-groups';
import type { Task } from '@/lib/types';

const TODAY = '2026-12-07';
const NOW = new Date('2026-12-07T12:00:00Z');
const ADMIN = 'admin-1';
const MEMBER = 'member-1';

function task(id: string, extra: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    description: null,
    assignee_id: MEMBER,
    team_id: null,
    created_by: ADMIN,
    status: 'todo',
    priority: 'medium',
    due_date: null,
    submission_url: null,
    submission_note: null,
    submitted_at: null,
    completed_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...extra
  };
}

const comment = (task_id: string, author_id: string, created_at: string): LatestComment => ({ task_id, author_id, created_at });

describe('latestCommentByTask', () => {
  it('keeps the newest comment per task in any input order', () => {
    const latest = latestCommentByTask([
      comment('a', MEMBER, '2026-12-06T10:00:00Z'),
      comment('a', ADMIN, '2026-12-06T11:00:00Z'),
      comment('b', MEMBER, '2026-12-05T09:00:00Z')
    ]);
    expect(latest.get('a')?.author_id).toBe(ADMIN);
    expect(latest.get('b')?.author_id).toBe(MEMBER);
  });
});

describe('groupForAdmin', () => {
  const admins = new Set([ADMIN]);

  it('splits open work by due date and hides done tasks', () => {
    const g = groupForAdmin(
      [
        task('late', { due_date: '2026-12-05' }),
        task('now', { due_date: TODAY, status: 'in_progress' }),
        task('later', { due_date: '2026-12-09' }),
        task('undated'),
        task('finished', { status: 'done', due_date: '2026-12-05' })
      ],
      new Map(),
      admins,
      TODAY,
      NOW
    );
    expect(g.overdue.map((t) => t.id)).toEqual(['late']);
    expect(g.today.map((t) => t.id)).toEqual(['now']);
    expect(g.upcoming.map((t) => t.id)).toEqual(['later', 'undated']);
    expect([...g.reply, ...g.review, ...g.overdue, ...g.today, ...g.upcoming].some((t) => t.id === 'finished')).toBe(false);
  });

  it('lists submitted work oldest first', () => {
    const g = groupForAdmin(
      [task('second', { status: 'review', submitted_at: '2026-12-06T10:00:00Z' }), task('first', { status: 'review', submitted_at: '2026-12-05T10:00:00Z' })],
      new Map(),
      admins,
      TODAY,
      NOW
    );
    expect(g.review.map((t) => t.id)).toEqual(['first', 'second']);
  });

  it('flags a member question until an admin replies, even on a done task', () => {
    const tasks = [task('asked', { status: 'done' }), task('answered', { status: 'review' })];
    const latest = latestCommentByTask([
      comment('asked', MEMBER, '2026-12-06T07:20:00Z'),
      comment('answered', MEMBER, '2026-12-06T07:20:00Z'),
      comment('answered', ADMIN, '2026-12-06T08:00:00Z')
    ]);
    const g = groupForAdmin(tasks, latest, admins, TODAY, NOW);
    expect(g.reply.map((t) => t.id)).toEqual(['asked']);
    expect(g.review.map((t) => t.id)).toEqual(['answered']);
  });

  it('drops a question once it is older than the reply window', () => {
    const latest = latestCommentByTask([comment('old', MEMBER, '2026-11-20T00:00:00Z')]);
    const g = groupForAdmin([task('old', { status: 'done' })], latest, admins, TODAY, NOW);
    expect(g.reply).toHaveLength(0);
  });

  it('does not list a task in two sections', () => {
    const latest = latestCommentByTask([comment('both', MEMBER, '2026-12-07T09:00:00Z')]);
    const g = groupForAdmin([task('both', { status: 'review' })], latest, admins, TODAY, NOW);
    expect(g.reply.map((t) => t.id)).toEqual(['both']);
    expect(g.review).toHaveLength(0);
  });
});

describe('groupForMember', () => {
  it('shows recent replies from others, waiting work and recent completions', () => {
    const tasks = [
      task('replied', { status: 'in_progress' }),
      task('own', { status: 'todo', due_date: TODAY }),
      task('submitted', { status: 'review', submitted_at: '2026-12-06T10:00:00Z' }),
      task('old-done', { status: 'done', completed_at: '2026-12-01T00:00:00Z' }),
      task('new-done', { status: 'done', completed_at: '2026-12-06T00:00:00Z' })
    ];
    const latest = latestCommentByTask([
      comment('replied', ADMIN, '2026-12-07T06:00:00Z'),
      comment('own', MEMBER, '2026-12-07T06:00:00Z')
    ]);
    const g = groupForMember(tasks, latest, MEMBER, TODAY, NOW);
    expect(g.replies.map((t) => t.id)).toEqual(['replied']);
    expect(g.today.map((t) => t.id)).toEqual(['own']);
    expect(g.waiting.map((t) => t.id)).toEqual(['submitted']);
    expect(g.done.map((t) => t.id)).toEqual(['new-done', 'old-done']);
  });

  it('sorts by due date, then by priority', () => {
    const g = groupForMember(
      [task('low', { priority: 'low', due_date: '2026-12-09' }), task('urgent', { priority: 'urgent', due_date: '2026-12-09' }), task('soon', { due_date: '2026-12-08' })],
      new Map(),
      MEMBER,
      TODAY,
      NOW
    );
    expect(g.upcoming.map((t) => t.id)).toEqual(['soon', 'urgent', 'low']);
  });
});
