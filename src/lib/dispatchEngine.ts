import type {
  DispatchPlanRequirement,
  DispatchPlanResponse,
  DispatchRecord,
  Incident,
  IncidentPriority,
  IncidentStatus,
  Organization,
  ResponseUnit,
  UnitStatus,
} from '../types';

export const MAX_INCIDENTS = 100;
export const MAX_ORGANIZATIONS = 10;
export const MAX_UNITS = 50;
export const MAX_DISPATCH_RECORDS = 300;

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

export const DEFAULT_ORGANIZATIONS: Organization[] = [
  { id: 1, name: 'Fire and Rescue Service', specialization: 'Fire Emergencies', available: true },
  { id: 2, name: 'Ambulance Service', specialization: 'Medical Emergencies', available: true },
  { id: 3, name: 'Police Department', specialization: 'Security and Traffic', available: true },
  { id: 4, name: 'Rescue Service', specialization: 'Rescue Operations', available: true },
];

// Demonstration locations around Islamabad. These are not live GPS positions.
export const DEFAULT_UNITS: ResponseUnit[] = [
  { id: 'FR-001', organizationID: 1, type: 'Fire Engine', status: 'Available', longitude: 73.0551, latitude: 33.6844 },
  { id: 'FR-002', organizationID: 1, type: 'Fire Engine', status: 'Available', longitude: 73.0479, latitude: 33.7076 },
  { id: 'AM-001', organizationID: 2, type: 'Ambulance', status: 'Available', longitude: 73.0636, latitude: 33.7294 },
  { id: 'AM-002', organizationID: 2, type: 'Ambulance', status: 'Available', longitude: 73.0435, latitude: 33.718 },
  { id: 'AM-003', organizationID: 2, type: 'Ambulance', status: 'Available', longitude: 73.0804, latitude: 33.6925 },
  { id: 'PL-001', organizationID: 3, type: 'Police Vehicle', status: 'Available', longitude: 73.071, latitude: 33.7167 },
  { id: 'PL-002', organizationID: 3, type: 'Police Vehicle', status: 'Available', longitude: 73.0528, latitude: 33.6935 },
  { id: 'RS-001', organizationID: 4, type: 'Rescue Vehicle', status: 'Available', longitude: 73.0642, latitude: 33.6511 },
];

export interface RouteOption {
  name: string;
  distanceKm: number;
  trafficLevel: string;
  estimatedMinutes: number;
  geometry?: [number, number][];
}

export function isValidCategory(value: string): boolean {
  const category = value.trim().toLowerCase();
  if (!category) return false;
  return (
    category.includes('fire') ||
    category.includes('medical') ||
    category.includes('accident') ||
    category.includes('crash') ||
    category.includes('collision') ||
    category.includes('collapse') ||
    category.includes('rescue') ||
    category.includes('flood') ||
    category.includes('other')
  );
}

