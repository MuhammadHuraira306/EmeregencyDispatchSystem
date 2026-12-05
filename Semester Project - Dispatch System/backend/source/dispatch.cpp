#include <iostream>
#include <algorithm>
#include <cctype>
#include <cmath>
#include <iomanip>
#include <limits>
#include <sstream>
#include "../headers/dispatch.h"

using namespace std;

namespace
{
    string toLowerText(string value)
    {
        for (int i = 0; i < (int)value.length(); i++)
            value[i] = (char)tolower((unsigned char)value[i]);

        return value;
    }

    bool containsWord(const string &text, const string &word)
    {
        return text.find(word) != string::npos;
    }

    bool validCoordinates(double longitude, double latitude)
    {
        return isfinite(longitude) && isfinite(latitude) &&
               longitude >= -180.0 && longitude <= 180.0 &&
               latitude >= -90.0 && latitude <= 90.0;
    }

    string makeDispatchID(int number)
    {
        ostringstream id;
        id << "DSP-" << setfill('0') << setw(3) << number;
        return id.str();
    }

    string nextDispatchID(
        const DispatchRecord dispatches[], int dispatchCount,
        int additionalRecords)
    {
        for (int number = 1; number <= numeric_limits<int>::max() - additionalRecords; number++)
        {
            string candidate = makeDispatchID(number);
            bool alreadyUsed = false;
            for (int i = 0; i < dispatchCount; i++)
            {
                if (dispatches[i].dispatchID == candidate)
                {
                    alreadyUsed = true;
                    break;
                }
            }
            if (!alreadyUsed)
                return candidate;
        }
        return "";
    }

    int chooseAvailableUnit(
        const ResponseUnit units[], int unitCount, int organizationID,
        const DispatchRecord dispatches[], int dispatchCount,
        const int selectedUnitIndices[], int selectedUnitCount)
    {
        cout << "\nEligible available units:\n";
        int choices[MAX_UNITS];
        int choiceCount = 0;

        for (int i = 0; i < unitCount; i++)
        {
            bool alreadySelected = false;
            for (int j = 0; j < selectedUnitCount; j++)
            {
                if (selectedUnitIndices[j] == i)
                    alreadySelected = true;
            }

            if (units[i].organizationID == organizationID &&
                units[i].status == "Available" && !alreadySelected &&
                !hasActiveDispatchForUnitRecord(dispatches, dispatchCount, units[i].id))
            {
                choices[choiceCount++] = i;
                cout << choiceCount << ". " << units[i].id
                     << " - " << units[i].type << "\n";
            }
        }

        if (choiceCount == 0)
            return -1;

        cout << choiceCount + 1 << ". Use automatic allocation\n";

        int choice;
        while (true)
        {
            cout << "Select unit: ";
            if (cin >> choice)
            {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                if (choice >= 1 && choice <= choiceCount)
                    return choices[choice - 1];
                if (choice == choiceCount + 1)
                    return choices[0];
            }
            else
            {
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
            }
            cout << "Invalid unit selection.\n";
        }
    }
}

int getRequiredOrganizationIDsForType(const string &incidentType, int requiredIDs[])
{
    string type = toLowerText(incidentType);

    // Fire: fire service, ambulance support, and police traffic/security support.
    if (containsWord(type, "fire") || containsWord(type, "burn"))
    {
        requiredIDs[0] = 1;
        requiredIDs[1] = 2;
        requiredIDs[2] = 3;
        return 3;
    }

    // Road incidents: ambulance, police, and rescue support.
    if (containsWord(type, "accident") || containsWord(type, "crash") ||
        containsWord(type, "collision"))
    {
        requiredIDs[0] = 2;
        requiredIDs[1] = 3;
        requiredIDs[2] = 4;
        return 3;
    }

    // Medical incidents.
    if (containsWord(type, "medical") || containsWord(type, "health") ||
        containsWord(type, "heart") || containsWord(type, "breathing"))
    {
        requiredIDs[0] = 2;
        return 1;
    }

    // Collapse, trapped-person, flood, or rescue incidents.
    if (containsWord(type, "collapse") || containsWord(type, "trapped") ||
        containsWord(type, "rescue") || containsWord(type, "flood"))
    {
        requiredIDs[0] = 4;
        requiredIDs[1] = 2;
        requiredIDs[2] = 3;
        return 3;
    }

    return 0;
}

