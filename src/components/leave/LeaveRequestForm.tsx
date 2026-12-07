'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { requestLeave } from '@/app/actions/leave';
import { initialActionState } from '@/lib/action-state';
import { LEAVE_DAY_PARTS, LEAVE_DAY_PART_LABELS, type LeaveDayPart } from '@/lib/types';
import { Field } from '@/components/ui';
import { FormStatus } from '@/components/forms/FormStatus';
import { SubmitButton } from '@/components/forms/SubmitButton';

export function LeaveRequestForm({ today }: { today: string }) {
  const [state, action] = useActionState(requestLeave, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  const [dayPart, setDayPart] = useState<LeaveDayPart>('full');
  const [start, setStart] = useState(today);
  const e = state.fieldErrors ?? {};
  const halfDay = dayPart !== 'full';

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setDayPart('full');
      setStart(today);
    }
  }, [state, today]);

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <FormStatus state={state} />
      <Field label="Type" htmlFor="day_part" error={e.day_part}>
        <select id="day_part" name="day_part" value={dayPart} onChange={(ev) => setDayPart(ev.target.value as LeaveDayPart)} className="field-input">
          {LEAVE_DAY_PARTS.map((p) => (
            <option key={p} value={p}>
              {LEAVE_DAY_PART_LABELS[p]}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={halfDay ? 'Date' : 'From'} htmlFor="start_date" error={e.start_date}>
          <input id="start_date" name="start_date" type="date" required value={start} onChange={(ev) => setStart(ev.target.value)} className="field-input" />
        </Field>
        {halfDay ? (
          <input type="hidden" name="end_date" value={start} />
        ) : (
          <Field label="To" htmlFor="end_date" hint="Same as From for a single day." error={e.end_date}>
            <input id="end_date" name="end_date" type="date" min={start} defaultValue={start} key={start} className="field-input" />
          </Field>
        )}
      </div>
      <Field label="Reason" htmlFor="reason" hint="A short reason, for example exams or a family function." error={e.reason}>
        <textarea id="reason" name="reason" rows={3} maxLength={1000} required className="field-input" />
      </Field>
      <div className="flex justify-end">
        <SubmitButton pendingLabel="Sending...">Request leave</SubmitButton>
      </div>
    </form>
  );
}