export function isValidCoordinates(longitude: number, latitude: number): boolean {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

export function generateNextIncidentId(incidents: Incident[]): string {
  let highest = 0;
  for (const item of incidents) {
    if (item.id.startsWith('INC-')) {
      const parsed = Number.parseInt(item.id.slice(4), 10);
      if (Number.isFinite(parsed) && parsed > highest) {
        highest = parsed;
      }
    }
  }
  const next = highest + 1;
  return `INC-${String(next).padStart(3, '0')}`;
}

export function makeDispatchId(number: number): string {
  return `DSP-${String(number).padStart(3, '0')}`;
}

export function generateNextDispatchId(dispatches: DispatchRecord[], startNumber = 1): string {
  const used = new Set(dispatches.map((d) => d.dispatchID));
  let candidateNum = Math.max(1, startNumber);
  while (used.has(makeDispatchId(candidateNum))) {
    candidateNum += 1;
  }
  return makeDispatchId(candidateNum);
}

export function getRequiredOrganizationIds(incidentType: string): number[] {
  const type = incidentType.toLowerCase();

  if (type.includes('fire') || type.includes('burn')) {
    return [1, 2, 3];
  }
  if (type.includes('accident') || type.includes('crash') || type.includes('collision')) {
    return [2, 3, 4];
  }
  if (
    type.includes('medical') ||
    type.includes('health') ||
    type.includes('heart') ||
    type.includes('breathing')
  ) {
    return [2];
  }
  if (
    type.includes('collapse') ||
    type.includes('trapped') ||
    type.includes('rescue') ||
    type.includes('flood')
  ) {
    return [4, 2, 3];
  }

  return [];
}

export function hasActiveDispatchForIncident(
  dispatches: DispatchRecord[],
  incidentId: string
): boolean {
  return dispatches.some(
    (d) => d.incidentID === incidentId && d.status !== 'Cancelled' && d.status !== 'Resolved'
  );
}

export function hasActiveDispatchForUnit(
  dispatches: DispatchRecord[],
  unitId: string
): boolean {
  return dispatches.some(
    (d) => d.unitID === unitId && d.status !== 'Cancelled' && d.status !== 'Resolved'
  );
}

export function buildDispatchPlan(
  incident: Incident,
  organizations: Organization[],
  units: ResponseUnit[],
  dispatches: DispatchRecord[],
  mapboxConfigured: boolean
): DispatchPlanResponse {
  if (incident.status === 'Resolved' || incident.status === 'Cancelled') {
    return {
      incident,
      canDispatch: false,
      reason: `This incident is already ${incident.status} and cannot be dispatched.`,
      requiredOrganizations: [],
      mapboxConfigured,
    };
  }

  if (incident.status === 'Dispatched' || incident.status === 'Responding') {
    return {
      incident,
      canDispatch: false,
      reason: `This incident is already ${incident.status}. A new dispatch cannot be created.`,
      requiredOrganizations: [],
      mapboxConfigured,
    };
  }

  if (hasActiveDispatchForIncident(dispatches, incident.id)) {
    return {
      incident,
      canDispatch: false,
      reason: 'An active dispatch record already exists for this incident.',
      requiredOrganizations: [],
      mapboxConfigured,
    };
  }

  if (!isValidCoordinates(incident.longitude, incident.latitude)) {
    return {
      incident,
      canDispatch: false,
      reason: 'The incident has invalid coordinates. Valid longitude (-180..180) and latitude (-90..90) are required.',
      requiredOrganizations: [],
      mapboxConfigured,
    };
  }

  const requiredOrgIds = getRequiredOrganizationIds(incident.type);
  if (requiredOrgIds.length === 0) {
    return {
      incident,
      canDispatch: false,
      reason:
        'Incident type is not recognized by automatic dispatch rules (supported: Fire, Accident, Medical, Collapse, Rescue, Flood).',
      requiredOrganizations: [],
      mapboxConfigured,
    };
  }

  const requirements: DispatchPlanRequirement[] = [];
  let missingOrgOrUnitReason: string | undefined;

  for (const orgId of requiredOrgIds) {
    const org = organizations.find((o) => o.id === orgId);
    if (!org || !org.available) {
      missingOrgOrUnitReason = `Required organization ${orgId} is unavailable or not registered.`;
      continue;
    }

    const eligibleUnits = units.filter(
      (u) =>
        u.organizationID === orgId &&
        u.status === 'Available' &&
        !hasActiveDispatchForUnit(dispatches, u.id) &&
        isValidCoordinates(u.longitude, u.latitude)
    );

    requirements.push({
      organization: org,
      eligibleUnits,
    });

    if (eligibleUnits.length === 0 && !missingOrgOrUnitReason) {
      missingOrgOrUnitReason = `No available unit with valid coordinates for ${org.name}.`;
    }
  }

  if (missingOrgOrUnitReason) {
    return {
      incident,
      canDispatch: false,
      reason: missingOrgOrUnitReason,
      requiredOrganizations: requirements,
      mapboxConfigured,
    };
  }

  return {
    incident,
    canDispatch: true,
    requiredOrganizations: requirements,
    mapboxConfigured,
  };
}

export function validateMapboxToken(token: string | undefined): {
  valid: boolean;
  token?: string;
  errorMessage?: string;
} {
  if (!token || token.trim().length === 0) {
    return {
      valid: false,
      errorMessage:
        'MAPBOX_TOKEN is missing. Configure a public (pk.) token in the server environment.',
    };
  }
  const trimmed = token.trim();
  if (trimmed.startsWith('sk.')) {
    return {
      valid: false,
      errorMessage:
        'A secret Mapbox token (sk.) is not allowed. Configure a public (pk.) token.',
    };
  }
  if (!trimmed.startsWith('pk.')) {
    return {
      valid: false,
      errorMessage:
        'MAPBOX_TOKEN is invalid because it does not look like a public (pk.) token.',
    };
  }
  return { valid: true, token: trimmed };
}

export function parseMapboxRoutes(payload: unknown): {
  ok: boolean;
  routes: RouteOption[];
  errorMessage?: string;
} {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, routes: [], errorMessage: 'Malformed Mapbox API response.' };
  }
  const obj = payload as Record<string, unknown>;
  if (obj.code !== 'Ok') {
    return {
      ok: false,
      routes: [],
      errorMessage: 'Mapbox could not find a route for these coordinates.',
    };
  }
  if (!Array.isArray(obj.routes) || obj.routes.length === 0) {
    return {
      ok: false,
      routes: [],
      errorMessage: 'Mapbox responded, but no readable route alternatives were returned.',
    };
  }

  const routes: RouteOption[] = [];
  for (let i = 0; i < obj.routes.length; i += 1) {
    const raw = obj.routes[i];
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const distance = typeof r.distance === 'number' ? r.distance : Number.NaN;
    const duration = typeof r.duration === 'number' ? r.duration : Number.NaN;
    if (!Number.isFinite(distance) || !Number.isFinite(duration) || distance < 0 || duration < 0) {
      return {
        ok: false,
        routes: [],
        errorMessage: 'Mapbox returned invalid distance or duration values.',
      };
    }
    let geometry: [number, number][] | undefined;
    if (r.geometry && typeof r.geometry === 'object') {
      const g = r.geometry as Record<string, unknown>;
      if (g.type === 'LineString' && Array.isArray(g.coordinates)) {
        const coords: [number, number][] = [];
        for (const pt of g.coordinates) {
          if (
            Array.isArray(pt) &&
            pt.length >= 2 &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number' &&
            Number.isFinite(pt[0]) &&
            Number.isFinite(pt[1])
          ) {
            coords.push([pt[0], pt[1]]);
          }
        }
        if (coords.length >= 2) {
          geometry = coords;
        }
      }
    }
    routes.push({
      name: `Mapbox Route ${routes.length + 1}`,
      distanceKm: distance / 1000,
      estimatedMinutes: duration / 60,
      trafficLevel: 'Mapbox duration estimate',
      ...(geometry ? { geometry } : {}),
    });
  }

  if (routes.length === 0) {
    return {
      ok: false,
      routes: [],
      errorMessage: 'Mapbox responded, but no readable route alternatives were returned.',
    };
  }

  return { ok: true, routes };
}

