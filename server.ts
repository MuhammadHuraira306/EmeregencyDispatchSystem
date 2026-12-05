import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_ORGANIZATIONS,
  DEFAULT_UNITS,
  MAX_INCIDENTS,
  VALID_INCIDENT_PRIORITIES,
  VALID_INCIDENT_STATUSES,
  VALID_UNIT_STATUSES,
  buildDispatchPlan,
  commitDispatchWithRoutes,
  generateNextIncidentId,
  isValidCategory,
  isValidCoordinates,
  parseDispatchesText,
  parseIncidentsText,
  parseMapboxRoutes,
  parseUnitsText,
  selectFastestRoute,
  serializeDispatchesText,
  serializeIncidentsText,
  serializeUnitsText,
  validateMapboxToken,
  type DispatchAllocationInput,
  type RouteOption,
} from './src/lib/dispatchEngine';
import type {
  DispatchRecord,
  Incident,
  IncidentPriority,
  IncidentStatus,
  MapboxTestResult,
  ResponseUnit,
  RouteGeometryInfo,
  UnitStatus,
} from './src/types';

const PORT = 3000;
const HOST = '0.0.0.0';

const DATA_DIR = path.resolve(
  process.cwd(),
  'Semester Project - Dispatch System',
  'backend',
  'data'
);

const INCIDENTS_FILE = path.join(DATA_DIR, 'incidents.txt');
const UNITS_FILE = path.join(DATA_DIR, 'units.txt');
const DISPATCHES_FILE = path.join(DATA_DIR, 'dispatches.txt');

interface SystemState {
  incidents: Incident[];
  organizations: typeof DEFAULT_ORGANIZATIONS;
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
}

function readFileSafe(filePath: string): string {
  try {
    if (!fs.existsSync(filePath)) return '';
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return '';
  }
}

function loadStateFromDisk(): SystemState {
  const incidentsText = readFileSafe(INCIDENTS_FILE);
  const unitsText = readFileSafe(UNITS_FILE);
  const dispatchesText = readFileSafe(DISPATCHES_FILE);

  const incidents = parseIncidentsText(incidentsText);
  const units = parseUnitsText(unitsText, DEFAULT_UNITS);
  const dispatches = parseDispatchesText(dispatchesText);

  return {
    incidents,
    organizations: DEFAULT_ORGANIZATIONS.map((o) => ({ ...o })),
    units,
    dispatches,
  };
}

function saveStateAtomically(state: SystemState): { ok: boolean; error?: string } {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });

    const targets = [
      { target: INCIDENTS_FILE, content: serializeIncidentsText(state.incidents) },
      { target: UNITS_FILE, content: serializeUnitsText(state.units) },
      { target: DISPATCHES_FILE, content: serializeDispatchesText(state.dispatches) },
    ];

    // Write all temporary files first
    for (const item of targets) {
      fs.writeFileSync(`${item.target}.tmp`, item.content, 'utf-8');
    }

    // Rename temp files into place
    for (const item of targets) {
      fs.renameSync(`${item.target}.tmp`, item.target);
    }

    return { ok: true };
  } catch (err) {
    // Clean up any leftover .tmp files
    for (const file of [INCIDENTS_FILE, UNITS_FILE, DISPATCHES_FILE]) {
      try {
        if (fs.existsSync(`${file}.tmp`)) fs.unlinkSync(`${file}.tmp`);
      } catch {
        // ignore cleanup failure
      }
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save data files atomically.',
    };
  }
}

const tileCache = new Map<string, { buffer: Buffer; source: string }>();
const MAX_TILE_CACHE = 600;
const routeCache = new Map<string, RouteOption>();
const MAX_ROUTE_CACHE = 200;

function setBoundedCache<K, V>(cache: Map<K, V>, key: K, value: V, maxSize: number) {
  if (cache.size >= maxSize) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  cache.set(key, value);
}

