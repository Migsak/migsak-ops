import { describe, expect, it } from 'vitest';
import { approvedLeaveByUser, describeLeaveDates, formatLeaveDays, fullLeaveDays, leaveDayCount, withLeave } from '@/lib/leave';
import { targetMinutesFor, updateStreak } from '@/lib/metrics';
import { leaveRequestSchema } from '@/lib/validation';

const base = { id: 'u1', weekday_target_minutes: 240, weekend_target_minutes: 480, start_date: '2026-12-05', end_date: '2027-03-04' };
const req = (extra: Partial<Parameters<typeof approvedLeaveByUser>[0][number]> = {}) => ({
  user_id: 'u1',
  status: 'approved' as const,
  start_date: '2026-12-08',
  end_date: '2026-12-08',
  day_part: 'full' as const,
  ...extra
});

describe('leaveDayCount', () => {
  it('counts every calendar day for full days and half for a half day', () => {
    expect(leaveDayCount({ start_date: '2026-12-08', end_date: '2026-12-10', day_part: 'full' })).toBe(3);
    expect(leaveDayCount({ start_date: '2026-12-08', end_date: '2026-12-08', day_part: 'first_half' })).toBe(0.5);
  });
});

describe('approvedLeaveByUser and targets', () => {
  it('ignores requests that are not approved', () => {
    const leave = approvedLeaveByUser([req({ status: 'pending' }), req({ status: 'declined' })]);
    expect(leave.size).toBe(0);
  });

  it('removes the target on a full day and halves it on a half day', () => {
    const leave = approvedLeaveByUser([req(), req({ start_date: '2026-12-12', end_date: '2026-12-12', day_part: 'second_half' })]);
    const profile = withLeave(base, leave);
    expect(targetMinutesFor(profile, '2026-12-08')).toBe(0); // Tuesday, full leave
    expect(targetMinutesFor(profile, '2026-12-09')).toBe(240); // normal weekday
    expect(targetMinutesFor(profile, '2026-12-12')).toBe(240); // Saturday 480, half day
  });

  it('lets a full day win when a half day overlaps it', () => {
    const leave = approvedLeaveByUser([
      req({ day_part: 'first_half' }),
      req({ start_date: '2026-12-07', end_date: '2026-12-09' })
    ]);
    expect(leave.get('u1')?.get('2026-12-08')).toBe('full');
  });

  it('leaves profiles without leave untouched', () => {
    expect(withLeave(base, new Map())).toBe(base);
  });
});

describe('updateStreak with leave', () => {
  it('skips full leave days without breaking the streak', () => {
    const updates = ['2026-12-05', '2026-12-06', '2026-12-09'];
    expect(updateStreak(updates, '2026-12-09')).toBe(1);
    expect(updateStreak(updates, '2026-12-09', fullLeaveDays(new Map([['2026-12-07', 'full'], ['2026-12-08', 'full']])))).toBe(3);
  });

  it('does not let a half day excuse a missing update', () => {
    const excused = fullLeaveDays(new Map([['2026-12-08', 'half']]));
    expect(excused.size).toBe(0);
  });
});

describe('leaveRequestSchema', () => {
  const valid = { start_date: '2026-12-08', end_date: '2026-12-09', day_part: 'full', reason: 'Semester exam' };

  it('accepts a range and fills in a missing end date', () => {
    expect(leaveRequestSchema.safeParse(valid).success).toBe(true);
    const single = leaveRequestSchema.parse({ ...valid, end_date: '' });
    expect(single.end_date).toBe('2026-12-08');
  });

  it('rejects an end before the start, a multi-day half day and a short reason', () => {
    expect(leaveRequestSchema.safeParse({ ...valid, end_date: '2026-12-07' }).success).toBe(false);
    expect(leaveRequestSchema.safeParse({ ...valid, day_part: 'first_half' }).success).toBe(false);
    expect(leaveRequestSchema.safeParse({ ...valid, reason: 'exam' }).success).toBe(false);
  });

  it('rejects requests longer than 31 days', () => {
    expect(leaveRequestSchema.safeParse({ ...valid, end_date: '2027-01-20' }).success).toBe(false);
  });
});

describe('formatting', () => {
  const fmt = (k: string) => k.slice(5);
  it('describes dates and day counts', () => {
    expect(describeLeaveDates({ start_date: '2026-12-08', end_date: '2026-12-10', day_part: 'full' }, fmt)).toBe('12-08 to 12-10');
    expect(describeLeaveDates({ start_date: '2026-12-08', end_date: '2026-12-08', day_part: 'first_half' }, fmt)).toBe('12-08, first half');
    expect(formatLeaveDays(0.5)).toBe('0.5 day');
    expect(formatLeaveDays(3)).toBe('3 days');
  });
});
