# RESPONSE 360 — Express ↔ C++ JSON Bridge Protocol

## Transport
- Executable: `Semester Project - Dispatch System/backend/response360_api`
- Working Directory: `Semester Project - Dispatch System/backend/`
- Request: Single JSON object written to `stdin` (closed after write).
- Response: Single JSON object written to `stdout` (`{"ok": true, ...}` or `{"ok": false, "status": <HTTP_CODE>, "error": "..."}`).
- Concurrency: Node.js Express serializes all C++ engine invocations through an in-process mutex queue, and `storage.cpp` performs atomic temp/backup file swaps on `data/incidents.txt`, `data/units.txt`, and `data/dispatches.txt`.

## Commands

| Command | Authoritative C++ Functions Called | Input Fields | Output Fields |
|---|---|---|---|
| `get_state` | `initializeOrganizations`, `initializeUnits`, `loadData`, `getRequiredOrganizationIDsForType`, `validatePublicMapboxToken` | `{}` | `state: { incidents, organizations, units, dispatches, mapboxConfigured }` |
| `register_incident` | `registerIncidentRecord`, `saveData` | `type, location, description, priority, longitude, latitude` | `incident, state` |
| `update_incident_status` | `setIncidentStatusRecord`, `saveData` | `incidentId, status` | `incident, state` |
| `search_incidents` | `searchIncidentsMatching` | `query, priority, category, status` | `incidents, totalCount` |
| `update_unit_status` | `setUnitStatusRecord`, `saveData` | `unitId, status` | `unit, state` |
| `dispatch_plan` | `buildDispatchPlanForIncident`, `validatePublicMapboxToken` | `incidentId` | `plan: { incident, canDispatch, reason?, requiredOrganizations, mapboxConfigured }` |
| `evaluate_auto_routes` | `validatePublicMapboxToken`, `selectBestRouteFromJson(requireGeometry=true)`, `selectFastestRoutesForIncident` | `incidentId, overrideAllocations?, candidates: [{ organizationID, unitID, mapboxJson?, fetchError? }]` | `evaluation: { incident, canDispatch, mapboxConfigured, errorMessage?, requiredOrganizations, selections, candidateRoutes }` |
| `dispatch_prepare` | `validatePublicMapboxToken`, `validateAndPrepareDispatch` | `incidentId, allocations` | `incidentId, legs` |
| `dispatch_commit` | `selectBestRouteFromJson`, `commitDispatchTransaction`, `saveData` | `incidentId, allocations, mapboxResponses` | `createdRecords, state` |
| `mapbox_select_routes` | `validatePublicMapboxToken`, `selectBestRouteFromJson` | `legs: [{ id, mapboxJson }]` | `routes, mapboxConfigured` |
| `mapbox_parse_test` | `validatePublicMapboxToken`, `parseMapboxDirectionsJson` | `mapboxJson` | `configured, connected, message, sampleRoutesCount` |
| `validate_token` | `validatePublicMapboxToken` | `{}` | `valid, error` |