bool hasActiveDispatchForIncidentRecord(
    const DispatchRecord dispatches[], int dispatchCount,
    const string &incidentID)
{
    for (int i = 0; i < dispatchCount; i++)
    {
        if (dispatches[i].incidentID == incidentID &&
            dispatches[i].status != "Cancelled" &&
            dispatches[i].status != "Resolved")
            return true;
    }
    return false;
}

bool hasActiveDispatchForUnitRecord(
    const DispatchRecord dispatches[], int dispatchCount,
    const string &unitID)
{
    for (int i = 0; i < dispatchCount; i++)
    {
        if (dispatches[i].unitID == unitID &&
            dispatches[i].status != "Cancelled" &&
            dispatches[i].status != "Resolved")
            return true;
    }
    return false;
}

DispatchPlanResult buildDispatchPlanForIncident(
    const Incident incidents[], int incidentCount,
    const Organization organizations[], int organizationCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    const string &incidentID)
{
    DispatchPlanResult plan = {};
    plan.foundIncident = false;
    plan.canDispatch = false;
    plan.requiredOrgCount = 0;

    int incidentIndex = findIncidentByID(incidents, incidentCount, incidentID);
    if (incidentIndex == -1)
    {
        plan.reason = "Incident not found.";
        return plan;
    }
    plan.foundIncident = true;

    const Incident &inc = incidents[incidentIndex];
    if (inc.status == "Resolved" || inc.status == "Cancelled")
    {
        plan.reason = "This incident is already " + inc.status + " and cannot be dispatched.";
        return plan;
    }
    if (inc.status == "Dispatched" || inc.status == "Responding")
    {
        plan.reason = "This incident is already " + inc.status + ". A new dispatch cannot be created.";
        return plan;
    }
    if (hasActiveDispatchForIncidentRecord(dispatches, dispatchCount, inc.id))
    {
        plan.reason = "An active dispatch record already exists for this incident.";
        return plan;
    }
    if (!validCoordinates(inc.longitude, inc.latitude))
    {
        plan.reason = "The incident has invalid coordinates. Valid longitude (-180..180) and latitude (-90..90) are required.";
        return plan;
    }

    int reqCount = getRequiredOrganizationIDsForType(inc.type, plan.requiredOrgIDs);
    if (reqCount == 0)
    {
        plan.reason = "Incident type is not recognized by automatic dispatch rules (supported: Fire, Accident, Medical, Collapse, Rescue, Flood).";
        return plan;
    }

    plan.requiredOrgCount = reqCount;
    string missingReason;

    for (int i = 0; i < reqCount; i++)
    {
        int orgId = plan.requiredOrgIDs[i];
        int orgIndex = findOrganizationByID(organizations, organizationCount, orgId);
        plan.eligibleUnitCounts[i] = 0;

        if (orgIndex == -1 || !organizations[orgIndex].available)
        {
            if (missingReason.empty())
                missingReason = "Required organization " + to_string(orgId) + " is unavailable or not registered.";
            continue;
        }

        for (int u = 0; u < unitCount; u++)
        {
            if (units[u].organizationID == orgId &&
                units[u].status == "Available" &&
                !hasActiveDispatchForUnitRecord(dispatches, dispatchCount, units[u].id) &&
                validCoordinates(units[u].longitude, units[u].latitude))
            {
                plan.eligibleUnitIndices[i][plan.eligibleUnitCounts[i]++] = u;
            }
        }

        if (plan.eligibleUnitCounts[i] == 0 && missingReason.empty())
        {
            missingReason = "No available unit with valid coordinates for " + organizations[orgIndex].name + ".";
        }
    }

    if (!missingReason.empty())
    {
        plan.canDispatch = false;
        plan.reason = missingReason;
        return plan;
    }

    plan.canDispatch = true;
    plan.reason.clear();
    return plan;
}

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
    string &errorOut)
{
    if (incidentCount <= 0)
    {
        errorOut = "There are no incidents to dispatch.";
        return false;
    }
    if (dispatchCount < 0 || dispatchCount >= MAX_DISPATCH_RECORDS)
    {
        errorOut = "Dispatch record storage is full.";
        return false;
    }

    int incidentIndex = findIncidentByID(incidents, incidentCount, incidentID);
    if (incidentIndex == -1)
    {
        errorOut = "Incident not found.";
        return false;
    }

    DispatchPlanResult plan = buildDispatchPlanForIncident(
        incidents, incidentCount, organizations, organizationCount,
        units, unitCount, dispatches, dispatchCount, incidentID);

    if (!plan.canDispatch)
    {
        errorOut = plan.reason;
        return false;
    }

    if (dispatchCount + plan.requiredOrgCount > MAX_DISPATCH_RECORDS)
    {
        errorOut = "There is not enough dispatch record storage for all required organizations.";
        return false;
    }

    for (int i = 0; i < plan.requiredOrgCount; i++)
    {
        int reqOrgId = plan.requiredOrgIDs[i];
        int orgIndex = findOrganizationByID(organizations, organizationCount, reqOrgId);
        if (orgIndex == -1 || !organizations[orgIndex].available)
        {
            errorOut = "Required organization " + to_string(reqOrgId) + " is unavailable or not registered. No dispatch was committed.";
            return false;
        }
        orgIndicesOut[i] = orgIndex;

        string requestedUnitId;
        for (int a = 0; a < allocationCount; a++)
        {
            if (allocations[a].organizationID == reqOrgId && !allocations[a].unitID.empty())
            {
                requestedUnitId = allocations[a].unitID;
                break;
            }
        }

        int chosenUnitIdx = -1;
        if (!requestedUnitId.empty())
        {
            for (int k = 0; k < plan.eligibleUnitCounts[i]; k++)
            {
                int candidateIdx = plan.eligibleUnitIndices[i][k];
                bool alreadyUsed = false;
                for (int prev = 0; prev < i; prev++)
                {
                    if (unitIndicesOut[prev] == candidateIdx)
                    {
                        alreadyUsed = true;
                        break;
                    }
                }
                if (!alreadyUsed && units[candidateIdx].id == requestedUnitId)
                {
                    chosenUnitIdx = candidateIdx;
                    break;
                }
            }

            if (chosenUnitIdx == -1)
            {
                errorOut = "Unit " + requestedUnitId + " is unavailable or ineligible for " +
                           organizations[orgIndex].name + ". No dispatch was committed.";
                return false;
            }
        }
        else
        {
            for (int k = 0; k < plan.eligibleUnitCounts[i]; k++)
            {
                int candidateIdx = plan.eligibleUnitIndices[i][k];
                bool alreadyUsed = false;
                for (int prev = 0; prev < i; prev++)
                {
                    if (unitIndicesOut[prev] == candidateIdx)
                    {
                        alreadyUsed = true;
                        break;
                    }
                }
                if (!alreadyUsed)
                {
                    chosenUnitIdx = candidateIdx;
                    break;
                }
            }

            if (chosenUnitIdx == -1)
            {
                errorOut = "No available unit for " + organizations[orgIndex].name + ". No dispatch was committed.";
                return false;
            }
        }

        if (!validCoordinates(units[chosenUnitIdx].longitude, units[chosenUnitIdx].latitude))
        {
            errorOut = "Unit " + units[chosenUnitIdx].id + " has invalid coordinates. No dispatch was committed.";
            return false;
        }

        unitIndicesOut[i] = chosenUnitIdx;
    }

    incidentIndexOut = incidentIndex;
    requiredCountOut = plan.requiredOrgCount;
    errorOut.clear();
    return true;
}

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
    string &errorOut)
{
    createdCountOut = 0;
    int incidentIndex = -1;
    int requiredCount = 0;
    int orgIndices[4] = {-1, -1, -1, -1};
    int unitIndices[4] = {-1, -1, -1, -1};

    if (!validateAndPrepareDispatch(
            incidents, incidentCount, organizations, organizationCount,
            units, unitCount, dispatches, dispatchCount,
            incidentID, allocations, allocationCount,
            incidentIndex, requiredCount, orgIndices, unitIndices, errorOut))
    {
        return false;
    }

    if (routeResultCount < requiredCount)
    {
        errorOut = "Routing results are missing for one or more required units. No unit was dispatched and no ETA was invented.";
        return false;
    }

    // Validate ALL route results before committing ANY state change
    for (int i = 0; i < requiredCount; i++)
    {
        if (!routeResultsByOrder[i].success)
        {
            errorOut = "Routing failed for " + units[unitIndices[i]].id + ": " +
                       (routeResultsByOrder[i].errorMessage.empty()
                            ? string("Unknown routing error.")
                            : routeResultsByOrder[i].errorMessage) +
                       " No unit was dispatched and no ETA was invented.";
            return false;
        }
    }

    string firstDispatchID = nextDispatchID(dispatches, dispatchCount, requiredCount);
    if (firstDispatchID.empty())
    {
        errorOut = "A unique dispatch ID could not be generated. No dispatch was committed.";
        return false;
    }

    int nextNumber = 1;
    while (makeDispatchID(nextNumber) != firstDispatchID)
        nextNumber++;

    for (int i = 0; i < requiredCount; i++)
    {
        DispatchRecord &record = dispatches[dispatchCount + i];
        record.dispatchID = makeDispatchID(nextNumber++);
        while (true)
        {
            bool collision = false;
            for (int j = 0; j < dispatchCount + i; j++)
            {
                if (dispatches[j].dispatchID == record.dispatchID)
                {
                    collision = true;
                    break;
                }
            }
            if (!collision)
                break;
            record.dispatchID = makeDispatchID(nextNumber++);
        }

        int unitIndex = unitIndices[i];
        int orgIndex = orgIndices[i];
        const RouteOption &selectedRoute = routeResultsByOrder[i].route;
        record.incidentID = incidents[incidentIndex].id;
        record.unitID = units[unitIndex].id;
        record.organizationID = organizations[orgIndex].id;
        record.organizationName = organizations[orgIndex].name;
        record.originLongitude = units[unitIndex].longitude;
        record.originLatitude = units[unitIndex].latitude;
        record.destinationLongitude = incidents[incidentIndex].longitude;
        record.destinationLatitude = incidents[incidentIndex].latitude;
        record.routeName = selectedRoute.name;
        record.distanceKm = selectedRoute.distanceKm;
        record.trafficLevel = selectedRoute.trafficLevel;
        record.estimatedMinutes = selectedRoute.estimatedMinutes;
        record.status = "Dispatched";

        createdRecordsOut[i] = record;
    }

    for (int i = 0; i < requiredCount; i++)
        units[unitIndices[i]].status = "Dispatched";
    incidents[incidentIndex].status = "Dispatched";
    dispatchCount += requiredCount;
    createdCountOut = requiredCount;
    errorOut.clear();
    return true;
}

