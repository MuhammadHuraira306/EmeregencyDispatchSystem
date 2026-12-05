import { useCallback, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  createIncident,
  executeDispatch,
  fetchSystemState,
  testMapboxConnection,
  updateIncidentStatus,
  updateUnitStatus,
  type AppStateResponse,
} from './api/client';
import type {
  DispatchAllocationInput,
  IncidentPriority,
  IncidentStatus,
  UnitStatus,
} from './types';
import { SidebarAndHeader, type NavPage } from './components/SidebarAndHeader';
import { OverviewPage } from './components/OverviewPage';
import { LiveOperationsPage } from './components/LiveOperationsPage';
import { IncidentManagementPage } from './components/IncidentManagementPage';
import { IncidentDetailsPage } from './components/IncidentDetailsPage';
import { ResponseUnitsPage } from './components/ResponseUnitsPage';
import { DispatchCenterPage } from './components/DispatchCenterPage';

export function App() {
  const [activePage, setActivePage] = useState<NavPage>('live-operations');
  const [state, setState] = useState<AppStateResponse>({
    incidents: [],
    organizations: [],
    units: [],
    dispatches: [],
    mapboxConfigured: false,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [autoDispatchPromptId, setAutoDispatchPromptId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const loadState = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSystemState();
      setState(data);
      setSelectedIncidentId((prev) =>
        prev && data.incidents.some((i) => i.id === prev)
          ? prev
          : data.incidents[0]?.id ?? null
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load backend state.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadState(false);
  }, [loadState]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePage]);

  async function handleCreateIncident(input: {
    type: string;
    location: string;
    description: string;
    priority: IncidentPriority;
    longitude: number;
    latitude: number;
  }) {
    const res = await createIncident(input);
    setState(res.state);
    setSelectedIncidentId(res.incident.id);
    setAutoDispatchPromptId(res.incident.id);
    setActivePage('dispatch-center');
  }

  async function handleUpdateIncidentStatus(incidentId: string, status: IncidentStatus) {
    const res = await updateIncidentStatus(incidentId, status);
    setState(res.state);
  }

  async function handleUpdateUnitStatus(unitId: string, status: UnitStatus) {
    const res = await updateUnitStatus(unitId, status);
    setState(res.state);
  }

  async function handleExecuteDispatch(
    incidentId: string,
    allocations: DispatchAllocationInput[]
  ) {
    const res = await executeDispatch(incidentId, allocations);
    setState(res.state);
  }

  function handleOpenDetails(incidentId: string) {
    setSelectedIncidentId(incidentId);
    setActivePage('incident-details');
  }

  function handleOpenDispatch(incidentId: string) {
    setSelectedIncidentId(incidentId);
    setActivePage('dispatch-center');
  }

  function handleGlobalSearchSubmit() {
    if (!searchQuery.trim()) return;
    const q = searchQuery.trim().toLowerCase();
    const matchedUnit = state.units.find((u) => u.id.toLowerCase() === q);
    if (matchedUnit) {
      setActivePage('response-units');
      return;
    }
    setActivePage('incident-management');
  }

  const selectedIncident =
    state.incidents.find((i) => i.id === selectedIncidentId) ?? state.incidents[0] ?? null;

  return (
    <div className="min-h-screen bg-[#111C2D] text-[#F1F5F9]">
      <SidebarAndHeader
        activePage={activePage}
        onNavigate={setActivePage}
        globalSearch={searchQuery}
        onGlobalSearchChange={setSearchQuery}
        onGlobalSearchSubmit={handleGlobalSearchSubmit}
        onRefresh={() => loadState(true)}
        isRefreshing={refreshing}
        mapboxConfigured={state.mapboxConfigured}
        mobileNavOpen={mobileNavOpen}
        onMobileNavOpenChange={setMobileNavOpen}
      />

      <main className="xl:pl-60 pt-14 pb-20 md:pb-6 min-h-screen">
        <div className="p-3 xs:p-3.5 md:p-4 xl:p-5 max-w-[1640px] mx-auto">
          {loadError && (
            <div className="mb-4 px-3.5 py-2.5 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-[#D65353] shrink-0" strokeWidth={1.75} />
                <span className="truncate">{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadState(true)}
                className="min-h-[44px] xl:min-h-[32px] px-3 py-1 rounded bg-[#26374D] border border-[#334155] text-[#F1F5F9] font-medium hover:bg-[#334155]/70 shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col gap-4" aria-label="Loading operations workspace">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-20 rounded bg-[#1C2B40] border border-[#334155] p-4 flex flex-col justify-between"
                  >
                    <div className="h-2.5 w-24 rounded bg-[#26374D]" />
                    <div className="h-6 w-14 rounded bg-[#26374D]" />
                  </div>
                ))}
              </div>
              <div className="h-[360px] rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center text-xs text-[#A7B4C5]">
                Loading RESPONSE 360 operational state...
              </div>
            </div>
          ) : (
            <>
              {activePage === 'overview' && (
                <OverviewPage
                  incidents={state.incidents}
                  organizations={state.organizations}
                  units={state.units}
                  dispatches={state.dispatches}
                  mapboxConfigured={state.mapboxConfigured}
                  onNavigate={setActivePage}
                  onSelectIncidentForDetails={handleOpenDetails}
                  onSelectIncidentForDispatch={handleOpenDispatch}
                />
              )}

              {activePage === 'live-operations' && (
                <LiveOperationsPage
                  incidents={state.incidents}
                  organizations={state.organizations}
                  units={state.units}
                  dispatches={state.dispatches}
                  selectedIncidentId={selectedIncidentId}
                  onSelectIncident={setSelectedIncidentId}
                  onOpenDetails={handleOpenDetails}
                  onOpenDispatch={handleOpenDispatch}
                />
              )}

              {activePage === 'incident-management' && (
                <IncidentManagementPage
                  incidents={state.incidents}
                  organizations={state.organizations}
                  units={state.units}
                  dispatches={state.dispatches}
                  selectedIncidentId={selectedIncidentId}
                  searchQuery={searchQuery}
                  onSearchQueryChange={setSearchQuery}
                  onSelectIncident={setSelectedIncidentId}
                  onOpenFullDetails={handleOpenDetails}
                  onOpenDispatch={handleOpenDispatch}
                  onCreateIncident={handleCreateIncident}
                  onUpdateStatus={handleUpdateIncidentStatus}
                />
              )}

              {activePage === 'incident-details' && (
                <IncidentDetailsPage
                  incident={selectedIncident}
                  organizations={state.organizations}
                  units={state.units}
                  dispatches={state.dispatches}
                  onBack={() => setActivePage('incident-management')}
                  onUpdateStatus={handleUpdateIncidentStatus}
                  onOpenDispatch={handleOpenDispatch}
                />
              )}

              {activePage === 'response-units' && (
                <ResponseUnitsPage
                  units={state.units}
                  organizations={state.organizations}
                  dispatches={state.dispatches}
                  onUpdateUnitStatus={handleUpdateUnitStatus}
                  onRefresh={() => loadState(true)}
                  isRefreshing={refreshing}
                />
              )}

              {activePage === 'dispatch-center' && (
                <DispatchCenterPage
                  incidents={state.incidents}
                  units={state.units}
                  dispatches={state.dispatches}
                  selectedIncidentId={selectedIncidentId}
                  onSelectIncident={(id) => {
                    setAutoDispatchPromptId(null);
                    setSelectedIncidentId(id);
                  }}
                  onExecuteDispatch={handleExecuteDispatch}
                  onRefreshState={() => loadState(true)}
                  onTestMapbox={testMapboxConnection}
                  justRegisteredIncidentId={autoDispatchPromptId}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
