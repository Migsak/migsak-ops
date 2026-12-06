import Link from 'next/link';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { isOverdue } from '@/lib/metrics';
import { formatDateKey } from '@/lib/time';
import type { Profile, Task } from '@/lib/types';
import { Table, Td, Th } from '@/components/ui';
import { PriorityBadge, StatusBadge } from './TaskBadges';

/** Admin task table. `meta` adds a short line under a title, such as when it was submitted. */
export function AdminTaskTable({
  tasks,
  people,
  today,
  personHref,
  meta
}: {
  tasks: Task[];
  people: Map<string, Profile>;
  today: string;
  personHref: (personId: string) => string;
  meta?: (task: Task) => ReactNode;
}) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Task</Th>
          <Th>Assignee</Th>
          <Th>Status</Th>
          <Th>Priority</Th>
          <Th>Due</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {tasks.map((t) => {
          const assignee = t.assignee_id ? people.get(t.assignee_id) : undefined;
          const overdue = isOverdue(t, today);
          const note = meta?.(t);
          return (
            <tr key={t.id} className="hover:bg-canvas/60">
              <Td className="max-w-md whitespace-normal">
                <Link href={`/tasks/${t.id}`} className="font-medium text-ink hover:text-brand-600 hover:underline">
                  {t.title}
                </Link>
                {note ? <p className="mt-0.5 text-xs text-ink-muted">{note}</p> : null}
              </Td>
              <Td className="text-xs">
                {assignee ? (
                  <Link href={personHref(assignee.id)} className="hover:underline">
                    {assignee.full_name}
                  </Link>
                ) : (
                  <span className="text-ink-subtle">Unassigned</span>
                )}
              </Td>
              <Td>
                <StatusBadge status={t.status} />
              </Td>
              <Td>
                <PriorityBadge priority={t.priority} />
              </Td>
              <Td className={clsx('text-xs', overdue ? 'font-medium text-red-600' : 'text-ink-muted')}>
                {t.due_date ? formatDateKey(t.due_date) : 'No date'}
                {overdue ? ' · overdue' : ''}
              </Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
