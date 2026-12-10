'use client';

import { useActionState } from 'react';
import { cancelLeave } from '@/app/actions/leave';
import { initialActionState } from '@/lib/action-state';
import { SubmitButton } from '@/components/forms/SubmitButton';

/** Lets a member cancel their own pending request, or approved leave that has not started. */
export function CancelLeaveButton({ id, label = 'Cancel request' }: { id: string; label?: string }) {
  const [state, action] = useActionState(cancelLeave, initialActionState);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="secondary" pendingLabel="Cancelling...">
        {label}
      </SubmitButton>
      {state.error ? <span className="text-xs text-red-600">{state.error}</span> : null}
    </form>
  );
}