export function selectFastestRoute(routes: RouteOption[]): RouteOption | null {
  if (routes.length === 0) return null;
  let best = routes[0];
  for (let i = 1; i < routes.length; i += 1) {
    if (routes[i].estimatedMinutes < best.estimatedMinutes) {
      best = routes[i];
    }
  }
  return best;
}

// ============================================================================
// C++ std::quoted compatible line parser & serializer (storage.cpp parity)
// ============================================================================

export type ParsedToken = { value: string; quoted: boolean };

export function parseQuotedLine(line: string): ParsedToken[] | null {
  const tokens: ParsedToken[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    while (i < len && /\s/.test(line[i])) i += 1;
    if (i >= len) break;

    if (line[i] === '"') {
      i += 1;
      let val = '';
      let closed = false;
      while (i < len) {
        const ch = line[i];
        if (ch === '\\') {
          i += 1;
          if (i >= len) return null;
          val += line[i];
          i += 1;
        } else if (ch === '"') {
          closed = true;
          i += 1;
          break;
        } else {
          val += ch;
          i += 1;
        }
      }
      if (!closed) return null;
      tokens.push({ value: val, quoted: true });
    } else {
      let val = '';
      while (i < len && !/\s/.test(line[i])) {
        val += line[i];
        i += 1;
      }
      tokens.push({ value: val, quoted: false });
    }
  }

  return tokens;
}

