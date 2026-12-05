import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  MapPin,
  Maximize2,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Route,
  Send,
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

type MobileSheetMode = 'collapsed' | 'details' | 'expanded';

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
  const [dispatchSuccess, setDispatchSuccess] = useState<{
    incidentId: string;
    message: string;
  } | null>(null);
  const [mapboxResult, setMapboxResult] = useState<MapboxTestResult | null>(null);
  const [testingMapbox, setTestingMapbox] = useState(false);

  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [mobileSheetMode, setMobileSheetMode] = useState<MobileSheetMode>('details');

  const evalRequestIdRef = useRef(0);
  const prevIncidentIdRef = useRef<string | null>(null);
  const overrideUnitByOrgRef = useRef<Record<number, string>>({});
  const touchStartYRef = useRef<number | null>(null);
  const touchDeltaYRef = useRef(0);
  overrideUnitByOrgRef.current = overrideUnitByOrg;

  const unitsSignature = useMemo(
    () =>
      units
        .map((u) => `${u.id}:${u.organizationID}:${u.status}:${u.longitude}:${u.latitude}`)
        .join('|'),
    [units]
  );

  const activeIncidentDispatches = useMemo(
    () =>
      activeIncident
        ? dispatches.filter(
            (d) =>
              d.incidentID === activeIncident.id &&
              d.status !== 'Cancelled' &&
              d.status !== 'Resolved'
          )
        : [],
    [activeIncident, dispatches]
  );

  const incidentDispatches = useMemo(
    () => (activeIncident ? dispatches.filter((d) => d.incidentID === activeIncident.id) : []),
    [activeIncident, dispatches]
  );

  const isIncidentDispatchable = Boolean(
    activeIncident &&
      activeIncident.status !== 'Dispatched' &&
      activeIncident.status !== 'Responding' &&
      activeIncident.status !== 'Resolved' &&
      activeIncident.status !== 'Cancelled' &&
      activeIncidentDispatches.length === 0
  );

  const runAutoEvaluation = useCallback(
    async (incidentId: string, overrides: Record<number, string> = {}) => {
      const requestId = ++evalRequestIdRef.current;
      setEvaluating(true);
      setEvaluation(null);
      setEvaluationError(null);

      const overrideAllocations: DispatchAllocationInput[] = Object.entries(overrides)
        .filter(([, unitID]) => Boolean(unitID))
        .map(([orgID, unitID]) => ({
          organizationID: Number(orgID),
          unitID,
        }));

      try {
        const res = await evaluateAutoDispatchRoutes(incidentId, overrideAllocations);
        if (evalRequestIdRef.current !== requestId) return;
        setEvaluation(res.evaluation);
      } catch (err) {
        if (evalRequestIdRef.current !== requestId) return;
        setEvaluation(null);
        setEvaluationError(
          err instanceof Error
            ? err.message
            : 'Automatic route calculation failed. No route or ETA was fabricated.'
        );
      } finally {
        if (evalRequestIdRef.current === requestId) {
          setEvaluating(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      evalRequestIdRef.current += 1;
    };
  }, []);

  // Clear obsolete previews and trigger C++ route evaluation when incident or relevant unit data changes
  useEffect(() => {
    const currentIncidentId = activeIncident?.id ?? null;
    const incidentChanged = prevIncidentIdRef.current !== currentIncidentId;
    prevIncidentIdRef.current = currentIncidentId;

    if (incidentChanged) {
      setOverrideUnitByOrg({});
      setDispatchError(null);
      setDispatchSuccess(null);
    }

    if (!activeIncident || !isIncidentDispatchable) {
      evalRequestIdRef.current += 1;
      setOverrideUnitByOrg({});
      setEvaluating(false);
      setEvaluation(null);
      setEvaluationError(null);
      return;
    }

    let nextOverrides: Record<number, string> = {};
    if (!incidentChanged) {
      const currentOverrides = overrideUnitByOrgRef.current;
      let overridesChanged = false;
      for (const [orgIdStr, unitId] of Object.entries(currentOverrides)) {
        const unit = units.find((u) => u.id === unitId);
        if (unit && unit.status === 'Available') {
          nextOverrides[Number(orgIdStr)] = unitId;
        } else {
          overridesChanged = true;
        }
      }
      if (overridesChanged) {
        setOverrideUnitByOrg(nextOverrides);
      }
    }

    runAutoEvaluation(activeIncident.id, nextOverrides);
  }, [
    activeIncident?.id,
    activeIncident?.type,
    activeIncident?.longitude,
    activeIncident?.latitude,
    isIncidentDispatchable,
    unitsSignature,
    runAutoEvaluation,
  ]);

  async function handleSelectAlternativeUnit(orgID: number, unitID: string) {
    if (!activeIncident || !isIncidentDispatchable) return;
    const nextOverrides = { ...overrideUnitByOrg, [orgID]: unitID };
    setOverrideUnitByOrg(nextOverrides);
    setDispatchError(null);
    await runAutoEvaluation(activeIncident.id, nextOverrides);
  }

  async function handleResetToAutoFastest() {
    if (!activeIncident || !isIncidentDispatchable) return;
    setOverrideUnitByOrg({});
    setDispatchError(null);
    await runAutoEvaluation(activeIncident.id, {});
  }

  async function handleManualRecalculate() {
    if (!activeIncident || !isIncidentDispatchable) return;
    setDispatchError(null);
    await runAutoEvaluation(activeIncident.id, overrideUnitByOrg);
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
    if (!activeIncident || !isIncidentDispatchable || !evaluation || !evaluation.canDispatch) return;
    const targetIncidentId = activeIncident.id;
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

      await onExecuteDispatch(targetIncidentId, allocations);
      setDispatchSuccess({
        incidentId: targetIncidentId,
        message: `Dispatch committed for ${targetIncidentId}. Unit statuses, incident status, and Mapbox routes saved.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Dispatch failed. No unit was dispatched and no ETA was invented.';
      setDispatchError(msg);
      await onRefreshState();
    } finally {
      setDispatching(false);
    }
  }

  function handleSheetTouchStart(e: React.TouchEvent) {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    touchDeltaYRef.current = 0;
  }

  function handleSheetTouchMove(e: React.TouchEvent) {
    if (touchStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
    touchDeltaYRef.current = currentY - touchStartYRef.current;
  }

  function handleSheetTouchEnd() {
    const delta = touchDeltaYRef.current;
    touchStartYRef.current = null;
    touchDeltaYRef.current = 0;

    if (delta < -32) {
      setMobileSheetMode((prev) => (prev === 'collapsed' ? 'details' : 'expanded'));
    } else if (delta > 32) {
      setMobileSheetMode((prev) => (prev === 'expanded' ? 'details' : 'collapsed'));
    }
  }

  function handleStepSheetUp() {
    setMobileSheetMode((prev) => (prev === 'collapsed' ? 'details' : 'expanded'));
  }

  function handleStepSheetDown() {
    setMobileSheetMode((prev) => (prev === 'expanded' ? 'details' : 'collapsed'));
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
  const visibleDispatchSuccess =
    dispatchSuccess && activeIncident && dispatchSuccess.incidentId === activeIncident.id
      ? dispatchSuccess.message
      : null;
  const isNewlyRegistered = Boolean(
    activeIncident &&
      isIncidentDispatchable &&
      justRegisteredIncidentId &&
      justRegisteredIncidentId === activeIncident.id
  );

  const routeEvalStatus = useMemo(() => {
    if (!activeIncident) return { label: 'No Incident Selected', tone: 'muted' as const };
    if (!isIncidentDispatchable) return { label: `Status: ${activeIncident.status}`, tone: 'success' as const };
    if (evaluating) return { label: 'Evaluating Routes', tone: 'accent' as const };
    if (evaluationError) return { label: 'Route Error', tone: 'critical' as const };
    if (evaluation && !evaluation.canDispatch) return { label: 'Partial / Blocked', tone: 'critical' as const };
    if (evaluation?.canDispatch) return { label: 'Routes Ready', tone: 'success' as const };
    return { label: 'Pending Evaluation', tone: 'muted' as const };
  }, [activeIncident, isIncidentDispatchable, evaluating, evaluationError, evaluation]);

  const evalStatusBadgeClass =
    routeEvalStatus.tone === 'success'
      ? 'bg-[#299D78]/15 border-[#299D78]/45 text-[#7CE0BF]'
      : routeEvalStatus.tone === 'accent'
      ? 'bg-[#D97745]/15 border-[#D97745]/45 text-[#F2BA9C]'
      : routeEvalStatus.tone === 'critical'
      ? 'bg-[#D65353]/15 border-[#D65353]/45 text-[#F5B8B8]'
      : 'bg-[#26374D] border-[#334155] text-[#A7B4C5]';

  return (
    <div className="flex flex-col gap-3.5 md:gap-4">
      {/* Top Incident Context & Control Strip */}
      <section className="bg-[#1C2B40] border border-[#334155] rounded p-3 md:p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 md:gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0 flex-1">
          <div className="flex flex-col xs:flex-row xs:items-center gap-1.5 xs:gap-2 min-w-0 flex-1">
            <label
              htmlFor="dispatch-incident-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] whitespace-nowrap shrink-0"
            >
              Active Incident
            </label>
            <select
              id="dispatch-incident-select"
              value={activeIncident?.id ?? ''}
              onChange={(e) => onSelectIncident(e.target.value)}
              className="h-11 xl:h-8 px-2.5 bg-[#0D1726] border border-[#334155] rounded text-xs font-medium text-[#F1F5F9] tabular-telemetry focus:outline-none focus:border-[#D97745] w-full sm:max-w-md min-w-0"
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
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <PriorityBadge priority={activeIncident.priority} />
              <IncidentStatusBadge status={activeIncident.status} />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          {activeIncident && (
            <button
              type="button"
              onClick={handleManualRecalculate}
              disabled={evaluating || !isIncidentDispatchable}
              className="min-h-[44px] xl:min-h-[32px] xl:h-8 px-2.5 sm:px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#7CE0BF] shrink-0 ${evaluating ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              <span className="truncate">{evaluating ? 'Calculating...' : 'Recalculate'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRunMapboxTest}
            disabled={testingMapbox}
            className={`${
              activeIncident ? '' : 'col-span-2'
            } min-h-[44px] xl:min-h-[32px] xl:h-8 px-2.5 sm:px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50`}
          >
            <Route className="w-3.5 h-3.5 text-[#A7B4C5] shrink-0" strokeWidth={1.75} />
            <span className="truncate">{testingMapbox ? 'Testing...' : 'Test Mapbox'}</span>
          </button>
        </div>
      </section>

      {isNewlyRegistered && !visibleDispatchSuccess && (
        <div className="px-3.5 py-2.5 rounded border bg-[#1C2B40] border-[#D97745]/50 text-xs text-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
          <span>
            Incident <strong className="tabular-telemetry">{activeIncident?.id}</strong> registered.{' '}
            <span className="text-[#A7B4C5]">
              {evaluating
                ? 'Identifying required organizations and evaluating fastest Mapbox driving-traffic routes...'
                : 'Fastest eligible unit and road route selected per required organization. Review routes below and confirm dispatch.'}
            </span>
          </span>
          <span className="text-[11px] font-medium text-[#7CE0BF] whitespace-nowrap">
            Preview Mode · Units Available
          </span>
        </div>
      )}

      {mapboxResult && (
        <div
          className={`px-3.5 py-2.5 rounded border text-xs flex items-center gap-2 ${
            mapboxResult.connected
              ? 'bg-[#299D78]/15 border-[#299D78]/50 text-[#8AE6C7]'
              : 'bg-[#D65353]/15 border-[#D65353]/50 text-[#F5B8B8]'
          }`}
        >
          {mapboxResult.connected ? (
            <CheckCircle2 className="w-4 h-4 text-[#299D78] shrink-0" strokeWidth={1.75} />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#D65353] shrink-0" strokeWidth={1.75} />
          )}
          <span>{mapboxResult.message}</span>
        </div>
      )}

      {/* Priority Dispatch Workspace: Dominant Map & Route Summary + Mobile Bottom Sheet / Desktop Right Column */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Dominant Column (8 cols on desktop, full width on mobile/tablet) */}
        <div className="xl:col-span-8 flex flex-col gap-3 md:gap-4 min-w-0">
          <section className="bg-[#1C2B40] border border-[#334155] rounded p-3 md:p-4 flex flex-col gap-2.5 md:gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h1 className="text-sm font-semibold text-[#F1F5F9]">
                  Route Evaluation &amp; Map
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-medium border ${evalStatusBadgeClass}`}
                >
                  {routeEvalStatus.label}
                </span>
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                {activeIncident && (
                  <span className="hidden xs:flex text-[11px] text-[#A7B4C5] tabular-telemetry items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#D65353]" strokeWidth={1.75} />
                    <span>
                      {activeIncident.latitude.toFixed(4)}° N, {activeIncident.longitude.toFixed(4)}° E
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsMapFullscreen(true)}
                  className="xl:hidden min-h-[44px] px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#D97745]" strokeWidth={1.75} />
                  <span>Full Screen</span>
                </button>
              </div>
            </div>

            <TacticalMap
              incidents={activeIncident ? [activeIncident] : []}
              units={units}
              dispatches={dispatches}
              selectedIncidentId={activeIncident?.id ?? null}
              previewRoutes={previewRoutes}
              isCalculatingRoutes={evaluating}
              routeError={evaluationError}
              heightClass={
                mobileSheetMode === 'collapsed'
                  ? 'h-[62vh] min-h-[340px] md:h-[64vh] xl:h-[420px]'
                  : 'h-[52vh] min-h-[300px] md:h-[54vh] xl:h-[420px]'
              }
              compact
              isFullscreen={isMapFullscreen}
              onToggleFullscreen={() => setIsMapFullscreen((v) => !v)}
            />
          </section>

          {/* MOBILE & TABLET (<1200px) Expandable & Touch-Draggable Route Bottom Sheet */}
          <section
            aria-label="Mobile Route Details Sheet"
            data-sheet-mode={mobileSheetMode}
            className="xl:hidden -mt-2 relative z-10 bg-[#1C2B40] border border-[#334155] border-t-2 border-t-[#D97745]/70 rounded-t-xl rounded-b shadow-2xl overflow-hidden"
          >
            {/* Touch-Draggable & Tappable Handle Bar */}
            <div
              onTouchStart={handleSheetTouchStart}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
              className="px-3.5 pt-2 pb-2.5 bg-[#26374D]/75 border-b border-[#334155] select-none touch-pan-x"
            >
              <div className="flex justify-center mb-2">
                <span className="w-10 h-1 rounded-full bg-[#A7B4C5]/50" aria-hidden="true" />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMobileSheetMode((m) =>
                      m === 'collapsed' ? 'details' : m === 'details' ? 'expanded' : 'details'
                    )
                  }
                  className="min-h-[44px] flex-1 text-left flex flex-col justify-center min-w-0"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                      Route Sheet
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] font-medium border ${evalStatusBadgeClass}`}
                    >
                      {routeEvalStatus.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#A7B4C5] mt-0.5 truncate tabular-telemetry">
                    {!activeIncident
                      ? 'Select an incident above'
                      : !isIncidentDispatchable
                      ? `${incidentDispatches.length} committed unit${incidentDispatches.length === 1 ? '' : 's'} · ${activeIncident.status}`
                      : evaluating
                      ? 'Calculating Mapbox routes...'
                      : selectedUnits.length > 0
                      ? selectedUnits
                          .map((s) => `${s.selectedUnitID} (${s.route?.estimatedMinutes.toFixed(1)}m)`)
                          .join(' · ')
                      : 'No eligible routes ready'}
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {mobileSheetMode !== 'expanded' && (
                    <button
                      type="button"
                      aria-label="Expand route sheet"
                      onClick={handleStepSheetUp}
                      className="min-w-[44px] min-h-[44px] rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center text-[#F1F5F9] hover:bg-[#26374D]"
                    >
                      <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  )}
                  {mobileSheetMode !== 'collapsed' && (
                    <button
                      type="button"
                      aria-label="Collapse route sheet"
                      onClick={handleStepSheetDown}
                      className="min-w-[44px] min-h-[44px] rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center text-[#F1F5F9] hover:bg-[#26374D]"
                    >
                      <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Sheet Body */}
            <div className="p-3.5 flex flex-col gap-3">
              {/* Loading & Error states always clearly visible in sheet */}
              {evaluating && (
                <div className="p-3 rounded bg-[#0D1726] border border-[#D97745]/60 text-xs text-[#F1F5F9] flex items-center gap-2.5">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D97745] shrink-0" strokeWidth={1.75} />
                  <span>Calculating driving-traffic routes via Mapbox...</span>
                </div>
              )}

              {evaluationError && (
                <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#D65353] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{evaluationError}</span>
                </div>
              )}

              {!evaluating && evaluation && !evaluation.canDispatch && evaluation.errorMessage && (
                <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#D65353] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{evaluation.errorMessage}</span>
                </div>
              )}

              {dispatchError && (
                <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#D65353] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{dispatchError}</span>
                </div>
              )}

              {visibleDispatchSuccess && (
                <div className="p-3 rounded bg-[#299D78]/15 border border-[#299D78]/50 text-xs text-[#8AE6C7] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#299D78] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{visibleDispatchSuccess}</span>
                </div>
              )}

              {/* Route Selection Details (visible in 'details' & 'expanded') */}
              {mobileSheetMode !== 'collapsed' && (
                <>
                  {!activeIncident ? (
                    <div className="p-3 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#A7B4C5]">
                      No incident selected. Register or choose an incident to evaluate routes.
                    </div>
                  ) : !isIncidentDispatchable ? (
                    <div className="p-3 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#A7B4C5] flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#F1F5F9]">
                          Incident {activeIncident.id} is {activeIncident.status}
                        </span>
                        <span className="text-[11px] font-medium text-[#7CE0BF] tabular-telemetry">
                          {incidentDispatches.length} Record{incidentDispatches.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      {incidentDispatches.length > 0 ? (
                        <div className="flex flex-col gap-2">
                          {incidentDispatches.map((d) => (
                            <div
                              key={d.dispatchID}
                              className="p-2.5 rounded bg-[#1C2B40] border border-[#334155] border-l-[3px] flex items-center justify-between gap-2"
                              style={{ borderLeftColor: getOrganizationRouteColor(d.organizationID) }}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                                  {d.unitID} · {d.organizationName}
                                </div>
                                <div className="text-[11px] text-[#A7B4C5] truncate tabular-telemetry">
                                  {d.routeName} · {d.distanceKm.toFixed(2)} km · {d.estimatedMinutes.toFixed(1)} min
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-sm bg-[#299D78]/15 border border-[#299D78]/45 text-[11px] font-medium text-[#7CE0BF] shrink-0">
                                {d.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#A7B4C5]">
                          Automatic re-evaluation is disabled for closed or active incidents.
                        </p>
                      )}
                    </div>
                  ) : (
                    evaluation &&
                    evaluation.selections.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {evaluation.selections.map((sel) => {
                          const color = getOrganizationRouteColor(sel.organizationID);
                          return (
                            <div
                              key={sel.organizationID}
                              className="p-3 rounded bg-[#111C2D] border border-[#334155] border-l-[3px] flex items-center justify-between gap-3"
                              style={{ borderLeftColor: color }}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] text-[#A7B4C5] truncate">
                                  {sel.organizationName}
                                </div>
                                <div className="text-sm font-semibold text-[#F1F5F9] tabular-telemetry mt-0.5">
                                  {sel.hasSelection ? sel.selectedUnitID : 'No Unit Available'}
                                </div>
                                <div className="text-[11px] text-[#A7B4C5] truncate mt-0.5">
                                  {sel.hasSelection
                                    ? sel.route?.routeName || 'Fastest route ready'
                                    : sel.status === 'no_units'
                                    ? 'No available unit'
                                    : 'No valid route'}
                                </div>
                              </div>

                              <div className="text-right shrink-0 tabular-telemetry">
                                <div className="text-sm font-semibold text-[#7CE0BF]">
                                  {sel.route ? `${sel.route.estimatedMinutes.toFixed(1)} min` : '--'}
                                </div>
                                <div className="text-[11px] text-[#F1F5F9]">
                                  {sel.route ? `${sel.route.distanceKm.toFixed(2)} km` : '--'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  )}
                </>
              )}

              {/* Primary Mobile Confirm & Dispatch Action + Candidate Switcher Toggle */}
              {isIncidentDispatchable && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={!evaluation?.canDispatch || evaluating || dispatching}
                    onClick={handleConfirmDispatch}
                    className="min-h-[48px] flex-1 px-4 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold tracking-wide hover:bg-[#E38554] transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Send className="w-4 h-4" strokeWidth={1.75} />
                    <span>{dispatching ? 'Committing Dispatch...' : 'Confirm & Dispatch Units'}</span>
                  </button>

                  {evaluation && evaluation.requiredOrganizations.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setMobileSheetMode((m) => (m === 'expanded' ? 'details' : 'expanded'))
                      }
                      className="min-h-[48px] px-3.5 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Building2 className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
                      <span>{mobileSheetMode === 'expanded' ? 'Hide Units' : 'Switch Units'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Expanded Section: Candidate Unit Selection per Required Agency */}
              {mobileSheetMode === 'expanded' &&
                evaluation &&
                evaluation.requiredOrganizations.length > 0 && (
                  <div className="pt-2 border-t border-[#334155] flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                        Candidate Units by Agency
                      </span>
                      {hasOperatorOverrides && isIncidentDispatchable && (
                        <button
                          type="button"
                          onClick={handleResetToAutoFastest}
                          disabled={evaluating}
                          className="min-h-[36px] px-2 text-[11px] font-medium text-[#D97745] hover:text-[#F2BA9C] flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                          <span>Auto-Pick Fastest</span>
                        </button>
                      )}
                    </div>

                    {evaluation.requiredOrganizations.map((req) => {
                      const selection = evaluation.selections.find(
                        (s) => s.organizationID === req.organization.id
                      );
                      const orgColor = getOrganizationRouteColor(req.organization.id);
                      return (
                        <div
                          key={req.organization.id}
                          className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: orgColor }}
                              />
                              <span className="text-xs font-semibold text-[#F1F5F9] truncate">
                                {req.organization.name}
                              </span>
                            </div>
                            <span className="text-[11px] font-medium text-[#7CE0BF] tabular-telemetry shrink-0">
                              {req.eligibleUnits.length} Eligible
                            </span>
                          </div>

                          {req.eligibleUnits.length === 0 ? (
                            <div className="p-2.5 rounded bg-[#1C2B40] border border-[#334155] text-[11px] text-[#F5B8B8]">
                              No available unit with valid station coordinates.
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
                                    className={`min-h-[48px] w-full p-2.5 rounded border text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-60 ${
                                      selected
                                        ? 'bg-[#26374D] border-[#D97745]'
                                        : 'bg-[#1C2B40] border-[#334155] hover:bg-[#26374D]/70'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                                          {unit.id}
                                        </span>
                                        <span className="text-[11px] text-[#A7B4C5]">{unit.type}</span>
                                        {candRoute?.ok && candRoute.estimatedMinutes !== undefined && (
                                          <span className="text-[11px] font-semibold text-[#7CE0BF] tabular-telemetry">
                                            {candRoute.estimatedMinutes.toFixed(1)} min ·{' '}
                                            {candRoute.distanceKm?.toFixed(2)} km
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <span
                                      className={`px-2.5 py-1 rounded-sm text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                        selected
                                          ? 'bg-[#D97745] text-[#0D1726]'
                                          : 'bg-[#26374D] text-[#F1F5F9] border border-[#334155]'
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
            </div>
          </section>

          {/* DESKTOP (>=1200px) Route Summary Panel */}
          {evaluation && evaluation.selections.length > 0 && (
            <section
              className="hidden xl:flex bg-[#1C2B40] border border-[#334155] rounded p-4 flex-col gap-3"
              aria-label="Automatic Route Information Panel"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                  Route Selection Summary
                </h2>
                <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
                  {selectedUnits.length} / {evaluation.selections.length} Ready
                </span>
              </div>

              <div className="overflow-x-auto border border-[#334155] rounded">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#26374D] border-b border-[#334155] text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                      <th className="py-2 px-3">Organization</th>
                      <th className="py-2 px-3">Selected Unit</th>
                      <th className="py-2 px-3 text-right">ETA</th>
                      <th className="py-2 px-3 text-right">Distance</th>
                      <th className="py-2 px-3 text-right">Availability / Route Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#334155]/60">
                    {evaluation.selections.map((sel) => {
                      const color = getOrganizationRouteColor(sel.organizationID);
                      return (
                        <tr key={sel.organizationID} className="hover:bg-[#26374D]/50">
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center gap-2 font-medium text-[#F1F5F9]">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <span>{sel.organizationName}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#F1F5F9] tabular-telemetry">
                            {sel.hasSelection ? sel.selectedUnitID : '--'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-[#7CE0BF] tabular-telemetry">
                            {sel.route ? `${sel.route.estimatedMinutes.toFixed(1)} min` : '--'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#F1F5F9] tabular-telemetry">
                            {sel.route ? `${sel.route.distanceKm.toFixed(2)} km` : '--'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span
                              className={`text-[11px] font-medium ${
                                sel.hasSelection ? 'text-[#7CE0BF]' : 'text-[#F5B8B8]'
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

          {/* DESKTOP (>=1200px) Dispatch Confirmation Panel */}
          <section className="hidden xl:flex bg-[#1C2B40] border border-[#334155] rounded p-4 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RadioTower className="w-4 h-4 text-[#D97745]" strokeWidth={1.75} />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                  Dispatch Confirmation
                </h2>
              </div>
              <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
                {!isIncidentDispatchable
                  ? `${incidentDispatches.length} Committed Unit${incidentDispatches.length === 1 ? '' : 's'}`
                  : `${selectedUnits.length} Unit${selectedUnits.length === 1 ? '' : 's'} Queued`}
              </span>
            </div>

            {dispatchError && (
              <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#D65353] shrink-0" strokeWidth={1.75} />
                <span>{dispatchError}</span>
              </div>
            )}

            {visibleDispatchSuccess && (
              <div className="p-3 rounded bg-[#299D78]/15 border border-[#299D78]/50 text-xs text-[#8AE6C7] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#299D78] shrink-0" strokeWidth={1.75} />
                <span>{visibleDispatchSuccess}</span>
              </div>
            )}

            <div className="bg-[#0D1726] border border-[#334155] rounded p-3.5 flex flex-row items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                  {!isIncidentDispatchable && activeIncident
                    ? `Dispatch Status: ${activeIncident.status}`
                    : 'Atomic Commit Queue (Units Remain Available Until Confirmed)'}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {!isIncidentDispatchable && activeIncident ? (
                    incidentDispatches.length > 0 ? (
                      incidentDispatches.map((d) => (
                        <span
                          key={d.dispatchID}
                          className="px-2.5 py-1 rounded bg-[#1C2B40] border border-[#334155] border-l-[3px] text-xs font-medium text-[#F1F5F9] tabular-telemetry flex flex-wrap items-center gap-x-2 gap-y-0.5"
                          style={{ borderLeftColor: getOrganizationRouteColor(d.organizationID) }}
                        >
                          <span className="font-semibold">{d.unitID}</span>
                          <span className="text-[11px] text-[#7CE0BF]">
                            {d.distanceKm.toFixed(1)} km · {d.estimatedMinutes.toFixed(1)}m · {d.status}
                          </span>
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#A7B4C5]">
                        Incident {activeIncident.id} is {activeIncident.status} and cannot receive new dispatch allocations.
                      </span>
                    )
                  ) : selectedUnits.length === 0 ? (
                    <span className="text-xs text-[#A7B4C5]">
                      {evaluating
                        ? 'Evaluating candidate routes...'
                        : 'No dispatchable routes queued'}
                    </span>
                  ) : (
                    selectedUnits.map((sel) => (
                      <span
                        key={sel.selectedUnitID}
                        className="px-2.5 py-1 rounded bg-[#1C2B40] border border-[#334155] border-l-[3px] text-xs font-medium text-[#F1F5F9] tabular-telemetry flex flex-wrap items-center gap-x-2 gap-y-0.5"
                        style={{ borderLeftColor: getOrganizationRouteColor(sel.organizationID) }}
                      >
                        <span className="font-semibold">{sel.selectedUnitID}</span>
                        {sel.route && (
                          <span className="text-[11px] text-[#7CE0BF]">
                            {sel.route.distanceKm.toFixed(1)} km · {sel.route.estimatedMinutes.toFixed(1)}m
                          </span>
                        )}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!isIncidentDispatchable || !evaluation?.canDispatch || evaluating || dispatching}
                onClick={handleConfirmDispatch}
                className="h-10 px-5 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold tracking-wide hover:bg-[#E38554] transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{dispatching ? 'Committing Dispatch...' : 'Confirm & Dispatch Units'}</span>
              </button>
            </div>
          </section>
        </div>

        {/* DESKTOP Right Column (4 cols): Required Organizations & Candidate Unit Selection */}
        <section className="hidden xl:flex xl:col-span-4 bg-[#1C2B40] border border-[#334155] rounded p-4 flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#334155]">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                Required Agencies &amp; Units
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {hasOperatorOverrides && isIncidentDispatchable && (
                <button
                  type="button"
                  onClick={handleResetToAutoFastest}
                  disabled={evaluating}
                  className="text-[11px] font-medium text-[#D97745] hover:text-[#F2BA9C] flex items-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                  <span>Auto-Pick Fastest</span>
                </button>
              )}
              {evaluation && (
                <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
                  {evaluation.requiredOrganizations.length} Agencies
                </span>
              )}
            </div>
          </div>

          {!activeIncident && (
            <div className="p-4 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#A7B4C5]">
              No incident selected. Register an incident to evaluate multi-agency routes.
            </div>
          )}

          {activeIncident && !isIncidentDispatchable && (
            <div className="p-3 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#A7B4C5] flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#F1F5F9]">
                  Incident {activeIncident.id} is {activeIncident.status}.
                </span>
                <span className="text-[11px] font-medium text-[#7CE0BF] tabular-telemetry">
                  {incidentDispatches.length} Record{incidentDispatches.length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-[11px] text-[#A7B4C5] leading-relaxed">
                Automatic re-evaluation is disabled because this incident already holds an active or closed operational status.
              </p>
              {incidentDispatches.length > 0 && (
                <div className="flex flex-col gap-2 pt-1">
                  {incidentDispatches.map((d) => (
                    <div
                      key={d.dispatchID}
                      className="p-2.5 rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F1F5F9] tabular-telemetry">
                          {d.unitID} · {d.organizationName}
                        </div>
                        <div className="text-[#A7B4C5] truncate tabular-telemetry mt-0.5">
                          {d.routeName} · {d.distanceKm.toFixed(2)} km · {d.estimatedMinutes.toFixed(1)} min
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-sm bg-[#299D78]/15 border border-[#299D78]/45 text-[#7CE0BF] font-medium shrink-0">
                        {d.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {evaluating && (
            <div className="p-3.5 rounded bg-[#0D1726] border border-[#334155] text-xs text-[#F1F5F9] flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-[#D97745] shrink-0" strokeWidth={1.75} />
              <span>Evaluating driving-traffic routes across eligible units...</span>
            </div>
          )}

          {evaluationError && (
            <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8]">
              {evaluationError}
            </div>
          )}

          {!evaluating && evaluation && !evaluation.canDispatch && evaluation.errorMessage && (
            <div className="p-3 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8]">
              {evaluation.errorMessage}
            </div>
          )}

          {evaluation && evaluation.requiredOrganizations.length > 0 && (
            <div className="flex flex-col gap-3 overflow-y-auto max-h-[620px] pr-0.5">
              {evaluation.requiredOrganizations.map((req) => {
                const selection = evaluation.selections.find(
                  (s) => s.organizationID === req.organization.id
                );
                const orgColor = getOrganizationRouteColor(req.organization.id);
                const isOverridden = Boolean(overrideUnitByOrg[req.organization.id]);

                return (
                  <div
                    key={req.organization.id}
                    className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: orgColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F1F5F9] truncate">
                            {req.organization.name}
                          </div>
                          <div className="text-[11px] text-[#A7B4C5] truncate">
                            {req.organization.specialization}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-medium tabular-telemetry shrink-0 ${
                          req.eligibleUnits.length > 0 ? 'text-[#7CE0BF]' : 'text-[#F5B8B8]'
                        }`}
                      >
                        {req.eligibleUnits.length} Eligible
                      </span>
                    </div>

                    {selection && (
                      <div
                        className={`px-2.5 py-1.5 rounded text-[11px] border ${
                          selection.hasSelection
                            ? 'bg-[#1C2B40] border-[#334155] text-[#A7B4C5]'
                            : 'bg-[#D65353]/15 border-[#D65353]/45 text-[#F5B8B8]'
                        }`}
                      >
                        <span className="font-semibold text-[#F1F5F9]">
                          {selection.hasSelection
                            ? isOverridden
                              ? 'Operator Override: '
                              : 'Fastest Selection: '
                            : 'Unavailable: '}
                        </span>
                        <span>{selection.reason}</span>
                      </div>
                    )}

                    {req.eligibleUnits.length === 0 ? (
                      <div className="p-2.5 rounded bg-[#1C2B40] border border-[#334155] text-[11px] text-[#F5B8B8]">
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
                                  ? 'bg-[#26374D] border-[#D97745]'
                                  : 'bg-[#1C2B40] border-[#334155] hover:bg-[#26374D]/70'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                                    {unit.id}
                                  </span>
                                  <span className="text-[11px] text-[#A7B4C5]">{unit.type}</span>
                                  {candRoute?.ok && candRoute.estimatedMinutes !== undefined && (
                                    <span className="text-[11px] font-semibold text-[#7CE0BF] tabular-telemetry">
                                      {candRoute.estimatedMinutes.toFixed(1)} min ·{' '}
                                      {candRoute.distanceKm?.toFixed(2)} km
                                    </span>
                                  )}
                                  {candRoute && !candRoute.ok && (
                                    <span className="text-[11px] text-[#F5B8B8]">No route</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#A7B4C5] tabular-telemetry mt-0.5 truncate">
                                  Station: {unit.latitude.toFixed(4)}°N, {unit.longitude.toFixed(4)}°E
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-sm text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                  selected
                                    ? 'bg-[#D97745] text-[#0D1726]'
                                    : 'bg-[#26374D] text-[#F1F5F9] border border-[#334155]'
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
      </div>

      {/* Dispatch History Log */}
      <section className="bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#334155]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#A7B4C5]" strokeWidth={1.75} />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
              Dispatch History Log
            </h2>
          </div>
          <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
            {dispatches.length} Record{dispatches.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Mobile Dispatch Cards (<768px) */}
        <div className="md:hidden flex flex-col gap-2.5 mt-3">
          {dispatches.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#A7B4C5] bg-[#0D1726] border border-[#334155] rounded">
              No dispatch records committed yet. Register an incident to preview fastest routes, then confirm dispatch.
            </div>
          ) : (
            dispatches.map((d) => (
              <div
                key={d.dispatchID}
                className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                      {d.dispatchID}
                    </span>
                    <span className="text-xs font-semibold text-[#7CE0BF] tabular-telemetry">
                      {d.unitID}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-sm bg-[#299D78]/15 border border-[#299D78]/45 text-[11px] font-medium text-[#7CE0BF]">
                    {d.status}
                  </span>
                </div>
                <div className="text-xs text-[#F1F5F9] truncate">
                  {d.incidentID} · {d.organizationName}
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#A7B4C5] tabular-telemetry">
                  <span className="truncate">{d.routeName}</span>
                  <span className="shrink-0 text-[#7CE0BF] font-medium">
                    {d.estimatedMinutes.toFixed(1)} min · {d.distanceKm.toFixed(2)} km
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Tablet & Desktop Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto mt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#26374D] border-b border-[#334155] text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                <th className="py-2 px-3">Dispatch ID</th>
                <th className="py-2 px-3">Incident</th>
                <th className="py-2 px-3">Unit</th>
                <th className="py-2 px-3">Organization</th>
                <th className="py-2 px-3">Route</th>
                <th className="py-2 px-3 text-right">Distance</th>
                <th className="py-2 px-3 text-right">ETA</th>
                <th className="py-2 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60 text-xs">
              {dispatches.map((d) => (
                <tr key={d.dispatchID} className="hover:bg-[#26374D]/50 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-[#F1F5F9] tabular-telemetry">
                    {d.dispatchID}
                  </td>
                  <td className="py-2.5 px-3 text-[#F1F5F9] tabular-telemetry">{d.incidentID}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#7CE0BF] tabular-telemetry">
                    {d.unitID}
                  </td>
                  <td className="py-2.5 px-3 text-[#F1F5F9]">{d.organizationName}</td>
                  <td className="py-2.5 px-3 text-[#A7B4C5]">{d.routeName}</td>
                  <td className="py-2.5 px-3 text-right text-[#F1F5F9] tabular-telemetry">
                    {d.distanceKm.toFixed(2)} km
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium text-[#7CE0BF] tabular-telemetry">
                    {d.estimatedMinutes.toFixed(1)} min
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-[#299D78]/15 border border-[#299D78]/45 text-[11px] font-medium text-[#7CE0BF]">
                      {d.status}
                    </span>
                  </td>
                </tr>
              ))}
              {dispatches.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-7 text-center text-xs text-[#A7B4C5]">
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
