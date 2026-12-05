#include <iostream>
#include <string>
#include <limits>
#include <iomanip>
#include <algorithm>
#include <sstream>
#include "../headers/incidents.h"

using namespace std;

namespace
{
    int readOption(const string &message, int minimum, int maximum)
    {
        int choice;

        while (true)
        {
            cout << message;

            if (cin >> choice)
            {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');

                if (choice >= minimum && choice <= maximum)
                    return choice;
            }
            else
            {
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
            }

            cout << "Invalid input. Please enter a number from "
                 << minimum << " to " << maximum << ".\n";
        }
    }

    string readText(const string &message)
    {
        string value;

        while (true)
        {
            cout << message;
            getline(cin, value);

            if (!value.empty())
                return value;

            cout << "This field cannot be empty.\n";
        }
    }

    bool validCategory(const string &value)
    {
        string category = value;
        transform(category.begin(), category.end(), category.begin(),
                  [](unsigned char ch) { return (char)tolower(ch); });
        return category.find("fire") != string::npos ||
               category.find("medical") != string::npos ||
               category.find("accident") != string::npos ||
               category.find("crash") != string::npos ||
               category.find("collision") != string::npos ||
               category.find("collapse") != string::npos ||
               category.find("rescue") != string::npos ||
               category.find("flood") != string::npos ||
               category.find("other") != string::npos;
    }

    double readCoordinate(const string &message, double minimum, double maximum)
    {
        double value;
        while (true)
        {
            cout << message;
            if (cin >> value)
            {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                if (value >= minimum && value <= maximum)
                    return value;
            }
            else
            {
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
            }
            cout << "Invalid coordinate. Enter a value from " << minimum
                 << " to " << maximum << ".\n";
        }
    }
}

int findIncidentByID(const Incident incidents[], int count, const string &searchID)
{
    for (int i = 0; i < count; i++)
    {
        if (incidents[i].id == searchID)
            return i;
    }

    return -1;
}

void addIncident(Incident incidents[], int &count)
{
    if (count >= MAX_INCIDENTS)
    {
        cout << "\nIncident storage is full.\n";
        return;
    }

    cout << "\n========== REGISTER INCIDENT ==========\n";

    int highestNumber = 0;
    for (int i = 0; i < count; i++)
    {
        if (incidents[i].id.compare(0, 4, "INC-") == 0)
        {
            int number = 0;
            istringstream parser(incidents[i].id.substr(4));
            if (parser >> number && number > highestNumber)
                highestNumber = number;
        }
    }

    int number = highestNumber + 1;
    string id = "INC-";

    if (number < 100) id += "0";
    if (number < 10) id += "0";
    id += to_string(number);

    incidents[count].id = id;
    while (true)
    {
        incidents[count].type = readText("Enter incident type (Fire/Medical/Accident/Collapse/Rescue/Other): ");
        if (validCategory(incidents[count].type))
            break;
        cout << "Invalid incident category. Use a category such as Fire, Medical, Accident, Collapse, Rescue, or Other.\n";
    }
    incidents[count].location = readText("Enter incident location: ");
    incidents[count].description = readText("Enter incident description: ");

    cout << "\nEnter incident coordinates (0 0 is only valid if it is genuinely at that coordinate).\n";
    incidents[count].longitude = readCoordinate("Longitude (-180 to 180): ", -180.0, 180.0);
    incidents[count].latitude = readCoordinate("Latitude (-90 to 90): ", -90.0, 90.0);

    cout << "\nSelect priority:\n";
    cout << "1. Critical\n2. High\n3. Medium\n4. Low\n";

    int priorityChoice = readOption("Enter choice: ", 1, 4);

    switch (priorityChoice)
    {
        case 1: incidents[count].priority = "Critical"; break;
        case 2: incidents[count].priority = "High"; break;
        case 3: incidents[count].priority = "Medium"; break;
        case 4: incidents[count].priority = "Low"; break;
    }

    incidents[count].status = "Reported";

    cout << "\nIncident registered successfully.\n";
    cout << "Incident ID: " << incidents[count].id << "\n";

    count++;
}

void displayIncidents(const Incident incidents[], int count)
{
    cout << "\n========== INCIDENT RECORDS ==========\n";

    if (count == 0)
    {
        cout << "No incidents have been registered.\n";
        return;
    }

    for (int i = 0; i < count; i++)
    {
        cout << "\nIncident ID: " << incidents[i].id << "\n";
        cout << "Type: " << incidents[i].type << "\n";
        cout << "Location: " << incidents[i].location << "\n";
        cout << "Description: " << incidents[i].description << "\n";
        cout << "Priority: " << incidents[i].priority << "\n";
        cout << "Status: " << incidents[i].status << "\n";
        cout << "Coordinates: " << incidents[i].longitude << ", " << incidents[i].latitude << "\n";
        cout << "--------------------------------------\n";
    }
}

void searchIncident(const Incident incidents[], int count)
{
    if (count == 0)
    {
        cout << "\nNo incidents available to search.\n";
        return;
    }

    string searchID = readText("\nEnter incident ID: ");
    int found = findIncidentByID(incidents, count, searchID);
    if (found == -1)
    {
        cout << "\nIncident not found.\n";
        return;
    }

    const Incident &item = incidents[found];
    cout << "\nIncident ID: " << item.id << "\n";
    cout << "Type: " << item.type << "\n";
    cout << "Location: " << item.location << "\n";
    cout << "Description: " << item.description << "\n";
    cout << "Priority: " << item.priority << "\n";
    cout << "Status: " << item.status << "\n";
    cout << "Coordinates: " << item.longitude << ", " << item.latitude << "\n";
}

void updateIncidentStatus(Incident incidents[], int count)
{
    if (count == 0)
    {
        cout << "\nNo incidents available to update.\n";
        return;
    }

    cout << "\n========== UPDATE INCIDENT ==========\n";
    string searchID = readText("Enter incident ID: ");

    int found = findIncidentByID(incidents, count, searchID);

    if (found == -1)
    {
        cout << "\nIncident not found.\n";
        return;
    }

    cout << "\nCurrent status: " << incidents[found].status << "\n";
    cout << "\nSelect new status:\n";
    cout << "1. Reported\n2. Verified\n3. Dispatched\n4. Responding\n5. Resolved\n6. Cancelled\n";

    int choice = readOption("Enter choice: ", 1, 6);

    switch (choice)
    {
        case 1: incidents[found].status = "Reported"; break;
        case 2: incidents[found].status = "Verified"; break;
        case 3: incidents[found].status = "Dispatched"; break;
        case 4: incidents[found].status = "Responding"; break;
        case 5: incidents[found].status = "Resolved"; break;
        case 6: incidents[found].status = "Cancelled"; break;
    }

    cout << "\nIncident status updated successfully.\n";
}