export function formatQuoted(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Number(n.toPrecision(12)).toString();
}

export function parseIncidentsText(text: string): Incident[] {
  const result: Incident[] = [];
  const seenIds = new Set<string>();
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    if (result.length >= MAX_INCIDENTS) break;
    const line = rawLine.trim();
    if (!line) continue;
    const tokens = parseQuotedLine(line);
    if (!tokens || tokens.length < 6) continue;

    const id = tokens[0].value;
    if (seenIds.has(id)) continue;

    const lon = tokens.length >= 8 ? Number.parseFloat(tokens[6].value) : -999.0;
    const lat = tokens.length >= 8 ? Number.parseFloat(tokens[7].value) : -999.0;

    seenIds.add(id);
    result.push({
      id,
      type: tokens[1].value,
      location: tokens[2].value,
      description: tokens[3].value,
      priority: (VALID_INCIDENT_PRIORITIES.includes(tokens[4].value as IncidentPriority)
        ? tokens[4].value
        : 'Medium') as IncidentPriority,
      status: (VALID_INCIDENT_STATUSES.includes(tokens[5].value as IncidentStatus)
        ? tokens[5].value
        : 'Reported') as IncidentStatus,
      longitude: Number.isFinite(lon) ? lon : -999.0,
      latitude: Number.isFinite(lat) ? lat : -999.0,
    });
  }
  return result;
}

export function serializeIncidentsText(incidents: Incident[]): string {
  return incidents
    .map((inc) =>
      [
        formatQuoted(inc.id),
        formatQuoted(inc.type),
        formatQuoted(inc.location),
        formatQuoted(inc.description),
        formatQuoted(inc.priority),
        formatQuoted(inc.status),
        formatNumber(inc.longitude),
        formatNumber(inc.latitude),
      ].join(' ')
    )
    .join('\n')
    .concat(incidents.length > 0 ? '\n' : '');
}

export function parseUnitsText(text: string, baseUnits: ResponseUnit[] = DEFAULT_UNITS): ResponseUnit[] {
  const units = baseUnits.map((u) => ({ ...u }));
  const lines = text.split(/\r?\n/);
  let processed = 0;

  for (const rawLine of lines) {
    if (processed >= MAX_UNITS) break;
    const line = rawLine.trim();
    if (!line) continue;
    const tokens = parseQuotedLine(line);
    if (!tokens || tokens.length < 4) continue;

    const id = tokens[0].value;
    const organizationID = Number.parseInt(tokens[1].value, 10);
    if (!Number.isFinite(organizationID)) continue;
    const type = tokens[2].value;
    const status = (VALID_UNIT_STATUSES.includes(tokens[3].value as UnitStatus)
      ? tokens[3].value
      : 'Available') as UnitStatus;

    let lon = -999.0;
    let lat = -999.0;
    let hasCoords = false;
    if (tokens.length >= 6) {
      const parsedLon = Number.parseFloat(tokens[4].value);
      const parsedLat = Number.parseFloat(tokens[5].value);
      if (Number.isFinite(parsedLon) && Number.isFinite(parsedLat)) {
        lon = parsedLon;
        lat = parsedLat;
        hasCoords = true;
      }
    }

    const existingIdx = units.findIndex((u) => u.id === id);
    if (existingIdx >= 0) {
      if (hasCoords && isValidCoordinates(lon, lat)) {
        units[existingIdx] = { id, organizationID, type, status, longitude: lon, latitude: lat };
      } else {
        units[existingIdx] = {
          ...units[existingIdx],
          organizationID,
          type,
          status,
        };
      }
    } else if (units.length < MAX_UNITS) {
      units.push({ id, organizationID, type, status, longitude: lon, latitude: lat });
    }
    processed += 1;
  }

  return units;
}