bool dispatchIncident(
    Incident incidents[], int incidentCount,
    Organization organizations[], int organizationCount,
    ResponseUnit units[], int unitCount,
    DispatchRecord dispatches[], int &dispatchCount)
{
    if (incidentCount == 0)
    {
        cout << "\nThere are no incidents to dispatch.\n";
        return false;
    }

    if (dispatchCount < 0 || dispatchCount >= MAX_DISPATCH_RECORDS)
    {
        cout << "\nDispatch record storage is full.\n";
        return false;
    }

    string incidentID;
    cout << "\nEnter incident ID to dispatch: ";
    getline(cin, incidentID);

    int incidentIndex = findIncidentByID(incidents, incidentCount, incidentID);

    if (incidentIndex == -1)
    {
        cout << "\nIncident not found.\n";
        return false;
    }

    if (incidents[incidentIndex].status == "Resolved" ||
        incidents[incidentIndex].status == "Cancelled")
    {
        cout << "\nThis incident is already " << incidents[incidentIndex].status
             << " and cannot be dispatched.\n";
        return false;
    }

    if (incidents[incidentIndex].status == "Dispatched" ||
        incidents[incidentIndex].status == "Responding")
    {
        cout << "\nThis incident is already " << incidents[incidentIndex].status
             << ". A new dispatch was not created.\n";
        return false;
    }

    if (hasActiveDispatchForIncidentRecord(
            dispatches, dispatchCount, incidents[incidentIndex].id))
    {
        cout << "\nA dispatch record already exists for this incident.\n";
        cout << "No duplicate dispatch was created.\n";
        return false;
    }

    int requiredIDs[4];
    int requiredCount = getRequiredOrganizationIDsForType(
        incidents[incidentIndex].type, requiredIDs);

    if (requiredCount == 0)
    {
        cout << "\nThe incident type is not recognized by the automatic dispatch rules.\n";
        cout << "Supported examples: fire, accident, medical emergency, building collapse, flood.\n";
        cout << "No units have been dispatched.\n";
        return false;
    }

    if (dispatchCount + requiredCount > MAX_DISPATCH_RECORDS)
    {
        cout << "\nThere is not enough dispatch record storage for all required organizations.\n";
        return false;
    }

    if (!validCoordinates(incidents[incidentIndex].longitude,
                          incidents[incidentIndex].latitude))
    {
        cout << "\nThe incident has invalid coordinates. No routes were requested.\n";
        return false;
    }

    cout << "\nDispatching resources for: " << incidents[incidentIndex].type << "\n";

    int organizationIndices[4];
    int unitIndices[4];
    DispatchAllocationRequest allocations[4];

    for (int i = 0; i < requiredCount; i++)
    {
        int orgIndex = findOrganizationByID(
            organizations, organizationCount, requiredIDs[i]);

        if (orgIndex == -1 || !organizations[orgIndex].available)
        {
            cout << "\nRequired organization " << requiredIDs[i]
                 << " is unavailable or not registered. No dispatch was committed.\n";
            return false;
        }

        organizationIndices[i] = orgIndex;
        int unitIndex = chooseAvailableUnit(
            units, unitCount, requiredIDs[i], dispatches, dispatchCount,
            unitIndices, i);

        if (unitIndex == -1)
        {
            cout << "\nNo available unit for "
                 << organizations[orgIndex].name
                 << ". No dispatch was committed.\n";
            return false;
        }

        if (!validCoordinates(units[unitIndex].longitude,
                              units[unitIndex].latitude))
        {
            cout << "\nUnit " << units[unitIndex].id
                 << " has invalid coordinates. No dispatch was committed.\n";
            return false;
        }
        unitIndices[i] = unitIndex;
        allocations[i] = {organizations[orgIndex].id, units[unitIndex].id};
    }

    RouteResult routeResults[4];
    for (int i = 0; i < requiredCount; i++)
    {
        cout << "\nRouting " << units[unitIndices[i]].id
             << " (" << units[unitIndices[i]].type << ") for "
             << organizations[organizationIndices[i]].name << ".\n";

        RouteResult routeResult = chooseBestRoute(
            units[unitIndices[i]].longitude,
            units[unitIndices[i]].latitude,
            incidents[incidentIndex].longitude,
            incidents[incidentIndex].latitude);

        while (!routeResult.success)
        {
            cout << "\nRouting failed: " << routeResult.errorMessage << "\n";
            cout << "No unit was dispatched and no ETA was invented.\n";
            cout << "1. Retry routing for " << units[unitIndices[i]].id << "\n";
            cout << "2. Cancel routing for this incident\n";

            int retryChoice;
            cout << "Enter choice: ";
            if (!(cin >> retryChoice))
            {
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                cout << "\nRouting cancelled because no retry choice was provided.\n";
                return false;
            }
            else
            {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
            }

            if (retryChoice == 1)
            {
                routeResult = chooseBestRoute(
                    units[unitIndices[i]].longitude,
                    units[unitIndices[i]].latitude,
                    incidents[incidentIndex].longitude,
                    incidents[incidentIndex].latitude);
                continue;
            }

            cout << "\nRouting cancelled. The incident remains "
                 << incidents[incidentIndex].status << ".\n";
            return false;
        }

        routeResults[i] = routeResult;
    }

    DispatchRecord createdOut[4];
    int createdCount = 0;
    string commitError;
    if (!commitDispatchTransaction(
            incidents, incidentCount,
            organizations, organizationCount,
            units, unitCount,
            dispatches, dispatchCount,
            incidents[incidentIndex].id,
            allocations, requiredCount,
            routeResults, requiredCount,
            createdOut, createdCount, commitError))
    {
        cout << "\n" << commitError << "\n";
        return false;
    }

    return true;
}

