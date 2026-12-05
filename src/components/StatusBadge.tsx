import type { IncidentPriority, IncidentStatus, UnitStatus } from '../types';

export function PriorityBadge({ priority }: { priority: IncidentPriority }) {
  const styles: Record<IncidentPriority, string> = {
    Critical: 'bg-[#a40217]/30 text-[#ffb4ad] border-[#ffb4ad]/40',
    High: 'bg-[#93000a]/25 text-[#ffb4ad] border-[#ffb4ad]/25',
    Medium: 'bg-[#4d8eff]/20 text-[#adc6ff] border-[#4d8eff]/35',
    Low: 'bg-[#303541] text-[#c2c6d6] border-[#424754]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase border whitespace-nowrap ${styles[priority]}`}
    >
      {priority}
    </span>
  );
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  const styles: Record<IncidentStatus, string> = {
    Reported: 'bg-[#a40217]/25 text-[#ffb4ad] border-[#ffb4ad]/35',
    Verified: 'bg-[#4d8eff]/20 text-[#adc6ff] border-[#4d8eff]/35',
    Dispatched: 'bg-[#4d8eff]/25 text-[#adc6ff] border-[#4d8eff]/50',
    Responding: 'bg-[#00a572]/20 text-[#4edea3] border-[#4edea3]/40',
    Resolved: 'bg-[#00a572]/25 text-[#4edea3] border-[#4edea3]/50',
    Cancelled: 'bg-[#303541] text-[#8c909f] border-[#424754]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase border whitespace-nowrap ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  const styles: Record<UnitStatus, string> = {
    Available: 'bg-[#00a572]/20 text-[#4edea3] border-[#4edea3]/40',
    Dispatched: 'bg-[#4d8eff]/20 text-[#adc6ff] border-[#4d8eff]/40',
    Responding: 'bg-[#a40217]/25 text-[#ffb4ad] border-[#ffb4ad]/40',
    Unavailable: 'bg-[#303541] text-[#8c909f] border-[#424754]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase border whitespace-nowrap ${styles[status]}`}
    >
      {status}
    </span>
  );
}