async function fetchMapboxBestRoute(
  originLon: number,
  originLat: number,
  destLon: number,
  destLat: number
): Promise<{ ok: boolean; route?: RouteOption; errorMessage?: string }> {
  const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
  if (!tokenCheck.valid || !tokenCheck.token) {
    return { ok: false, errorMessage: tokenCheck.errorMessage };
  }

  if (!isValidCoordinates(originLon, originLat) || !isValidCoordinates(destLon, destLat)) {
    return { ok: false, errorMessage: 'Invalid routing coordinates.' };
  }

  const coords = `${originLon.toFixed(6)},${originLat.toFixed(6)};${destLon.toFixed(6)},${destLat.toFixed(6)}`;
  const cached = routeCache.get(coords);
  if (cached) {
    return { ok: true, route: cached };
  }

  const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coords}?alternatives=true&overview=full&geometries=geojson&access_token=${encodeURIComponent(tokenCheck.token)}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) {
      return {
        ok: false,
        errorMessage: `Mapbox returned HTTP status ${response.status}. Check token access and API usage.`,
      };
    }

    const data: unknown = await response.json();
    const parsed = parseMapboxRoutes(data);
    if (!parsed.ok) {
      return { ok: false, errorMessage: parsed.errorMessage };
    }

    const best = selectFastestRoute(parsed.routes);
    if (!best) {
      return { ok: false, errorMessage: 'Mapbox returned no readable route alternatives.' };
    }

    setBoundedCache(routeCache, coords, best, MAX_ROUTE_CACHE);
    return { ok: true, route: best };
  } catch {
    return {
      ok: false,
      errorMessage: 'Mapbox request failed. Check internet connectivity and server network access.',
    };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/state', (_req, res) => {
    const state = loadStateFromDisk();
    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    res.json({
      ...state,
      mapboxConfigured: tokenCheck.valid,
    });
  });

  app.post('/api/incidents', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const type = typeof body.type === 'string' ? body.type.trim() : '';
    const location = typeof body.location === 'string' ? body.location.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const priority = typeof body.priority === 'string' ? body.priority.trim() : '';
    const longitude = Number(body.longitude);
    const latitude = Number(body.latitude);

    if (!type || !isValidCategory(type)) {
      return res.status(400).json({
        error:
          'Invalid incident category. Use Fire, Medical, Accident, Collapse, Rescue, Flood, or Other.',
      });
    }
    if (!location) {
      return res.status(400).json({ error: 'Incident location is required.' });
    }
    if (!description) {
      return res.status(400).json({ error: 'Incident description is required.' });
    }
    if (!VALID_INCIDENT_PRIORITIES.includes(priority as IncidentPriority)) {
      return res.status(400).json({ error: 'Priority must be Critical, High, Medium, or Low.' });
    }
    if (!isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        error: 'Invalid coordinates. Longitude must be -180..180 and latitude -90..90.',
      });
    }

    const state = loadStateFromDisk();
    if (state.incidents.length >= MAX_INCIDENTS) {
      return res.status(400).json({ error: 'Incident storage limit reached.' });
    }

    const newIncident: Incident = {
      id: generateNextIncidentId(state.incidents),
      type,
      location,
      description,
      priority: priority as IncidentPriority,
      status: 'Reported',
      longitude,
      latitude,
    };

    state.incidents.push(newIncident);
    const saved = saveStateAtomically(state);
    if (!saved.ok) {
      return res.status(500).json({ error: saved.error || 'Could not save incident.' });
    }

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    res.status(201).json({
      incident: newIncident,
      state: { ...state, mapboxConfigured: tokenCheck.valid },
    });
  });

  app.patch('/api/incidents/:id/status', (req, res) => {
    const { id } = req.params;
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    if (!VALID_INCIDENT_STATUSES.includes(status as IncidentStatus)) {
      return res.status(400).json({ error: 'Invalid incident status.' });
    }

    const state = loadStateFromDisk();
    const target = state.incidents.find((i) => i.id === id);
    if (!target) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    target.status = status as IncidentStatus;
    const saved = saveStateAtomically(state);
    if (!saved.ok) {
      return res.status(500).json({ error: saved.error || 'Could not save incident status.' });
    }

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    res.json({
      incident: target,
      state: { ...state, mapboxConfigured: tokenCheck.valid },
    });
  });

  app.patch('/api/units/:id/status', (req, res) => {
    const { id } = req.params;
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    if (!VALID_UNIT_STATUSES.includes(status as UnitStatus)) {
      return res.status(400).json({ error: 'Invalid unit status.' });
    }

    const state = loadStateFromDisk();
    const target = state.units.find((u) => u.id === id);
    if (!target) {
      return res.status(404).json({ error: 'Response unit not found.' });
    }

    target.status = status as UnitStatus;
    const saved = saveStateAtomically(state);
    if (!saved.ok) {
      return res.status(500).json({ error: saved.error || 'Could not save unit status.' });
    }

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    res.json({
      unit: target,
      state: { ...state, mapboxConfigured: tokenCheck.valid },
    });
  });

  app.get('/api/dispatch/plan/:incidentId', (req, res) => {
    const { incidentId } = req.params;
    const state = loadStateFromDisk();
    const incident = state.incidents.find((i) => i.id === incidentId);
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    const plan = buildDispatchPlan(
      incident,
      state.organizations,
      state.units,
      state.dispatches,
      tokenCheck.valid
    );
    res.json(plan);
  });

  app.post('/api/dispatch', async (req, res) => {
    const incidentId = typeof req.body?.incidentId === 'string' ? req.body.incidentId.trim() : '';
    const allocations: DispatchAllocationInput[] = Array.isArray(req.body?.allocations)
      ? req.body.allocations
      : [];

    if (!incidentId) {
      return res.status(400).json({ error: 'incidentId is required.' });
    }

    const state = loadStateFromDisk();
    const incident = state.incidents.find((i) => i.id === incidentId);
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    const plan = buildDispatchPlan(
      incident,
      state.organizations,
      state.units,
      state.dispatches,
      tokenCheck.valid
    );

    if (!plan.canDispatch) {
      return res.status(400).json({ error: plan.reason || 'Incident cannot be dispatched.' });
    }

    // Resolve the exact unit for each required organization first
    const chosenUnits: ResponseUnit[] = [];
    const seenUnitIds = new Set<string>();

    for (const reqOrg of plan.requiredOrganizations) {
      const requested = allocations.find((a) => a.organizationID === reqOrg.organization.id);
      let unit: ResponseUnit | undefined;

      if (requested?.unitID) {
        unit = reqOrg.eligibleUnits.find(
          (u) => u.id === requested.unitID && !seenUnitIds.has(u.id)
        );
        if (!unit) {
          return res.status(400).json({
            error: `Unit ${requested.unitID} is unavailable or ineligible for ${reqOrg.organization.name}. No dispatch was committed.`,
          });
        }
      } else {
        unit = reqOrg.eligibleUnits.find((u) => !seenUnitIds.has(u.id));
        if (!unit) {
          return res.status(400).json({
            error: `No eligible unit available for ${reqOrg.organization.name}. No dispatch was committed.`,
          });
        }
      }

      seenUnitIds.add(unit.id);
      chosenUnits.push(unit);
    }

    // Request Mapbox driving-traffic route for ALL chosen units before committing any change
    const routesByUnitId: Record<string, RouteOption> = {};
    for (const unit of chosenUnits) {
      const routeResult = await fetchMapboxBestRoute(
        unit.longitude,
        unit.latitude,
        incident.longitude,
        incident.latitude
      );

      if (!routeResult.ok || !routeResult.route) {
        return res.status(502).json({
          error: `Routing failed for ${unit.id}: ${routeResult.errorMessage || 'Unknown routing error.'} No unit was dispatched and no ETA was invented.`,
        });
      }
      routesByUnitId[unit.id] = routeResult.route;
    }

    const commit = commitDispatchWithRoutes({
      incidentId,
      allocations,
      routesByUnitId,
      incidents: state.incidents,
      organizations: state.organizations,
      units: state.units,
      dispatches: state.dispatches,
    });

    if (!commit.ok) {
      return res.status(400).json({ error: commit.errorMessage });
    }

    const nextState: SystemState = {
      incidents: commit.incidents,
      organizations: state.organizations,
      units: commit.units,
      dispatches: commit.dispatches,
    };

    const saved = saveStateAtomically(nextState);
    if (!saved.ok) {
      return res.status(500).json({
        error: 'Dispatch could not be saved to disk; all dispatch changes were rolled back.',
      });
    }

    res.status(201).json({
      createdRecords: commit.createdRecords,
      state: { ...nextState, mapboxConfigured: tokenCheck.valid },
    });
  });

  app.get('/api/map/tiles/:z/:x/:y', async (req, res) => {
    const z = Number.parseInt(req.params.z, 10);
    const x = Number.parseInt(req.params.x, 10);
    const y = Number.parseInt(req.params.y, 10);

    if (
      !Number.isInteger(z) ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      z < 0 ||
      z > 20 ||
      x < 0 ||
      y < 0
    ) {
      return res.status(400).json({ error: 'Invalid map tile coordinates.' });
    }

    const cacheKey = `${z}/${x}/${y}`;
    const cached = tileCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Tile-Source', cached.source);
      return res.send(cached.buffer);
    }

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    const candidates: Array<{ url: string; source: string }> = [];
    if (tokenCheck.valid && tokenCheck.token) {
      candidates.push({
        url: `https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/256/${z}/${x}/${y}@2x?access_token=${encodeURIComponent(tokenCheck.token)}`,
        source: 'mapbox-dark-v11',
      });
    }
    candidates.push({
      url: `https://basemaps.cartocdn.com/dark_all/${z}/${x}/${y}@2x.png`,
      source: 'carto-dark-all',
    });

    for (const candidate of candidates) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        const upstream = await fetch(candidate.url, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (!upstream.ok) continue;
        const arrBuf = await upstream.arrayBuffer();
        const buffer = Buffer.from(arrBuf);
        if (buffer.length === 0) continue;

        setBoundedCache(tileCache, cacheKey, { buffer, source: candidate.source }, MAX_TILE_CACHE);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Tile-Source', candidate.source);
        return res.send(buffer);
      } catch {
        // try fallback tile source
      }
    }

    return res.status(502).json({ error: 'Failed to load map tile from upstream sources.' });
  });

  app.post('/api/routes/geometry', async (req, res) => {
    const rawLegs = Array.isArray(req.body?.legs) ? req.body.legs : [];
    const routes: Record<string, RouteGeometryInfo> = {};

    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    if (!tokenCheck.valid) {
      return res.json({ routes, mapboxConfigured: false });
    }

    const limitedLegs = rawLegs.slice(0, 12);
    await Promise.all(
      limitedLegs.map(async (leg: Record<string, unknown>) => {
        const id = typeof leg?.id === 'string' ? leg.id.trim() : '';
        const originLon = Number(leg?.originLon);
        const originLat = Number(leg?.originLat);
        const destLon = Number(leg?.destLon);
        const destLat = Number(leg?.destLat);

        if (
          !id ||
          !isValidCoordinates(originLon, originLat) ||
          !isValidCoordinates(destLon, destLat)
        ) {
          return;
        }

        const result = await fetchMapboxBestRoute(originLon, originLat, destLon, destLat);
        if (result.ok && result.route && result.route.geometry && result.route.geometry.length >= 2) {
          routes[id] = {
            routeName: result.route.name,
            distanceKm: result.route.distanceKm,
            estimatedMinutes: result.route.estimatedMinutes,
            trafficLevel: result.route.trafficLevel,
            geometry: result.route.geometry,
          };
        }
      })
    );

    res.json({ routes, mapboxConfigured: true });
  });

  app.post('/api/mapbox/test', async (_req, res) => {
    const tokenCheck = validateMapboxToken(process.env.MAPBOX_TOKEN);
    if (!tokenCheck.valid || !tokenCheck.token) {
      const result: MapboxTestResult = {
        configured: false,
        connected: false,
        message: tokenCheck.errorMessage || 'MAPBOX_TOKEN is missing.',
      };
      return res.json(result);
    }

    const testCoords = '73.0479,33.6844;73.0551,33.6844';
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${testCoords}?alternatives=true&overview=false&access_token=${encodeURIComponent(tokenCheck.token)}`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const result: MapboxTestResult = {
          configured: true,
          connected: false,
          message: `Mapbox returned HTTP status ${response.status}. Check token access and API usage.`,
        };
        return res.json(result);
      }

      const data: unknown = await response.json();
      const parsed = parseMapboxRoutes(data);
      if (!parsed.ok) {
        const result: MapboxTestResult = {
          configured: true,
          connected: false,
          message: parsed.errorMessage || 'Mapbox returned a non-success response.',
        };
        return res.json(result);
      }

      const result: MapboxTestResult = {
        configured: true,
        connected: true,
        message: 'Mapbox API connection successful. A valid driving-traffic route response was returned.',
        sampleRoutesCount: parsed.routes.length,
      };
      return res.json(result);
    } catch {
      const result: MapboxTestResult = {
        configured: true,
        connected: false,
        message: 'Mapbox connection failed. Check internet and proxy settings.',
      };
      return res.json(result);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`RESPONSE 360 server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
