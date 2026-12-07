import 'server-only';
import { approvedLeaveByUser, withLeave } from './leave';
import { listLeave } from './queries';
import type { LeaveCoverage, TargetProfile } from './types';

type WithLeave<T> = T & { leave?: ReadonlyMap<string, LeaveCoverage> };

/**
 * Returns the profiles with their approved leave attached, so every target,
 * series and "missing update" check counts leave days correctly. Members only
 * receive their own leave (row level security); teammates' leave is not shown.
 */
export async function attachApprovedLeave<T extends TargetProfile & { id: string }>(profiles: readonly T[]): Promise<WithLeave<T>[]> {
  if (profiles.length === 0) return [];
  const leave = approvedLeaveByUser(await listLeave({ userIds: profiles.map((p) => p.id), statuses: ['approved'] }));
  return profiles.map((p) => withLeave(p, leave));
}

export async function withApprovedLeave<T extends TargetProfile & { id: string }>(profile: T): Promise<WithLeave<T>> {
  const [result] = await attachApprovedLeave([profile]);
  return result ?? profile;
}
