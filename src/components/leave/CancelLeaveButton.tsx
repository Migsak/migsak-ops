'use client';

import { useActionState } from 'react';
import { cancelLeave } from '@/app/actions/leave';
import { initialActionState } from '@/lib/action-state';
import { SubmitButton } from '@/components/forms/SubmitButton';

export function CancelLeaveButton({ id }: { id: string }) {
  const [state, action] = useActionState(cancelLeave, initialActionState);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="secondary" pendingLabel="Cancelling...">
        Cancel request
      </SubmitButton>
      {state.error ? <span className="text-xs text-red-600">{state.error}</span> : null}
    </form>
  );
}
