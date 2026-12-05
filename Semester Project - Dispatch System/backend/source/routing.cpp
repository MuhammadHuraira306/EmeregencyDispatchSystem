#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <wininet.h>
#endif

#include <iostream>
#include <iomanip>
#include <limits>
#include <cstdlib>
#include <cmath>
#include <cctype>
#include <stdexcept>
#include <string>
#include <vector>
#include <regex>
#include <sstream>
#include "../headers/routing.h"

using namespace std;

namespace
{
#ifdef _WIN32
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
#else
    bool downloadMapboxResponse(const string &, string &, string &errorMessage)
    {
        errorMessage = "Direct C++ WinINet HTTP requests require Windows; pass Mapbox JSON via Express API bridge on Linux.";
        return false;
    }
#endif

    // Extract a top-level numeric field inside a single JSON object (ignores nested legs/geometry objects)
    bool extractTopLevelNumber(const string &objectText, const string &field, double &value)
    {
        int braceDepth = 0;
        int bracketDepth = 0;
        bool inString = false;
        bool escaped = false;

        for (size_t i = 0; i < objectText.size(); i++)
        {
            char ch = objectText[i];
            if (inString)
            {
                if (escaped)
                {
                    escaped = false;
                }
                else if (ch == '\\')
                {
                    escaped = true;
                }
                else if (ch == '"')
                {
                    inString = false;
                }
                continue;
            }

            if (ch == '"')
            {
                if (braceDepth == 1 && bracketDepth == 0)
                {
                    size_t keyStart = i + 1;
                    size_t j = keyStart;
                    string key;
                    bool keyClosed = false;
                    while (j < objectText.size())
                    {
                        if (objectText[j] == '\\' && j + 1 < objectText.size())
                        {
                            key += objectText[j + 1];
                            j += 2;
                        }
                        else if (objectText[j] == '"')
                        {
                            keyClosed = true;
                            j++;
                            break;
                        }
                        else
                        {
                            key += objectText[j];
                            j++;
                        }
                    }

                    if (keyClosed)
                    {
                        size_t k = j;
                        while (k < objectText.size() && isspace((unsigned char)objectText[k]))
                            k++;
                        if (k < objectText.size() && objectText[k] == ':' && key == field)
                        {
                            k++;
                            while (k < objectText.size() && isspace((unsigned char)objectText[k]))
                                k++;
                            size_t numStart = k;
                            while (k < objectText.size() &&
                                   (isdigit((unsigned char)objectText[k]) ||
                                    objectText[k] == '-' || objectText[k] == '+' ||
                                    objectText[k] == '.' || objectText[k] == 'e' ||
                                    objectText[k] == 'E'))
                            {
                                k++;
                            }
                            if (k > numStart)
                            {
                                try
                                {
                                    double parsed = stod(objectText.substr(numStart, k - numStart));
                                    if (isfinite(parsed))
                                    {
                                        value = parsed;
                                        return true;
                                    }
                                }
                                catch (...)
                                {
                                    return false;
                                }
                            }
                            return false;
                        }
                        i = j - 1;
                        continue;
                    }
                }
                inString = true;
                continue;
            }

            if (ch == '{') braceDepth++;
            else if (ch == '}') braceDepth--;
            else if (ch == '[') bracketDepth++;
            else if (ch == ']') bracketDepth--;
        }

        return false;
    }

