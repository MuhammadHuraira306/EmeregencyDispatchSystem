#include <iostream>
#include <string>
#include "../headers/storage.h"

using namespace std;

int main(int argc, char *argv[])
{
    Incident incidents[MAX_INCIDENTS] = {};
    ResponseUnit units[MAX_UNITS] = {};
    DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
    incidents[0] = {
        "INC-TEST", "Fire", "Test location", "Test description",
        "Critical", "Dispatched", 73.05, 33.70
    };
    units[0] = {
        "FR-TEST", 1, "Fire engine", "Dispatched", 73.06, 33.71
    };
    dispatches[0] = {
        "DSP-001", "INC-TEST", "FR-TEST", 1, "Fire service",
        73.05, 33.70, 73.06, 33.71, "Mapbox Route 1", 4.5,
        "Mapbox duration estimate", 8.0, "Dispatched"
    };

    bool failureTest = argc > 1 && string(argv[1]) == "failure";
    if (failureTest)
    {
        bool saved = saveData(incidents, 1, units, 1, dispatches, 1);
        if (saved)
        {
            cerr << "FAIL: save unexpectedly succeeded without a data directory.\n";
            return 1;
        }
        cout << "PASS: save failure is reported when temporary files cannot be opened.\n";
        return 0;
    }

    if (!saveData(incidents, 1, units, 1, dispatches, 1))
    {
        cerr << "FAIL: valid data did not save.\n";
        return 1;
    }

    Incident loadedIncidents[MAX_INCIDENTS] = {};
    ResponseUnit loadedUnits[MAX_UNITS] = {};
    DispatchRecord loadedDispatches[MAX_DISPATCH_RECORDS] = {};
    int incidentCount = 0;
    int unitCount = 0;
    int dispatchCount = 0;
    loadData(loadedIncidents, incidentCount, loadedUnits, unitCount,
             loadedDispatches, dispatchCount);

    if (incidentCount != 1 || unitCount != 1 || dispatchCount != 1 ||
        loadedIncidents[0].id != "INC-TEST" ||
        loadedIncidents[0].longitude != 73.05 ||
        loadedUnits[0].status != "Dispatched" ||
        loadedDispatches[0].dispatchID != "DSP-001" ||
        loadedDispatches[0].estimatedMinutes != 8.0)
    {
        cerr << "FAIL: persisted data did not survive reload.\n";
        return 1;
    }

    cout << "PASS: incidents, units, and dispatches survive save and reload.\n";
    return 0;
}
