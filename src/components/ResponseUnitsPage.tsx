import { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { DispatchRecord, Organization, ResponseUnit, UnitStatus } from '../types';
import { VALID_UNIT_STATUSES } from '../lib/dispatchEngine';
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

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display-plex text-[22px] font-semibold text-[#dee2f2]">
              Response Units Fleet
            </h1>
            <span className="px-2 py-0.5 rounded bg-[#252a36] border border-[#424754] text-[10px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              ISLAMABAD EOC
            </span>
          </div>
          <p className="text-xs text-[#c2c6d6] mt-0.5">
            Readiness status and demonstration sector coordinates across {units.length} backend units (static seed coordinates, not live GPS).
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="h-9 px-3.5 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Reload Units</span>
        </button>
      </div>

      {/* 5 Fleet KPI Cards — 100% real counts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
            TOTAL FLEET
          </div>
          <div className="mt-1.5 font-display-plex text-[24px] font-semibold text-[#dee2f2] tabular-telemetry">
            {units.length}
          </div>
        </div>
        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4edea3]">
            AVAILABLE
          </div>
          <div className="mt-1.5 font-display-plex text-[24px] font-semibold text-[#4edea3] tabular-telemetry">
            {availableCount}
          </div>
        </div>
        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#adc6ff]">
            DISPATCHED
          </div>
          <div className="mt-1.5 font-display-plex text-[24px] font-semibold text-[#adc6ff] tabular-telemetry">
            {dispatchedCount}
          </div>
        </div>
        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#ffb4ad]">
            RESPONDING
          </div>
          <div className="mt-1.5 font-display-plex text-[24px] font-semibold text-[#ffb4ad] tabular-telemetry">
            {respondingCount}
          </div>
        </div>
        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8c909f]">
            UNAVAILABLE
          </div>
          <div className="mt-1.5 font-display-plex text-[24px] font-semibold text-[#c2c6d6] tabular-telemetry">
            {unavailableCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#171b27] border border-[#424754] rounded p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mr-1">
            ORGANIZATION:
          </span>
          <button
            type="button"
            onClick={() => setOrgFilter('ALL')}
            className={`px-2.5 py-1.5 rounded text-[11px] font-semibold transition-colors ${
              orgFilter === 'ALL'
                ? 'bg-[#4d8eff] text-[#00285d]'
                : 'bg-[#252a36] text-[#c2c6d6] hover:text-[#dee2f2]'
            }`}
          >
            All ({units.length})
          </button>
          {organizations.map((org) => (
            <button
              key={org.id}
              type="button"
              onClick={() => setOrgFilter(org.id)}
              className={`px-2.5 py-1.5 rounded text-[11px] font-semibold transition-colors ${
                orgFilter === org.id
                  ? 'bg-[#4d8eff] text-[#00285d]'
                  : 'bg-[#252a36] text-[#c2c6d6] hover:text-[#dee2f2]'
              }`}
            >
              {org.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter units by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
          >
            <option value="ALL">All Statuses</option>
            {VALID_UNIT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-[#c2c6d6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Filter unit ID, type, or incident"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter Unit ID, type, INC..."
              className="w-full h-8 pl-8 pr-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] placeholder:text-[#8c909f] focus:outline-none focus:border-[#4d8eff]"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded bg-[#a40217]/30 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
          {errorMsg}
        </div>
      )}

      {/* Active Fleet Registry Table */}
      <section className="bg-[#171b27] border border-[#424754] rounded p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#424754]">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
              ACTIVE FLEET REGISTRY
            </h2>
            <span className="px-2 py-0.5 rounded bg-[#252a36] text-[11px] text-[#c2c6d6] tabular-telemetry">
              Showing {filteredUnits.length} of {units.length} units
            </span>
          </div>
          <span className="text-[11px] text-[#c2c6d6]">
            Coordinates: Demonstration Seed Data (Not Live GPS)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#424754] text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                <th className="py-2.5 px-2">UNIT ID</th>
                <th className="py-2.5 px-2">ORGANIZATION</th>
                <th className="py-2.5 px-2">VEHICLE TYPE</th>
                <th className="py-2.5 px-2">COORDINATES (DEMO)</th>
                <th className="py-2.5 px-2">AVAILABILITY</th>
                <th className="py-2.5 px-2">ASSIGNED INCIDENT</th>
                <th className="py-2.5 px-2">STATUS</th>
                <th className="py-2.5 px-2 text-right">CHANGE STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252a36] text-xs">
              {filteredUnits.map((unit) => {
                const assigned = getAssignedIncident(unit.id);
                return (
                  <tr key={unit.id} className="hover:bg-[#1b1f2b] transition-colors">
                    <td className="py-2.5 px-2 font-semibold text-[#adc6ff] tabular-telemetry">
                      {unit.id}
                    </td>
                    <td className="py-2.5 px-2 text-[#dee2f2]">
                      {getOrgName(unit.organizationID)}
                    </td>
                    <td className="py-2.5 px-2 text-[#c2c6d6]">{unit.type}</td>
                    <td className="py-2.5 px-2 text-[#c2c6d6] tabular-telemetry">
                      {unit.latitude.toFixed(4)}° N, {unit.longitude.toFixed(4)}° E
                    </td>
                    <td
                      className={`py-2.5 px-2 font-semibold ${
                        unit.status === 'Available' ? 'text-[#4edea3]' : 'text-[#ffb4ad]'
                      }`}
                    >
                      {unit.status === 'Available' ? 'AVAILABLE' : 'BUSY'}
                    </td>
                    <td className="py-2.5 px-2 text-[#adc6ff] tabular-telemetry">
                      {assigned}
                    </td>
                    <td className="py-2.5 px-2">
                      <UnitStatusBadge status={unit.status} />
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <select
                        aria-label={`Change status for ${unit.id}`}
                        disabled={pendingUnitId === unit.id}
                        value={unit.status}
                        onChange={(e) =>
                          handleStatusUpdate(unit.id, e.target.value as UnitStatus)
                        }
                        className="h-7 px-2 bg-[#090e19] border border-[#424754] rounded text-[11px] text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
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
                  <td colSpan={8} className="py-8 text-center text-xs text-[#c2c6d6]">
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
