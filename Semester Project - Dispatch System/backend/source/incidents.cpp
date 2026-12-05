#include <iostream>
#include <string>
#include <limits>
#include <iomanip>
#include <algorithm>
#include <cctype>
#include <cmath>
#include <sstream>
#include "../headers/incidents.h"

using namespace std;

namespace
{
    string trimCopy(const string &input)
    {
        size_t first = 0;
        while (first < input.size() && isspace((unsigned char)input[first]))
            first++;
        size_t last = input.size();
        while (last > first && isspace((unsigned char)input[last - 1]))
            last--;
        return input.substr(first, last - first);
    }

    string toLowerCopy(const string &input)
    {
        string out = input;
        transform(out.begin(), out.end(), out.begin(),
                  [](unsigned char ch) { return (char)tolower(ch); });
        return out;
    }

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

    double readCoordinate(const string &message, double minimum, double maximum)
    {
        double value;
        while (true)
        {
            cout << message;
            if (cin >> value)
            {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                if (isfinite(value) && value >= minimum && value <= maximum)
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

bool isValidIncidentCategory(const string &value)
{
    string category = toLowerCopy(trimCopy(value));
    if (category.empty())
        return false;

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

bool isValidIncidentPriority(const string &priority)
{
    return priority == "Critical" ||
           priority == "High" ||
           priority == "Medium" ||
           priority == "Low";
}

bool isValidIncidentStatus(const string &status)
{
    return status == "Reported" ||
           status == "Verified" ||
           status == "Dispatched" ||
           status == "Responding" ||
           status == "Resolved" ||
           status == "Cancelled";
}

bool isValidGeoCoordinates(double longitude, double latitude)
{
    return isfinite(longitude) && isfinite(latitude) &&
           longitude >= -180.0 && longitude <= 180.0 &&
           latitude >= -90.0 && latitude <= 90.0;
}

string generateNextIncidentID(const Incident incidents[], int count)
{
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
    return id;
}

bool registerIncidentRecord(
    Incident incidents[], int &count,
    const string &type,
    const string &location,
    const string &description,
    const string &priority,
    double longitude,
    double latitude,
    Incident &createdOut,
    string &errorOut)
{
    if (count < 0 || count >= MAX_INCIDENTS)
    {
        errorOut = "Incident storage limit reached.";
        return false;
    }

    string trimmedType = trimCopy(type);
    string trimmedLocation = trimCopy(location);
    string trimmedDesc = trimCopy(description);
    string trimmedPriority = trimCopy(priority);

    if (!isValidIncidentCategory(trimmedType))
    {
        errorOut = "Invalid incident category. Use Fire, Medical, Accident, Collapse, Rescue, Flood, or Other.";
        return false;
    }
    if (trimmedLocation.empty())
    {
        errorOut = "Incident location is required.";
        return false;
    }
    if (trimmedDesc.empty())
    {
        errorOut = "Incident description is required.";
        return false;
    }
    if (!isValidIncidentPriority(trimmedPriority))
    {
        errorOut = "Priority must be Critical, High, Medium, or Low.";
        return false;
    }
    if (!isValidGeoCoordinates(longitude, latitude))
    {
        errorOut = "Invalid coordinates. Longitude must be -180..180 and latitude -90..90.";
        return false;
    }

    Incident created;
    created.id = generateNextIncidentID(incidents, count);
    created.type = trimmedType;
    created.location = trimmedLocation;
    created.description = trimmedDesc;
    created.priority = trimmedPriority;
    created.status = "Reported";
    created.longitude = longitude;
    created.latitude = latitude;

    incidents[count] = created;
    count++;
    createdOut = created;
    errorOut.clear();
    return true;
}

bool setIncidentStatusRecord(
    Incident incidents[], int count,
    const string &incidentID,
    const string &newStatus,
    Incident &updatedOut,
    string &errorOut)
{
    string trimmedStatus = trimCopy(newStatus);
    if (!isValidIncidentStatus(trimmedStatus))
    {
        errorOut = "Invalid incident status.";
        return false;
    }

    int idx = findIncidentByID(incidents, count, trimCopy(incidentID));
    if (idx == -1)
    {
        errorOut = "Incident not found.";
        return false;
    }

    incidents[idx].status = trimmedStatus;
    updatedOut = incidents[idx];
    errorOut.clear();
    return true;
}

int searchIncidentsMatching(
    const Incident incidents[], int count,
    const string &query,
    const string &priorityFilter,
    const string &categoryFilter,
    const string &statusFilter,
    int matchedIndices[],
    int maxMatches)
{
    string q = toLowerCopy(trimCopy(query));
    string pFilter = trimCopy(priorityFilter);
    string cFilter = toLowerCopy(trimCopy(categoryFilter));
    string sFilter = trimCopy(statusFilter);

    int matchedCount = 0;
    for (int i = 0; i < count && matchedCount < maxMatches; i++)
    {
        const Incident &inc = incidents[i];

        if (!pFilter.empty() && pFilter != "ALL" && inc.priority != pFilter)
            continue;
        if (!sFilter.empty() && sFilter != "ALL" && inc.status != sFilter)
            continue;
        if (!cFilter.empty() && cFilter != "all" &&
            toLowerCopy(inc.type).find(cFilter) == string::npos)
            continue;

        if (!q.empty())
        {
            bool match =
                toLowerCopy(inc.id).find(q) != string::npos ||
                toLowerCopy(inc.type).find(q) != string::npos ||
                toLowerCopy(inc.location).find(q) != string::npos ||
                toLowerCopy(inc.description).find(q) != string::npos;
            if (!match)
                continue;
        }

        matchedIndices[matchedCount++] = i;
    }
    return matchedCount;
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

    string type;
    while (true)
    {
        type = readText("Enter incident type (Fire/Medical/Accident/Collapse/Rescue/Other): ");
        if (isValidIncidentCategory(type))
            break;
        cout << "Invalid incident category. Use a category such as Fire, Medical, Accident, Collapse, Rescue, or Other.\n";
    }
    string location = readText("Enter incident location: ");
    string description = readText("Enter incident description: ");

    cout << "\nEnter incident coordinates (0 0 is only valid if it is genuinely at that coordinate).\n";
    double longitude = readCoordinate("Longitude (-180 to 180): ", -180.0, 180.0);
    double latitude = readCoordinate("Latitude (-90 to 90): ", -90.0, 90.0);

    cout << "\nSelect priority:\n";
    cout << "1. Critical\n2. High\n3. Medium\n4. Low\n";

    int priorityChoice = readOption("Enter choice: ", 1, 4);
    string priority = "Medium";
    switch (priorityChoice)
    {
        case 1: priority = "Critical"; break;
        case 2: priority = "High"; break;
        case 3: priority = "Medium"; break;
        case 4: priority = "Low"; break;
    }

    Incident created;
    string err;
    if (!registerIncidentRecord(incidents, count, type, location, description,
                                priority, longitude, latitude, created, err))
    {
        cout << "\n" << err << "\n";
        return;
    }

    cout << "\nIncident registered successfully.\n";
    cout << "Incident ID: " << created.id << "\n";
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
    string status = incidents[found].status;
    switch (choice)
    {
        case 1: status = "Reported"; break;
        case 2: status = "Verified"; break;
        case 3: status = "Dispatched"; break;
        case 4: status = "Responding"; break;
        case 5: status = "Resolved"; break;
        case 6: status = "Cancelled"; break;
    }

    Incident updated;
    string err;
    if (setIncidentStatusRecord(incidents, count, searchID, status, updated, err))
        cout << "\nIncident status updated successfully.\n";
    else
        cout << "\n" << err << "\n";
}
