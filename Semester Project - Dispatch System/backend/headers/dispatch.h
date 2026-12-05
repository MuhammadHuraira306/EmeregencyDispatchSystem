#ifndef DISPATCH_H
#define DISPATCH_H

#include <string>
#include "incidents.h"
#include "organizations.h"
#include "response_units.h"
#include "routing.h"

using namespace std;

const int MAX_DISPATCH_RECORDS = 300;

struct DispatchRecord
{
    string dispatchID;
    string incidentID;
    string unitID;
    int organizationID;
    string organizationName;
    double originLongitude;
    double originLatitude;
    double destinationLongitude;
    double destinationLatitude;
    string routeName;
    double distanceKm;
    string trafficLevel;
    double estimatedMinutes;
    string status;
};

bool dispatchIncident(
    Incident incidents[], int incidentCount,
    Organization organizations[], int organizationCount,
    ResponseUnit units[], int unitCount,
    DispatchRecord dispatches[], int &dispatchCount
);

void displayDispatches(const DispatchRecord dispatches[], int dispatchCount);

#endif
