export type IncidentPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type IncidentStatus =
  | 'Reported'
  | 'Verified'
  | 'Dispatched'
  | 'Responding'
  | 'Resolved'
  | 'Cancelled';

export type UnitStatus = 'Available' | 'Dispatched' | 'Responding' | 'Unavailable';

export const VALID_INCIDENT_PRIORITIES: IncidentPriority[] = [
  'Critical',
  'High',
  'Medium',
  'Low',
];

export const VALID_INCIDENT_STATUSES: IncidentStatus[] = [
  'Reported',
  'Verified',
  'Dispatched',
  'Responding',
  'Resolved',
  'Cancelled',
];

export const VALID_UNIT_STATUSES: UnitStatus[] = [
  'Available',
  'Dispatched',
  'Responding',
  'Unavailable',
];

export interface DispatchAllocationInput {
  organizationID: number;
  unitID?: string;
}

export function hasFiniteGeoCoords(longitude: number, latitude: number): boolean {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

export interface Incident {
  id: string;
  type: string;
  location: string;
  description: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  longitude: number;
  latitude: number;
  requiredOrganizationIds?: number[];
}

export interface Organization {
  id: number;
  name: string;
  specialization: string;
  available: boolean;
}

export interface ResponseUnit {
  id: string;
  organizationID: number;
  type: string;
  status: UnitStatus;
  longitude: number;
  latitude: number;
}

export interface DispatchRecord {
  dispatchID: string;
  incidentID: string;
  unitID: string;
  organizationID: number;
  organizationName: string;
  originLongitude: number;
  originLatitude: number;
  destinationLongitude: number;
  destinationLatitude: number;
  routeName: string;
  distanceKm: number;
  trafficLevel: string;
  estimatedMinutes: number;
  status: string;
}

export interface DispatchPlanRequirement {
  organization: Organization;
  eligibleUnits: ResponseUnit[];
}

export interface DispatchPlanResponse {
  incident: Incident;
  canDispatch: boolean;
  reason?: string;
  requiredOrganizations: DispatchPlanRequirement[];
  mapboxConfigured: boolean;
}

export interface MapboxTestResult {
  configured: boolean;
  connected: boolean;
  message: string;
  sampleRoutesCount?: number;
}

export interface RouteLegRequest {
  id: string;
  originLon: number;
  originLat: number;
  destLon: number;
  destLat: number;
}

export interface RouteGeometryInfo {
  routeName: string;
  distanceKm: number;
  estimatedMinutes: number;
  trafficLevel: string;
  geometry: [number, number][];
}

export interface AutoRouteSelection {
  organizationID: number;
  organizationName: string;
  hasSelection: boolean;
  selectedUnitID: string;
  status: 'selected' | 'no_units' | 'no_route' | 'unavailable';
  reason: string;
  evaluatedCandidateCount: number;
  route?: RouteGeometryInfo;
}

export interface CandidateRouteInfo {
  ok: boolean;
  routeName?: string;
  distanceKm?: number;
  estimatedMinutes?: number;
  trafficLevel?: string;
  geometry?: [number, number][];
  error?: string;
}

export interface AutoRouteEvaluationResponse {
  incident: Incident;
  canDispatch: boolean;
  mapboxConfigured: boolean;
  errorMessage?: string;
  requiredOrganizations: DispatchPlanRequirement[];
  selections: AutoRouteSelection[];
  candidateRoutes: Record<string, CandidateRouteInfo>;
}

export interface PreviewRouteOverlay {
  unitID: string;
  organizationID: number;
  organizationName: string;
  route: RouteGeometryInfo;
}

export const ORGANIZATION_ROUTE_COLORS: Record<number, { color: string; shortLabel: string }> = {
  1: { color: '#D97745', shortLabel: 'Fire & Rescue' },
  2: { color: '#299D78', shortLabel: 'Ambulance' },
  3: { color: '#5B8DEF', shortLabel: 'Police' },
  4: { color: '#D6A448', shortLabel: 'Rescue Service' },
};

export function getOrganizationRouteColor(organizationID: number): string {
  return ORGANIZATION_ROUTE_COLORS[organizationID]?.color ?? '#299D78';
}

