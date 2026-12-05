import { useCallback, useEffect, useState } from 'react';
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
    <div className="min-h-screen bg-[#0e131e] text-[#dee2f2]">
      <SidebarAndHeader
        activePage={activePage}
        onNavigate={setActivePage}
        globalSearch={searchQuery}
        onGlobalSearchChange={setSearchQuery}
        onGlobalSearchSubmit={handleGlobalSearchSubmit}
        onRefresh={() => loadState(true)}
        isRefreshing={refreshing}
        mapboxConfigured={state.mapboxConfigured}
      />

      <main className="pl-60 pt-14 min-h-screen">
        <div className="p-4 max-w-[1600px] mx-auto">
          {loadError && (
            <div className="mb-3 p-3 rounded bg-[#a40217]/30 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad] flex items-center justify-between gap-3">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => loadState(true)}
                className="px-2.5 py-1 rounded bg-[#252a36] text-[#dee2f2] font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-[#171b27] border border-[#424754] rounded p-8 text-center text-xs text-[#c2c6d6]">
              Loading RESPONSE 360 backend records...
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