    // Extract GeoJSON LineString coordinates from routeObject's top-level "geometry" object
    vector<pair<double, double>> extractRouteGeometry(const string &routeObject)
    {
        vector<pair<double, double>> points;

        // Locate top-level "geometry" key (braceDepth == 1, bracketDepth == 0)
        size_t geomPos = string::npos;
        bool inString = false;
        bool escaped = false;
        int braceDepth = 0;
        int bracketDepth = 0;
        for (size_t i = 0; i < routeObject.size(); i++)
        {
            char ch = routeObject[i];
            if (inString)
            {
                if (escaped) escaped = false;
                else if (ch == '\\') escaped = true;
                else if (ch == '"') inString = false;
                continue;
            }
            if (ch == '"')
            {
                if (braceDepth == 1 && bracketDepth == 0)
                {
                    size_t j = i + 1;
                    string key;
                    bool closed = false;
                    while (j < routeObject.size())
                    {
                        if (routeObject[j] == '\\' && j + 1 < routeObject.size())
                        {
                            key += routeObject[j + 1];
                            j += 2;
                        }
                        else if (routeObject[j] == '"')
                        {
                            closed = true;
                            j++;
                            break;
                        }
                        else
                        {
                            key += routeObject[j++];
                        }
                    }
                    if (closed && key == "geometry")
                    {
                        geomPos = j;
                        break;
                    }
                    if (closed)
                    {
                        i = j - 1;
                        continue;
                    }
                }
                inString = true;
                continue;
            }
            if (ch == '{') braceDepth++;
            else if (ch == '}') braceDepth--;
            else if (ch == '[') bracketDepth++;
            else if (ch == ']') bracketDepth--;
        }

        if (geomPos == string::npos)
            return points;

        size_t coordsPos = routeObject.find("\"coordinates\"", geomPos);
        if (coordsPos == string::npos)
            return points;

        size_t outerStart = routeObject.find('[', coordsPos);
        if (outerStart == string::npos)
            return points;

        int depth = 0;
        size_t i = outerStart;
        while (i < routeObject.size())
        {
            char ch = routeObject[i];
            if (ch == '[')
            {
                depth++;
                if (depth == 2)
                {
                    size_t pairStart = i + 1;
                    size_t pairEnd = routeObject.find(']', pairStart);
                    if (pairEnd == string::npos)
                        break;
                    string pairText = routeObject.substr(pairStart, pairEnd - pairStart);
                    size_t comma = pairText.find(',');
                    if (comma != string::npos)
                    {
                        try
                        {
                            double lon = stod(pairText.substr(0, comma));
                            double lat = stod(pairText.substr(comma + 1));
                            if (isfinite(lon) && isfinite(lat) &&
                                lon >= -180.0 && lon <= 180.0 &&
                                lat >= -90.0 && lat <= 90.0)
                            {
                                points.push_back(make_pair(lon, lat));
                            }
                        }
                        catch (...)
                        {
                            // skip invalid coordinate pair
                        }
                    }
                    i = pairEnd;
                    depth--;
                }
            }
            else if (ch == ']')
            {
                depth--;
                if (depth <= 0)
                    break;
            }
            i++;
        }

        if (points.size() < 2)
            points.clear();
        return points;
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
                    if (extractTopLevelNumber(routeObject, "distance", distanceMeters) &&
                        extractTopLevelNumber(routeObject, "duration", durationSeconds))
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
                        route.geometry = extractRouteGeometry(routeObject);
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

bool validatePublicMapboxToken(const char *rawToken, string &tokenOut, string &errorOut)
{
    if (rawToken == NULL || string(rawToken).empty())
    {
        errorOut = "MAPBOX_TOKEN is missing. Set a public (pk.) token in the server environment.";
        tokenOut.clear();
        return false;
    }

    string trimmed = rawToken;
    size_t first = 0;
    while (first < trimmed.size() && isspace((unsigned char)trimmed[first]))
        first++;
    size_t last = trimmed.size();
    while (last > first && isspace((unsigned char)trimmed[last - 1]))
        last--;
    trimmed = trimmed.substr(first, last - first);

    if (trimmed.empty())
    {
        errorOut = "MAPBOX_TOKEN is missing. Set a public (pk.) token in the server environment.";
        tokenOut.clear();
        return false;
    }
    if (trimmed.compare(0, 3, "sk.") == 0)
    {
        errorOut = "A secret Mapbox token (sk.) is not allowed. Configure a public (pk.) token.";
        tokenOut.clear();
        return false;
    }
    if (trimmed.compare(0, 3, "pk.") != 0)
    {
        errorOut = "MAPBOX_TOKEN is invalid because it does not look like a public (pk.) token.";
        tokenOut.clear();
        return false;
    }

    tokenOut = trimmed;
    errorOut.clear();
    return true;
}

bool parseMapboxDirectionsJson(const string &json, vector<RouteOption> &routesOut, string &errorOut)
{
    routesOut.clear();
    if (json.empty())
    {
        errorOut = "Empty Mapbox response.";
        return false;
    }
    if (!apiResponseContainsOk(json))
    {
        errorOut = "Mapbox could not find a route for these coordinates.";
        return false;
    }
    routesOut = parseRoutes(json);
    if (routesOut.empty())
    {
        errorOut = "Mapbox responded, but no readable route alternatives were returned.";
        return false;
    }
    errorOut.clear();
    return true;
}

RouteResult selectBestRouteFromJson(const string &mapboxJson, bool requireGeometry)
{
    vector<RouteOption> routes;
    string errorMessage;
    if (!parseMapboxDirectionsJson(mapboxJson, routes, errorMessage))
        return RouteResult{false, errorMessage, RouteOption{"", 0.0, "", 0.0}};

    int bestIdx = -1;
    for (int i = 0; i < (int)routes.size(); i++)
    {
        if (requireGeometry && routes[i].geometry.size() < 2)
            continue;
        if (!isfinite(routes[i].estimatedMinutes) || routes[i].estimatedMinutes < 0.0 ||
            !isfinite(routes[i].distanceKm) || routes[i].distanceKm < 0.0)
        {
            continue;
        }
        if (bestIdx == -1 ||
            routes[i].estimatedMinutes < routes[bestIdx].estimatedMinutes ||
            (routes[i].estimatedMinutes == routes[bestIdx].estimatedMinutes &&
             routes[i].distanceKm < routes[bestIdx].distanceKm))
        {
            bestIdx = i;
        }
    }

    if (bestIdx == -1)
    {
        string msg = requireGeometry
                         ? "Mapbox did not return a valid GeoJSON road geometry for this route."
                         : "Mapbox responded, but no valid route metrics were returned.";
        return RouteResult{false, msg, RouteOption{"", 0.0, "", 0.0}};
    }

    return RouteResult{true, "", routes[bestIdx]};
}

void testMapboxConnection()
{
    cout << "\n========== MAPBOX CONNECTION TEST ==========\n";
    string token;
    string tokenError;
    if (!validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), token, tokenError))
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
    vector<RouteOption> routes;
    string parseError;
    if (!parseMapboxDirectionsJson(response, routes, parseError))
    {
        cout << "Mapbox returned a non-success response. " << parseError << "\n";
        return;
    }
    cout << "Mapbox API connection successful.\n";
    cout << "A valid route response was returned.\n";
}

RouteResult chooseBestRoute(double originLongitude, double originLatitude,
                            double destinationLongitude, double destinationLatitude)
{
    cout << "\n========== MAPBOX DRIVING ROUTING ==========\n";
    string token;
    string tokenError;
    if (!validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), token, tokenError))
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
                  "?alternatives=true&overview=full&geometries=geojson&access_token=" + token;

    cout << "\nRequesting routes from Mapbox...\n";
    string response;
    string errorMessage;
    if (!downloadMapboxResponse(path, response, errorMessage))
    {
        cout << "\nMapbox request failed: " << errorMessage << "\n";
        return RouteResult{false, errorMessage, RouteOption{"", 0.0, "", 0.0}};
    }

    RouteResult result = selectBestRouteFromJson(response);
    if (!result.success)
    {
        cout << "\n" << result.errorMessage << "\n";
        return result;
    }

    cout << fixed << setprecision(2);
    cout << "\nFastest estimated route: " << result.route.name
         << " | Distance: " << result.route.distanceKm
         << " km | ETA: " << setprecision(1) << result.route.estimatedMinutes << " minutes\n";
    return result;
}
