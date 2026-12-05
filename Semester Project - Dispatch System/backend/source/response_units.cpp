#include <iostream>
#include <limits>
#include "../headers/response_units.h"

using namespace std;

namespace
{
    int readStatusChoice()
    {
        int choice;

        while (true)
        {
            cout << "Enter choice: ";

            if (cin >> choice)
            {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');

                if (choice >= 1 && choice <= 4)
                    return choice;
            }
            else
            {
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
            }

            cout << "Invalid choice. Enter a number from 1 to 4.\n";
        }
    }
}

bool isValidUnitStatus(const string &status)
{
    return status == "Available" ||
           status == "Dispatched" ||
           status == "Responding" ||
           status == "Unavailable";
}

int findUnitByID(const ResponseUnit units[], int count, const string &unitID)
{
    for (int i = 0; i < count; i++)
    {
        if (units[i].id == unitID)
            return i;
    }
    return -1;
}

bool setUnitStatusRecord(
    ResponseUnit units[], int count,
    const string &unitID,
    const string &newStatus,
    ResponseUnit &updatedOut,
    string &errorOut)
{
    if (!isValidUnitStatus(newStatus))
    {
        errorOut = "Invalid unit status.";
        return false;
    }

    int idx = findUnitByID(units, count, unitID);
    if (idx == -1)
    {
        errorOut = "Response unit not found.";
        return false;
    }

    units[idx].status = newStatus;
    updatedOut = units[idx];
    errorOut.clear();
    return true;
}

void initializeUnits(ResponseUnit units[], int &count)
{
    // Demonstration locations around Islamabad. These are not live GPS positions.
    units[0] = {"FR-001", 1, "Fire Engine", "Available", 73.0551, 33.6844};
    units[1] = {"FR-002", 1, "Fire Engine", "Available", 73.0479, 33.7076};
    units[2] = {"AM-001", 2, "Ambulance", "Available", 73.0636, 33.7294};
    units[3] = {"AM-002", 2, "Ambulance", "Available", 73.0435, 33.7180};
    units[4] = {"AM-003", 2, "Ambulance", "Available", 73.0804, 33.6925};
    units[5] = {"PL-001", 3, "Police Vehicle", "Available", 73.0710, 33.7167};
    units[6] = {"PL-002", 3, "Police Vehicle", "Available", 73.0528, 33.6935};
    units[7] = {"RS-001", 4, "Rescue Vehicle", "Available", 73.0642, 33.6511};

    count = 8;
}

int findAvailableUnitIndex(const ResponseUnit units[], int count, int organizationID)
{
    for (int i = 0; i < count; i++)
    {
        if (units[i].organizationID == organizationID &&
            units[i].status == "Available")
        {
            return i;
        }
    }

    return -1;
}

void displayUnits(const ResponseUnit units[], int count)
{
    cout << "\n========== RESPONSE UNITS ==========\n";

    if (count == 0)
    {
        cout << "No response units registered.\n";
        return;
    }

    for (int i = 0; i < count; i++)
    {
        cout << "\nUnit ID: " << units[i].id << "\n";
        cout << "Organization ID: " << units[i].organizationID << "\n";
        cout << "Unit type: " << units[i].type << "\n";
        cout << "Status: " << units[i].status << "\n";
        cout << "Coordinates: " << units[i].longitude << ", " << units[i].latitude
             << " (longitude, latitude; demonstration data)\n";
        cout << "------------------------------------\n";
    }
}

void updateUnitStatus(ResponseUnit units[], int count)
{
    if (count == 0)
    {
        cout << "\nNo response units available.\n";
        return;
    }

    string searchID;
    cout << "\nEnter unit ID: ";
    getline(cin, searchID);

    int found = findUnitByID(units, count, searchID);
    if (found == -1)
    {
        cout << "\nUnit not found.\n";
        return;
    }

    cout << "\nCurrent status: " << units[found].status << "\n";
    cout << "\n1. Available\n2. Dispatched\n3. Responding\n4. Unavailable\n";

    int choice = readStatusChoice();
    string status = units[found].status;
    switch (choice)
    {
        case 1: status = "Available"; break;
        case 2: status = "Dispatched"; break;
        case 3: status = "Responding"; break;
        case 4: status = "Unavailable"; break;
    }

    ResponseUnit updated;
    string err;
    if (setUnitStatusRecord(units, count, searchID, status, updated, err))
        cout << "\nUnit status updated successfully.\n";
    else
        cout << "\n" << err << "\n";
}
