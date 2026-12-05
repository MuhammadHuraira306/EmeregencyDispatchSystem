#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include "../headers/dispatch.h"

using namespace std;

namespace
{
    vector<RouteResult> routeResults;
    int routeCallCount = 0;

    RouteResult successfulRoute(double minutes)
    {
        return RouteResult{
            true, "", RouteOption{"Test route", 4.5, "Test estimate", minutes}
        };
    }

    void setRouteResults(const vector<RouteResult> &results)
    {
        routeResults = results;
        routeCallCount = 0;
    }

    bool runDispatch(
        Incident incidents[], int incidentCount,
        Organization organizations[], int organizationCount,
        ResponseUnit units[], int unitCount,
        DispatchRecord dispatches[], int &dispatchCount,
        const string &inputText)
    {
        istringstream input(inputText);
        streambuf *previousInput = cin.rdbuf(input.rdbuf());
        bool result = dispatchIncident(
            incidents, incidentCount, organizations, organizationCount,
            units, unitCount, dispatches, dispatchCount);
        cin.rdbuf(previousInput);
        cin.clear();
        return result;
    }

    void require(bool condition, const string &name)
    {
        if (!condition)
        {
            cerr << "FAIL: " << name << "\n";
            exit(1);
        }
        cout << "PASS: " << name << "\n";
    }

    Incident makeIncident(const string &type)
    {
        return Incident{
            "INC-TEST", type, "Test location", "Test description",
            "High", "Reported", 73.05, 33.70
        };
    }

    void initializeTestOrganizations(Organization organizations[])
    {
        organizations[0] = {1, "Fire", "Fire", true};
        organizations[1] = {2, "Ambulance", "Medical", true};
        organizations[2] = {3, "Police", "Security", true};
        organizations[3] = {4, "Rescue", "Rescue", true};
    }
}

int findIncidentByID(
    const Incident incidents[], int count, const string &searchID)
{
    for (int i = 0; i < count; i++)
        if (incidents[i].id == searchID)
            return i;
    return -1;
}

int findOrganizationByID(
    const Organization organizations[], int count, int id)
{
    for (int i = 0; i < count; i++)
        if (organizations[i].id == id)
            return i;
    return -1;
}

RouteResult chooseBestRoute(
    double, double, double, double)
{
    if (routeCallCount >= (int)routeResults.size())
        return RouteResult{false, "Mock route failure", RouteOption{"", 0, "", 0}};
    return routeResults[routeCallCount++];
}

