#include <iostream>
#include "../headers/organizations.h"

using namespace std;

void initializeOrganizations(Organization organizations[], int &count)
{
    organizations[0] = {1, "Fire and Rescue Service", "Fire Emergencies", true};
    organizations[1] = {2, "Ambulance Service", "Medical Emergencies", true};
    organizations[2] = {3, "Police Department", "Security and Traffic", true};
    organizations[3] = {4, "Rescue Service", "Rescue Operations", true};

    count = 4;
}

int findOrganizationByID(const Organization organizations[], int count, int id)
{
    for (int i = 0; i < count; i++)
    {
        if (organizations[i].id == id)
            return i;
    }

    return -1;
}

void displayOrganizations(const Organization organizations[], int count)
{
    cout << "\n========== REGISTERED ORGANIZATIONS ==========\n";

    if (count == 0)
    {
        cout << "No organizations registered.\n";
        return;
    }

    for (int i = 0; i < count; i++)
    {
        cout << "\nOrganization ID: " << organizations[i].id << "\n";
        cout << "Name: " << organizations[i].name << "\n";
        cout << "Specialization: " << organizations[i].specialization << "\n";
        cout << "Availability: "
             << (organizations[i].available ? "Available" : "Unavailable") << "\n";
    }
}
