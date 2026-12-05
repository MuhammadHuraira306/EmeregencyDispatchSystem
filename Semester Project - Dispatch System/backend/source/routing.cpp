#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <wininet.h>

#include <iostream>
#include <iomanip>
#include <limits>
#include <cstdlib>
#include <cmath>
#include <stdexcept>
#include <string>
#include <vector>
#include <regex>
#include <sstream>
#include "../headers/routing.h"

using namespace std;

namespace
{
    bool getPublicToken(string &token, string &errorMessage)
    {
        const char *value = getenv("MAPBOX_TOKEN");
        if (value == NULL || string(value).empty())
        {
            errorMessage = "MAPBOX_TOKEN is missing. Set a public (pk.) token in the same terminal.";
            return false;
        }
        token = value;
        if (token.compare(0, 3, "sk.") == 0)
        {
            errorMessage = "A secret Mapbox token (sk.) is not allowed. Configure a public (pk.) token.";
            token.clear();
            return false;
        }
        if (token.compare(0, 3, "pk.") != 0)
        {
            errorMessage = "MAPBOX_TOKEN is invalid because it does not look like a public (pk.) token.";
            return false;
        }
        return true;
    }

    bool downloadMapboxResponse(const string &path, string &response, string &errorMessage)
    {
        HINTERNET session = InternetOpenA("RESPONSE360/1.0",
                                          INTERNET_OPEN_TYPE_PRECONFIG,
                                          NULL, NULL, 0);
        if (!session)
        {
            errorMessage = "Could not initialize Windows internet services.";
            return false;
        }

        HINTERNET connection = InternetConnectA(session, "api.mapbox.com",
                                                INTERNET_DEFAULT_HTTPS_PORT,
                                                NULL, NULL, INTERNET_SERVICE_HTTP, 0, 0);
        if (!connection)
        {
            errorMessage = "Could not connect to api.mapbox.com.";
            InternetCloseHandle(session);
            return false;
        }

        HINTERNET request = HttpOpenRequestA(connection, "GET", path.c_str(),
                                             NULL, NULL, NULL,
                                             INTERNET_FLAG_SECURE |
                                             INTERNET_FLAG_NO_CACHE_WRITE |
                                             INTERNET_FLAG_RELOAD, 0);
        if (!request)
        {
            errorMessage = "Could not create the HTTP request.";
            InternetCloseHandle(connection);
            InternetCloseHandle(session);
            return false;
        }

        if (!HttpSendRequestA(request, NULL, 0, NULL, 0))
        {
            errorMessage = "Mapbox request failed. Check internet and proxy settings.";
            InternetCloseHandle(request);
            InternetCloseHandle(connection);
            InternetCloseHandle(session);
            return false;
        }

        char statusBuffer[16] = {0};
        DWORD statusBufferSize = sizeof(statusBuffer);
        DWORD headerIndex = 0;
        if (!HttpQueryInfoA(request, HTTP_QUERY_STATUS_CODE,
                            statusBuffer, &statusBufferSize, &headerIndex))
        {
            errorMessage = "Could not read the Mapbox HTTP response status.";
            InternetCloseHandle(request);
            InternetCloseHandle(connection);
            InternetCloseHandle(session);
            return false;
        }

        int statusCode = atoi(statusBuffer);
        if (statusCode != 200)
        {
            ostringstream message;
            message << "Mapbox returned HTTP status " << statusCode
                    << ". Check token access and API usage.";
            errorMessage = message.str();
            InternetCloseHandle(request);
            InternetCloseHandle(connection);
            InternetCloseHandle(session);
            return false;
        }

        char buffer[4096];
        DWORD bytesRead = 0;
        BOOL readSucceeded = TRUE;
        do
        {
            readSucceeded = InternetReadFile(request, buffer, sizeof(buffer), &bytesRead);
            if (!readSucceeded)
            {
                errorMessage = "Could not read the Mapbox response.";
                InternetCloseHandle(request);
                InternetCloseHandle(connection);
                InternetCloseHandle(session);
                return false;
            }
            if (bytesRead > 0)
                response.append(buffer, bytesRead);
        }
        while (bytesRead > 0);

        InternetCloseHandle(request);
        InternetCloseHandle(connection);
        InternetCloseHandle(session);
        return true;
    }

    bool extractNumber(const string &objectText, const string &field, double &value)
    {
        regex pattern("\\\"" + field + "\\\"\\s*:\\s*(-?[0-9]+(?:\\.[0-9]+)?(?:[eE][-+]?[0-9]+)?)");
        smatch match;
        if (!regex_search(objectText, match, pattern))
            return false;
        try
        {
            value = stod(match[1].str());
            return isfinite(value);
        }
        catch (const invalid_argument &)
        {
            return false;
        }
        catch (const out_of_range &)
        {
            return false;
        }
    }

