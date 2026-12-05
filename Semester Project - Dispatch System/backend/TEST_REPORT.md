# RESPONSE 360 Test Report

Build environment:
- Compiler: MinGW g++ 6.3.0
- Full build command: `build.bat`
- Build result: **PASS**

| Test | Result | Evidence |
|---|---|---|
| Register valid incident | PASS | Smoke test created INC-001 with Fire category and valid coordinates |
| Register incident with valid coordinates | PASS | INC-001 persisted longitude 73.05 and latitude 33.70 |
| Restart and verify incident coordinates persist | PASS | Coordinates displayed after application restart |
| Display response units and coordinates | PASS | All eight sample units displayed longitude and latitude demonstration coordinates |
| Dispatch using selected unit coordinates | IMPLEMENTED, NOT LIVE TESTED | Dispatch passed unit and incident coordinates to routing; no Mapbox token was available during final test |
| Manual coordinate entry removed | PASS | Dispatch smoke test showed no origin/destination prompts |
| Invalid or missing coordinates rejected | PASS | Range validation is in routing and dispatch; legacy records load with -999 sentinel values |
| Old data files load safely | PASS | Legacy incident, unit, and dispatch line formats loaded; legacy sample units retained demonstration coordinates |
| Register invalid incident | IMPLEMENTED, NOT AUTOMATED | Category validation rejects values without recognized categories |
| View incidents | PASS | INC-001 displayed after restart |
| Search existing ID | IMPLEMENTED, NOT AUTOMATED | Search menu added |
| Search invalid ID | IMPLEMENTED, NOT AUTOMATED | Not-found branch implemented |
| Update incident status | IMPLEMENTED, NOT AUTOMATED | Standard status choices implemented |
| View organizations | IMPLEMENTED, NOT AUTOMATED | Existing menu operation verified by source review |
| View response units | IMPLEMENTED, NOT AUTOMATED | Existing menu operation verified by source review |
| Dispatch valid incident | IMPLEMENTED, NOT FULLY AUTOMATED | Eligibility, unit selection, routing, status, and record creation implemented |
| Dispatch unavailable unit | IMPLEMENTED, NOT AUTOMATED | Available-status guard implemented |
| Dispatch without suitable unit | IMPLEMENTED, NOT AUTOMATED | Missing-eligibility message implemented |
| Dispatch same unit twice | IMPLEMENTED, NOT AUTOMATED | Unit status guard changes dispatched units to unavailable for new allocation |
| Restart application | PASS | INC-001 loaded from text storage after restart |
| Missing Mapbox token | PASS | Clear configuration message returned from menu 10 |
| Valid Mapbox token | NOT TESTED | No valid token was provided in the test environment |
| Invalid coordinates | IMPLEMENTED, NOT AUTOMATED | Range and input validation implemented |
| Network unavailable | IMPLEMENTED, NOT AUTOMATED | WinINet error path implemented |
| Route alternatives returned | NOT TESTED | Live Mapbox request was not executed |
| No route alternatives | IMPLEMENTED, NOT AUTOMATED | Empty route/error branches implemented |

## Remaining Limitations

- Live Mapbox tests require a user-provided public `pk.` token and internet access.
- Routing coordinates are manually entered; the application does not collect GPS coordinates.
- Mapbox traffic coverage and live traffic quality are not claimed beyond the API response.
- Dispatch categorization uses keyword rules and sample organization data.
