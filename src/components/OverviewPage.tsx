import { AlertTriangle, Building2, CheckCircle2, Radio, ShieldAlert, Truck } from 'lucide-react';
import type { DispatchRecord, Incident, Organization, ResponseUnit } from '../types';
import type { NavPage } from './SidebarAndHeader';
import { IncidentStatusBadge, PriorityBadge } from './StatusBadge';

interface OverviewPageProps {
  incidents: Incident[];
  organizations: Organization[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  mapboxConfigured: boolean;
  onNavigate: (page: NavPage) => void;
  onSelectIncidentForDetails: (incidentId: string) => void;
  onSelectIncidentForDispatch: (incidentId: string) => void;
}

export function OverviewPage({
  incidents,
  organizations,
  units,
  dispatches,
  mapboxConfigured,
  onNavigate,
  onSelectIncidentForDetails,
  onSelectIncidentForDispatch,
}: OverviewPageProps) {
  const activeIncidents = incidents.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Cancelled'
  );
  const availableUnits = units.filter((u) => u.status === 'Available');
  const activeDispatches = dispatches.filter(
    (d) => d.status !== 'Resolved' && d.status !== 'Cancelled'
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-[#171b27] border border-[#424754] rounded p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#adc6ff]">
            ISLAMABAD EMERGENCY OPERATIONS CENTER
          </p>
          <h1 className="font-display-plex text-[24px] font-semibold text-[#dee2f2] mt-1">
            RESPONSE 360 Command Overview
          </h1>
          <p className="text-xs text-[#c2c6d6] mt-1">
            Centralized coordination for incident intake, multi-agency matching, unit readiness, and Mapbox driving-traffic routing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('live-operations')}
            className="px-3.5 py-2 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors whitespace-nowrap"
          >
            Open Live Operations
          </button>
          <button
            type="button"
            onClick={() => onNavigate('incident-management')}
            className="px-3.5 py-2 rounded bg-[#4d8eff] text-[#00285d] text-xs font-semibold hover:bg-[#adc6ff] transition-colors whitespace-nowrap"
          >
            Manage Incidents
          </button>
        </div>
      </div>

      {/* Real backend telemetry summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#171b27] border border-[#424754] rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              Active Incidents
            </span>
            <AlertTriangle className="w-4 h-4 text-[#ffb4ad]" />
          </div>
          <div className="mt-2 font-display-plex text-[26px] font-semibold text-[#dee2f2] tabular-telemetry">
            {activeIncidents.length}
          </div>
          <div className="text-xs text-[#c2c6d6] mt-1 tabular-telemetry">
            {incidents.length} total recorded
          </div>
        </div>

        <div className="bg-[#171b27] border border-[#424754] rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              Available Units
            </span>
            <Truck className="w-4 h-4 text-[#4edea3]" />
          </div>
          <div className="mt-2 font-display-plex text-[26px] font-semibold text-[#4edea3] tabular-telemetry">
            {availableUnits.length}
          </div>
          <div className="text-xs text-[#c2c6d6] mt-1 tabular-telemetry">
            {units.length} registered fleet units
          </div>
        </div>

        <div className="bg-[#171b27] border border-[#424754] rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              Active Dispatches
            </span>
            <Radio className="w-4 h-4 text-[#adc6ff]" />
          </div>
          <div className="mt-2 font-display-plex text-[26px] font-semibold text-[#dee2f2] tabular-telemetry">
            {activeDispatches.length}
          </div>
          <div className="text-xs text-[#c2c6d6] mt-1 tabular-telemetry">
            {dispatches.length} historical dispatch logs
          </div>
        </div>

        <div className="bg-[#171b27] border border-[#424754] rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              Routing Engine
            </span>
            <CheckCircle2
              className={`w-4 h-4 ${mapboxConfigured ? 'text-[#4edea3]' : 'text-[#ffb4ad]'}`}
            />
          </div>
          <div
            className={`mt-2 font-display-plex text-[18px] font-semibold ${
              mapboxConfigured ? 'text-[#4edea3]' : 'text-[#ffb4ad]'
            }`}
          >
            {mapboxConfigured ? 'Mapbox Configured' : 'Token Missing'}
          </div>
          <div className="text-xs text-[#c2c6d6] mt-1">
            {mapboxConfigured
              ? 'driving-traffic profile active'
              : 'Set MAPBOX_TOKEN (pk.) to route'}
          </div>
        </div>
      </div>

      {/* Organizations & Recent Incidents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 bg-[#171b27] border border-[#424754] rounded p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#adc6ff]" />
              <h2 className="font-display-plex text-sm font-semibold uppercase tracking-wider text-[#dee2f2]">
                Registered Organizations
              </h2>
            </div>
            <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
              {organizations.length} AGENCIES
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {organizations.map((org) => {
              const orgUnits = units.filter((u) => u.organizationID === org.id);
              const orgReady = orgUnits.filter((u) => u.status === 'Available').length;
              return (
                <div
                  key={org.id}
                  className="bg-[#1b1f2b] border border-[#424754] rounded p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#dee2f2] truncate">
                      {org.name}
                    </div>
                    <div className="text-[11px] text-[#c2c6d6] mt-0.5">
                      ID #{org.id} · {org.specialization}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-[#4edea3] tabular-telemetry">
                      {orgReady}/{orgUnits.length} Ready
                    </div>
                    <div className="text-[11px] text-[#c2c6d6]">
                      {org.available ? 'Operational' : 'Unavailable'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 bg-[#171b27] border border-[#424754] rounded p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#ffb4ad]" />
              <h2 className="font-display-plex text-sm font-semibold uppercase tracking-wider text-[#dee2f2]">
                Current Incident Queue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dispatch-center')}
              className="text-xs font-semibold text-[#adc6ff] hover:text-[#dee2f2] transition-colors"
            >
              Go to Dispatch Center
            </button>
          </div>

          {incidents.length === 0 ? (
            <div className="p-6 text-center bg-[#090e19] border border-[#424754] rounded text-xs text-[#c2c6d6]">
              No incidents registered yet. Open Incident Management to log an emergency.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {incidents.slice(0, 6).map((inc) => (
                <div
                  key={inc.id}
                  className="bg-[#1b1f2b] border border-[#424754] rounded p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#adc6ff] tabular-telemetry">
                        {inc.id}
                      </span>
                      <PriorityBadge priority={inc.priority} />
                      <IncidentStatusBadge status={inc.status} />
                    </div>
                    <div className="text-xs font-medium text-[#dee2f2] mt-1 truncate">
                      {inc.type} · {inc.location}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectIncidentForDetails(inc.id)}
                      className="px-2.5 py-1.5 rounded bg-[#252a36] border border-[#424754] text-[11px] font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectIncidentForDispatch(inc.id)}
                      className="px-2.5 py-1.5 rounded bg-[#4d8eff] text-[#00285d] text-[11px] font-semibold hover:bg-[#adc6ff] transition-colors"
                    >
                      Dispatch
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
