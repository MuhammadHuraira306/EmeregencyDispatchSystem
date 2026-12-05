# RESPONSE 360 Test Report

Build environments verified:
- C++ Engine & JSON Bridge (`Makefile` / `g++ -std=c++17 -Wall -Wextra -pedantic`): **PASS (0 warnings)**
- TypeScript / React + Express Gateway (`npm run lint` + `npm run build`): **PASS**

| Scenario | Result | Verification Method |
|---|---|---|
| 1. Register emergency incident (C++ core validation & ID assignment) | PASS | Verified via `api_bridge` unit test and live browser E2E (`INC-001` Fire, `INC-002` Medical) |
| 2. Auto-open Dispatch Center & trigger route calculation immediately | PASS | Live Playwright E2E confirmed registration jumps straight to Dispatch Center and calculates routes without manual unit clicks |
| 3. Automatic fastest-unit & fastest-route selection per org (`selectFastestRoutesForIncident`) | PASS | Verified `AM-003` (4.0 min) beats `AM-001` (12.3 min) and `FR-002` (6.0 min) beats `FR-001` (10.5 min) in C++ & live Mapbox API |
| 4. Immediate org-colored GeoJSON road polylines & ETA markers on `TacticalMap` | PASS | Live Playwright E2E rendered 3 distinct org-colored road routes (`#ff7a59`, `#4edea3`, `#4d8eff`) with unit ETAs & fit bounds |
| 5. Multi-organization dispatch routes (Fire: Fire + Ambulance + Police) | PASS | Live `POST /api/dispatch/evaluate/INC-001` & E2E verified 3 org selections and 3 GeoJSON road geometries (50, 52, 35 points) |
| 6. Route Information Summary panel accuracy (`Organization`, `Selected Unit`, `ETA`, `Distance`, `Route Status`) | PASS | Verified live rendered summary table matches C++ evaluation JSON |
| 7. Preview mode safety (leaving/reloading before confirmation commits nothing) | PASS | Verified via `evaluate_auto_routes` disk snapshot check and live browser navigation to Response Units (`0 Dispatched`) |
| 8. Explicit dispatch confirmation & atomic commit (`dispatch_prepare` -> Mapbox -> `dispatch_commit`) | PASS | Live E2E `Confirm & Dispatch Units` committed `DSP-001`, updated `INC-002` and `AM-003` to `Dispatched`, and survived page reload |
| 9. Unavailable unit exclusion & no-available-units handling (`no_units`) | PASS | Verified in isolated C++ test and live API (`AM-003` Unavailable excluded; `FR-001` + `FR-002` Unavailable sets `canDispatch: false`) |
| 10. Invalid unit coordinates or missing GeoJSON road geometry rejection (`requireGeometry=true`) | PASS | Verified in isolated `evaluate_auto_routes` C++ test (geometry-less route rejected; equal-ETA tie breaks by shorter distance) |
| 11. Mapbox missing or secret (`sk.`) token rejection | PASS | Verified in `routing_token_tests.cpp` and `evaluate_auto_routes` (returns HTTP 400 without fabricating ETA or geometry) |
| 12. Failed Mapbox route handling (`no_route` blocks commit cleanly) | PASS | Verified in `dispatch_transaction_tests.cpp` and isolated `evaluate_auto_routes` test (`NoRoute` sets `status: no_route`, `canDispatch: false`) |
| 13. Manual unit override & `Auto-Pick Fastest` recalculation | PASS | Live Playwright E2E switched `FR-002` -> `FR-001`, verified `Operator Override` route update, then reset via `Auto-Pick Fastest` |
| 14. Switching incidents clears stale preview routes & triggers fresh evaluation | PASS | Live Playwright E2E verified registering `INC-002` cleared Fire polylines immediately and rendered only Medical route |
| 15. Duplicate dispatch prevention & atomic stale-unit race protection (`stale: true`) | PASS | `dispatch_transaction_tests.cpp` + live `POST /api/dispatch` test when unit flipped `Unavailable` returned HTTP 400 `stale: true` |
| 16. Nested Mapbox `legs` duration/distance & geometry extraction immunity | PASS | `routing.cpp` (`braceDepth == 1 && bracketDepth == 0`) verified in C++ unit test against synthetic `legs` inflation |
| 17. Existing C++ regression suites (`dispatch_transaction_tests`, `routing_token_tests`, `storage_roundtrip_tests`) | PASS | All 3 compiled cleanly with `-Wall -Wextra` and exited 0 |
| 18. Windows build & script portability updates | VERIFIED BY INSPECTION / CROSS-CHECK | Updated `Makefile` (`.exe` + `-lwininet`), `build.bat`, `server.ts` (`win32`), and `package.json` (`tsx server.ts --production`); Windows native execution itself requires a Windows host |
| 19. Browser runtime health (`playwright-cli console error`) | PASS | Zero browser console errors and zero warnings across full multi-page E2E flow |

## Remaining Limitations

- Live Mapbox `driving-traffic` routing and vector/raster tiles require a valid public (`pk.`) `MAPBOX_TOKEN` in server environment variables and outbound HTTPS access; when routing fails or token is missing, the system aborts cleanly without inventing ETAs or straight-line routes.
- Fleet coordinates in `data/units.txt` represent demonstration sector stations in Islamabad rather than live GPS telemetry.
- Windows native build updates (`build.bat`, `Makefile` Windows branch, `server.ts` `win32` binary path, and `package.json` `start` script) were verified by code review on this Linux container and require a Windows MinGW environment for native `.exe` execution.

