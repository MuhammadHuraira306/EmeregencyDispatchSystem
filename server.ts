import express from 'express';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  AutoRouteEvaluationResponse,
  DispatchPlanResponse,
  DispatchRecord,
  Incident,
  MapboxTestResult,
  Organization,
  ResponseUnit,
  RouteGeometryInfo,
} from './src/types';

const PORT = 3000;
const HOST = '0.0.0.0';
const IS_WIN = process.platform === 'win32';
const IS_PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

const BACKEND_DIR = path.resolve(
  process.cwd(),
  'Semester Project - Dispatch System',
  'backend'
);
const CPP_BIN_NAME = IS_WIN ? 'response360_api.exe' : 'response360_api';
const CPP_BIN = path.join(BACKEND_DIR, CPP_BIN_NAME);

interface AppStatePayload {
  incidents: Incident[];
  organizations: Organization[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  mapboxConfigured: boolean;
}

interface CppResultBase {
  ok: boolean;
  status?: number;
  error?: string;
}

// Serialize all C++ engine invocations so simultaneous requests cannot race on data/*.txt
let cppQueue: Promise<unknown> = Promise.resolve();

function ensureCppBinaryCompiled() {
  if (fs.existsSync(CPP_BIN)) {
    if (!IS_WIN) {
      try {
        fs.accessSync(CPP_BIN, fs.constants.X_OK);
      } catch {
        fs.chmodSync(CPP_BIN, 0o755);
      }
    }
    return;
  }

  if (IS_WIN) {
    execFileSync(
      'g++',
      [
        '-std=c++17',
        '-Wall',
        '-pedantic',
        'source/api_bridge.cpp',
        'source/incidents.cpp',
        'source/organizations.cpp',
        'source/response_units.cpp',
        'source/routing.cpp',
        'source/dispatch.cpp',
        'source/storage.cpp',
        '-o',
        'response360_api.exe',
        '-lwininet',
      ],
      { cwd: BACKEND_DIR, stdio: 'inherit' }
    );
  } else {
    execFileSync('make', ['response360_api'], { cwd: BACKEND_DIR, stdio: 'inherit' });
  }
}

function runCppCommandOnce<T extends CppResultBase>(payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    ensureCppBinaryCompiled();

    const child = spawn(CPP_BIN, [], {
      cwd: BACKEND_DIR,
      env: process.env,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new Error('C++ dispatch engine timed out.'));
    }, 10000);

    child.stdout.setEncoding('utf-8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.setEncoding('utf-8');
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code !== 0) {
        reject(new Error(stderr.trim() || `C++ dispatch engine exited with code ${code}.`));
        return;
      }

