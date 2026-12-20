import {
  CheckCircle2,
  CircleSlash,
  Loader2,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import type { BuildState } from '../types/github';

const META: Record<
  BuildState,
  {
    label: string;
    shortLabel: string;
    className: string;
  }
> = {
  passing: {
    label: 'Passing',
    shortLabel: 'Built',
    className: 'text-[#15803D]',
  },
  building: {
    label: 'Building',
    shortLabel: 'Building',
    className: 'text-[#B45309]',
  },
  failed: {
    label: 'Failed',
    shortLabel: 'Failed',
    className: 'text-[#BE123C]',
  },
  cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    className: 'text-[#525252]',
  },
  none: {
    label: 'No CI',
    shortLabel: 'No CI',
    className: 'text-[#525252]',
  },
};

export function BuildStatusIndicator({
  state,
  compact = false,
  useShortLabel = false,
}: {
  state: BuildState;
  compact?: boolean;
  useShortLabel?: boolean;
}) {
  const info = META[state] || META.none;
  const Icon =
    state === 'passing'
      ? CheckCircle2
      : state === 'building'
        ? Loader2
        : state === 'failed'
          ? XCircle
          : state === 'cancelled'
            ? CircleSlash
            : MinusCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${info.className}`}
      title={`Build status: ${info.label}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 stroke-[2.5] ${state === 'building' ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      {!compact && <span>{useShortLabel ? info.shortLabel : info.label}</span>}
    </span>
  );
}
