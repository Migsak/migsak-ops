'use client';

import { useActionState, useState } from 'react';
import { cancelLeave } from '@/app/actions/leave';
import { initialActionState } from '@/lib/action-state';
import { buttonClass } from '@/components/ui';
import { SubmitButton } from '@/components/forms/SubmitButton';

/**
 * Lets an admin mark approved leave as cancelled, for example when the person worked that day.
 * Collapsed to a single link until opened, so the table stays readable.
 */
export function AdminCancelLeaveForm({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(cancelLeave, initialActionState);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-brand-700 hover:underline">
        Mark cancelled
      </button>
    );
  }

  return (
    <form action={action} className="w-44 space-y-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`cancel-note-${id}`} className="sr-only">
        Reason for cancelling (optional)
      </label>
      <input id={`cancel-note-${id}`} name="note" maxLength={1000} placeholder="Reason (optional)" className="field-input" />
      <div className="flex gap-2">
        <SubmitButton size="sm" variant="secondary" pendingLabel="Cancelling...">
          Cancel leave
        </SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass('ghost', 'sm')}>
          Keep
        </button>
      </div>
      {state.error ? <p className="text-xs text-red-600">{state.error}</p> : null}
    </form>
  );
}
