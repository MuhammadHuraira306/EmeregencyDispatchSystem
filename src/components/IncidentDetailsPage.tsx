import { useState } from 'react';
import { ArrowLeft, Building2, Check, Clock, Copy, MapPin, Send } from 'lucide-react';
import {
  hasFiniteGeoCoords,
  VALID_INCIDENT_STATUSES,
  type DispatchRecord,
  type Incident,
  type IncidentStatus,
  type Organization,
  type ResponseUnit,
} from '../types';
import { TacticalMap } from './TacticalMap';
import { IncidentStatusBadge, PriorityBadge } from './StatusBadge';

interface IncidentDetailsPageProps {
  incident: Incident | null;
  organizations: Organization[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  onBack: () => void;
  onUpdateStatus: (incidentId: string, status: IncidentStatus) => Promise<void>;
  onOpenDispatch: (incidentId: string) => void;
}

const PROGRESSION_STAGES: IncidentStatus[] = [
  'Reported',
  'Verified',
  'Dispatched',
  'Responding',
  'Resolved',
];

export function IncidentDetailsPage({
  incident,
  organizations,
  units,
  dispatches,
  onBack,
  onUpdateStatus,
  onOpenDispatch,
}: IncidentDetailsPageProps) {
  const [copied, setCopied] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  if (!incident) {
    return (
      <div className="bg-[#1C2B40] border border-[#334155] rounded p-8 text-center">
        <p className="text-sm text-[#A7B4C5]">No incident selected.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 min-h-[44px] px-4 py-2 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554]"
        >
          Back to Incidents
        </button>
      </div>
    );
  }

  const incidentDispatches = dispatches.filter((d) => d.incidentID === incident.id);
  const requiredOrgIds = incident.requiredOrganizationIds ?? [];
  const requiredOrgs = organizations.filter((o) => requiredOrgIds.includes(o.id));
  const currentStageIndex = PROGRESSION_STAGES.indexOf(incident.status);
  const hasValidCoords = hasFiniteGeoCoords(incident.longitude, incident.latitude);

