import { useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon, Siren, Truck } from 'lucide-react';
import type { DispatchRecord, Incident, Organization, ResponseUnit } from '../types';
import { TacticalMap } from './TacticalMap';
import { IncidentStatusBadge, PriorityBadge, UnitStatusBadge } from './StatusBadge';

interface LiveOperationsPageProps {
  incidents: Incident[];
  organizations: Organization[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  onOpenDetails: (id: string) => void;
  onOpenDispatch: (id: string) => void;
}

type FleetTab = 'all' | 'dispatched' | 'available';

export function LiveOperationsPage({
  incidents,
  organizations,
  units,
  dispatches,
  selectedIncidentId,
  onSelectIncident,
  onOpenDetails,
  onOpenDispatch,
}: LiveOperationsPageProps) {
  const [fleetTab, setFleetTab] = useState<FleetTab>('all');
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [expandedUnitIds, setExpandedUnitIds] = useState<Record<string, boolean>>({});

  const activeIncidents = incidents.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Cancelled'
  );
  const criticalCount = activeIncidents.filter((i) => i.priority === 'Critical').length;
  const dispatchedUnits = units.filter(
    (u) => u.status === 'Dispatched' || u.status === 'Responding'
  );
  const availableUnits = units.filter((u) => u.status === 'Available');
  const readyPct = units.length > 0 ? Math.round((availableUnits.length / units.length) * 100) : 0;

  const filteredUnits = units.filter((u) => {
    if (fleetTab === 'dispatched') {
      return u.status === 'Dispatched' || u.status === 'Responding';
    }
    if (fleetTab === 'available') {
      return u.status === 'Available';
    }
    return true;
  });

  const getOrgName = (orgId: number) =>
    organizations.find((o) => o.id === orgId)?.name ?? `Org #${orgId}`;

  const getAssignedIncidentId = (unitId: string) =>
    dispatches.find(
      (d) => d.unitID === unitId && d.status !== 'Cancelled' && d.status !== 'Resolved'
    )?.incidentID ?? '--';

