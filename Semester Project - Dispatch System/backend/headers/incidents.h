#ifndef INCIDENTS_H
#define INCIDENTS_H

#include <string>
using namespace std;

const int MAX_INCIDENTS = 100;

struct Incident
{
    string id;
    string type;
    string location;
    string description;
    string priority;
    string status;
    double longitude;
    double latitude;
};

// Interactive console operations (preserved for CLI menu)
void addIncident(Incident incidents[], int &count);
void displayIncidents(const Incident incidents[], int count);
void searchIncident(const Incident incidents[], int count);
void updateIncidentStatus(Incident incidents[], int count);
int findIncidentByID(const Incident incidents[], int count, const string &searchID);

// Non-interactive authoritative business operations (shared by CLI & API bridge)
bool isValidIncidentCategory(const string &value);
bool isValidIncidentPriority(const string &priority);
bool isValidIncidentStatus(const string &status);
bool isValidGeoCoordinates(double longitude, double latitude);
string generateNextIncidentID(const Incident incidents[], int count);

bool registerIncidentRecord(
    Incident incidents[], int &count,
    const string &type,
    const string &location,
    const string &description,
    const string &priority,
    double longitude,
    double latitude,
    Incident &createdOut,
    string &errorOut
);

bool setIncidentStatusRecord(
    Incident incidents[], int count,
    const string &incidentID,
    const string &newStatus,
    Incident &updatedOut,
    string &errorOut
);

int searchIncidentsMatching(
    const Incident incidents[], int count,
    const string &query,
    const string &priorityFilter,
    const string &categoryFilter,
    const string &statusFilter,
    int matchedIndices[],
    int maxMatches
);

#endif
