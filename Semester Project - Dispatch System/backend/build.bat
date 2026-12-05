@echo off
setlocal
cd /d "%~dp0"
g++ -std=c++17 -Wall -pedantic main.cpp source/incidents.cpp source/organizations.cpp source/response_units.cpp source/routing.cpp source/dispatch.cpp source/storage.cpp -o response360.exe -lwininet
if errorlevel 1 (
    echo.
    echo Build failed. Check the compiler messages above.
    pause
    exit /b 1
)
echo.
echo RESPONSE 360 compiled successfully.
echo Set MAPBOX_TOKEN in this PowerShell session before using Mapbox routing.
pause
