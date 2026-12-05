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

struct DispatchAllocationRequest
{
    int organizationID;
    string unitID;
};

struct DispatchPlanResult
{
    bool foundIncident;
    bool canDispatch;
    string reason;
    int requiredOrgCount;
    int requiredOrgIDs[4];
    int eligibleUnitCounts[4];
    int eligibleUnitIndices[4][MAX_UNITS];
};

// Interactive console dispatch operation (preserved for CLI menu)
bool dispatchIncident(
    Incident incidents[], int incidentCount,
    Organization organizations[], int organizationCount,
    ResponseUnit units[], int unitCount,
    DispatchRecord dispatches[], int &dispatchCount
);

void displayDispatches(const DispatchRecord dispatches[], int dispatchCount);

// Non-interactive authoritative dispatch business operations
int getRequiredOrganizationIDsForType(const string &incidentType, int requiredIDs[]);
bool hasActiveDispatchForIncidentRecord(const DispatchRecord dispatches[], int dispatchCount, const string &incidentID);
bool hasActiveDispatchForUnitRecord(const DispatchRecord dispatches[], int dispatchCount, const string &unitID);

DispatchPlanResult buildDispatchPlanForIncident(
    const Incident incidents[], int incidentCount,
    const Organization organizations[], int organizationCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    const string &incidentID
);

bool validateAndPrepareDispatch(
    const Incident incidents[], int incidentCount,
    const Organization organizations[], int organizationCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    const string &incidentID,
    const DispatchAllocationRequest allocations[], int allocationCount,
    int &incidentIndexOut,
    int &requiredCountOut,
    int orgIndicesOut[4],
    int unitIndicesOut[4],
    string &errorOut
);

bool commitDispatchTransaction(
    Incident incidents[], int incidentCount,
    const Organization organizations[], int organizationCount,
    ResponseUnit units[], int unitCount,
    DispatchRecord dispatches[], int &dispatchCount,
    const string &incidentID,
    const DispatchAllocationRequest allocations[], int allocationCount,
    const RouteResult routeResultsByOrder[], int routeResultCount,
    DispatchRecord createdRecordsOut[4],
    int &createdCountOut,
    string &errorOut
);

struct CandidateRouteEvaluation
{
    int organizationID;
    string unitID;
    RouteResult routeResult;
};

struct OrgAutoRouteSelection
{
    int organizationID;
    string organizationName;
    bool hasSelection;
    string selectedUnitID;
    RouteResult selectedRoute;
    string status; // "selected", "no_units", "no_route", "unavailable"
    string reason;
    int evaluatedCandidateCount;
};

struct AutoDispatchEvaluationResult
{
    bool foundIncident;
    bool canDispatch;
    string errorMessage;
    int orgCount;
    OrgAutoRouteSelection orgSelections[4];
};

AutoDispatchEvaluationResult selectFastestRoutesForIncident(
    const Incident incidents[], int incidentCount,
    const Organization organizations[], int organizationCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    const string &incidentID,
    const DispatchAllocationRequest overrideAllocations[], int overrideCount,
    const CandidateRouteEvaluation candidates[], int candidateCount
);

#endif