export function serializeUnitsText(units: ResponseUnit[]): string {
  return units
    .map((u) =>
      [
        formatQuoted(u.id),
        String(u.organizationID),
        formatQuoted(u.type),
        formatQuoted(u.status),
        formatNumber(u.longitude),
        formatNumber(u.latitude),
      ].join(' ')
    )
    .join('\n')
    .concat(units.length > 0 ? '\n' : '');
}

export function parseDispatchesText(text: string): DispatchRecord[] {
  const result: DispatchRecord[] = [];
  const seenIds = new Set<string>();
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    if (result.length >= MAX_DISPATCH_RECORDS) break;
    const line = rawLine.trim();
    if (!line) continue;
    const tokens = parseQuotedLine(line);
    if (!tokens || tokens.length < 10) continue;

    const dispatchID = tokens[0].value;
    if (seenIds.has(dispatchID)) continue;

    const organizationID = Number.parseInt(tokens[3].value, 10);
    const distanceKm = Number.parseFloat(tokens[6].value);
    const estimatedMinutes = Number.parseFloat(tokens[8].value);
    if (!Number.isFinite(organizationID) || !Number.isFinite(distanceKm) || !Number.isFinite(estimatedMinutes)) {
      continue;
    }

    const originLongitude = tokens.length >= 14 ? Number.parseFloat(tokens[10].value) : -999.0;
    const originLatitude = tokens.length >= 14 ? Number.parseFloat(tokens[11].value) : -999.0;
    const destinationLongitude = tokens.length >= 14 ? Number.parseFloat(tokens[12].value) : -999.0;
    const destinationLatitude = tokens.length >= 14 ? Number.parseFloat(tokens[13].value) : -999.0;

    seenIds.add(dispatchID);
    result.push({
      dispatchID,
      incidentID: tokens[1].value,
      unitID: tokens[2].value,
      organizationID,
      organizationName: tokens[4].value,
      routeName: tokens[5].value,
      distanceKm,
      trafficLevel: tokens[7].value,
      estimatedMinutes,
      status: tokens[9].value,
      originLongitude: Number.isFinite(originLongitude) ? originLongitude : -999.0,
      originLatitude: Number.isFinite(originLatitude) ? originLatitude : -999.0,
      destinationLongitude: Number.isFinite(destinationLongitude) ? destinationLongitude : -999.0,
      destinationLatitude: Number.isFinite(destinationLatitude) ? destinationLatitude : -999.0,
    });
  }
  return result;
}

export function serializeDispatchesText(dispatches: DispatchRecord[]): string {
  return dispatches
    .map((d) =>
      [
        formatQuoted(d.dispatchID),
        formatQuoted(d.incidentID),
        formatQuoted(d.unitID),
        String(d.organizationID),
        formatQuoted(d.organizationName),
        formatQuoted(d.routeName),
        formatNumber(d.distanceKm),
        formatQuoted(d.trafficLevel),
        formatNumber(d.estimatedMinutes),
        formatQuoted(d.status),
        formatNumber(d.originLongitude),
        formatNumber(d.originLatitude),
        formatNumber(d.destinationLongitude),
        formatNumber(d.destinationLatitude),
      ].join(' ')
    )
    .join('\n')
    .concat(dispatches.length > 0 ? '\n' : '');
}

export interface DispatchAllocationInput {
  organizationID: number;
  unitID?: string; // if omitted, automatic allocation picks first eligible unit
}

