import { rangeKeys } from './time';
import type { LeaveCoverage, LeaveRequest, TargetProfile } from './types';

/** Pure helpers for leave. Unit tested in tests/leave.test.ts. */

type LeaveDays = Pick<LeaveRequest, 'start_date' | 'end_date' | 'day_part'>;

/** Days a request covers: 0.5 for a half day, otherwise every calendar day in the range. */
export function leaveDayCount(request: LeaveDays): number {
  if (request.day_part !== 'full') return 0.5;
  return rangeKeys(request.start_date, request.end_date).length;
}

/** Approved leave per person, as date key to coverage. A full day wins over a half day. */
export function approvedLeaveByUser(
  requests: ReadonlyArray<Pick<LeaveRequest, 'user_id' | 'status' | 'start_date' | 'end_date' | 'day_part'>>
): Map<string, Map<string, LeaveCoverage>> {
  const byUser = new Map<string, Map<string, LeaveCoverage>>();
  for (const r of requests) {
    if (r.status !== 'approved') continue;
    const days = byUser.get(r.user_id) ?? new Map<string, LeaveCoverage>();
    const coverage: LeaveCoverage = r.day_part === 'full' ? 'full' : 'half';
    for (const key of rangeKeys(r.start_date, r.end_date)) {
      if (days.get(key) !== 'full') days.set(key, coverage);
    }
    byUser.set(r.user_id, days);
  }
  return byUser;
}

/** The person's profile with their approved leave attached, so targets account for it. */
export function withLeave<T extends TargetProfile & { id: string }>(profile: T, leave: ReadonlyMap<string, ReadonlyMap<string, LeaveCoverage>>): T {
  const days = leave.get(profile.id);
  return days && days.size > 0 ? { ...profile, leave: days } : profile;
}

/** Full days of leave, which neither count towards nor break an update streak. */
export function fullLeaveDays(days: ReadonlyMap<string, LeaveCoverage> | undefined): Set<string> {
  const out = new Set<string>();
  for (const [key, coverage] of days ?? []) if (coverage === 'full') out.add(key);
  return out;
}

/** True when the request is still pending or approved and covers the given day. */
export function coversDay(request: Pick<LeaveRequest, 'start_date' | 'end_date'>, key: string): boolean {
  return request.start_date <= key && key <= request.end_date;
}

/** "8 Dec", "8 Dec, first half" or "8 Dec to 10 Dec". */
export function describeLeaveDates(request: LeaveDays, format: (key: string) => string): string {
  if (request.day_part !== 'full') return `${format(request.start_date)}, ${request.day_part === 'first_half' ? 'first half' : 'second half'}`;
  if (request.start_date === request.end_date) return format(request.start_date);
  return `${format(request.start_date)} to ${format(request.end_date)}`;
}

/** "1 day", "0.5 day", "3 days". */
export function formatLeaveDays(days: number): string {
  return `${days} ${days === 1 || days === 0.5 ? 'day' : 'days'}`;
}