void displayDispatches(const DispatchRecord dispatches[], int dispatchCount)
{
    cout << "\n========== DISPATCH RECORDS ==========\n";

    if (dispatchCount == 0)
    {
        cout << "No dispatch records available.\n";
        return;
    }

    cout << fixed << setprecision(1);

    for (int i = 0; i < dispatchCount; i++)
    {
        cout << "\nDispatch ID: " << dispatches[i].dispatchID << "\n";
        cout << "\nIncident ID: " << dispatches[i].incidentID << "\n";
        cout << "Unit ID: " << dispatches[i].unitID << "\n";
        cout << "Organization ID: " << dispatches[i].organizationID << "\n";
        cout << "Origin coordinates: " << dispatches[i].originLongitude
             << ", " << dispatches[i].originLatitude
             << " (longitude, latitude)\n";
        cout << "Destination coordinates: " << dispatches[i].destinationLongitude
             << ", " << dispatches[i].destinationLatitude
             << " (longitude, latitude)\n";
        cout << "Organization: " << dispatches[i].organizationName << "\n";
        cout << "Selected route: " << dispatches[i].routeName << "\n";
        cout << "Distance: " << dispatches[i].distanceKm << " km\n";
        cout << "Traffic: " << dispatches[i].trafficLevel << "\n";
        cout << "Estimated travel time: "
             << dispatches[i].estimatedMinutes << " minutes\n";
        cout << "Dispatch status: " << dispatches[i].status << "\n";
        cout << "--------------------------------------\n";
    }
}

