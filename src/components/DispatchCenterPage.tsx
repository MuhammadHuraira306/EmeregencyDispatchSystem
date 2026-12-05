import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  RotateCcw,
  Route,
  Send,
  Truck,
} from 'lucide-react';
import {
  getOrganizationRouteColor,
  type AutoRouteEvaluationResponse,
  type DispatchAllocationInput,
  type DispatchRecord,
  type Incident,
  type MapboxTestResult,
  type PreviewRouteOverlay,
  type ResponseUnit,
} from '../types';
import { evaluateAutoDispatchRoutes } from '../api/client';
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
  onRefreshState: () => Promise<void>;
  onTestMapbox: () => Promise<MapboxTestResult>;
  justRegisteredIncidentId?: string | null;
}

export function DispatchCenterPage({
  incidents,
  units,
  dispatches,
  selectedIncidentId,
  onSelectIncident,
  onExecuteDispatch,
  onRefreshState,
  onTestMapbox,
  justRegisteredIncidentId = null,
}: DispatchCenterPageProps) {
  const activeIncident =
    incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0] ?? null;

  const [evaluation, setEvaluation] = useState<AutoRouteEvaluationResponse | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [overrideUnitByOrg, setOverrideUnitByOrg] = useState<Record<number, string>>({});
  const [dispatching, setDispatching] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);
  const [mapboxResult, setMapboxResult] = useState<MapboxTestResult | null>(null);
  const [testingMapbox, setTestingMapbox] = useState(false);

  const runAutoEvaluation = useCallback(
    async (incidentId: string, overrides: Record<number, string> = {}) => {
      setEvaluating(true);
      setEvaluationError(null);

      const overrideAllocations: DispatchAllocationInput[] = Object.entries(overrides)
        .filter(([, unitID]) => Boolean(unitID))
        .map(([orgID, unitID]) => ({
          organizationID: Number(orgID),
          unitID,
        }));

      try {
        const res = await evaluateAutoDispatchRoutes(incidentId, overrideAllocations);
        setEvaluation(res.evaluation);
      } catch (err) {
        setEvaluation(null);
        setEvaluationError(
          err instanceof Error
            ? err.message
            : 'Automatic route calculation failed. No route or ETA was fabricated.'
        );
      } finally {
        setEvaluating(false);
      }
    },
    []
  );

  // Immediately clear stale routes & trigger C++ automatic fastest-route calculation when incident or fleet changes
  useEffect(() => {
    setOverrideUnitByOrg({});
    setEvaluation(null);
    setEvaluationError(null);
    setDispatchError(null);
    setDispatchSuccess(null);

    if (!activeIncident) return;
    runAutoEvaluation(activeIncident.id, {});
  }, [activeIncident?.id, activeIncident?.status, units.length, dispatches.length, runAutoEvaluation]);

  async function handleSelectAlternativeUnit(orgID: number, unitID: string) {
    if (!activeIncident) return;
    const nextOverrides = { ...overrideUnitByOrg, [orgID]: unitID };
    setOverrideUnitByOrg(nextOverrides);
    setDispatchError(null);
    await runAutoEvaluation(activeIncident.id, nextOverrides);
  }

  async function handleResetToAutoFastest() {
    if (!activeIncident) return;
    setOverrideUnitByOrg({});
    setDispatchError(null);
    await runAutoEvaluation(activeIncident.id, {});
  }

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
    if (!activeIncident || !evaluation || !evaluation.canDispatch) return;
    setDispatchError(null);
    setDispatchSuccess(null);
    setDispatching(true);

    try {
      const allocations: DispatchAllocationInput[] = evaluation.selections
        .filter((s) => s.hasSelection && s.selectedUnitID)
        .map((s) => ({
          organizationID: s.organizationID,
          unitID: s.selectedUnitID,
        }));

      await onExecuteDispatch(activeIncident.id, allocations);
      setDispatchSuccess(
        `Dispatch committed for ${activeIncident.id}. Unit statuses, incident status, and Mapbox routes saved.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Dispatch failed. No unit was dispatched and no ETA was invented.';
      setDispatchError(msg);
      // If a unit became unavailable or state changed between preview and confirmation, refresh & recalculate
      await onRefreshState();
      await runAutoEvaluation(activeIncident.id, {});
    } finally {
      setDispatching(false);
    }
  }

  const selectedUnits = useMemo(
    () => (evaluation?.selections ?? []).filter((s) => s.hasSelection && s.route),
    [evaluation]
  );

  const previewRoutes = useMemo<PreviewRouteOverlay[]>(
    () =>
      selectedUnits.map((s) => ({
        unitID: s.selectedUnitID,
        organizationID: s.organizationID,
        organizationName: s.organizationName,
        route: s.route!,
      })),
    [selectedUnits]
  );

  const hasOperatorOverrides = Object.keys(overrideUnitByOrg).length > 0;
  const isNewlyRegistered = Boolean(
    activeIncident && justRegisteredIncidentId && justRegisteredIncidentId === activeIncident.id
  );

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

        <div className="flex flex-wrap items-center gap-2">
          {activeIncident && (
            <button
              type="button"
              onClick={() => runAutoEvaluation(activeIncident.id, overrideUnitByOrg)}
              disabled={evaluating}
              className="h-8 px-3 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#4edea3] ${evaluating ? 'animate-spin' : ''}`} />
              <span>{evaluating ? 'Calculating Routes...' : 'Recalculate Routes'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRunMapboxTest}
            disabled={testingMapbox}
            className="h-8 px-3 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Route className="w-3.5 h-3.5 text-[#adc6ff]" />
            <span>{testingMapbox ? 'Testing Mapbox...' : 'Test Mapbox Connection'}</span>
          </button>
        </div>
      </section>

      {isNewlyRegistered && !dispatchSuccess && (
        <div className="p-3 rounded border bg-[#4d8eff]/15 border-[#4d8eff]/45 text-xs text-[#adc6ff] flex items-center justify-between gap-3">
          <span>
            Incident <strong className="text-[#dee2f2]">{activeIncident?.id}</strong> registered.{' '}
            {evaluating
              ? 'Identifying required organizations and calculating fastest traffic-aware Mapbox routes...'
              : 'Fastest unit and road route selected by C++ engine per required organization. Review routes below and confirm dispatch.'}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4edea3] whitespace-nowrap">
            Preview Mode (Units Still Available)
          </span>
        </div>
      )}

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
        {/* Left: Required Organizations & Candidate Units */}
        <section className="lg:col-span-5 bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#424754]">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#adc6ff]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                REQUIRED AGENCIES &amp; CANDIDATE UNITS
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {hasOperatorOverrides && (
                <button
                  type="button"
                  onClick={handleResetToAutoFastest}
                  disabled={evaluating}
                  className="text-[11px] font-semibold text-[#adc6ff] hover:text-[#dee2f2] flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Auto-Pick Fastest</span>
                </button>
              )}
              {evaluation && (
                <span className="text-[11px] font-semibold text-[#adc6ff] tabular-telemetry">
                  {evaluation.requiredOrganizations.length} AGENCIES
                </span>
              )}
            </div>
          </div>

          {evaluating && (
            <div className="p-4 rounded bg-[#090e19] border border-[#424754] text-xs text-[#adc6ff] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Evaluating Mapbox driving-traffic routes across all eligible units via C++ engine...</span>
            </div>
          )}

          {evaluationError && (
            <div className="p-3 rounded bg-[#a40217]/25 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
              {evaluationError}
            </div>
          )}

          {!evaluating && evaluation && !evaluation.canDispatch && evaluation.errorMessage && (
            <div className="p-3 rounded bg-[#a40217]/25 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
              {evaluation.errorMessage}
            </div>
          )}

          {evaluation && evaluation.requiredOrganizations.length > 0 && (
            <div className="flex flex-col gap-3 overflow-y-auto max-h-[560px]">
              {evaluation.requiredOrganizations.map((req) => {
                const selection = evaluation.selections.find(
                  (s) => s.organizationID === req.organization.id
                );
                const orgColor = getOrganizationRouteColor(req.organization.id);
                const isOverridden = Boolean(overrideUnitByOrg[req.organization.id]);

                return (
                  <div
                    key={req.organization.id}
                    className="bg-[#1b1f2b] border border-[#424754] rounded p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: orgColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#dee2f2] truncate">
                            {req.organization.name}
                          </div>
                          <div className="text-[11px] text-[#c2c6d6] truncate">
                            {req.organization.specialization}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#4edea3] tabular-telemetry shrink-0">
                        {req.eligibleUnits.length} Eligible
                      </span>
                    </div>

                    {selection && (
                      <div
                        className={`px-2.5 py-1.5 rounded text-[11px] border ${
                          selection.hasSelection
                            ? 'bg-[#090e19] border-[#424754] text-[#c2c6d6]'
                            : 'bg-[#a40217]/20 border-[#ffb4ad]/40 text-[#ffb4ad]'
                        }`}
                      >
                        <span className="font-semibold text-[#dee2f2]">
                          {selection.hasSelection
                            ? isOverridden
                              ? 'Operator Override: '
                              : 'C++ Fastest Pick: '
                            : 'Unavailable: '}
                        </span>
                        <span>{selection.reason}</span>
                      </div>
                    )}

                    {req.eligibleUnits.length === 0 ? (
                      <div className="p-2 rounded bg-[#090e19] border border-[#424754] text-[11px] text-[#ffb4ad]">
                        No available unit with valid station coordinates for {req.organization.name}.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {req.eligibleUnits.map((unit) => {
                          const selected = selection?.selectedUnitID === unit.id;
                          const candRoute = evaluation.candidateRoutes[unit.id];
                          return (
                            <button
                              key={unit.id}
                              type="button"
                              disabled={evaluating || dispatching}
                              onClick={() =>
                                handleSelectAlternativeUnit(req.organization.id, unit.id)
                              }
                              className={`w-full p-2.5 rounded border text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-60 ${
                                selected
                                  ? 'bg-[#252a36] border-[#4d8eff]'
                                  : 'bg-[#090e19] border-[#424754] hover:bg-[#252a36]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-[#dee2f2] tabular-telemetry">
                                    {unit.id} · {unit.type}
                                  </span>
                                  {candRoute?.ok && candRoute.estimatedMinutes !== undefined && (
                                    <span
                                      className="text-[11px] font-semibold tabular-telemetry"
                                      style={{ color: orgColor }}
                                    >
                                      {candRoute.estimatedMinutes.toFixed(1)} min ·{' '}
                                      {candRoute.distanceKm?.toFixed(2)} km
                                    </span>
                                  )}
                                  {candRoute && !candRoute.ok && (
                                    <span className="text-[11px] text-[#ffb4ad]">
                                      No route
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#c2c6d6] tabular-telemetry">
                                  Station (Demo): {unit.latitude.toFixed(4)}° N,{' '}
                                  {unit.longitude.toFixed(4)}° E
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                  selected
                                    ? 'bg-[#4d8eff] text-[#00285d]'
                                    : 'bg-[#303541] text-[#dee2f2]'
                                }`}
                              >
                                {selected ? 'Selected' : 'Use Unit'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Map Route Preview, Route Information Panel & Dispatch Confirmation */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <section className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                ISLAMABAD AUTOMATIC ROUTE PREVIEW · MAPBOX DRIVING-TRAFFIC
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
              previewRoutes={previewRoutes}
              isCalculatingRoutes={evaluating}
              routeError={evaluationError}
              heightClass="h-[310px]"
              compact
            />
          </section>

          {/* Route Information Panel */}
          {evaluation && evaluation.selections.length > 0 && (
            <section
              className="bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-col gap-2.5"
              aria-label="Automatic Route Information Panel"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                  ROUTE SELECTION SUMMARY (C++ ENGINE)
                </h2>
                <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
                  {selectedUnits.length}/{evaluation.selections.length} READY
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#424754] text-[10px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                      <th className="py-1.5 px-2">ORGANIZATION</th>
                      <th className="py-1.5 px-2">SELECTED UNIT</th>
                      <th className="py-1.5 px-2">ETA</th>
                      <th className="py-1.5 px-2">DISTANCE</th>
                      <th className="py-1.5 px-2 text-right">ROUTE STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252a36]">
                    {evaluation.selections.map((sel) => {
                      const color = getOrganizationRouteColor(sel.organizationID);
                      return (
                        <tr key={sel.organizationID}>
                          <td className="py-2 px-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#dee2f2]">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <span>{sel.organizationName}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2 font-semibold text-[#adc6ff] tabular-telemetry">
                            {sel.hasSelection ? sel.selectedUnitID : '--'}
                          </td>
                          <td className="py-2 px-2 font-semibold text-[#4edea3] tabular-telemetry">
                            {sel.route ? `${sel.route.estimatedMinutes.toFixed(1)} min` : '--'}
                          </td>
                          <td className="py-2 px-2 text-[#dee2f2] tabular-telemetry">
                            {sel.route ? `${sel.route.distanceKm.toFixed(2)} km` : '--'}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <span
                              className={`text-[11px] font-semibold ${
                                sel.hasSelection ? 'text-[#4edea3]' : 'text-[#ffb4ad]'
                              }`}
                            >
                              {sel.hasSelection
                                ? sel.route?.routeName || 'Fastest Route Ready'
                                : sel.status === 'no_units'
                                ? 'No Available Unit'
                                : 'No Valid Route'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Confirmation Box */}
          <section className="bg-[#171b27] border border-[#424754] rounded p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#adc6ff]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
                  DISPATCH CONFIRMATION INTERFACE
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#4edea3] tabular-telemetry">
                {selectedUnits.length} UNITS QUEUED FOR CONFIRMATION
              </span>
            </div>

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
                  READY FOR ATOMIC COMMIT (NO UNITS DISPATCHED UNTIL CONFIRMED)
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {selectedUnits.length === 0 ? (
                    <span className="text-xs text-[#8c909f]">
                      {evaluating
                        ? 'Calculating candidate routes...'
                        : 'No dispatchable routes queued'}
                    </span>
                  ) : (
                    selectedUnits.map((sel) => (
                      <span
                        key={sel.selectedUnitID}
                        className="px-2.5 py-1 rounded bg-[#252a36] border text-xs font-semibold text-[#dee2f2] tabular-telemetry flex items-center gap-1.5"
                        style={{ borderColor: getOrganizationRouteColor(sel.organizationID) }}
                      >
                        <span>{sel.selectedUnitID}</span>
                        {sel.route && (
                          <span className="text-[11px] font-normal text-[#4edea3]">
                            {sel.route.distanceKm.toFixed(1)} km ·{' '}
                            {sel.route.estimatedMinutes.toFixed(1)}m
                          </span>
                        )}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!evaluation?.canDispatch || evaluating || dispatching}
                onClick={handleConfirmDispatch}
                className="h-10 px-5 rounded bg-[#a40217] text-[#dee2f2] border border-[#ffb4ad]/30 text-xs font-semibold uppercase tracking-wider hover:bg-[#c70a23] transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{dispatching ? 'Committing Dispatch...' : 'Confirm & Dispatch Units'}</span>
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
                    No dispatch records committed yet. Register an incident to preview fastest routes, then confirm dispatch.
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
