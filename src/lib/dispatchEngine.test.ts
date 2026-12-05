import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ORGANIZATIONS,
  DEFAULT_UNITS,
  buildDispatchPlan,
  commitDispatchWithRoutes,
  generateNextIncidentId,
  getRequiredOrganizationIds,
  isValidCategory,
  parseDispatchesText,
  parseIncidentsText,
  parseMapboxRoutes,
  parseUnitsText,
  selectFastestRoute,
  serializeDispatchesText,
  serializeIncidentsText,
  serializeUnitsText,
  validateMapboxToken,
} from './dispatchEngine';
import type { DispatchRecord, Incident } from '../types';

test('category validation matches C++ backend rules', () => {
  assert.equal(isValidCategory('Fire'), true);
  assert.equal(isValidCategory('Building Fire'), true);
  assert.equal(isValidCategory('Road Accident'), true);
  assert.equal(isValidCategory('Medical Emergency'), true);
  assert.equal(isValidCategory('Building Collapse'), true);
  assert.equal(isValidCategory('Flood'), true);
  assert.equal(isValidCategory('Other'), true);
  assert.equal(isValidCategory('Unrecognized Buzzword'), false);
  assert.equal(isValidCategory('   '), false);
});

test('organization matching reproduces C++ dispatch rules', () => {
  assert.deepEqual(getRequiredOrganizationIds('Building Fire'), [1, 2, 3]);
  assert.deepEqual(getRequiredOrganizationIds('Road Accident'), [2, 3, 4]);
  assert.deepEqual(getRequiredOrganizationIds('Medical Emergency'), [2]);
  assert.deepEqual(getRequiredOrganizationIds('Building Collapse'), [4, 2, 3]);
  assert.deepEqual(getRequiredOrganizationIds('Flood Rescue'), [4, 2, 3]);
  assert.deepEqual(getRequiredOrganizationIds('Other'), []);
});

test('incident ID generation pads to 3 digits and increments highest', () => {
  assert.equal(generateNextIncidentId([]), 'INC-001');
  const existing: Incident[] = [
    {
      id: 'INC-001',
      type: 'Fire',
      location: 'Blue Area',
      description: 'Test',
      priority: 'Critical',
      status: 'Reported',
      longitude: 73.05,
      latitude: 33.7,
    },
    {
      id: 'INC-009',
      type: 'Medical',
      location: 'F-7',
      description: 'Test',
      priority: 'High',
      status: 'Verified',
      longitude: 73.06,
      latitude: 33.72,
    },
  ];
  assert.equal(generateNextIncidentId(existing), 'INC-010');
});

test('storage quoted-text roundtrip preserves incidents, units, and dispatches', () => {
  const incidents: Incident[] = [
    {
      id: 'INC-001',
      type: 'Building Fire',
      location: 'Blue Area "Plaza 14"',
      description: 'Electrical fire on 4th floor',
      priority: 'Critical',
      status: 'Reported',
      longitude: 73.05,
      latitude: 33.7,
    },
  ];
  const serializedInc = serializeIncidentsText(incidents);
  const parsedInc = parseIncidentsText(serializedInc);
  assert.deepEqual(parsedInc, incidents);

  const legacyLine = '"INC-002" "Medical" "F-6" "Legacy line without coords" "High" "Reported"\n';
  const parsedLegacy = parseIncidentsText(legacyLine);
  assert.equal(parsedLegacy[0].longitude, -999);
  assert.equal(parsedLegacy[0].latitude, -999);

  const units = DEFAULT_UNITS.map((u) => ({ ...u }));
  units[0].status = 'Dispatched';
  const parsedUnits = parseUnitsText(serializeUnitsText(units));
  assert.equal(parsedUnits[0].status, 'Dispatched');
  assert.equal(parsedUnits.length, 8);

  const dispatches: DispatchRecord[] = [
    {
      dispatchID: 'DSP-001',
      incidentID: 'INC-001',
      unitID: 'FR-001',
      organizationID: 1,
      organizationName: 'Fire and Rescue Service',
      originLongitude: 73.0551,
      originLatitude: 33.6844,
      destinationLongitude: 73.05,
      destinationLatitude: 33.7,
      routeName: 'Mapbox Route 1',
      distanceKm: 2.45,
      trafficLevel: 'Mapbox duration estimate',
      estimatedMinutes: 5.2,
      status: 'Dispatched',
    },
  ];
  const parsedDispatches = parseDispatchesText(serializeDispatchesText(dispatches));
  assert.deepEqual(parsedDispatches, dispatches);
});