export interface CommitDispatchResult {
  ok: boolean;
  errorMessage?: string;
  incidents: Incident[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  createdRecords: DispatchRecord[];
}

export function commitDispatchWithRoutes(params: {
  incidentId: string;
  allocations: DispatchAllocationInput[];
  routesByUnitId: Record<string, RouteOption>;
  incidents: Incident[];
  organizations: Organization[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
}): CommitDispatchResult {
  const { incidentId, allocations, routesByUnitId, incidents, organizations, units, dispatches } = params;

  const nextIncidents = incidents.map((i) => ({ ...i }));
  const nextUnits = units.map((u) => ({ ...u }));
  const nextDispatches = dispatches.map((d) => ({ ...d }));

  const incidentIdx = nextIncidents.findIndex((i) => i.id === incidentId);
  if (incidentIdx < 0) {
    return {
      ok: false,
      errorMessage: 'Incident not found.',
      incidents,
      units,
      dispatches,
      createdRecords: [],
    };
  }

  const incident = nextIncidents[incidentIdx];
  const plan = buildDispatchPlan(incident, organizations, nextUnits, nextDispatches, true);
  if (!plan.canDispatch) {
    return {
      ok: false,
      errorMessage: plan.reason || 'Incident cannot be dispatched.',
      incidents,
      units,
      dispatches,
      createdRecords: [],
    };
  }

  if (nextDispatches.length + plan.requiredOrganizations.length > MAX_DISPATCH_RECORDS) {
    return {
      ok: false,
      errorMessage: 'There is not enough dispatch record storage for all required organizations.',
      incidents,
      units,
      dispatches,
      createdRecords: [],
    };
  }

  const chosenUnits: Array<{ org: Organization; unitIndex: number }> = [];
  const selectedUnitIndices = new Set<number>();

  for (const req of plan.requiredOrganizations) {
    const requested = allocations.find((a) => a.organizationID === req.organization.id);
    let unitIndex = -1;

    if (requested?.unitID) {
      unitIndex = nextUnits.findIndex(
        (u, idx) =>
          u.id === requested.unitID &&
          u.organizationID === req.organization.id &&
          u.status === 'Available' &&
          !selectedUnitIndices.has(idx) &&
          !hasActiveDispatchForUnit(nextDispatches, u.id) &&
          isValidCoordinates(u.longitude, u.latitude)
      );
      if (unitIndex < 0) {
        return {
          ok: false,
          errorMessage: `Selected unit ${requested.unitID} is unavailable or ineligible for ${req.organization.name}. No dispatch was committed.`,
          incidents,
          units,
          dispatches,
          createdRecords: [],
        };
      }
    } else {
      unitIndex = nextUnits.findIndex(
        (u, idx) =>
          u.organizationID === req.organization.id &&
          u.status === 'Available' &&
          !selectedUnitIndices.has(idx) &&
          !hasActiveDispatchForUnit(nextDispatches, u.id) &&
          isValidCoordinates(u.longitude, u.latitude)
      );
      if (unitIndex < 0) {
        return {
          ok: false,
          errorMessage: `No available unit for ${req.organization.name}. No dispatch was committed.`,
          incidents,
          units,
          dispatches,
          createdRecords: [],
        };
      }
    }

    selectedUnitIndices.add(unitIndex);
    chosenUnits.push({ org: req.organization, unitIndex });
  }

  // Validate ALL routes exist before mutating any status or adding records (atomic transaction)
  const createdRecords: DispatchRecord[] = [];
  let seqNum = 1;

  for (const { org, unitIndex } of chosenUnits) {
    const unit = nextUnits[unitIndex];
    const route = routesByUnitId[unit.id];
    if (!route) {
      return {
        ok: false,
        errorMessage: `Routing failed for unit ${unit.id}. No unit was dispatched and no ETA was invented.`,
        incidents,
        units,
        dispatches,
        createdRecords: [],
      };
    }

    const dispatchID = generateNextDispatchId([...nextDispatches, ...createdRecords], seqNum);
    seqNum += 1;

    createdRecords.push({
      dispatchID,
      incidentID: incident.id,
      unitID: unit.id,
      organizationID: org.id,
      organizationName: org.name,
      originLongitude: unit.longitude,
      originLatitude: unit.latitude,
      destinationLongitude: incident.longitude,
      destinationLatitude: incident.latitude,
      routeName: route.name,
      distanceKm: route.distanceKm,
      trafficLevel: route.trafficLevel,
      estimatedMinutes: route.estimatedMinutes,
      status: 'Dispatched',
    });
  }

  for (const { unitIndex } of chosenUnits) {
    nextUnits[unitIndex].status = 'Dispatched';
  }
  nextIncidents[incidentIdx].status = 'Dispatched';
  nextDispatches.push(...createdRecords);

  return {
    ok: true,
    incidents: nextIncidents,
    units: nextUnits,
    dispatches: nextDispatches,
    createdRecords,
  };
}
