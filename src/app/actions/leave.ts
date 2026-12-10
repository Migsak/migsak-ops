'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, requireViewer } from '@/lib/auth';
import { createLogger } from '@/lib/logger';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { fieldErrors, leaveCancelSchema, leaveDecisionSchema, leaveRequestSchema } from '@/lib/validation';
import { describeDbError, failure, success, type ActionState } from '@/lib/action-state';

/**
 * Leave requests: members request leave and cancel their own (pending, or approved up to its first day);
 * admins approve, decline, or cancel any pending or approved leave with a note.
 */

const log = createLogger('leave-actions');

export async function requestLeave(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireViewer();
  const parsed = leaveRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure('Check the highlighted fields.', fieldErrors(parsed.error));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('request_leave', {
    p_start: parsed.data.start_date,
    p_end: parsed.data.end_date,
    p_day_part: parsed.data.day_part,
    p_reason: parsed.data.reason
  });
  if (error) {
    log.warn('leave request failed', () => ({ err: error.message }));
    return failure(describeDbError(error));
  }
  revalidatePath('/', 'layout');
  return success('Leave requested. Your manager will approve or decline it.');
}

export async function cancelLeave(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireViewer();
  const parsed = leaveCancelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure('Check the highlighted fields.', fieldErrors(parsed.error));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('cancel_leave', { p_id: parsed.data.id, p_note: parsed.data.note });
  if (error) {
    log.warn('leave cancel failed', () => ({ err: error.message }));
    return failure(describeDbError(error));
  }
  revalidatePath('/', 'layout');
  return success('Leave cancelled.');
}

export async function decideLeave(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = leaveDecisionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure('Check the highlighted fields.', fieldErrors(parsed.error));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('decide_leave', {
    p_id: parsed.data.id,
    p_approve: parsed.data.decision === 'approve',
    p_note: parsed.data.note
  });
  if (error) {
    log.warn('leave decision failed', () => ({ err: error.message }));
    return failure(describeDbError(error));
  }
  revalidatePath('/', 'layout');
  return success(parsed.data.decision === 'approve' ? 'Leave approved.' : 'Leave declined.');
}