test('Mapbox token validation rejects missing and secret sk. tokens', () => {
  assert.equal(validateMapboxToken(undefined).valid, false);
  assert.equal(validateMapboxToken('').valid, false);
  assert.equal(validateMapboxToken('sk.secret123').valid, false);
  assert.equal(validateMapboxToken('invalid.token').valid, false);
  assert.equal(validateMapboxToken('pk.public_token_123').valid, true);
});

test('Mapbox route parser selects lowest estimated duration route and extracts GeoJSON geometry', () => {
  const parsed = parseMapboxRoutes({
    code: 'Ok',
    routes: [
      { distance: 4500, duration: 540 },
      {
        distance: 5100,
        duration: 360,
        geometry: {
          type: 'LineString',
          coordinates: [
            [73.0551, 33.6844],
            [73.0525, 33.692],
            [73.05, 33.7],
          ],
        },
      },
    ],
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.routes.length, 2);
  const fastest = selectFastestRoute(parsed.routes);
  assert.ok(fastest);
  assert.equal(fastest.name, 'Mapbox Route 2');
  assert.equal(fastest.estimatedMinutes, 6);
  assert.equal(fastest.distanceKm, 5.1);
  assert.equal(fastest.geometry?.length, 3);
  assert.deepEqual(fastest.geometry?.[0], [73.0551, 33.6844]);

  const bad = parseMapboxRoutes({ code: 'NoRoute', routes: [] });
  assert.equal(bad.ok, false);
});

test('atomic dispatch fails cleanly if any required route fails and prevents duplicate dispatch', () => {
  const incidents: Incident[] = [
    {
      id: 'INC-001',
      type: 'Fire',
      location: 'Blue Area',
      description: 'Electrical fire',
      priority: 'Critical',
      status: 'Reported',
      longitude: 73.05,
      latitude: 33.7,
    },
  ];
  const units = DEFAULT_UNITS.map((u) => ({ ...u }));
  const dispatches: DispatchRecord[] = [];

  // Partial routing failure (missing PL-001 route) -> rollback everything
  const failedResult = commitDispatchWithRoutes({
    incidentId: 'INC-001',
    allocations: [],
    routesByUnitId: {
      'FR-001': { name: 'Mapbox Route 1', distanceKm: 2.1, trafficLevel: 'Mapbox duration estimate', estimatedMinutes: 4 },
      'AM-001': { name: 'Mapbox Route 1', distanceKm: 3.4, trafficLevel: 'Mapbox duration estimate', estimatedMinutes: 6 },
    },
    incidents,
    organizations: DEFAULT_ORGANIZATIONS,
    units,
    dispatches,
  });
  assert.equal(failedResult.ok, false);
  assert.equal(failedResult.incidents[0].status, 'Reported');
  assert.equal(failedResult.units[0].status, 'Available');
  assert.equal(failedResult.dispatches.length, 0);

  // Full routing success -> commits all 3 units & incident atomically
  const successResult = commitDispatchWithRoutes({
    incidentId: 'INC-001',
    allocations: [],
    routesByUnitId: {
      'FR-001': { name: 'Mapbox Route 1', distanceKm: 2.1, trafficLevel: 'Mapbox duration estimate', estimatedMinutes: 4 },
      'AM-001': { name: 'Mapbox Route 1', distanceKm: 3.4, trafficLevel: 'Mapbox duration estimate', estimatedMinutes: 6 },
      'PL-001': { name: 'Mapbox Route 1', distanceKm: 2.6, trafficLevel: 'Mapbox duration estimate', estimatedMinutes: 5 },
    },
    incidents,
    organizations: DEFAULT_ORGANIZATIONS,
    units,
    dispatches,
  });
  assert.equal(successResult.ok, true);
  assert.equal(successResult.createdRecords.length, 3);
  assert.equal(successResult.incidents[0].status, 'Dispatched');
  assert.equal(successResult.units.find((u) => u.id === 'FR-001')?.status, 'Dispatched');
  assert.equal(successResult.units.find((u) => u.id === 'AM-001')?.status, 'Dispatched');
  assert.equal(successResult.units.find((u) => u.id === 'PL-001')?.status, 'Dispatched');

  // Duplicate dispatch is prevented
  const planAfter = buildDispatchPlan(
    successResult.incidents[0],
    DEFAULT_ORGANIZATIONS,
    successResult.units,
    successResult.dispatches,
    true
  );
  assert.equal(planAfter.canDispatch, false);
});
