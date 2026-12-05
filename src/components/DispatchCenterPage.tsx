import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Radio,
  Route,
  Send,
  Truck,
} from 'lucide-react';
import type {
  DispatchPlanResponse,
  DispatchRecord,
  Incident,
  MapboxTestResult,
  ResponseUnit,
  RouteGeometryInfo,
} from '../types';
import { fetchDispatchPlan } from '../api/client';
import type { DispatchAllocationInput } from '../lib/dispatchEngine';
import { TacticalMap } from './TacticalMap';
import { IncidentStatusBadge, PriorityBadge } from './StatusBadge';

interface DispatchCenterPageProps {
  incidents: Incident[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  onExecuteDispatch: (
    incidentId: string,
    allocations: DispatchAllocationInput[]
  ) => Promise<void>;
  onTestMapbox: () => Promise<MapboxTestResult>;
}

export function DispatchCenterPage({
  incidents,
  units,
  dispatches,
  selectedIncidentId,
  onSelectIncident,
  onExecuteDispatch,
  onTestMapbox,
}: DispatchCenterPageProps) {
  const activeIncident =
    incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0] ?? null;

  const [plan, setPlan] = useState<DispatchPlanResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [selectedUnitByOrg, setSelectedUnitByOrg] = useState<Record<number, string>>({});
  const [dispatching, setDispatching] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);
  const [mapboxResult, setMapboxResult] = useState<MapboxTestResult | null>(null);
  const [testingMapbox, setTestingMapbox] = useState(false);
  const [previewRoutes, setPreviewRoutes] = useState<Record<string, RouteGeometryInfo>>({});

  useEffect(() => {
    if (!activeIncident) {
      setPlan(null);
      return;
    }
    let cancelled = false;
    setPlanLoading(true);
    setPlanError(null);
    setDispatchError(null);
    setDispatchSuccess(null);

    fetchDispatchPlan(activeIncident.id)
      .then((res) => {
        if (cancelled) return;
        setPlan(res);
        // Default each required organization to first eligible unit (automatic allocation)
        const defaults: Record<number, string> = {};
        for (const req of res.requiredOrganizations) {
          if (req.eligibleUnits.length > 0) {
            defaults[req.organization.id] = req.eligibleUnits[0].id;
          }
        }
        setSelectedUnitByOrg(defaults);
      })
      .catch((err) => {
        if (cancelled) return;
        setPlanError(err instanceof Error ? err.message : 'Failed to load dispatch plan.');
      })
      .finally(() => {
        if (!cancelled) setPlanLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeIncident?.id, incidents, units, dispatches]);

  async function handleRunMapboxTest() {
    setTestingMapbox(true);
    try {
      const result = await onTestMapbox();
      setMapboxResult(result);
    } catch (err) {
      setMapboxResult({
        configured: false,
        connected: false,
        message: err instanceof Error ? err.message : 'Mapbox connection test failed.',
      });
    } finally {
      setTestingMapbox(false);
    }
  }

  async function handleConfirmDispatch() {
    if (!activeIncident || !plan || !plan.canDispatch) return;
    setDispatchError(null);
    setDispatchSuccess(null);
    setDispatching(true);

    try {
      const allocations: DispatchAllocationInput[] = plan.requiredOrganizations.map((req) => ({
        organizationID: req.organization.id,
        unitID: selectedUnitByOrg[req.organization.id],
      }));
      await onExecuteDispatch(activeIncident.id, allocations);
      setDispatchSuccess(
        `Dispatch committed for ${activeIncident.id}. Unit statuses and routes saved.`
      );
    } catch (err) {
      setDispatchError(
        err instanceof Error
          ? err.message
          : 'Dispatch failed. No unit was dispatched and no ETA was invented.'
      );
    } finally {
      setDispatching(false);
    }
  }

  const previewUnitIds = Object.values(selectedUnitByOrg).filter(Boolean);

  return (
    <div className="flex flex-col gap-3">
      {/* Top Selected Incident Banner */}
      <section className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="dispatch-incident-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]"
            >
              SELECTED INCIDENT:
            </label>
            <select
              id="dispatch-incident-select"
              value={activeIncident?.id ?? ''}
              onChange={(e) => onSelectIncident(e.target.value)}
              className="h-8 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs font-semibold text-[#dee2f2] tabular-telemetry focus:outline-none focus:border-[#4d8eff]"
            >
              {incidents.length === 0 ? (
                <option value="">No incidents registered</option>
              ) : (
                incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.id} · {inc.type} · {inc.location}
                  </option>
                ))
              )}
            </select>
          </div>
          {activeIncident && (
            <div className="flex items-center gap-2">
              <PriorityBadge priority={activeIncident.priority} />
              <IncidentStatusBadge status={activeIncident.status} />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleRunMapboxTest}
          disabled={testingMapbox}
          className="h-8 px-3 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 whitespace-nowrap"
        >
          <Route className="w-3.5 h-3.5 text-[#adc6ff]" />
          <span>{testingMapbox ? 'Testing Mapbox...' : 'Test Mapbox Connection'}</span>
        </button>
      </section>

      {mapboxResult && (
        <div
          className={`p-3 rounded border text-xs flex items-center gap-2 ${
            mapboxResult.connected
              ? 'bg-[#00a572]/15 border-[#4edea3]/40 text-[#4edea3]'
              : 'bg-[#a40217]/25 border-[#ffb4ad]/40 text-[#ffb4ad]'
          }`}
        >
          {mapboxResult.connected ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{mapboxResult.message}</span>
        </div>
      )}

      {/* Main Dispatch Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Left: Required Organizations & Available Units */}
        <section className="lg:col-span-5 bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#424754]">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#adc6ff]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                REQUIRED AGENCIES &amp; AVAILABLE UNITS
              </h2>
            </div>
            {plan && (
              <span className="text-[11px] font-semibold text-[#adc6ff] tabular-telemetry">
                {plan.requiredOrganizations.length} AGENCIES
              </span>
            )}
          </div>

          {planLoading && (
            <div className="p-4 text-xs text-[#c2c6d6]">Evaluating organization rules...</div>
          )}

          {planError && (
            <div className="p-3 rounded bg-[#a40217]/25 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
              {planError}
            </div>
          )}

          {!planLoading && plan && !plan.canDispatch && (
            <div className="p-3 rounded bg-[#a40217]/25 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
              {plan.reason}
            </div>
          )}

          {!planLoading && plan && plan.requiredOrganizations.length > 0 && (
            <div className="flex flex-col gap-3 overflow-y-auto max-h-[520px]">
              {plan.requiredOrganizations.map((req) => (
                <div
                  key={req.organization.id}
                  className="bg-[#1b1f2b] border border-[#424754] rounded p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#dee2f2]">
                        {req.organization.name}
                      </div>
                      <div className="text-[11px] text-[#c2c6d6]">
                        {req.organization.specialization}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#4edea3] tabular-telemetry">
                      {req.eligibleUnits.length} Eligible
                    </span>
                  </div>

                  {req.eligibleUnits.length === 0 ? (
                    <div className="p-2 rounded bg-[#090e19] border border-[#424754] text-[11px] text-[#ffb4ad]">
                      No available unit for {req.organization.name}.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {req.eligibleUnits.map((unit) => {
                        const selected = selectedUnitByOrg[req.organization.id] === unit.id;
                        return (
                          <button
                            key={unit.id}
                            type="button"
                            onClick={() =>
                              setSelectedUnitByOrg((prev) => ({
                                ...prev,
                                [req.organization.id]: unit.id,
                              }))
                            }
                            className={`w-full p-2.5 rounded border text-left flex items-center justify-between gap-2 transition-colors ${
                              selected
                                ? 'bg-[#252a36] border-[#4d8eff]'
                                : 'bg-[#090e19] border-[#424754] hover:bg-[#252a36]'
                            }`}
                          >
                            <div>
                              <div className="text-xs font-semibold text-[#dee2f2] tabular-telemetry">
                                {unit.id} · {unit.type}
                              </div>
                              <div className="text-[11px] text-[#c2c6d6] tabular-telemetry">
                                Demo Coord: {unit.latitude.toFixed(4)}° N, {unit.longitude.toFixed(4)}° E
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                                selected
                                  ? 'bg-[#4d8eff] text-[#00285d]'
                                  : 'bg-[#303541] text-[#dee2f2]'
                              }`}
                            >
                              {selected ? 'Selected' : 'Select Unit'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Map Route Preview & Dispatch Confirmation */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <section className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                ISLAMABAD ROUTE PREVIEW · MAPBOX DRIVING-TRAFFIC
              </span>
              {activeIncident && (
                <span className="text-[11px] text-[#c2c6d6] tabular-telemetry flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#ffb4ad]" />
                  {activeIncident.latitude.toFixed(4)}° N, {activeIncident.longitude.toFixed(4)}° E
                </span>
              )}
            </div>

            <TacticalMap
              incidents={activeIncident ? [activeIncident] : []}
              units={units}
              dispatches={dispatches}
              selectedIncidentId={activeIncident?.id ?? null}
              previewUnitIds={plan?.canDispatch ? previewUnitIds : []}
              onPreviewRoutesChange={setPreviewRoutes}
              heightClass="h-[300px]"
              compact
            />
          </section>

          <section className="bg-[#171b27] border border-[#424754] rounded p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#adc6ff]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                  DISPATCH CONFIRMATION INTERFACE
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#4edea3] tabular-telemetry">
                {previewUnitIds.length} UNITS SELECTED
              </span>
            </div>

            {plan && !plan.mapboxConfigured && (
              <div className="p-2.5 rounded bg-[#252a36] border border-[#424754] text-xs text-[#ffb4ad]">
                MAPBOX_TOKEN is not configured on the server. Attempting dispatch will safely abort without marking any unit dispatched or inventing ETAs.
              </div>
            )}

            {dispatchError && (
              <div className="p-3 rounded bg-[#a40217]/30 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
                {dispatchError}
              </div>
            )}

            {dispatchSuccess && (
              <div className="p-3 rounded bg-[#00a572]/20 border border-[#4edea3]/40 text-xs text-[#4edea3]">
                {dispatchSuccess}
              </div>
            )}

            <div className="bg-[#090e19] border border-[#424754] rounded p-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                  ASSIGNED UNITS QUEUE
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {previewUnitIds.length === 0 ? (
                    <span className="text-xs text-[#8c909f]">No units queued</span>
                  ) : (
                    previewUnitIds.map((uId) => {
                      const preview = previewRoutes[uId];
                      return (
                        <span
                          key={uId}
                          className="px-2.5 py-1 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] tabular-telemetry flex items-center gap-1.5"
                        >
                          <span>{uId}</span>
                          {preview && (
                            <span className="text-[11px] font-normal text-[#4edea3]">
                              {preview.distanceKm.toFixed(1)} km · {preview.estimatedMinutes.toFixed(1)}m
                            </span>
                          )}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!plan?.canDispatch || dispatching}
                onClick={handleConfirmDispatch}
                className="h-10 px-5 rounded bg-[#a40217] text-[#dee2f2] border border-[#ffb4ad]/30 text-xs font-semibold uppercase tracking-wider hover:bg-[#c70a23] transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{dispatching ? 'Routing via Mapbox...' : 'Confirm & Dispatch Units'}</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Dispatch History Log */}
      <section className="bg-[#171b27] border border-[#424754] rounded p-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-[#424754]">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
            DISPATCH HISTORY LOG (data/dispatches.txt)
          </h2>
          <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
            {dispatches.length} RECORDS
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#424754] text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                <th className="py-2 px-2">DISPATCH ID</th>
                <th className="py-2 px-2">INCIDENT</th>
                <th className="py-2 px-2">UNIT</th>
                <th className="py-2 px-2">ORGANIZATION</th>
                <th className="py-2 px-2">SELECTED ROUTE</th>
                <th className="py-2 px-2">DISTANCE</th>
                <th className="py-2 px-2">ETA</th>
                <th className="py-2 px-2 text-right">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252a36] text-xs">
              {dispatches.map((d) => (
                <tr key={d.dispatchID} className="hover:bg-[#1b1f2b]">
                  <td className="py-2 px-2 font-semibold text-[#adc6ff] tabular-telemetry">
                    {d.dispatchID}
                  </td>
                  <td className="py-2 px-2 text-[#dee2f2] tabular-telemetry">{d.incidentID}</td>
                  <td className="py-2 px-2 font-semibold text-[#4edea3] tabular-telemetry">
                    {d.unitID}
                  </td>
                  <td className="py-2 px-2 text-[#dee2f2]">{d.organizationName}</td>
                  <td className="py-2 px-2 text-[#c2c6d6]">{d.routeName}</td>
                  <td className="py-2 px-2 text-[#dee2f2] tabular-telemetry">
                    {d.distanceKm.toFixed(2)} km
                  </td>
                  <td className="py-2 px-2 text-[#4edea3] tabular-telemetry">
                    {d.estimatedMinutes.toFixed(1)} min
                  </td>
                  <td className="py-2 px-2 text-right text-[#adc6ff] font-semibold">
                    {d.status}
                  </td>
                </tr>
              ))}
              {dispatches.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-xs text-[#c2c6d6]">
                    No dispatch records committed yet. Select an incident and confirm dispatch with a valid Mapbox token.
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
