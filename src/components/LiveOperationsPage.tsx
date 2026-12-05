import { useState } from 'react';
import { AlertTriangle, Bell, FileCheck2, ShieldCheck, Truck } from 'lucide-react';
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

  const activeIncidents = incidents.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Cancelled'
  );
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

  return (
    <div className="flex flex-col gap-3">
      {/* KPI Strip — 100% real backend counts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              ACTIVE INCIDENTS
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display-plex text-[28px] font-semibold text-[#dee2f2] leading-none tabular-telemetry">
                {activeIncidents.length}
              </span>
              <span className="text-[11px] font-medium text-[#ffb4ad]">
                {incidents.filter((i) => i.priority === 'Critical').length} critical
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded bg-[#a40217]/25 border border-[#ffb4ad]/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4 text-[#ffb4ad]" />
          </div>
        </div>

        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              UNITS DISPATCHED
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display-plex text-[28px] font-semibold text-[#dee2f2] leading-none tabular-telemetry">
                {dispatchedUnits.length}
              </span>
              <span className="text-[11px] text-[#c2c6d6]">
                across {new Set(dispatches.filter((d) => d.status !== 'Cancelled').map((d) => d.incidentID)).size} incidents
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded bg-[#4d8eff]/20 border border-[#4d8eff]/35 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4 text-[#adc6ff]" />
          </div>
        </div>

        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              AVAILABLE RESPONSE UNITS
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display-plex text-[28px] font-semibold text-[#dee2f2] leading-none tabular-telemetry">
                {availableUnits.length}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#00a572]/20 text-[#4edea3] text-[11px] font-semibold tabular-telemetry">
                {readyPct}% fleet ready
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded bg-[#00a572]/20 border border-[#4edea3]/35 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#4edea3]" />
          </div>
        </div>

        <div className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              DISPATCH RECORDS
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display-plex text-[28px] font-semibold text-[#dee2f2] leading-none tabular-telemetry">
                {dispatches.length}
              </span>
              <span className="text-[11px] text-[#c2c6d6]">
                persisted logs
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded bg-[#252a36] border border-[#424754] flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4 text-[#adc6ff]" />
          </div>
        </div>
      </div>

      {/* Main Split: Tactical Map + Active Incidents Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <section className="lg:col-span-8 bg-[#171b27] border border-[#424754] rounded p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                ISLAMABAD CAPITAL TERRITORY · LIVE TACTICAL MAP
              </span>
            </div>
            <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
              SAMPLE SEED COORDINATES (NOT LIVE GPS)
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
            heightClass="h-[380px]"
          />
        </section>

        <section className="lg:col-span-4 bg-[#171b27] border border-[#424754] rounded p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#424754]">
            <div className="flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#ffb4ad]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                ACTIVE INCIDENTS FEED
              </h2>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#a40217]/30 text-[#ffb4ad] text-[11px] font-semibold tabular-telemetry">
              {activeIncidents.length} ACTIVE
            </span>
          </div>

          <div className="flex flex-col gap-2 overflow-y-auto max-h-[360px] pr-0.5">
            {incidents.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#c2c6d6] bg-[#090e19] border border-[#424754] rounded">
                No incidents found in storage.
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
                    className={`rounded border p-2.5 transition-colors ${
                      isSelected
                        ? 'bg-[#252a36] border-[#4d8eff]'
                        : 'bg-[#1b1f2b] border-[#424754] hover:bg-[#252a36]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectIncident(inc.id)}
                        className="flex items-center gap-2 text-left min-w-0"
                      >
                        <span className="text-xs font-semibold text-[#adc6ff] tabular-telemetry">
                          {inc.id}
                        </span>
                        <PriorityBadge priority={inc.priority} />
                      </button>
                      <IncidentStatusBadge status={inc.status} />
                    </div>
                    <div className="text-xs font-semibold text-[#dee2f2] mt-1 truncate">
                      {inc.type} · {inc.location}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-[#c2c6d6]">
                      <span className="truncate">
                        {incDispatches.length > 0
                          ? `Units: ${incDispatches.map((d) => d.unitID).join(', ')}`
                          : 'Unassigned'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenDetails(inc.id)}
                          className="text-[#adc6ff] hover:text-[#dee2f2] font-semibold"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDispatch(inc.id)}
                          className="text-[#4edea3] hover:text-[#dee2f2] font-semibold"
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

      {/* Bottom Panel: Response Units Fleet Status */}
      <section className="bg-[#171b27] border border-[#424754] rounded p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#424754]">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#adc6ff]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
              RESPONSE UNITS FLEET STATUS
            </h2>
          </div>

          <div className="flex items-center gap-1 bg-[#090e19] border border-[#424754] p-0.5 rounded">
            <button
              type="button"
              onClick={() => setFleetTab('all')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                fleetTab === 'all'
                  ? 'bg-[#4d8eff] text-[#00285d]'
                  : 'text-[#c2c6d6] hover:text-[#dee2f2]'
              }`}
            >
              All ({units.length})
            </button>
            <button
              type="button"
              onClick={() => setFleetTab('dispatched')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                fleetTab === 'dispatched'
                  ? 'bg-[#4d8eff] text-[#00285d]'
                  : 'text-[#c2c6d6] hover:text-[#dee2f2]'
              }`}
            >
              Dispatched ({dispatchedUnits.length})
            </button>
            <button
              type="button"
              onClick={() => setFleetTab('available')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                fleetTab === 'available'
                  ? 'bg-[#4d8eff] text-[#00285d]'
                  : 'text-[#c2c6d6] hover:text-[#dee2f2]'
              }`}
            >
              Available ({availableUnits.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#424754] text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                <th className="py-2 px-2">UNIT ID</th>
                <th className="py-2 px-2">ORGANIZATION</th>
                <th className="py-2 px-2">TYPE</th>
                <th className="py-2 px-2">COORDINATES (DEMO)</th>
                <th className="py-2 px-2">AVAILABILITY</th>
                <th className="py-2 px-2">ASSIGNED INCIDENT</th>
                <th className="py-2 px-2 text-right">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252a36] text-xs">
              {filteredUnits.map((unit) => {
                const assignedInc = getAssignedIncidentId(unit.id);
                return (
                  <tr key={unit.id} className="hover:bg-[#1b1f2b] transition-colors">
                    <td className="py-2 px-2 font-semibold text-[#adc6ff] tabular-telemetry">
                      {unit.id}
                    </td>
                    <td className="py-2 px-2 text-[#dee2f2]">{getOrgName(unit.organizationID)}</td>
                    <td className="py-2 px-2 text-[#c2c6d6]">{unit.type}</td>
                    <td className="py-2 px-2 text-[#c2c6d6] tabular-telemetry">
                      {unit.latitude.toFixed(4)}° N, {unit.longitude.toFixed(4)}° E
                    </td>
                    <td
                      className={`py-2 px-2 font-semibold ${
                        unit.status === 'Available' ? 'text-[#4edea3]' : 'text-[#ffb4ad]'
                      }`}
                    >
                      {unit.status === 'Available' ? 'Ready' : 'Busy'}
                    </td>
                    <td className="py-2 px-2 text-[#adc6ff] tabular-telemetry">{assignedInc}</td>
                    <td className="py-2 px-2 text-right">
                      <UnitStatusBadge status={unit.status} />
                    </td>
                  </tr>
                );
              })}
              {filteredUnits.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-[#c2c6d6]">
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
