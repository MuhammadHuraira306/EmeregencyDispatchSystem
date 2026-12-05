#ifndef ROUTING_H
#define ROUTING_H

#include <string>
using namespace std;

struct RouteOption
{
    string name;
    double distanceKm;
    string trafficLevel;
    double estimatedMinutes;
};

// Requests real driving-traffic routes from Mapbox using coordinates.
struct RouteResult
{
    bool success;
    string errorMessage;
    RouteOption route;
};

RouteResult chooseBestRoute(double originLongitude, double originLatitude,
                            double destinationLongitude, double destinationLatitude);
void testMapboxConnection();

#endif
