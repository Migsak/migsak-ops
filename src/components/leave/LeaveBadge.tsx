import { Badge } from '@/components/ui';
import { LEAVE_STATUS_LABELS, type LeaveStatus } from '@/lib/types';

const TONES: Record<LeaveStatus, 'neutral' | 'blue' | 'amber' | 'green' | 'red'> = {
  pending: 'amber',
  approved: 'green',
  declined: 'red',
  cancelled: 'neutral'
};

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  return <Badge tone={TONES[status]}>{LEAVE_STATUS_LABELS[status]}</Badge>;
}
