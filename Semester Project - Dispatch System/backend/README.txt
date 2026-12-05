RESPONSE 360 - C++ Emergency Dispatch System

BUILD
-----
Open PowerShell in this backend folder and run:
    .\build.bat

The script uses MinGW g++, compiles every source file, and links WinINet.
It creates response360.exe in this folder.

RUN
---
    .\response360.exe

MAPBOX CONFIGURATION
--------------------
Set a public Mapbox token (pk.) in the same PowerShell session:
    $env:MAPBOX_TOKEN = "pk.YOUR_PUBLIC_TOKEN"
Do not use a secret sk. token or hardcode a token.

Menu option 10 tests the API connection. Routing option 8 asks for the
response unit origin and incident destination coordinates. It uses the
Mapbox driving-traffic profile and compares returned route durations.

MENU
----
1. Register new incident
2. View all incidents
3. Update incident status
4. Search incident by ID
5. View organizations
6. View response units
7. Update unit status
8. Dispatch an incident
9. View dispatch records
10. Test Mapbox connection
11. Exit

PERSISTENCE
-----------
Incidents, unit statuses, and dispatch records are stored as quoted text
records in data/incidents.txt, data/units.txt, and data/dispatches.txt.
Run the executable from this backend folder so relative data paths work.

LIMITATIONS
-----------
- No real GPS or live incident vehicle coordinates are obtained.
- Coordinates are entered manually.
- Mapbox is used for route information only; this console app does not draw a map.
- Mapbox returned durations and distances are estimates, not guarantees.
- Dispatch rules use beginner-friendly keyword matching and sample organizations.
