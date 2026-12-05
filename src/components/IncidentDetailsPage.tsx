import { useState } from 'react';
import { ArrowLeft, Check, Copy, MapPin, Send } from 'lucide-react';
import type {
  DispatchRecord,
  Incident,
  IncidentStatus,
  Organization,
  ResponseUnit,
} from '../types';
import {
  VALID_INCIDENT_STATUSES,
  getRequiredOrganizationIds,
  isValidCoordinates,
} from '../lib/dispatchEngine';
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
      <div className="bg-[#171b27] border border-[#424754] rounded p-8 text-center">
        <p className="text-sm text-[#c2c6d6]">No incident selected.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 px-4 py-2 rounded bg-[#4d8eff] text-[#00285d] text-xs font-semibold"
        >
          Back to Incident Management
        </button>
      </div>
    );
  }

  const incidentDispatches = dispatches.filter((d) => d.incidentID === incident.id);
  const requiredOrgIds = getRequiredOrganizationIds(incident.type);
  const requiredOrgs = organizations.filter((o) => requiredOrgIds.includes(o.id));
  const currentStageIndex = PROGRESSION_STAGES.indexOf(incident.status);
  const hasValidCoords = isValidCoordinates(incident.longitude, incident.latitude);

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
    <div className="flex flex-col gap-3">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#adc6ff] hover:text-[#dee2f2] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Incident Management / {incident.id}</span>
          </button>
          <h1 className="font-display-plex text-[22px] font-semibold text-[#dee2f2]">
            {incident.type} — {incident.location}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <PriorityBadge priority={incident.priority} />
            <IncidentStatusBadge status={incident.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-[#171b27] border border-[#424754] rounded px-2.5 py-1.5">
            <label
              htmlFor="details-status-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]"
            >
              Status
            </label>
            <select
              id="details-status-select"
              disabled={updating}
              value={incident.status}
              onChange={(e) => handleStatusChange(e.target.value as IncidentStatus)}
              className="h-7 px-2 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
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
            className="h-10 px-4 rounded bg-[#4d8eff] text-[#00285d] text-xs font-semibold hover:bg-[#adc6ff] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Dispatch Center</span>
          </button>
        </div>
      </div>

      {statusError && (
        <div className="p-3 rounded bg-[#a40217]/30 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
          {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {/* 01. Incident Description */}
          <section className="bg-[#171b27] border border-[#424754] rounded p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#c2c6d6]">
                01. Incident Description
              </h2>
              <span className="text-[11px] font-semibold text-[#adc6ff] tabular-telemetry">
                {incident.id}
              </span>
            </div>
            <p className="text-sm text-[#dee2f2] leading-relaxed">{incident.description}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
              <div className="bg-[#1b1f2b] border border-[#424754] rounded p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                  Category
                </div>
                <div className="text-xs font-semibold text-[#dee2f2] mt-1">{incident.type}</div>
              </div>
              <div className="bg-[#1b1f2b] border border-[#424754] rounded p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                  Priority Level
                </div>
                <div className="text-xs font-semibold text-[#dee2f2] mt-1">{incident.priority}</div>
              </div>
              <div className="bg-[#1b1f2b] border border-[#424754] rounded p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                  Required Agencies
                </div>
                <div className="text-xs font-semibold text-[#dee2f2] mt-1 tabular-telemetry">
                  {requiredOrgs.length > 0 ? `${requiredOrgs.length} organizations` : 'Manual review'}
                </div>
              </div>
            </div>
          </section>

          {/* 02. Exact Geographical Location */}
          <section className="bg-[#171b27] border border-[#424754] rounded p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1">
                02. Exact Geographical Location
              </h2>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#dee2f2] tabular-telemetry">
                <MapPin className="w-4 h-4 text-[#adc6ff] shrink-0" />
                <span>
                  {hasValidCoords
                    ? `${incident.latitude.toFixed(4)}° N, ${incident.longitude.toFixed(4)}° E`
                    : 'No valid coordinates stored'}
                </span>
              </div>
              <div className="text-xs text-[#c2c6d6] mt-0.5">{incident.location}</div>
            </div>
            <button
              type="button"
              disabled={!hasValidCoords}
              onClick={handleCopyCoordinates}
              className="h-8 px-3 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#4edea3]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy GPS'}</span>
            </button>
          </section>

          {/* 03. Incident Status Progression */}
          <section className="bg-[#171b27] border border-[#424754] rounded p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#c2c6d6]">
                03. Incident Status Progression
              </h2>
              <span className="text-[11px] font-semibold text-[#4edea3]">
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
                    className={`p-2.5 rounded border text-left transition-colors ${
                      current
                        ? 'bg-[#4d8eff]/20 border-[#4d8eff] text-[#dee2f2]'
                        : completed
                        ? 'bg-[#00a572]/15 border-[#4edea3]/40 text-[#4edea3]'
                        : 'bg-[#1b1f2b] border-[#424754] text-[#c2c6d6] hover:bg-[#252a36]'
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider">
                      Step {idx + 1}
                    </div>
                    <div className="text-xs font-semibold mt-0.5">{stage}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 04. Dispatch History Log */}
          <section className="bg-[#171b27] border border-[#424754] rounded p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#c2c6d6]">
                04. Dispatch History Log
              </h2>
              <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
                {incidentDispatches.length} RECORDS
              </span>
            </div>

            {incidentDispatches.length === 0 ? (
              <div className="p-4 rounded bg-[#090e19] border border-[#424754] text-xs text-[#c2c6d6]">
                No dispatch records have been committed for {incident.id} yet.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {incidentDispatches.map((d) => (
                  <div
                    key={d.dispatchID}
                    className="bg-[#1b1f2b] border border-[#424754] rounded p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#adc6ff] tabular-telemetry">
                          {d.dispatchID}
                        </span>
                        <span className="text-xs font-semibold text-[#dee2f2]">
                          {d.unitID} · {d.organizationName}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#c2c6d6] mt-0.5">
                        {d.routeName} · {d.trafficLevel}
                      </div>
                    </div>
                    <div className="text-right tabular-telemetry">
                      <div className="text-xs font-semibold text-[#4edea3]">
                        {d.estimatedMinutes.toFixed(1)} min · {d.distanceKm.toFixed(2)} km
                      </div>
                      <div className="text-[11px] text-[#c2c6d6]">{d.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Tactical Map & Assigned Organizations / Units */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <section className="bg-[#171b27] border border-[#424754] rounded p-3.5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#c2c6d6]">
                05. Tactical Map — Incident Sector
              </h2>
              <span className="text-[11px] text-[#c2c6d6]">Demo Coordinates</span>
            </div>
            <TacticalMap
              incidents={[incident]}
              units={units}
              dispatches={incidentDispatches}
              selectedIncidentId={incident.id}
              heightClass="h-[260px]"
              compact
            />
          </section>

          <section className="bg-[#171b27] border border-[#424754] rounded p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#c2c6d6] mb-3">
              06. Required Organizations &amp; Assigned Units
            </h2>

            {requiredOrgs.length === 0 ? (
              <div className="p-3 rounded bg-[#090e19] border border-[#424754] text-xs text-[#c2c6d6]">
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
                      className="bg-[#1b1f2b] border border-[#424754] rounded p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[#dee2f2]">{org.name}</div>
                        <div className="text-[11px] text-[#c2c6d6]">{org.specialization}</div>
                      </div>
                      <div className="text-right tabular-telemetry">
                        {matchedDispatch ? (
                          <>
                            <div className="text-xs font-semibold text-[#4edea3]">
                              {matchedDispatch.unitID}
                            </div>
                            <div className="text-[11px] text-[#c2c6d6]">
                              ETA {matchedDispatch.estimatedMinutes.toFixed(1)}m
                            </div>
                          </>
                        ) : (
                          <span className="text-[11px] text-[#ffb4ad]">Pending Dispatch</span>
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
