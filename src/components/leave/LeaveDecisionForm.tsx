'use client';

import { useActionState, useRef } from 'react';
import { decideLeave } from '@/app/actions/leave';
import { initialActionState } from '@/lib/action-state';
import { buttonClass } from '@/components/ui';

export function LeaveDecisionForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideLeave, initialActionState);
  // The clicked button's value is not always part of the submitted form data,
  // so each button writes its decision into a hidden field before submitting.
  const decision = useRef<HTMLInputElement>(null);
  const choose = (value: 'approve' | 'decline') => () => {
    if (decision.current) decision.current.value = value;
  };

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input ref={decision} type="hidden" name="decision" defaultValue="approve" />
      <label htmlFor={`note-${id}`} className="sr-only">
        Note to the person (optional)
      </label>
      <input id={`note-${id}`} name="note" maxLength={1000} placeholder="Note (optional)" className="field-input" />
      <div className="flex gap-2">
        <button type="submit" onClick={choose('approve')} disabled={pending} className={buttonClass('primary', 'sm')}>
          Approve
        </button>
        <button type="submit" onClick={choose('decline')} disabled={pending} className={buttonClass('secondary', 'sm')}>
          Decline
        </button>
      </div>
      {state.error ? <p className="text-xs text-red-600">{state.error}</p> : null}
    </form>
  );
}
