#ifndef ROUTING_H
#define ROUTING_H

#include <string>
#include <utility>
#include <vector>
using namespace std;

struct RouteOption
{
    string name;
    double distanceKm;
    string trafficLevel;
    double estimatedMinutes;
    vector<pair<double, double>> geometry = {};
};

// Requests or selects real driving-traffic routes from Mapbox using coordinates.
struct RouteResult
{
    bool success;
    string errorMessage;
    RouteOption route;
};

RouteResult chooseBestRoute(double originLongitude, double originLatitude,
                            double destinationLongitude, double destinationLatitude);
void testMapboxConnection();

// Portable C++ route validation & fastest-route selection from Mapbox JSON
bool validatePublicMapboxToken(const char *rawToken, string &tokenOut, string &errorOut);
bool parseMapboxDirectionsJson(const string &json, vector<RouteOption> &routesOut, string &errorOut);
RouteResult selectBestRouteFromJson(const string &mapboxJson, bool requireGeometry = false);

#endif
