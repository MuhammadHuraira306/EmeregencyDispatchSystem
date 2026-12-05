# RESPONSE 360 Test Report

Build environments verified:
- C++ Engine & JSON Bridge (`Makefile`): `g++ -std=c++17 -Wall -pedantic` -> **PASS (0 warnings)**
- TypeScript / React + Express Gateway: `npm run lint` (`tsc --noEmit`) & `npm run build` (`vite build`) -> **PASS**

| Test | Result | Evidence |
|---|---|---|
| Register valid incident (C++ core) | PASS | Verified via `api_bridge` unit test and E2E browser flow (`INC-001` Fire, `INC-002` Medical, `INC-003` Collapse) |
| Register invalid category / coordinates (C++ validation) | PASS | `"SpaceAttack"` and out-of-range coordinates (`250`) rejected with HTTP 400 by `incidents.cpp` without UI duplication |
| Incident keyword/filter search (C++ core) | PASS | `searchIncidentsMatching` via `GET /api/incidents/search` -> `search_incidents` returned matching records (`"cardiac"` -> `INC-002`) |
| Organization matching (C++ rules) | PASS | C++ emitted `[1,2,3]` for Fire, `[2]` for Medical, and `[4,2,3]` for Collapse; displayed in Incident Details & Dispatch Center |
| Atomic multi-organization dispatch (C++ & Mapbox) | PASS | `dispatch_transaction_tests.cpp` (7/7 assertions) and live E2E Fire dispatch (`DSP-001..DSP-003` for `FR-001`, `AM-001`, `PL-001`) |
| Route failure / missing token rollback (C++ atomic guard) | PASS | `dispatch_transaction_tests.cpp` and `api_bridge` test verified partial route failure or missing `MAPBOX_TOKEN` aborts all legs without mutating status or inventing ETA |
| Duplicate incident / unit dispatch guard | PASS | `dispatch_transaction_tests.cpp`, `api_bridge` tests, and Dispatch Center E2E blocked re-dispatching `INC-001` or busy unit `AM-001` |
| Mapbox token validation (`sk.` & missing rejected) | PASS | `routing_token_tests.cpp` rejected empty token and `sk.` token without network request |
| Live Mapbox `driving-traffic` connection & fastest route selection | PASS | Live `POST /api/mapbox/test` succeeded; `routing.cpp` parsed multi-alternative Mapbox responses (`Mapbox Route 2` selected as fastest for `AM-001`: 5.04 km, 11.8 min) |
| Nested Mapbox `legs` JSON immunity | PASS | `extractTopLevelNumber` ignores nested `legs` distance/duration fields in favor of route-level totals |
| Text-file persistence & reload (`data/*.txt`) | PASS | `storage_roundtrip_tests.cpp` (roundtrip + failure guard) and browser reload verified `INC-001`, `INC-002`, unit statuses, and `DSP-001..DSP-003` survive reload |
| Unit status transitions & fleet readiness | PASS | E2E toggle on `FR-002` and dispatched busy markers (`FR-001`, `AM-001`, `PL-001`) persisted via `response_units.cpp` + `storage.cpp` |

## Remaining Limitations

- Live Mapbox routing and map tiles require a valid public (`pk.`) `MAPBOX_TOKEN` in server environment variables and outbound internet access (CARTO Dark tiles serve as visual tile fallback if needed, while routing strictly aborts without inventing ETAs).
- Fleet coordinates in `data/units.txt` are demonstration sector positions in Islamabad, not live GPS telemetry.
- Windows native console binary (`response360.exe` via `build.bat`) shares the same `source/*.cpp` business logic and requires running on Windows with MinGW (`-lwininet`).