  function toggleUnitDetails(unitId: string) {
    setExpandedUnitIds((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Operational KPI Strip (single-column mobile, 2-col tablet, 4-col desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div
          className={`bg-[#1C2B40] border border-[#334155] border-t-2 rounded p-3.5 md:p-4 ${
            criticalCount > 0 ? 'border-t-[#D65353]' : 'border-t-[#334155]'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Active Incidents
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-[#F1F5F9] tabular-telemetry">
              {activeIncidents.length}
            </span>
            <span
              className={`text-xs font-medium tabular-telemetry ${
                criticalCount > 0 ? 'text-[#F5B8B8]' : 'text-[#A7B4C5]'
              }`}
            >
              {criticalCount} critical
            </span>
          </div>
        </div>

        <div className="bg-[#1C2B40] border border-[#334155] border-t-2 border-t-[#D97745] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Units Dispatched
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-[#F1F5F9] tabular-telemetry">
              {dispatchedUnits.length}
            </span>
            <span className="text-xs text-[#A7B4C5] tabular-telemetry">
              {new Set(dispatches.filter((d) => d.status !== 'Cancelled').map((d) => d.incidentID)).size} incidents
            </span>
          </div>
        </div>

        <div className="bg-[#1C2B40] border border-[#334155] border-t-2 border-t-[#299D78] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Available Units
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-[#7CE0BF] tabular-telemetry">
              {availableUnits.length}
            </span>
            <span className="text-xs font-medium text-[#7CE0BF] tabular-telemetry">
              {readyPct}% fleet ready
            </span>
          </div>
        </div>

        <div className="bg-[#1C2B40] border border-[#334155] border-t-2 border-t-[#334155] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Dispatch Records
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-[#F1F5F9] tabular-telemetry">
              {dispatches.length}
            </span>
            <span className="text-xs text-[#A7B4C5]">Saved logs</span>
          </div>
        </div>
      </div>

      {/* Main Split: Tactical Map + Active Incidents Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <section className="xl:col-span-8 bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapIcon className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
              <h1 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                Islamabad Operations Map
              </h1>
            </div>
            <span className="text-[11px] text-[#A7B4C5] tabular-telemetry">
              Predefined Station Coordinates (Seed Data)
            </span>
          </div>

          <TacticalMap
            incidents={incidents}
            units={units}
            dispatches={dispatches}
            selectedIncidentId={selectedIncidentId}
            onSelectIncident={onSelectIncident}
            onDetailsClick={onOpenDetails}
            onDispatchClick={onOpenDispatch}
            heightClass="h-[340px] md:h-[400px]"
            isFullscreen={isMapFullscreen}
            onToggleFullscreen={() => setIsMapFullscreen((v) => !v)}
          />
        </section>

        <section className="xl:col-span-4 bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#334155]">
            <div className="flex items-center gap-2">
              <Siren className="w-4 h-4 text-[#D65353]" strokeWidth={1.75} />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                Incident Feed
              </h2>
            </div>
            <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
              {activeIncidents.length} Active
            </span>
          </div>

          <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[420px] pr-0.5">
            {incidents.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#A7B4C5] bg-[#0D1726] border border-[#334155] rounded">
                No incidents logged yet. Open Incidents to register an emergency.
              </div>
            ) : (
              incidents.map((inc) => {
                const isSelected = inc.id === (selectedIncidentId ?? incidents[0]?.id);
                const incDispatches = dispatches.filter(
                  (d) => d.incidentID === inc.id && d.status !== 'Cancelled'
                );
                return (
                  <div
                    key={inc.id}
                    className={`rounded border p-3 transition-colors ${
                      isSelected
                        ? 'bg-[#26374D] border-[#D97745]'
                        : 'bg-[#111C2D] border-[#334155] hover:bg-[#26374D]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectIncident(inc.id)}
                        className="min-h-[36px] xl:min-h-0 flex items-center gap-2 text-left min-w-0"
                      >
                        <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                          {inc.id}
                        </span>
                        <PriorityBadge priority={inc.priority} />
                      </button>
                      <IncidentStatusBadge status={inc.status} />
                    </div>
                    <div className="text-xs font-medium text-[#F1F5F9] mt-1 truncate">
                      {inc.type} · {inc.location}
                    </div>
                    <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2 mt-2 pt-2 border-t border-[#334155]/60 text-[11px] text-[#A7B4C5]">
                      <span className="truncate tabular-telemetry">
                        {incDispatches.length > 0
                          ? `Units: ${incDispatches.map((d) => d.unitID).join(', ')}`
                          : 'Unassigned'}
                      </span>
                      <div className="grid grid-cols-2 xs:flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenDetails(inc.id)}
                          className="min-h-[44px] xl:min-h-0 px-3 xl:px-1.5 py-1 rounded xl:rounded-none bg-[#26374D] xl:bg-transparent border border-[#334155] xl:border-0 text-[#F1F5F9] xl:text-[#A7B4C5] hover:text-[#F1F5F9] font-medium"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDispatch(inc.id)}
                          className="min-h-[44px] xl:min-h-0 px-3 xl:px-1.5 py-1 rounded xl:rounded-none bg-[#D97745] xl:bg-transparent text-[#0D1726] xl:text-[#D97745] xl:hover:text-[#F2BA9C] font-semibold"
                        >
                          Dispatch
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Response Units Fleet Status */}
      <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#334155]">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
              Response Units Fleet Status
            </h2>
          </div>

          <div className="grid grid-cols-3 md:flex items-center gap-1 bg-[#0D1726] border border-[#334155] p-1 md:p-0.5 rounded w-full md:w-auto">
            <button
              type="button"
              onClick={() => setFleetTab('all')}
              className={`min-h-[40px] md:min-h-0 px-2 md:px-2.5 py-1 rounded-sm text-[11px] font-medium transition-colors tabular-telemetry truncate ${
                fleetTab === 'all'
                  ? 'bg-[#26374D] text-[#F1F5F9] border border-[#334155]'
                  : 'text-[#A7B4C5] hover:text-[#F1F5F9]'
              }`}
            >
              All ({units.length})
            </button>
            <button
              type="button"
              onClick={() => setFleetTab('dispatched')}
              className={`min-h-[40px] md:min-h-0 px-2 md:px-2.5 py-1 rounded-sm text-[11px] font-medium transition-colors tabular-telemetry truncate ${
                fleetTab === 'dispatched'
                  ? 'bg-[#26374D] text-[#F1F5F9] border border-[#334155]'
                  : 'text-[#A7B4C5] hover:text-[#F1F5F9]'
              }`}
            >
              Active ({dispatchedUnits.length})
            </button>
            <button
              type="button"
              onClick={() => setFleetTab('available')}
              className={`min-h-[40px] md:min-h-0 px-2 md:px-2.5 py-1 rounded-sm text-[11px] font-medium transition-colors tabular-telemetry truncate ${
                fleetTab === 'available'
                  ? 'bg-[#26374D] text-[#F1F5F9] border border-[#334155]'
                  : 'text-[#A7B4C5] hover:text-[#F1F5F9]'
              }`}
            >
              Ready ({availableUnits.length})
            </button>
          </div>
        </div>

        {/* Mobile Fleet Cards (<768px) */}
        <div className="md:hidden flex flex-col gap-2.5 mt-3">
          {filteredUnits.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#A7B4C5] bg-[#0D1726] border border-[#334155] rounded">
              No units match the selected fleet filter.
            </div>
          ) : (
            filteredUnits.map((unit) => {
              const assignedInc = getAssignedIncidentId(unit.id);
              const isExpanded = Boolean(expandedUnitIds[unit.id]);
              return (
                <div
                  key={unit.id}
                  className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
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
                      <div className="text-xs text-[#F1F5F9] mt-0.5 truncate">
                        {getOrgName(unit.organizationID)}
                      </div>
                      <div className="text-[11px] text-[#A7B4C5] truncate">{unit.type}</div>
                    </div>
                    <UnitStatusBadge status={unit.status} />
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleUnitDetails(unit.id)}
                    aria-expanded={isExpanded}
                    className="min-h-[44px] w-full px-3 rounded bg-[#1C2B40] border border-[#334155] text-[11px] font-medium text-[#A7B4C5] hover:text-[#F1F5F9] flex items-center justify-between gap-2"
                  >
                    <span>Station Coords &amp; Assignment</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="pt-2 border-t border-[#334155]/60 flex flex-col gap-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A7B4C5]">Station Coords (Seed)</span>
                        <span className="text-[#F1F5F9] tabular-telemetry">
                          {unit.latitude.toFixed(4)}° N, {unit.longitude.toFixed(4)}° E
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A7B4C5]">Assigned Incident</span>
                        <span className="text-[#F1F5F9] font-medium tabular-telemetry">
                          {assignedInc}
                        </span>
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
                <th className="py-2 px-3">Unit ID</th>
                <th className="py-2 px-3">Organization</th>
                <th className="py-2 px-3">Vehicle Type</th>
                <th className="py-2 px-3">Station Coords (Seed)</th>
                <th className="py-2 px-3">Readiness</th>
                <th className="py-2 px-3">Assigned Incident</th>
                <th className="py-2 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60 text-xs">
              {filteredUnits.map((unit) => {
                const assignedInc = getAssignedIncidentId(unit.id);
                return (
                  <tr key={unit.id} className="hover:bg-[#26374D]/50 transition-colors">
                    <td className="py-2.5 px-3 font-semibold text-[#F1F5F9] tabular-telemetry">
                      {unit.id}
                    </td>
                    <td className="py-2.5 px-3 text-[#F1F5F9]">{getOrgName(unit.organizationID)}</td>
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
                    <td className="py-2.5 px-3 text-[#F1F5F9] tabular-telemetry">{assignedInc}</td>
                    <td className="py-2.5 px-3 text-right">
                      <UnitStatusBadge status={unit.status} />
                    </td>
                  </tr>
                );
              })}
              {filteredUnits.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-[#A7B4C5]">
                    No units match the selected fleet filter.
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
