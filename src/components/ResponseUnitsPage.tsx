import { useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Search, Truck } from 'lucide-react';
import {
  VALID_UNIT_STATUSES,
  type DispatchRecord,
  type Organization,
  type ResponseUnit,
  type UnitStatus,
} from '../types';
import { UnitStatusBadge } from './StatusBadge';

interface ResponseUnitsPageProps {
  units: ResponseUnit[];
  organizations: Organization[];
  dispatches: DispatchRecord[];
  onUpdateUnitStatus: (unitId: string, status: UnitStatus) => Promise<void>;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function ResponseUnitsPage({
  units,
  organizations,
  dispatches,
  onUpdateUnitStatus,
  onRefresh,
  isRefreshing,
}: ResponseUnitsPageProps) {
  const [orgFilter, setOrgFilter] = useState<number | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingUnitId, setPendingUnitId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});

  const availableCount = units.filter((u) => u.status === 'Available').length;
  const dispatchedCount = units.filter((u) => u.status === 'Dispatched').length;
  const respondingCount = units.filter((u) => u.status === 'Responding').length;
  const unavailableCount = units.filter((u) => u.status === 'Unavailable').length;

  const getOrgName = (orgId: number) =>
    organizations.find((o) => o.id === orgId)?.name ?? `Org #${orgId}`;

  const getAssignedIncident = (unitId: string) =>
    dispatches.find(
      (d) => d.unitID === unitId && d.status !== 'Cancelled' && d.status !== 'Resolved'
    )?.incidentID ?? 'Unassigned';

  const filteredUnits = units.filter((unit) => {
    const matchesOrg = orgFilter === 'ALL' || unit.organizationID === orgFilter;
    const matchesStatus = statusFilter === 'ALL' || unit.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const assigned = getAssignedIncident(unit.id).toLowerCase();
    const orgName = getOrgName(unit.organizationID).toLowerCase();
    const matchesQuery =
      !q ||
      unit.id.toLowerCase().includes(q) ||
      unit.type.toLowerCase().includes(q) ||
      orgName.includes(q) ||
      assigned.includes(q);
    return matchesOrg && matchesStatus && matchesQuery;
  });

  async function handleStatusUpdate(unitId: string, nextStatus: UnitStatus) {
    setErrorMsg(null);
    setPendingUnitId(unitId);
    try {
      await onUpdateUnitStatus(unitId, nextStatus);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update unit status.');
    } finally {
      setPendingUnitId(null);
    }
  }

  function toggleUnitCard(unitId: string) {
    setExpandedUnits((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
            <h1 className="text-lg font-semibold text-[#F1F5F9]">
              Response Units Fleet
            </h1>
          </div>
          <p className="text-xs text-[#A7B4C5] mt-0.5">
            Availability status, active assignments, and predefined station coordinates across {units.length} registered units.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3.5 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#A7B4C5] ${isRefreshing ? 'animate-spin' : ''}`}
            strokeWidth={1.75}
          />
          <span>Reload Units</span>
        </button>
      </div>

      {/* Fleet Status Summary */}
      <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Total Fleet
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[#F1F5F9] tabular-telemetry">
            {units.length}
          </div>
        </div>
        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7CE0BF]">
            Available
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[#7CE0BF] tabular-telemetry">
            {availableCount}
          </div>
        </div>
        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F2BA9C]">
            Dispatched
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[#F2BA9C] tabular-telemetry">
            {dispatchedCount}
          </div>
        </div>
        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#EED091]">
            Responding
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[#EED091] tabular-telemetry">
            {respondingCount}
          </div>
        </div>
        <div className="xs:col-span-2 md:col-span-1 bg-[#1C2B40] border border-[#334155] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F5B8B8]">
            Unavailable
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[#F5B8B8] tabular-telemetry">
            {unavailableCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#1C2B40] border border-[#334155] rounded p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mr-1">
            Agency:
          </span>
          <button
            type="button"
            onClick={() => setOrgFilter('ALL')}
            className={`min-h-[40px] xl:min-h-0 px-2.5 py-1.5 rounded-sm text-[11px] font-medium transition-colors border ${
              orgFilter === 'ALL'
                ? 'bg-[#D97745] text-[#0D1726] border-[#D97745] font-semibold'
                : 'bg-[#26374D] text-[#A7B4C5] border-[#334155] hover:text-[#F1F5F9]'
            }`}
          >
            All ({units.length})
          </button>
          {organizations.map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => setOrgFilter(org.id)}
              className={`min-h-[40px] xl:min-h-0 px-2.5 py-1.5 rounded-sm text-[11px] font-medium transition-colors border ${
                orgFilter === org.id
                  ? 'bg-[#D97745] text-[#0D1726] border-[#D97745] font-semibold'
                  : 'bg-[#26374D] text-[#A7B4C5] border-[#334155] hover:text-[#F1F5F9]'
              }`}
            >
              {org.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex items-center gap-2">
          <select
            aria-label="Filter units by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 md:h-8 px-2.5 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
          >
            <option value="ALL">All Statuses</option>
            {VALID_UNIT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-[#A7B4C5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="text"
              aria-label="Filter unit ID, type, or incident"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter Unit ID, type, INC..."
              className="w-full h-11 md:h-8 pl-8 pr-2.5 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] placeholder:text-[#A7B4C5]/70 focus:outline-none focus:border-[#D97745]"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8]">
          {errorMsg}
        </div>
      )}

      {/* Fleet Registry: Mobile Expandable Unit Cards (<768px) + Desktop/Tablet Table (>=768px) */}
      <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#334155]">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
              Fleet Registry
            </h2>
            <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
              Showing {filteredUnits.length} of {units.length}
            </span>
          </div>
          <span className="text-[11px] text-[#A7B4C5]">
            Coordinates: Predefined Station Seed Data (Not Live GPS)
          </span>
        </div>

        {/* Mobile Unit Cards (<768px) */}
        <div className="md:hidden flex flex-col gap-2.5 mt-3">
          {filteredUnits.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#A7B4C5] bg-[#0D1726] border border-[#334155] rounded">
              No response units match the active filters.
            </div>
          ) : (
            filteredUnits.map((unit) => {
              const assigned = getAssignedIncident(unit.id);
              const isExpanded = Boolean(expandedUnits[unit.id]);
              return (
                <div
                  key={unit.id}
                  className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#F1F5F9] tabular-telemetry">
                          {unit.id}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            unit.status === 'Available' ? 'text-[#7CE0BF]' : 'text-[#A7B4C5]'
                          }`}
                        >
                          {unit.status === 'Available' ? 'Ready' : 'Busy'}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-[#F1F5F9] mt-0.5 truncate">
                        {getOrgName(unit.organizationID)}
                      </div>
                      <div className="text-[11px] text-[#A7B4C5] truncate">{unit.type}</div>
                    </div>
                    <UnitStatusBadge status={unit.status} />
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleUnitCard(unit.id)}
                    aria-expanded={isExpanded}
                    className="min-h-[44px] w-full px-3 rounded bg-[#1C2B40] border border-[#334155] text-xs font-medium text-[#A7B4C5] hover:text-[#F1F5F9] flex items-center justify-between gap-2"
                  >
                    <span>{isExpanded ? 'Hide Details' : 'Details & Status Control'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="pt-2.5 border-t border-[#334155]/70 flex flex-col gap-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A7B4C5]">Station Coords (Seed)</span>
                        <span className="text-[#F1F5F9] tabular-telemetry">
                          {unit.latitude.toFixed(4)}° N, {unit.longitude.toFixed(4)}° E
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A7B4C5]">Assigned Incident</span>
                        <span className="text-[#F1F5F9] font-medium tabular-telemetry">
                          {assigned}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor={`mobile-unit-status-${unit.id}`}
                          className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]"
                        >
                          Update Status
                        </label>
                        <select
                          id={`mobile-unit-status-${unit.id}`}
                          aria-label={`Change status for ${unit.id}`}
                          disabled={pendingUnitId === unit.id}
                          value={unit.status}
                          onChange={(e) =>
                            handleStatusUpdate(unit.id, e.target.value as UnitStatus)
                          }
                          className="w-full h-11 px-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
                        >
                          {VALID_UNIT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Tablet & Desktop Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto mt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#26374D] border-b border-[#334155] text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                <th className="py-2.5 px-3">Unit ID</th>
                <th className="py-2.5 px-3">Organization</th>
                <th className="py-2.5 px-3">Vehicle Type</th>
                <th className="py-2.5 px-3">Station Coords (Seed)</th>
                <th className="py-2.5 px-3">Allocation</th>
                <th className="py-2.5 px-3">Assigned Incident</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60 text-xs">
              {filteredUnits.map((unit) => {
                const assigned = getAssignedIncident(unit.id);
                return (
                  <tr key={unit.id} className="hover:bg-[#26374D]/50 transition-colors">
                    <td className="py-2.5 px-3 font-semibold text-[#F1F5F9] tabular-telemetry">
                      {unit.id}
                    </td>
                    <td className="py-2.5 px-3 text-[#F1F5F9]">
                      {getOrgName(unit.organizationID)}
                    </td>
                    <td className="py-2.5 px-3 text-[#A7B4C5]">{unit.type}</td>
                    <td className="py-2.5 px-3 text-[#A7B4C5] tabular-telemetry">
                      {unit.latitude.toFixed(4)}° N, {unit.longitude.toFixed(4)}° E
                    </td>
                    <td
                      className={`py-2.5 px-3 font-medium ${
                        unit.status === 'Available' ? 'text-[#7CE0BF]' : 'text-[#A7B4C5]'
                      }`}
                    >
                      {unit.status === 'Available' ? 'Ready' : 'Busy'}
                    </td>
                    <td className="py-2.5 px-3 text-[#F1F5F9] tabular-telemetry">
                      {assigned}
                    </td>
                    <td className="py-2.5 px-3">
                      <UnitStatusBadge status={unit.status} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <select
                        aria-label={`Change status for ${unit.id}`}
                        disabled={pendingUnitId === unit.id}
                        value={unit.status}
                        onChange={(e) =>
                          handleStatusUpdate(unit.id, e.target.value as UnitStatus)
                        }
                        className="h-9 xl:h-7 px-2 bg-[#0D1726] border border-[#334155] rounded text-[11px] text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
                      >
                        {VALID_UNIT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
              {filteredUnits.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-[#A7B4C5]">
                    No response units match the active filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
