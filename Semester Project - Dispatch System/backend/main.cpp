#include <iostream>
#include <limits>
#include "headers/incidents.h"
#include "headers/organizations.h"
#include "headers/response_units.h"
#include "headers/dispatch.h"
#include "headers/storage.h"

using namespace std;

int main()
{
    Incident incidents[MAX_INCIDENTS];
    Organization organizations[MAX_ORGANIZATIONS];
    ResponseUnit units[MAX_UNITS];
    DispatchRecord dispatches[MAX_DISPATCH_RECORDS];

    int incidentCount = 0;
    int organizationCount = 0;
    int unitCount = 0;
    int dispatchCount = 0;

    initializeOrganizations(organizations, organizationCount);
    initializeUnits(units, unitCount);

    // Restore incidents, unit statuses, and dispatch history from disk.
    loadData(incidents, incidentCount, units, unitCount,
             dispatches, dispatchCount);

    int choice = 0;

    do
    {
        cout << "\n================================================\n";
        cout << "                 RESPONSE 360                   \n";
        cout << "          EMERGENCY DISPATCH SYSTEM             \n";
        cout << "================================================\n";

        cout << "\n1. Register New Incident\n";
        cout << "2. View All Incidents\n";
        cout << "3. Update Incident Status\n";
        cout << "4. Search Incident\n";
        cout << "5. View Organizations\n";
        cout << "6. View Response Units\n";
        cout << "7. Update Unit Status\n";
        cout << "8. Dispatch an Incident\n";
        cout << "9. View Dispatch Records\n";
        cout << "10. Test Mapbox Connection\n";
        cout << "11. Exit\n";

        cout << "\nEnter your choice: ";

        if (!(cin >> choice))
        {
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << "\nInvalid input. Please enter a menu number.\n";
            continue;
        }

        cin.ignore(numeric_limits<streamsize>::max(), '\n');

        switch (choice)
        {
            case 1:
                addIncident(incidents, incidentCount);
                if (!saveData(incidents, incidentCount, units, unitCount,
                              dispatches, dispatchCount))
                    cout << "\nWarning: Incident registration could not be saved completely.\n";
                break;

            case 2:
                displayIncidents(incidents, incidentCount);
                break;

            case 3:
                updateIncidentStatus(incidents, incidentCount);
                if (!saveData(incidents, incidentCount, units, unitCount,
                              dispatches, dispatchCount))
                    cout << "\nWarning: Incident status could not be saved completely.\n";
                break;

            case 4:
                searchIncident(incidents, incidentCount);
                break;

            case 5:
                displayOrganizations(organizations, organizationCount);
                break;

            case 6:
                displayUnits(units, unitCount);
                break;

            case 7:
                updateUnitStatus(units, unitCount);
                if (!saveData(incidents, incidentCount, units, unitCount,
                              dispatches, dispatchCount))
                    cout << "\nWarning: Unit status could not be saved completely.\n";
                break;

            case 8:
            {
                Incident previousIncidents[MAX_INCIDENTS];
                ResponseUnit previousUnits[MAX_UNITS];
                DispatchRecord previousDispatches[MAX_DISPATCH_RECORDS];
                int previousDispatchCount = dispatchCount;

                for (int i = 0; i < incidentCount; i++)
                    previousIncidents[i] = incidents[i];
                for (int i = 0; i < unitCount; i++)
                    previousUnits[i] = units[i];
                for (int i = 0; i < dispatchCount; i++)
                    previousDispatches[i] = dispatches[i];

                if (dispatchIncident(
                        incidents, incidentCount,
                        organizations, organizationCount,
                        units, unitCount,
                        dispatches, dispatchCount))
                {
                    if (saveData(incidents, incidentCount, units, unitCount,
                                 dispatches, dispatchCount))
                    {
                        cout << "\nDispatch completed and saved. Units allocated: "
                             << dispatchCount - previousDispatchCount << "\n";
                    }
                    else
                    {
                        for (int i = 0; i < incidentCount; i++)
                            incidents[i] = previousIncidents[i];
                        for (int i = 0; i < unitCount; i++)
                            units[i] = previousUnits[i];
                        for (int i = 0; i < previousDispatchCount; i++)
                            dispatches[i] = previousDispatches[i];
                        dispatchCount = previousDispatchCount;
                        cout << "\nDispatch was not saved; all in-memory dispatch changes were rolled back.\n";
                    }
                }
                break;
            }

            case 9:
                displayDispatches(dispatches, dispatchCount);
                break;

            case 10:
                testMapboxConnection();
                break;

            case 11:
                if (saveData(incidents, incidentCount, units, unitCount,
                             dispatches, dispatchCount))
                    cout << "\nData saved. Shutting down RESPONSE 360...\n";
                else
                    cout << "\nData could not be saved completely. Shutting down RESPONSE 360.\n";
                break;

            default:
                cout << "\nInvalid choice. Select a number from 1 to 11.\n";
        }

    } while (choice != 11);

    return 0;
}