    vector<RouteOption> parseRoutes(const string &json)
    {
        vector<RouteOption> routes;
        size_t routesKey = json.find("\"routes\"");
        if (routesKey == string::npos)
            return routes;

        size_t arrayStart = json.find('[', routesKey);
        if (arrayStart == string::npos)
            return routes;

        bool inString = false;
        bool escaped = false;
        int objectDepth = 0;
        size_t objectStart = string::npos;
        bool closedArray = false;
        bool malformed = false;

        for (size_t i = arrayStart + 1; i < json.size(); i++)
        {
            char ch = json[i];
            if (inString)
            {
                if (escaped) escaped = false;
                else if (ch == '\\') escaped = true;
                else if (ch == '"') inString = false;
                continue;
            }
            if (ch == '"') { inString = true; continue; }
            if (ch == '{')
            {
                if (objectDepth == 0) objectStart = i;
                objectDepth++;
            }
            else if (ch == '}')
            {
                if (objectDepth == 0)
                {
                    malformed = true;
                    break;
                }
                objectDepth--;
                if (objectDepth == 0 && objectStart != string::npos)
                {
                    string routeObject = json.substr(objectStart, i - objectStart + 1);
                    double distanceMeters = 0.0;
                    double durationSeconds = 0.0;
                    if (extractNumber(routeObject, "distance", distanceMeters) &&
                        extractNumber(routeObject, "duration", durationSeconds))
                    {
                        if (distanceMeters < 0.0 || durationSeconds < 0.0)
                        {
                            malformed = true;
                            break;
                        }
                        RouteOption route;
                        route.name = "Mapbox Route " + to_string((int)routes.size() + 1);
                        route.distanceKm = distanceMeters / 1000.0;
                        route.estimatedMinutes = durationSeconds / 60.0;
                        route.trafficLevel = "Mapbox duration estimate";
                        routes.push_back(route);
                    }
                    objectStart = string::npos;
                }
            }
            else if (ch == ']' && objectDepth == 0)
            {
                closedArray = true;
                break;
            }
        }
        if (!closedArray || malformed || inString || objectDepth != 0)
            routes.clear();
        return routes;
    }

    bool apiResponseContainsOk(const string &json)
    {
        return json.find("\"code\":\"Ok\"") != string::npos ||
               json.find("\"code\": \"Ok\"") != string::npos ||
               regex_search(json, regex("\\\"code\\\"\\s*:\\s*\\\"Ok\\\""));
    }
}

void testMapboxConnection()
{
    cout << "\n========== MAPBOX CONNECTION TEST ==========\n";
    string token;
    string tokenError;
    if (!getPublicToken(token, tokenError))
    {
        cout << "\n" << tokenError << "\n";
        cout << "Set it with: $env:MAPBOX_TOKEN = \"YOUR_PUBLIC_MAPBOX_TOKEN\"\n";
        return;
    }

    ostringstream coordinates;
    coordinates << fixed << setprecision(6) << "73.0479,33.6844;73.0551,33.6844";
    string path = "/directions/v5/mapbox/driving-traffic/" +
                  coordinates.str() +
                  "?alternatives=true&overview=false&access_token=" + token;

    string response;
    string errorMessage;
    if (!downloadMapboxResponse(path, response, errorMessage))
    {
        cout << "Mapbox connection failed: " << errorMessage << "\n";
        return;
    }
    if (!apiResponseContainsOk(response))
    {
        cout << "Mapbox returned a non-success response. API connection may work, but no valid route was returned.\n";
        return;
    }
    vector<RouteOption> routes = parseRoutes(response);
    cout << "Mapbox API connection successful.\n";
    cout << (routes.empty() ? "No route details were returned.\n"
                            : "A valid route response was returned.\n");
}

RouteResult chooseBestRoute(double originLongitude, double originLatitude,
                            double destinationLongitude, double destinationLatitude)
{
    cout << "\n========== MAPBOX DRIVING ROUTING ==========\n";
    string token;
    string tokenError;
    if (!getPublicToken(token, tokenError))
        return RouteResult{false, tokenError, RouteOption{"", 0.0, "", 0.0}};

    if (!isfinite(originLongitude) || !isfinite(originLatitude) ||
        !isfinite(destinationLongitude) || !isfinite(destinationLatitude) ||
        originLongitude < -180.0 || originLongitude > 180.0 ||
        originLatitude < -90.0 || originLatitude > 90.0 ||
        destinationLongitude < -180.0 || destinationLongitude > 180.0 ||
        destinationLatitude < -90.0 || destinationLatitude > 90.0)
    {
        cout << "\nInvalid routing coordinates. Longitude and latitude ranges are required.\n";
        return RouteResult{false, "Invalid routing coordinates.", RouteOption{"", 0.0, "", 0.0}};
    }

    ostringstream coordinates;
    coordinates << fixed << setprecision(6)
                << originLongitude << "," << originLatitude << ";"
                << destinationLongitude << "," << destinationLatitude;

    string path = "/directions/v5/mapbox/driving-traffic/" + coordinates.str() +
                  "?alternatives=true&overview=false&access_token=" + token;

    cout << "\nRequesting routes from Mapbox...\n";
    string response;
    string errorMessage;
    if (!downloadMapboxResponse(path, response, errorMessage))
    {
        cout << "\nMapbox request failed: " << errorMessage << "\n";
        return RouteResult{false, errorMessage, RouteOption{"", 0.0, "", 0.0}};
    }
    if (!apiResponseContainsOk(response))
    {
        cout << "\nMapbox could not find a route for these coordinates.\n";
        return RouteResult{false, "Mapbox returned no routable response for these coordinates.", RouteOption{"", 0.0, "", 0.0}};
    }

    vector<RouteOption> routes = parseRoutes(response);
    if (routes.empty())
    {
        cout << "\nMapbox responded, but no readable route alternatives were returned.\n";
        return RouteResult{false, "Mapbox returned no readable route alternatives.", RouteOption{"", 0.0, "", 0.0}};
    }

    cout << fixed << setprecision(2);
    cout << "\nMapbox returned " << routes.size() << " route option(s):\n";
    for (size_t i = 0; i < routes.size(); i++)
        cout << routes[i].name << " | Distance: " << routes[i].distanceKm
             << " km | ETA: " << setprecision(1) << routes[i].estimatedMinutes
             << " minutes\n" << setprecision(2);

    RouteOption best = routes[0];
    for (size_t i = 1; i < routes.size(); i++)
        if (routes[i].estimatedMinutes < best.estimatedMinutes)
            best = routes[i];

    cout << "\nFastest estimated route: " << best.name << "\n";
    return RouteResult{true, "", best};
}