int main()
{
    cout << "Dispatch test suite started." << endl;
    Organization organizations[4];
    initializeTestOrganizations(organizations);

    {
        Incident incidents[1] = {makeIncident("Medical emergency")};
        ResponseUnit units[1] = {{"AM-TEST", 2, "Ambulance", "Available", 73.06, 33.70}};
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        int dispatchCount = 0;
        setRouteResults(vector<RouteResult>(1, successfulRoute(8.0)));
        bool result = runDispatch(incidents, 1, organizations, 4, units, 1,
                                  dispatches, dispatchCount, "INC-TEST\n2\n");
        require(result && dispatchCount == 1 &&
                incidents[0].status == "Dispatched" &&
                units[0].status == "Dispatched" &&
                dispatches[0].dispatchID == "DSP-001",
                "one required organization dispatches completely");
    }

    {
        Incident incidents[1] = {makeIncident("Fire")};
        ResponseUnit units[3] = {
            {"FR-TEST", 1, "Fire engine", "Available", 73.06, 33.70},
            {"AM-TEST", 2, "Ambulance", "Available", 73.06, 33.70},
            {"PL-TEST", 3, "Police vehicle", "Available", 73.06, 33.70}
        };
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        int dispatchCount = 0;
        setRouteResults(vector<RouteResult>(3, successfulRoute(7.0)));
        bool result = runDispatch(incidents, 1, organizations, 4, units, 3,
                                  dispatches, dispatchCount,
                                  "INC-TEST\n2\n2\n2\n");
        require(result && dispatchCount == 3 &&
                incidents[0].status == "Dispatched" &&
                units[0].status == "Dispatched" &&
                units[1].status == "Dispatched" &&
                units[2].status == "Dispatched",
                "multiple required organizations commit together");
    }

    {
        Incident incidents[1] = {makeIncident("Fire")};
        ResponseUnit units[3] = {
            {"FR-TEST", 1, "Fire engine", "Available", 73.06, 33.70},
            {"AM-TEST", 2, "Ambulance", "Available", 73.06, 33.70},
            {"PL-TEST", 3, "Police vehicle", "Available", 73.06, 33.70}
        };
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        int dispatchCount = 0;
        setRouteResults(vector<RouteResult>{
            successfulRoute(7.0),
            RouteResult{false, "Mock route failure", RouteOption{"", 0, "", 0}}
        });
        bool result = runDispatch(incidents, 1, organizations, 4, units, 3,
                                  dispatches, dispatchCount,
                                  "INC-TEST\n2\n2\n2\n2\n");
        require(!result && dispatchCount == 0 &&
                incidents[0].status == "Reported" &&
                units[0].status == "Available" &&
                units[1].status == "Available" &&
                units[2].status == "Available",
                "later route failure leaves all dispatch state unchanged");
    }

    {
        Incident incidents[1] = {makeIncident("Medical emergency")};
        ResponseUnit units[1] = {{"AM-TEST", 2, "Ambulance", "Available", 73.06, 33.70}};
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        int dispatchCount = 0;
        setRouteResults(vector<RouteResult>{
            RouteResult{false, "Mock network failure", RouteOption{"", 0, "", 0}},
            successfulRoute(8.0)
        });
        bool result = runDispatch(incidents, 1, organizations, 4, units, 1,
                                  dispatches, dispatchCount, "INC-TEST\n2\n1\n");
        require(result && dispatchCount == 1 &&
                incidents[0].status == "Dispatched" &&
                routeCallCount == 2,
                "failed route can be retried without re-registering incident");
    }

    {
        Incident incidents[1] = {makeIncident("Medical emergency")};
        ResponseUnit units[1] = {{"AM-TEST", 2, "Ambulance", "Available", 73.06, 33.70}};
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        dispatches[0].dispatchID = "DSP-001";
        dispatches[0].incidentID = "INC-TEST";
        dispatches[0].unitID = "OLD-UNIT";
        dispatches[0].status = "Dispatched";
        int dispatchCount = 1;
        setRouteResults(vector<RouteResult>(1, successfulRoute(8.0)));
        bool result = runDispatch(incidents, 1, organizations, 4, units, 1,
                                  dispatches, dispatchCount, "INC-TEST\n");
        require(!result && dispatchCount == 1 && routeCallCount == 0,
                "duplicate active incident dispatch is prevented");
    }

    {
        Incident incidents[1] = {makeIncident("Fire")};
        ResponseUnit units[1] = {{"FR-TEST", 1, "Fire engine", "Available", 73.06, 33.70}};
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        dispatches[0].dispatchID = "DSP-OLD";
        dispatches[0].incidentID = "INC-OLD";
        dispatches[0].unitID = "FR-TEST";
        dispatches[0].status = "Dispatched";
        int dispatchCount = 1;
        setRouteResults(vector<RouteResult>(1, successfulRoute(8.0)));
        bool result = runDispatch(incidents, 1, organizations, 4, units, 1,
                                  dispatches, dispatchCount, "INC-TEST\n");
        require(!result && dispatchCount == 1 &&
                incidents[0].status == "Reported" &&
                units[0].status == "Available" && routeCallCount == 0,
                "unit with an active dispatch cannot be allocated twice");
    }

    {
        Incident incidents[1] = {makeIncident("Medical emergency")};
        ResponseUnit units[1] = {{"AM-TEST", 2, "Ambulance", "Available", 73.06, 33.70}};
        DispatchRecord dispatches[MAX_DISPATCH_RECORDS] = {};
        dispatches[0].dispatchID = "DSP-001";
        dispatches[0].incidentID = "INC-OLD";
        dispatches[0].unitID = "OLD-UNIT";
        dispatches[0].status = "Resolved";
        int dispatchCount = 1;
        setRouteResults(vector<RouteResult>(1, successfulRoute(8.0)));
        bool result = runDispatch(incidents, 1, organizations, 4, units, 1,
                                  dispatches, dispatchCount, "INC-TEST\n2\n");
        require(result && dispatchCount == 2 &&
                dispatches[1].dispatchID == "DSP-002",
                "dispatch IDs remain unique when an earlier ID is present");
    }

    cout << "All dispatch transaction tests passed.\n";
    return 0;
}
