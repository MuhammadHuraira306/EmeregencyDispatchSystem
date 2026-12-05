import { Building2, RadioTower, Siren } from 'lucide-react';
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

  const getOrgShortName = (orgId: number) =>
    organizations.find((o) => o.id === orgId)?.name ?? `Org #${orgId}`;

  return (
    <div className="flex flex-col gap-4">
      {/* Command Header */}
      <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Islamabad Emergency Operations Center
          </p>
          <h1 className="text-lg md:text-xl font-semibold text-[#F1F5F9] mt-1">
            RESPONSE 360 Operations Overview
          </h1>
          <p className="text-xs text-[#A7B4C5] mt-1 max-w-2xl leading-relaxed">
            Centralized coordination for incident intake, multi-agency matching, unit allocation, and Mapbox driving-traffic routing.
          </p>
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('live-operations')}
            className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3.5 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors whitespace-nowrap"
          >
            Open Live Map
          </button>
          <button
            type="button"
            onClick={() => onNavigate('incident-management')}
            className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3.5 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors whitespace-nowrap"
          >
            Manage Incidents
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dispatch-center')}
            className="xs:col-span-2 sm:col-span-1 min-h-[44px] xl:min-h-[36px] xl:h-9 px-4 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <RadioTower className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Dispatch Center</span>
          </button>
        </div>
      </section>

      {/* Operational Metric Strip (Single-column mobile, 2-col tablet, 4-col desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Active Incidents
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 md:block">
            <div className="text-2xl font-semibold text-[#F1F5F9] tabular-telemetry">
              {activeIncidents.length}
            </div>
            <div className="text-xs text-[#A7B4C5] md:mt-1 tabular-telemetry">
              {incidents.length} total logged
            </div>
          </div>
        </div>

        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Available Units
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 md:block">
            <div className="text-2xl font-semibold text-[#7CE0BF] tabular-telemetry">
              {availableUnits.length}
            </div>
            <div className="text-xs text-[#A7B4C5] md:mt-1 tabular-telemetry">
              {units.length} total fleet units
            </div>
          </div>
        </div>

        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Active Dispatches
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 md:block">
            <div className="text-2xl font-semibold text-[#F1F5F9] tabular-telemetry">
              {activeDispatches.length}
            </div>
            <div className="text-xs text-[#A7B4C5] md:mt-1 tabular-telemetry">
              {dispatches.length} committed records
            </div>
          </div>
        </div>

        <div className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
            Routing Service
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 md:block">
            <div
              className={`text-base font-semibold ${
                mapboxConfigured ? 'text-[#7CE0BF]' : 'text-[#F5B8B8]'
              }`}
            >
              {mapboxConfigured ? 'Mapbox Active' : 'Token Missing'}
            </div>
            <div className="text-xs text-[#A7B4C5] md:mt-1 tabular-telemetry">
              {mapboxConfigured ? 'driving-traffic profile' : 'Set MAPBOX_TOKEN'}
            </div>
          </div>
        </div>
      </div>

      {/* Organizations & Incident Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-5 bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#334155]">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                Emergency Organizations
              </h2>
            </div>
            <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
              {organizations.length} Agencies
            </span>
          </div>

          <div className="flex flex-col divide-y divide-[#334155]/60 mt-1">
            {organizations.map((org) => {
              const orgUnits = units.filter((u) => u.organizationID === org.id);
              const orgReady = orgUnits.filter((u) => u.status === 'Available').length;
              return (
                <div
                  key={org.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F1F5F9] truncate">
                      {org.name}
                    </div>
                    <div className="text-[11px] text-[#A7B4C5] mt-0.5 tabular-telemetry truncate">
                      Org #{org.id} · {org.specialization}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-semibold tabular-telemetry ${
                        orgReady > 0 ? 'text-[#7CE0BF]' : 'text-[#F5B8B8]'
                      }`}
                    >
                      {orgReady}/{orgUnits.length} Ready
                    </div>
                    <div className="text-[11px] text-[#A7B4C5]">
                      {org.available ? 'Operational' : 'Unavailable'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-7 bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#334155]">
            <div className="flex items-center gap-2">
              <Siren className="w-4 h-4 text-[#D65353]" strokeWidth={1.75} />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                Current Incident Queue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('incident-management')}
              className="min-h-[44px] md:min-h-0 px-2 md:px-0 text-xs font-medium text-[#D97745] hover:text-[#F2BA9C] transition-colors whitespace-nowrap"
            >
              View All Incidents
            </button>
          </div>

          {incidents.length === 0 ? (
            <div className="mt-3 p-6 text-center bg-[#0D1726] border border-[#334155] rounded text-xs text-[#A7B4C5]">
              No incidents registered yet. Open Incidents to log an emergency.
            </div>
          ) : (
            <>
              {/* Mobile Incident Cards (<768px) */}
              <div className="md:hidden flex flex-col gap-2.5 mt-3">
                {incidents.slice(0, 6).map((inc) => {
                  const reqOrgs = (inc.requiredOrganizationIds ?? []).map(getOrgShortName);
                  return (
                    <div
                      key={inc.id}
                      className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                            {inc.id}
                          </span>
                          <span className="text-xs text-[#A7B4C5] truncate">{inc.type}</span>
                        </div>
                        <IncidentStatusBadge status={inc.status} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#F1F5F9] truncate">
                          {inc.location}
                        </span>
                        <PriorityBadge priority={inc.priority} />
                      </div>
                      <div className="text-[11px] text-[#A7B4C5] truncate">
                        {reqOrgs.length > 0 ? reqOrgs.join(', ') : 'Manual org review'}
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onSelectIncidentForDetails(inc.id)}
                          className="min-h-[44px] px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectIncidentForDispatch(inc.id)}
                          className="min-h-[44px] px-3 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554]"
                        >
                          Dispatch
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tablet & Desktop Table (>=768px) */}
              <div className="hidden md:block overflow-x-auto mt-2">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#26374D] border-b border-[#334155] text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                      <th className="py-2 px-3">Incident</th>
                      <th className="py-2 px-3">Location &amp; Agencies</th>
                      <th className="py-2 px-3">Priority</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#334155]/60 text-xs">
                    {incidents.slice(0, 6).map((inc) => {
                      const reqOrgs = (inc.requiredOrganizationIds ?? []).map(getOrgShortName);
                      return (
                        <tr key={inc.id} className="hover:bg-[#26374D]/50 transition-colors">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-[#F1F5F9] tabular-telemetry">
                              {inc.id}
                            </div>
                            <div className="text-[11px] text-[#A7B4C5]">{inc.type}</div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[240px]">
                            <div className="text-[#F1F5F9] truncate">{inc.location}</div>
                            <div className="text-[11px] text-[#A7B4C5] truncate">
                              {reqOrgs.length > 0 ? reqOrgs.join(', ') : 'Manual org review'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <PriorityBadge priority={inc.priority} />
                          </td>
                          <td className="py-2.5 px-3">
                            <IncidentStatusBadge status={inc.status} />
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectIncidentForDetails(inc.id)}
                                className="min-h-[36px] xl:min-h-0 px-2.5 py-1 rounded bg-[#26374D] border border-[#334155] text-[11px] font-medium text-[#F1F5F9] hover:bg-[#334155]/70"
                              >
                                Details
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectIncidentForDispatch(inc.id)}
                                className="min-h-[36px] xl:min-h-0 px-2.5 py-1 rounded bg-[#D97745] text-[#0D1726] text-[11px] font-semibold hover:bg-[#E38554]"
                              >
                                Dispatch
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