  async function handleCopyCoordinates() {
    if (!hasValidCoords || !incident) return;
    try {
      await navigator.clipboard.writeText(
        `${incident.latitude.toFixed(6)}, ${incident.longitude.toFixed(6)}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
  }

  async function handleStatusChange(nextStatus: IncidentStatus) {
    if (!incident) return;
    setStatusError(null);
    setUpdating(true);
    try {
      await onUpdateStatus(incident.id, nextStatus);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] xl:min-h-0 inline-flex items-center gap-1.5 text-xs font-medium text-[#A7B4C5] hover:text-[#F1F5F9] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="tabular-telemetry">Incidents / {incident.id}</span>
          </button>
          <h1 className="text-lg sm:text-xl font-semibold text-[#F1F5F9]">
            {incident.type} — {incident.location}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <PriorityBadge priority={incident.priority} />
            <IncidentStatusBadge status={incident.status} />
          </div>
        </div>

        <div className="flex flex-col xs:flex-row xs:flex-wrap items-stretch xs:items-center gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2 bg-[#1C2B40] border border-[#334155] rounded px-3 py-1.5 min-h-[44px] xl:min-h-0">
            <label
              htmlFor="details-status-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]"
            >
              Status
            </label>
            <select
              id="details-status-select"
              disabled={updating}
              value={incident.status}
              onChange={(e) => handleStatusChange(e.target.value as IncidentStatus)}
              className="h-9 xl:h-7 px-2 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
            >
              {VALID_INCIDENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onOpenDispatch(incident.id)}
            className="min-h-[44px] xl:h-10 px-4 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Open Dispatch Center</span>
          </button>
        </div>
      </div>

      {statusError && (
        <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8]">
          {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Column */}
        <div className="xl:col-span-7 flex flex-col gap-4">
          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A7B4C5]">
                01. Incident Description
              </h2>
              <span className="text-[11px] font-semibold text-[#F1F5F9] tabular-telemetry">
                {incident.id}
              </span>
            </div>
            <p className="text-sm text-[#F1F5F9] leading-relaxed">{incident.description}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
              <div className="bg-[#111C2D] border border-[#334155] rounded p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                  Category
                </div>
                <div className="text-xs font-semibold text-[#F1F5F9] mt-1">{incident.type}</div>
              </div>
              <div className="bg-[#111C2D] border border-[#334155] rounded p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                  Priority Level
                </div>
                <div className="text-xs font-semibold text-[#F1F5F9] mt-1">{incident.priority}</div>
              </div>
              <div className="bg-[#111C2D] border border-[#334155] rounded p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                  Required Agencies
                </div>
                <div className="text-xs font-semibold text-[#F1F5F9] mt-1 tabular-telemetry">
                  {requiredOrgs.length > 0 ? `${requiredOrgs.length} organizations` : 'Manual review'}
                </div>
              </div>
            </div>
          </section>

          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4 flex flex-col xs:flex-row xs:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1">
                02. Exact Geographical Location
              </h2>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                <MapPin className="w-4 h-4 text-[#D65353] shrink-0" strokeWidth={1.75} />
                <span>
                  {hasValidCoords
                    ? `${incident.latitude.toFixed(4)}° N, ${incident.longitude.toFixed(4)}° E`
                    : 'No valid coordinates stored'}
                </span>
              </div>
              <div className="text-xs text-[#A7B4C5] mt-0.5 truncate">{incident.location}</div>
            </div>
            <button
              type="button"
              disabled={!hasValidCoords}
              onClick={handleCopyCoordinates}
              className="min-h-[44px] xl:h-8 px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#299D78]" strokeWidth={1.75} />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#A7B4C5]" strokeWidth={1.75} />
              )}
              <span>{copied ? 'Copied' : 'Copy GPS'}</span>
            </button>
          </section>

          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A7B4C5]">
                03. Incident Status Progression
              </h2>
              <span className="text-[11px] font-medium text-[#7CE0BF] tabular-telemetry">
                {incident.status === 'Cancelled'
                  ? 'CANCELLED'
                  : `STAGE ${Math.max(1, currentStageIndex + 1)} OF ${PROGRESSION_STAGES.length}`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {PROGRESSION_STAGES.map((stage, idx) => {
                const completed =
                  incident.status !== 'Cancelled' &&
                  currentStageIndex >= 0 &&
                  idx <= currentStageIndex;
                const current = incident.status === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    disabled={updating}
                    onClick={() => handleStatusChange(stage)}
                    className={`min-h-[48px] p-2.5 rounded border text-left transition-colors ${
                      current
                        ? 'bg-[#D97745]/20 border-[#D97745] text-[#F1F5F9]'
                        : completed
                        ? 'bg-[#299D78]/15 border-[#299D78]/45 text-[#7CE0BF]'
                        : 'bg-[#111C2D] border-[#334155] text-[#A7B4C5] hover:bg-[#26374D]'
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider tabular-telemetry">
                      Step {idx + 1}
                    </div>
                    <div className="text-xs font-semibold mt-0.5">{stage}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[#A7B4C5]" strokeWidth={1.75} />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A7B4C5]">
                  04. Dispatch History Log
                </h2>
              </div>
              <span className="text-[11px] text-[#A7B4C5] tabular-telemetry">
                {incidentDispatches.length} Record{incidentDispatches.length === 1 ? '' : 's'}
              </span>
            </div>

            {incidentDispatches.length === 0 ? (
              <div className="p-4 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#A7B4C5]">
                No dispatch records have been committed for {incident.id} yet.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {incidentDispatches.map((d) => (
                  <div
                    key={d.dispatchID}
                    className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                          {d.dispatchID}
                        </span>
                        <span className="text-xs font-medium text-[#F1F5F9]">
                          {d.unitID} · {d.organizationName}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A7B4C5] mt-0.5 truncate">
                        {d.routeName} · {d.trafficLevel}
                      </div>
                    </div>
                    <div className="text-right tabular-telemetry shrink-0">
                      <div className="text-xs font-semibold text-[#7CE0BF]">
                        {d.estimatedMinutes.toFixed(1)} min · {d.distanceKm.toFixed(2)} km
                      </div>
                      <div className="text-[11px] text-[#A7B4C5]">{d.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A7B4C5]">
                05. Tactical Map — Incident Sector
              </h2>
              <span className="text-[11px] text-[#A7B4C5]">Seed Coordinates</span>
            </div>
            <TacticalMap
              incidents={[incident]}
              units={units}
              dispatches={incidentDispatches}
              selectedIncidentId={incident.id}
              heightClass="h-[280px]"
              compact
            />
          </section>

          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
            <div className="flex items-center gap-2 mb-3">
              <Building2 className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A7B4C5]">
                06. Required Organizations &amp; Assigned Units
              </h2>
            </div>

            {requiredOrgs.length === 0 ? (
              <div className="p-3 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#A7B4C5]">
                Category "{incident.type}" does not match an automatic multi-agency rule.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {requiredOrgs.map((org) => {
                  const matchedDispatch = incidentDispatches.find(
                    (d) => d.organizationID === org.id
                  );
                  return (
                    <div
                      key={org.id}
                      className="bg-[#111C2D] border border-[#334155] rounded p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F1F5F9] truncate">{org.name}</div>
                        <div className="text-[11px] text-[#A7B4C5] truncate">{org.specialization}</div>
                      </div>
                      <div className="text-right tabular-telemetry shrink-0">
                        {matchedDispatch ? (
                          <>
                            <div className="text-xs font-semibold text-[#7CE0BF]">
                              {matchedDispatch.unitID}
                            </div>
                            <div className="text-[11px] text-[#A7B4C5]">
                              ETA {matchedDispatch.estimatedMinutes.toFixed(1)}m
                            </div>
                          </>
                        ) : (
                          <span className="text-[11px] text-[#EED091]">Pending Dispatch</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
