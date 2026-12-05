export type IncidentPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type IncidentStatus =
  | 'Reported'
  | 'Verified'
  | 'Dispatched'
  | 'Responding'
  | 'Resolved'
  | 'Cancelled';

export type UnitStatus = 'Available' | 'Dispatched' | 'Responding' | 'Unavailable';

export interface Incident {
  id: string;
  type: string;
  location: string;
  description: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  longitude: number;
  latitude: number;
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

