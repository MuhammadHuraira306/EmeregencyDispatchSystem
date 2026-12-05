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

void addIncident(Incident incidents[], int &count);
void displayIncidents(const Incident incidents[], int count);
void searchIncident(const Incident incidents[], int count);
void updateIncidentStatus(Incident incidents[], int count);
int findIncidentByID(const Incident incidents[], int count, const string &searchID);

#endif
