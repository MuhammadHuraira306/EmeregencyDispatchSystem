import type {
  DispatchPlanResponse,
  DispatchRecord,
  Incident,
  IncidentPriority,
  IncidentStatus,
  MapboxTestResult,
  Organization,
  ResponseUnit,
  RouteGeometryInfo,
  RouteLegRequest,
  UnitStatus,
} from '../types';
import type { DispatchAllocationInput } from '../lib/dispatchEngine';

export interface AppStateResponse {
  incidents: Incident[];
  organizations: Organization[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  mapboxConfigured: boolean;
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchSystemState(): Promise<AppStateResponse> {
  const res = await fetch('/api/state');
  return handleJson<AppStateResponse>(res);
}

export async function createIncident(input: {
  type: string;
  location: string;
  description: string;
  priority: IncidentPriority;
  longitude: number;
  latitude: number;
}): Promise<{ incident: Incident; state: AppStateResponse }> {
  const res = await fetch('/api/incidents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJson<{ incident: Incident; state: AppStateResponse }>(res);
}

export async function updateIncidentStatus(
  incidentId: string,
  status: IncidentStatus
): Promise<{ incident: Incident; state: AppStateResponse }> {
  const res = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return handleJson<{ incident: Incident; state: AppStateResponse }>(res);
}

export async function updateUnitStatus(
  unitId: string,
  status: UnitStatus
): Promise<{ unit: ResponseUnit; state: AppStateResponse }> {
  const res = await fetch(`/api/units/${encodeURIComponent(unitId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return handleJson<{ unit: ResponseUnit; state: AppStateResponse }>(res);
}

export async function fetchDispatchPlan(incidentId: string): Promise<DispatchPlanResponse> {
  const res = await fetch(`/api/dispatch/plan/${encodeURIComponent(incidentId)}`);
  return handleJson<DispatchPlanResponse>(res);
}

export async function executeDispatch(
  incidentId: string,
  allocations: DispatchAllocationInput[]
): Promise<{ createdRecords: DispatchRecord[]; state: AppStateResponse }> {
  const res = await fetch('/api/dispatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ incidentId, allocations }),
  });
  return handleJson<{ createdRecords: DispatchRecord[]; state: AppStateResponse }>(res);
}

export async function testMapboxConnection(): Promise<MapboxTestResult> {
  const res = await fetch('/api/mapbox/test', { method: 'POST' });
  return handleJson<MapboxTestResult>(res);
}

export async function fetchRouteGeometries(
  legs: RouteLegRequest[]
): Promise<{ routes: Record<string, RouteGeometryInfo>; mapboxConfigured: boolean }> {
  if (legs.length === 0) {
    return { routes: {}, mapboxConfigured: true };
  }
  const res = await fetch('/api/routes/geometry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ legs }),
  });
  return handleJson<{ routes: Record<string, RouteGeometryInfo>; mapboxConfigured: boolean }>(res);
}
