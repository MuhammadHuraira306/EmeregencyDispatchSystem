import type { IncidentPriority, IncidentStatus, UnitStatus } from '../types';

export function PriorityBadge({ priority }: { priority: IncidentPriority }) {
  const styles: Record<IncidentPriority, { box: string; dot: string }> = {
    Critical: {
      box: 'bg-[#D65353]/15 text-[#F5B8B8] border-[#D65353]/50',
      dot: 'bg-[#D65353]',
    },
    High: {
      box: 'bg-[#D97745]/15 text-[#F2BA9C] border-[#D97745]/50',
      dot: 'bg-[#D97745]',
    },
    Medium: {
      box: 'bg-[#D6A448]/15 text-[#EED091] border-[#D6A448]/45',
      dot: 'bg-[#D6A448]',
    },
    Low: {
      box: 'bg-[#26374D] text-[#A7B4C5] border-[#334155]',
      dot: 'bg-[#A7B4C5]',
    },
  };
  const s = styles[priority];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-medium tracking-wide uppercase border whitespace-nowrap ${s.box}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
      <span>{priority}</span>
    </span>
  );
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  const styles: Record<IncidentStatus, { box: string; dot: string }> = {
    Reported: {
      box: 'bg-[#D65353]/15 text-[#F5B8B8] border-[#D65353]/45',
      dot: 'bg-[#D65353]',
    },
    Verified: {
      box: 'bg-[#D6A448]/15 text-[#EED091] border-[#D6A448]/45',
      dot: 'bg-[#D6A448]',
    },
    Dispatched: {
      box: 'bg-[#D97745]/15 text-[#F2BA9C] border-[#D97745]/50',
      dot: 'bg-[#D97745]',
    },
    Responding: {
      box: 'bg-[#299D78]/15 text-[#7CE0BF] border-[#299D78]/45',
      dot: 'bg-[#299D78]',
    },
    Resolved: {
      box: 'bg-[#299D78]/20 text-[#8AE6C7] border-[#299D78]/55',
      dot: 'bg-[#299D78]',
    },
    Cancelled: {
      box: 'bg-[#26374D] text-[#A7B4C5] border-[#334155]',
      dot: 'bg-[#A7B4C5]',
    },
  };
  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-medium tracking-wide uppercase border whitespace-nowrap ${s.box}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
      <span>{status}</span>
    </span>
  );
}

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  const styles: Record<UnitStatus, { box: string; dot: string }> = {
    Available: {
      box: 'bg-[#299D78]/15 text-[#7CE0BF] border-[#299D78]/45',
      dot: 'bg-[#299D78]',
    },
    Dispatched: {
      box: 'bg-[#D97745]/15 text-[#F2BA9C] border-[#D97745]/50',
      dot: 'bg-[#D97745]',
    },
    Responding: {
      box: 'bg-[#D6A448]/15 text-[#EED091] border-[#D6A448]/45',
      dot: 'bg-[#D6A448]',
    },
    Unavailable: {
      box: 'bg-[#D65353]/15 text-[#F5B8B8] border-[#D65353]/45',
      dot: 'bg-[#D65353]',
    },
  };
  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-medium tracking-wide uppercase border whitespace-nowrap ${s.box}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
      <span>{status}</span>
    </span>
  );
}