AutoDispatchEvaluationResult selectFastestRoutesForIncident(
    const Incident incidents[], int incidentCount,
    const Organization organizations[], int organizationCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    const string &incidentID,
    const DispatchAllocationRequest overrideAllocations[], int overrideCount,
    const CandidateRouteEvaluation candidates[], int candidateCount)
{
    AutoDispatchEvaluationResult out = {};
    out.foundIncident = false;
    out.canDispatch = false;
    out.orgCount = 0;

    int incidentIndex = findIncidentByID(incidents, incidentCount, incidentID);
    if (incidentIndex == -1)
    {
        out.errorMessage = "Incident not found.";
        return out;
    }
    out.foundIncident = true;

    const Incident &inc = incidents[incidentIndex];
    if (inc.status == "Resolved" || inc.status == "Cancelled")
    {
        out.errorMessage = "This incident is already " + inc.status + " and cannot be dispatched.";
        return out;
    }
    if (inc.status == "Dispatched" || inc.status == "Responding")
    {
        out.errorMessage = "This incident is already " + inc.status + ". A new dispatch cannot be created.";
        return out;
    }
    if (hasActiveDispatchForIncidentRecord(dispatches, dispatchCount, inc.id))
    {
        out.errorMessage = "An active dispatch record already exists for this incident.";
        return out;
    }
    if (!validCoordinates(inc.longitude, inc.latitude))
    {
        out.errorMessage = "The incident has invalid coordinates. Valid longitude (-180..180) and latitude (-90..90) are required.";
        return out;
    }

    int reqOrgIDs[4];
    int reqCount = getRequiredOrganizationIDsForType(inc.type, reqOrgIDs);
    if (reqCount == 0)
    {
        out.errorMessage = "Incident type is not recognized by automatic dispatch rules (supported: Fire, Accident, Medical, Collapse, Rescue, Flood).";
        return out;
    }

    out.orgCount = reqCount;
    string chosenUnitIds[4];
    int chosenCount = 0;
    bool allMatched = true;

    for (int i = 0; i < reqCount; i++)
    {
        int orgId = reqOrgIDs[i];
        int orgIndex = findOrganizationByID(organizations, organizationCount, orgId);
        OrgAutoRouteSelection &sel = out.orgSelections[i];
        sel.organizationID = orgId;
        sel.organizationName = (orgIndex != -1) ? organizations[orgIndex].name : ("Org #" + to_string(orgId));
        sel.hasSelection = false;
        sel.evaluatedCandidateCount = 0;

        if (orgIndex == -1 || !organizations[orgIndex].available)
        {
            sel.status = "unavailable";
            sel.reason = "Required organization " + sel.organizationName + " is unavailable.";
            allMatched = false;
            continue;
        }

        // Collect all eligible units for this org not already assigned to another org in this evaluation
        int eligibleIndices[MAX_UNITS];
        int eligibleCount = 0;
        for (int u = 0; u < unitCount; u++)
        {
            if (units[u].organizationID != orgId ||
                units[u].status != "Available" ||
                hasActiveDispatchForUnitRecord(dispatches, dispatchCount, units[u].id) ||
                !validCoordinates(units[u].longitude, units[u].latitude))
            {
                continue;
            }
            bool alreadyChosen = false;
            for (int c = 0; c < chosenCount; c++)
            {
                if (chosenUnitIds[c] == units[u].id)
                {
                    alreadyChosen = true;
                    break;
                }
            }
            if (!alreadyChosen)
            {
                eligibleIndices[eligibleCount++] = u;
            }
        }

        if (eligibleCount == 0)
        {
            sel.status = "no_units";
            sel.reason = "No available unit with valid coordinates for " + sel.organizationName + ".";
            allMatched = false;
            continue;
        }

        // Check if operator requested a specific eligible unit override for this organization
        string requestedUnitId;
        for (int o = 0; o < overrideCount; o++)
        {
            if (overrideAllocations[o].organizationID == orgId && !overrideAllocations[o].unitID.empty())
            {
                requestedUnitId = overrideAllocations[o].unitID;
                break;
            }
        }

        int bestCandidateIndex = -1;
        string lastError;
        bool requestedWasFound = false;

        for (int e = 0; e < eligibleCount; e++)
        {
            const ResponseUnit &u = units[eligibleIndices[e]];
            if (!requestedUnitId.empty() && u.id != requestedUnitId)
                continue;

            requestedWasFound = true;
            for (int c = 0; c < candidateCount; c++)
            {
                if (candidates[c].unitID == u.id && candidates[c].organizationID == orgId)
                {
                    sel.evaluatedCandidateCount++;
                    const RouteResult &rr = candidates[c].routeResult;
                    if (!rr.success || rr.route.geometry.size() < 2 ||
                        !isfinite(rr.route.estimatedMinutes) || rr.route.estimatedMinutes < 0.0 ||
                        !isfinite(rr.route.distanceKm) || rr.route.distanceKm < 0.0)
                    {
                        if (!rr.errorMessage.empty())
                            lastError = rr.errorMessage;
                        continue;
                    }

                    if (bestCandidateIndex == -1)
                    {
                        bestCandidateIndex = c;
                    }
                    else
                    {
                        const RouteOption &curBest = candidates[bestCandidateIndex].routeResult.route;
                        if (rr.route.estimatedMinutes < curBest.estimatedMinutes ||
                            (rr.route.estimatedMinutes == curBest.estimatedMinutes &&
                             rr.route.distanceKm < curBest.distanceKm))
                        {
                            bestCandidateIndex = c;
                        }
                    }
                }
            }
        }

        if (!requestedUnitId.empty() && !requestedWasFound)
        {
            // Requested unit became unavailable; re-evaluate all eligible units automatically
            requestedUnitId.clear();
            for (int e = 0; e < eligibleCount; e++)
            {
                const ResponseUnit &u = units[eligibleIndices[e]];
                for (int c = 0; c < candidateCount; c++)
                {
                    if (candidates[c].unitID == u.id && candidates[c].organizationID == orgId)
                    {
                        sel.evaluatedCandidateCount++;
                        const RouteResult &rr = candidates[c].routeResult;
                        if (!rr.success || rr.route.geometry.size() < 2 ||
                            !isfinite(rr.route.estimatedMinutes) || rr.route.estimatedMinutes < 0.0)
                        {
                            if (!rr.errorMessage.empty())
                                lastError = rr.errorMessage;
                            continue;
                        }
                        if (bestCandidateIndex == -1 ||
                            rr.route.estimatedMinutes < candidates[bestCandidateIndex].routeResult.route.estimatedMinutes ||
                            (rr.route.estimatedMinutes == candidates[bestCandidateIndex].routeResult.route.estimatedMinutes &&
                             rr.route.distanceKm < candidates[bestCandidateIndex].routeResult.route.distanceKm))
                        {
                            bestCandidateIndex = c;
                        }
                    }
                }
            }
        }

        if (bestCandidateIndex == -1)
        {
            sel.status = "no_route";
            sel.reason = lastError.empty()
                             ? ("No valid traffic-aware road route returned for " + sel.organizationName + ".")
                             : lastError;
            allMatched = false;
            continue;
        }

        sel.hasSelection = true;
        sel.selectedUnitID = candidates[bestCandidateIndex].unitID;
        sel.selectedRoute = candidates[bestCandidateIndex].routeResult;
        sel.status = "selected";

        ostringstream reasonMsg;
        reasonMsg << fixed << setprecision(1);
        if (!requestedUnitId.empty())
        {
            reasonMsg << "Operator selected " << sel.selectedUnitID << " ("
                      << sel.selectedRoute.route.estimatedMinutes << " min via "
                      << sel.selectedRoute.route.name << ")";
        }
        else
        {
            reasonMsg << "Lowest travel time among " << sel.evaluatedCandidateCount
                      << " available unit" << (sel.evaluatedCandidateCount == 1 ? "" : "s")
                      << " (" << sel.selectedRoute.route.estimatedMinutes << " min via "
                      << sel.selectedRoute.route.name << ")";
        }
        sel.reason = reasonMsg.str();
        chosenUnitIds[chosenCount++] = sel.selectedUnitID;
    }

    out.canDispatch = allMatched;
    if (!allMatched)
    {
        for (int i = 0; i < reqCount; i++)
        {
            if (!out.orgSelections[i].hasSelection)
            {
                out.errorMessage = out.orgSelections[i].reason;
                break;
            }
        }
    }

    return out;
}