      try {
        const parsed = JSON.parse(stdout.trim()) as T;
        resolve(parsed);
      } catch {
        reject(new Error(`Invalid JSON from C++ engine: ${stdout.slice(0, 200)}`));
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

function callCppEngine<T extends CppResultBase>(payload: Record<string, unknown>): Promise<T> {
  const next = cppQueue.then(() => runCppCommandOnce<T>(payload));
  cppQueue = next.catch(() => undefined);
  return next;
}

const tileCache = new Map<string, { buffer: Buffer; source: string }>();
const MAX_TILE_CACHE = 600;
const mapboxRawCache = new Map<string, string>();
const MAX_MAPBOX_CACHE = 200;

function setBoundedCache<K, V>(cache: Map<K, V>, key: K, value: V, maxSize: number) {
  if (cache.size >= maxSize) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  cache.set(key, value);
}

async function fetchRawMapboxDirections(
  originLon: number,
  originLat: number,
  destLon: number,
  destLat: number,
  token: string,
  overviewFull: boolean
): Promise<{ ok: boolean; rawJson?: string; errorMessage?: string }> {
  const coords = `${originLon.toFixed(6)},${originLat.toFixed(6)};${destLon.toFixed(6)},${destLat.toFixed(6)}`;
  const cacheKey = `${overviewFull ? 'full' : 'min'}:${coords}`;
  if (overviewFull) {
    const cached = mapboxRawCache.get(cacheKey);
    if (cached) {
      return { ok: true, rawJson: cached };
    }
  }

  const overviewParam = overviewFull ? 'overview=full&geometries=geojson' : 'overview=false';
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coords}?alternatives=true&${overviewParam}&access_token=${encodeURIComponent(token)}`;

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

    const rawJson = await response.text();
    if (overviewFull) {
      setBoundedCache(mapboxRawCache, cacheKey, rawJson, MAX_MAPBOX_CACHE);
    }
    return { ok: true, rawJson };
  } catch {
    return {
      ok: false,
      errorMessage: 'Mapbox request failed. Check internet connectivity and server network access.',
    };
  }
}

async function startServer() {
  ensureCppBinaryCompiled();

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      const parseErr = err as { type?: string; status?: number; body?: unknown };
      if (
        (err instanceof SyntaxError &&
          (parseErr.status === 400 ||
            parseErr.type === 'entity.parse.failed' ||
            'body' in parseErr)) ||
        parseErr?.type === 'entity.parse.failed'
      ) {
        return res.status(400).json({ error: 'Malformed JSON request body.' });
      }
      if (parseErr?.type === 'entity.too.large') {
        return res.status(413).json({ error: 'JSON request body exceeds maximum size limit.' });
      }
      return next(err);
    }
  );

  app.get('/api/state', async (_req, res) => {
    try {
      const result = await callCppEngine<CppResultBase & { state: AppStatePayload }>({
        command: 'get_state',
      });
      if (!result.ok) {
        return res.status(result.status ?? 500).json({ error: result.error || 'Failed to load C++ state.' });
      }
      res.json(result.state);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to communicate with C++ backend.',
      });
    }
  });

  app.get('/api/incidents/search', async (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const priority = typeof req.query.priority === 'string' ? req.query.priority : 'ALL';
      const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
      const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';

      const result = await callCppEngine<
        CppResultBase & { incidents: Incident[]; totalCount: number }
      >({
        command: 'search_incidents',
        query,
        priority,
        category,
        status,
      });

      if (!result.ok) {
        return res.status(result.status ?? 400).json({ error: result.error || 'Search failed.' });
      }
      res.json({ incidents: result.incidents, totalCount: result.totalCount });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'C++ incident search failed.',
      });
    }
  });

  app.post('/api/incidents', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const type = typeof body?.type === 'string' ? body.type : '';
    const location = typeof body?.location === 'string' ? body.location : '';
    const description = typeof body?.description === 'string' ? body.description : '';
    const priority = typeof body?.priority === 'string' ? body.priority : '';
    const longitude = Number(body?.longitude);
    const latitude = Number(body?.latitude);

    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
      return res.status(400).json({
        error: 'Invalid coordinates. Longitude must be -180..180 and latitude -90..90.',
      });
    }

    try {
      const result = await callCppEngine<
        CppResultBase & { incident: Incident; state: AppStatePayload }
      >({
        command: 'register_incident',
        type,
        location,
        description,
        priority,
        longitude,
        latitude,
      });

      if (!result.ok) {
        return res.status(result.status ?? 400).json({ error: result.error || 'Registration failed.' });
      }
      res.status(201).json({ incident: result.incident, state: result.state });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'C++ incident registration failed.',
      });
    }
  });

  app.patch('/api/incidents/:id/status', async (req, res) => {
    const { id } = req.params;
    const status = typeof req.body?.status === 'string' ? req.body.status : '';

    try {
      const result = await callCppEngine<
        CppResultBase & { incident: Incident; state: AppStatePayload }
      >({
        command: 'update_incident_status',
        incidentId: id,
        status,
      });

      if (!result.ok) {
        return res.status(result.status ?? 400).json({ error: result.error || 'Status update failed.' });
      }
      res.json({ incident: result.incident, state: result.state });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'C++ incident status update failed.',
      });
    }
  });

  app.patch('/api/units/:id/status', async (req, res) => {
    const { id } = req.params;
    const status = typeof req.body?.status === 'string' ? req.body.status : '';

    try {
      const result = await callCppEngine<
        CppResultBase & { unit: ResponseUnit; state: AppStatePayload }
      >({
        command: 'update_unit_status',
        unitId: id,
        status,
      });

      if (!result.ok) {
        return res.status(result.status ?? 400).json({ error: result.error || 'Unit status update failed.' });
      }
      res.json({ unit: result.unit, state: result.state });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'C++ unit status update failed.',
      });
    }
  });

  app.get('/api/dispatch/plan/:incidentId', async (req, res) => {
    const { incidentId } = req.params;

    try {
      const result = await callCppEngine<CppResultBase & { plan: DispatchPlanResponse }>({
        command: 'dispatch_plan',
        incidentId,
      });

      if (!result.ok) {
        return res.status(result.status ?? 404).json({ error: result.error || 'Incident not found.' });
      }
      res.json(result.plan);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'C++ dispatch planning failed.',
      });
    }
  });

  app.post('/api/dispatch/evaluate/:incidentId', async (req, res) => {
    const { incidentId } = req.params;
    const overrideAllocations = Array.isArray(req.body?.overrideAllocations)
      ? req.body.overrideAllocations
      : [];

    try {
      // 1. Ask C++ for required organizations & all eligible available candidate units
      const planRes = await callCppEngine<CppResultBase & { plan: DispatchPlanResponse }>({
        command: 'dispatch_plan',
        incidentId,
      });

      if (!planRes.ok) {
        return res.status(planRes.status ?? 404).json({
          error: planRes.error || 'Incident not found.',
        });
      }

      const plan = planRes.plan;

      // Check Mapbox token via C++ before requesting directions
      const tokenCheck = await callCppEngine<CppResultBase & { valid: boolean; error?: string }>({
        command: 'validate_token',
      });
      if (!tokenCheck.valid) {
        return res.status(400).json({
          error: tokenCheck.error || 'MAPBOX_TOKEN is missing or invalid.',
        });
      }

      // If incident itself is already dispatched/resolved or unrecognized, return structured C++ reason
      if (
        plan.incident.status === 'Dispatched' ||
        plan.incident.status === 'Responding' ||
        plan.incident.status === 'Resolved' ||
        plan.incident.status === 'Cancelled' ||
        plan.requiredOrganizations.length === 0
      ) {
        return res.json({
          evaluation: {
            incident: plan.incident,
            canDispatch: false,
            mapboxConfigured: plan.mapboxConfigured,
            errorMessage: plan.reason || 'Incident cannot be auto-routed in its current state.',
            requiredOrganizations: plan.requiredOrganizations,
            selections: [],
            candidateRoutes: {},
          } satisfies AutoRouteEvaluationResponse,
        });
      }

      const token = (process.env.MAPBOX_TOKEN || '').trim();
      const destLon = plan.incident.longitude;
      const destLat = plan.incident.latitude;

      // 2. Fetch real traffic-aware Mapbox directions (overview=full, geometries=geojson) for every eligible unit
      const candidateFetchJobs: Array<{
        organizationID: number;
        unitID: string;
        originLon: number;
        originLat: number;
      }> = [];

      for (const reqOrg of plan.requiredOrganizations) {
        for (const u of reqOrg.eligibleUnits) {
          candidateFetchJobs.push({
            organizationID: reqOrg.organization.id,
            unitID: u.id,
            originLon: u.longitude,
            originLat: u.latitude,
          });
        }
      }

      const candidates = await Promise.all(
        candidateFetchJobs.map(async (job) => {
          const fetched = await fetchRawMapboxDirections(
            job.originLon,
            job.originLat,
            destLon,
            destLat,
            token,
            true
          );
          return {
            organizationID: job.organizationID,
            unitID: job.unitID,
            mapboxJson: fetched.ok && fetched.rawJson ? fetched.rawJson : '',
            fetchError: fetched.ok ? '' : fetched.errorMessage || 'Mapbox request failed.',
          };
        })
      );

      // If Mapbox rejected every request due to network/auth failure, surface a clear 502 error
      if (candidates.length > 0 && candidates.every((c) => Boolean(c.fetchError))) {
        return res.status(502).json({
          error: candidates[0].fetchError || 'Mapbox routing requests failed.',
        });
      }

      // 3. Hand all candidate Mapbox responses to C++ so C++ picks the fastest valid unit per organization
      const evalRes = await callCppEngine<
        CppResultBase & { evaluation: AutoRouteEvaluationResponse }
      >({
        command: 'evaluate_auto_routes',
        incidentId,
        overrideAllocations,
        candidates,
      });

      if (!evalRes.ok) {
        return res.status(evalRes.status ?? 400).json({
          error: evalRes.error || 'C++ automatic route evaluation failed.',
        });
      }

      return res.json({ evaluation: evalRes.evaluation });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Automatic route evaluation failed.',
      });
    }
  });

  app.post('/api/dispatch', async (req, res) => {
    const incidentId = typeof req.body?.incidentId === 'string' ? req.body.incidentId.trim() : '';
    const allocations = Array.isArray(req.body?.allocations) ? req.body.allocations : [];

    if (!incidentId) {
      return res.status(400).json({ error: 'incidentId is required.' });
    }

    try {
      // Step 1: Authoritative C++ pre-flight validation & unit allocation selection
      const prep = await callCppEngine<
        CppResultBase & {
          incidentId: string;
          legs: Array<{
            organizationID: number;
            organizationName: string;
            unitID: string;
            originLongitude: number;
            originLatitude: number;
            destinationLongitude: number;
            destinationLatitude: number;
          }>;
        }
      >({
        command: 'dispatch_prepare',
        incidentId,
        allocations,
      });

      if (!prep.ok) {
        const msg = prep.error || 'Dispatch validation failed.';
        const stale =
          /unavailable|ineligible|already/i.test(msg);
        return res.status(prep.status ?? 400).json({ error: msg, stale });
      }

      const token = (process.env.MAPBOX_TOKEN || '').trim();

      // Step 2: Fetch raw Mapbox driving-traffic route options for every C++-selected unit
      const mapboxResponses: string[] = [];
      for (const leg of prep.legs) {
        const fetched = await fetchRawMapboxDirections(
          leg.originLongitude,
          leg.originLatitude,
          leg.destinationLongitude,
          leg.destinationLatitude,
          token,
          true
        );
        if (!fetched.ok || !fetched.rawJson) {
          return res.status(502).json({
            error: `Routing failed for ${leg.unitID}: ${fetched.errorMessage || 'Unknown routing error.'} No unit was dispatched and no ETA was invented.`,
          });
        }
        mapboxResponses.push(fetched.rawJson);
      }

      // Step 3: C++ parses Mapbox JSON, picks fastest route, commits atomically & saves data/*.txt
      const commit = await callCppEngine<
        CppResultBase & { createdRecords: DispatchRecord[]; state: AppStatePayload }
      >({
        command: 'dispatch_commit',
        incidentId,
        allocations,
        mapboxResponses,
      });

      if (!commit.ok) {
        return res.status(commit.status ?? 400).json({ error: commit.error || 'Dispatch commit failed.' });
      }

      res.status(201).json({
        createdRecords: commit.createdRecords,
        state: commit.state,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'C++ dispatch execution failed.',
      });
    }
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

    const tokenCheck = await callCppEngine<CppResultBase & { valid: boolean }>({
      command: 'validate_token',
    });
    const token = (process.env.MAPBOX_TOKEN || '').trim();
    const candidates: Array<{ url: string; source: string }> = [];
    if (tokenCheck.valid && token) {
      candidates.push({
        url: `https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/256/${z}/${x}/${y}@2x?access_token=${encodeURIComponent(token)}`,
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

    try {
      const tokenCheck = await callCppEngine<CppResultBase & { valid: boolean }>({
        command: 'validate_token',
      });
      if (!tokenCheck.valid) {
        return res.json({ routes: {}, mapboxConfigured: false });
      }

      const token = (process.env.MAPBOX_TOKEN || '').trim();
      const limitedLegs = rawLegs.slice(0, 12);

      const cppLegs: Array<{ id: string; mapboxJson: string }> = [];
      await Promise.all(
        limitedLegs.map(async (leg: Record<string, unknown>) => {
          const id = typeof leg?.id === 'string' ? leg.id.trim() : '';
          const originLon = Number(leg?.originLon);
          const originLat = Number(leg?.originLat);
          const destLon = Number(leg?.destLon);
          const destLat = Number(leg?.destLat);

          if (
            !id ||
            !Number.isFinite(originLon) ||
            !Number.isFinite(originLat) ||
            !Number.isFinite(destLon) ||
            !Number.isFinite(destLat)
          ) {
            return;
          }

          const fetched = await fetchRawMapboxDirections(
            originLon,
            originLat,
            destLon,
            destLat,
            token,
            true
          );
          if (fetched.ok && fetched.rawJson) {
            cppLegs.push({ id, mapboxJson: fetched.rawJson });
          }
        })
      );

      if (cppLegs.length === 0) {
        return res.json({ routes: {}, mapboxConfigured: true });
      }

      // Let C++ parse Mapbox JSON and select fastest route + geometry for each leg
      const selected = await callCppEngine<
        CppResultBase & { routes: Record<string, RouteGeometryInfo>; mapboxConfigured: boolean }
      >({
        command: 'mapbox_select_routes',
        legs: cppLegs,
      });

      res.json({
        routes: selected.routes || {},
        mapboxConfigured: Boolean(selected.mapboxConfigured),
      });
    } catch {
      res.json({ routes: {}, mapboxConfigured: false });
    }
  });

  app.post('/api/mapbox/test', async (_req, res) => {
    try {
      const tokenCheck = await callCppEngine<
        CppResultBase & { valid: boolean; error?: string }
      >({
        command: 'validate_token',
      });

      if (!tokenCheck.valid) {
        const result: MapboxTestResult = {
          configured: false,
          connected: false,
          message: tokenCheck.error || 'MAPBOX_TOKEN is missing.',
        };
        return res.json(result);
      }

      const token = (process.env.MAPBOX_TOKEN || '').trim();
      const fetched = await fetchRawMapboxDirections(
        73.0479,
        33.6844,
        73.0551,
        33.6844,
        token,
        false
      );

      if (!fetched.ok || !fetched.rawJson) {
        const result: MapboxTestResult = {
          configured: true,
          connected: false,
          message: fetched.errorMessage || 'Mapbox connection failed.',
        };
        return res.json(result);
      }

      const parsed = await callCppEngine<CppResultBase & MapboxTestResult>({
        command: 'mapbox_parse_test',
        mapboxJson: fetched.rawJson,
      });

      return res.json({
        configured: Boolean(parsed.configured),
        connected: Boolean(parsed.connected),
        message: parsed.message,
        ...(parsed.sampleRoutesCount !== undefined
          ? { sampleRoutesCount: parsed.sampleRoutesCount }
          : {}),
      });
    } catch (err) {
      const result: MapboxTestResult = {
        configured: true,
        connected: false,
        message: err instanceof Error ? err.message : 'Mapbox connection test failed.',
      };
      return res.json(result);
    }
  });

  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status =
        typeof (err as { status?: unknown })?.status === 'number' &&
        (err as { status: number }).status >= 400 &&
        (err as { status: number }).status < 600
          ? (err as { status: number }).status
          : 500;
      return res.status(status).json({
        error: status === 400 ? 'Invalid request.' : 'Internal server error.',
      });
    }
  );

  if (!IS_PROD) {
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
