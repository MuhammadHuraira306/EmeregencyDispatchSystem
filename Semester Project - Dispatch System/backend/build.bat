@echo off
setlocal
cd /d "%~dp0"
g++ -std=c++17 -Wall -pedantic main.cpp source/incidents.cpp source/organizations.cpp source/response_units.cpp source/routing.cpp source/dispatch.cpp source/storage.cpp -o response360.exe -lwininet
if errorlevel 1 (
    echo.
    echo Console build failed. Check the compiler messages above.
    pause
    exit /b 1
)
g++ -std=c++17 -Wall -pedantic source/api_bridge.cpp source/incidents.cpp source/organizations.cpp source/response_units.cpp source/routing.cpp source/dispatch.cpp source/storage.cpp -o response360_api.exe -lwininet
if errorlevel 1 (
    echo.
    echo API bridge build failed. Check the compiler messages above.
    pause
    exit /b 1
)
echo.
echo RESPONSE 360 (response360.exe and response360_api.exe) compiled successfully.
echo Set MAPBOX_TOKEN in PowerShell before running routes: $env:MAPBOX_TOKEN="pk.YOUR_TOKEN"
pause
