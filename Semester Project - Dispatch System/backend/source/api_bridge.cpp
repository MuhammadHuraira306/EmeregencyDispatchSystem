#include <cctype>
#include <cmath>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <map>
#include <sstream>
#include <string>
#include <vector>

#include "../headers/incidents.h"
#include "../headers/organizations.h"
#include "../headers/response_units.h"
#include "../headers/dispatch.h"
#include "../headers/routing.h"
#include "../headers/storage.h"

using namespace std;

namespace
{
    enum JsonType
    {
        J_NULL,
        J_BOOL,
        J_NUMBER,
        J_STRING,
        J_ARRAY,
        J_OBJECT
    };

    struct JsonValue
    {
        JsonType type = J_NULL;
        bool boolVal = false;
        double numVal = 0.0;
        string strVal;
        vector<JsonValue> arrVal;
        map<string, JsonValue> objVal;

        bool has(const string &key) const
        {
            return type == J_OBJECT && objVal.find(key) != objVal.end();
        }

        const JsonValue &get(const string &key) const
        {
            static const JsonValue empty;
            if (type != J_OBJECT)
                return empty;
            auto it = objVal.find(key);
            return it == objVal.end() ? empty : it->second;
        }

        string asString(const string &fallback = "") const
        {
            return type == J_STRING ? strVal : fallback;
        }

        double asNumber(double fallback = NAN) const
        {
            return type == J_NUMBER ? numVal : fallback;
        }
    };

    class JsonParser
    {
    public:
        explicit JsonParser(const string &src) : s(src), pos(0) {}

        bool parse(JsonValue &out, string &err)
        {
            skipWs();
            if (!parseValue(out, err))
                return false;
            skipWs();
            if (pos != s.size())
            {
                err = "Unexpected trailing content in JSON input.";
                return false;
            }
            return true;
        }

    private:
        const string &s;
        size_t pos;

        void skipWs()
        {
            while (pos < s.size() && isspace((unsigned char)s[pos]))
                pos++;
        }

        bool parseValue(JsonValue &out, string &err)
        {
            skipWs();
            if (pos >= s.size())
            {
                err = "Unexpected end of JSON input.";
                return false;
            }
            char c = s[pos];
            if (c == '{') return parseObject(out, err);
            if (c == '[') return parseArray(out, err);
            if (c == '"')
            {
                out = JsonValue();
                out.type = J_STRING;
                return parseString(out.strVal, err);
            }
            if (c == 't' && s.compare(pos, 4, "true") == 0)
            {
                pos += 4;
                out = JsonValue();
                out.type = J_BOOL;
                out.boolVal = true;
                return true;
            }
            if (c == 'f' && s.compare(pos, 5, "false") == 0)
            {
                pos += 5;
                out = JsonValue();
                out.type = J_BOOL;
                out.boolVal = false;
                return true;
            }
            if (c == 'n' && s.compare(pos, 4, "null") == 0)
            {
                pos += 4;
                out = JsonValue();
                out.type = J_NULL;
                return true;
            }
            if (c == '-' || isdigit((unsigned char)c))
                return parseNumber(out, err);

            err = "Unexpected token in JSON input.";
            return false;
        }

        bool parseString(string &out, string &err)
        {
            if (pos >= s.size() || s[pos] != '"')
            {
                err = "Expected string quote.";
                return false;
            }
            pos++;
            out.clear();
            while (pos < s.size())
            {
                char c = s[pos++];
                if (c == '"')
                    return true;
                if (c == '\\')
                {
                    if (pos >= s.size())
                    {
                        err = "Unterminated escape sequence in JSON string.";
                        return false;
                    }
                    char esc = s[pos++];
                    switch (esc)
                    {
                        case '"': out += '"'; break;
                        case '\\': out += '\\'; break;
                        case '/': out += '/'; break;
                        case 'b': out += '\b'; break;
                        case 'f': out += '\f'; break;
                        case 'n': out += '\n'; break;
                        case 'r': out += '\r'; break;
                        case 't': out += '\t'; break;
                        case 'u':
                        {
                            if (pos + 4 > s.size())
                            {
                                err = "Invalid unicode escape in JSON string.";
                                return false;
                            }
                            unsigned int code = 0;
                            for (int i = 0; i < 4; i++)
                            {
                                char h = s[pos++];
                                code <<= 4;
                                if (h >= '0' && h <= '9') code |= (unsigned int)(h - '0');
                                else if (h >= 'a' && h <= 'f') code |= (unsigned int)(h - 'a' + 10);
                                else if (h >= 'A' && h <= 'F') code |= (unsigned int)(h - 'A' + 10);
                                else { err = "Invalid hex digit in unicode escape."; return false; }
                            }
                            if (code < 0x80)
                                out += (char)code;
                            else if (code < 0x800)
                            {
                                out += (char)(0xC0 | (code >> 6));
                                out += (char)(0x80 | (code & 0x3F));
                            }
                            else
                            {
                                out += (char)(0xE0 | (code >> 12));
                                out += (char)(0x80 | ((code >> 6) & 0x3F));
                                out += (char)(0x80 | (code & 0x3F));
                            }
                            break;
                        }
                        default:
                            out += esc;
                            break;
                    }
                }
                else
                {
                    out += c;
                }
            }
            err = "Unterminated JSON string.";
            return false;
        }

        bool parseNumber(JsonValue &out, string &err)
        {
            size_t start = pos;
            if (s[pos] == '-') pos++;
            while (pos < s.size() && isdigit((unsigned char)s[pos])) pos++;
            if (pos < s.size() && s[pos] == '.')
            {
                pos++;
                while (pos < s.size() && isdigit((unsigned char)s[pos])) pos++;
            }
            if (pos < s.size() && (s[pos] == 'e' || s[pos] == 'E'))
            {
                pos++;
                if (pos < s.size() && (s[pos] == '+' || s[pos] == '-')) pos++;
                while (pos < s.size() && isdigit((unsigned char)s[pos])) pos++;
            }
            try
            {
                double val = stod(s.substr(start, pos - start));
                if (!isfinite(val))
                {
                    err = "Non-finite number in JSON input.";
                    return false;
                }
                out = JsonValue();
                out.type = J_NUMBER;
                out.numVal = val;
                return true;
            }
            catch (...)
            {
                err = "Invalid numeric literal in JSON input.";
                return false;
            }
        }

        bool parseArray(JsonValue &out, string &err)
        {
            pos++; // '['
            out = JsonValue();
            out.type = J_ARRAY;
            skipWs();
            if (pos < s.size() && s[pos] == ']')
            {
                pos++;
                return true;
            }
            while (true)
            {
                JsonValue elem;
                if (!parseValue(elem, err))
                    return false;
                out.arrVal.push_back(elem);
                skipWs();
                if (pos >= s.size())
                {
                    err = "Unterminated JSON array.";
                    return false;
                }
                if (s[pos] == ']')
                {
                    pos++;
                    return true;
                }
                if (s[pos] != ',')
                {
                    err = "Expected ',' or ']' in JSON array.";
                    return false;
                }
                pos++;
            }
        }

        bool parseObject(JsonValue &out, string &err)
        {
            pos++; // '{'
            out = JsonValue();
            out.type = J_OBJECT;
            skipWs();
            if (pos < s.size() && s[pos] == '}')
            {
                pos++;
                return true;
            }
            while (true)
            {
                skipWs();
                string key;
                if (!parseString(key, err))
                    return false;
                skipWs();
                if (pos >= s.size() || s[pos] != ':')
                {
                    err = "Expected ':' after object key.";
                    return false;
                }
                pos++;
                JsonValue val;
                if (!parseValue(val, err))
                    return false;
                out.objVal[key] = val;
                skipWs();
                if (pos >= s.size())
                {
                    err = "Unterminated JSON object.";
                    return false;
                }
                if (s[pos] == '}')
                {
                    pos++;
                    return true;
                }
                if (s[pos] != ',')
                {
                    err = "Expected ',' or '}' in JSON object.";
                    return false;
                }
                pos++;
            }
        }
    };

    string jsonEscape(const string &raw)
    {
        ostringstream out;
        out << '"';
        for (unsigned char c : raw)
        {
            switch (c)
            {
                case '"': out << "\\\""; break;
                case '\\': out << "\\\\"; break;
                case '\b': out << "\\b"; break;
                case '\f': out << "\\f"; break;
                case '\n': out << "\\n"; break;
                case '\r': out << "\\r"; break;
                case '\t': out << "\\t"; break;
                default:
                    if (c < 0x20)
                        out << "\\u" << hex << setw(4) << setfill('0') << (int)c << dec;
                    else
                        out << (char)c;
                    break;
            }
        }
        out << '"';
        return out.str();
    }

    string jsonNumber(double v)
    {
        if (!isfinite(v))
            return "0";
        ostringstream out;
        out << setprecision(12) << v;
        return out.str();
    }

    string serializeIncident(const Incident &inc)
    {
        int reqIDs[4];
        int reqCount = getRequiredOrganizationIDsForType(inc.type, reqIDs);
        ostringstream out;
        out << "{"
            << "\"id\":" << jsonEscape(inc.id) << ","
            << "\"type\":" << jsonEscape(inc.type) << ","
            << "\"location\":" << jsonEscape(inc.location) << ","
            << "\"description\":" << jsonEscape(inc.description) << ","
            << "\"priority\":" << jsonEscape(inc.priority) << ","
            << "\"status\":" << jsonEscape(inc.status) << ","
            << "\"longitude\":" << jsonNumber(inc.longitude) << ","
            << "\"latitude\":" << jsonNumber(inc.latitude) << ","
            << "\"requiredOrganizationIds\":[";
        for (int i = 0; i < reqCount; i++)
        {
            if (i > 0) out << ",";
            out << reqIDs[i];
        }
        out << "]}";
        return out.str();
    }

    string serializeOrganization(const Organization &org)
    {
        ostringstream out;
        out << "{"
            << "\"id\":" << org.id << ","
            << "\"name\":" << jsonEscape(org.name) << ","
            << "\"specialization\":" << jsonEscape(org.specialization) << ","
            << "\"available\":" << (org.available ? "true" : "false")
            << "}";
        return out.str();
    }

    string serializeUnit(const ResponseUnit &u)
    {
        ostringstream out;
        out << "{"
            << "\"id\":" << jsonEscape(u.id) << ","
            << "\"organizationID\":" << u.organizationID << ","
            << "\"type\":" << jsonEscape(u.type) << ","
            << "\"status\":" << jsonEscape(u.status) << ","
            << "\"longitude\":" << jsonNumber(u.longitude) << ","
            << "\"latitude\":" << jsonNumber(u.latitude)
            << "}";
        return out.str();
    }

    string serializeDispatch(const DispatchRecord &d)
    {
        ostringstream out;
        out << "{"
            << "\"dispatchID\":" << jsonEscape(d.dispatchID) << ","
            << "\"incidentID\":" << jsonEscape(d.incidentID) << ","
            << "\"unitID\":" << jsonEscape(d.unitID) << ","
            << "\"organizationID\":" << d.organizationID << ","
            << "\"organizationName\":" << jsonEscape(d.organizationName) << ","
            << "\"originLongitude\":" << jsonNumber(d.originLongitude) << ","
            << "\"originLatitude\":" << jsonNumber(d.originLatitude) << ","
            << "\"destinationLongitude\":" << jsonNumber(d.destinationLongitude) << ","
            << "\"destinationLatitude\":" << jsonNumber(d.destinationLatitude) << ","
            << "\"routeName\":" << jsonEscape(d.routeName) << ","
            << "\"distanceKm\":" << jsonNumber(d.distanceKm) << ","
            << "\"trafficLevel\":" << jsonEscape(d.trafficLevel) << ","
            << "\"estimatedMinutes\":" << jsonNumber(d.estimatedMinutes) << ","
            << "\"status\":" << jsonEscape(d.status)
            << "}";
        return out.str();
    }

    string serializeState(
        const Incident incidents[], int incidentCount,
        const Organization organizations[], int organizationCount,
        const ResponseUnit units[], int unitCount,
        const DispatchRecord dispatches[], int dispatchCount,
        bool mapboxConfigured)
    {
        ostringstream out;
        out << "{";
        out << "\"incidents\":[";
        for (int i = 0; i < incidentCount; i++)
        {
            if (i > 0) out << ",";
            out << serializeIncident(incidents[i]);
        }
        out << "],\"organizations\":[";
        for (int i = 0; i < organizationCount; i++)
        {
            if (i > 0) out << ",";
            out << serializeOrganization(organizations[i]);
        }
        out << "],\"units\":[";
        for (int i = 0; i < unitCount; i++)
        {
            if (i > 0) out << ",";
            out << serializeUnit(units[i]);
        }
        out << "],\"dispatches\":[";
        for (int i = 0; i < dispatchCount; i++)
        {
            if (i > 0) out << ",";
            out << serializeDispatch(dispatches[i]);
        }
        out << "],\"mapboxConfigured\":" << (mapboxConfigured ? "true" : "false") << "}";
        return out.str();
    }

    void printError(int httpStatus, const string &message)
    {
        cout << "{\"ok\":false,\"status\":" << httpStatus
             << ",\"error\":" << jsonEscape(message) << "}\n";
    }

    void loadBackendState(
        Incident incidents[], int &incidentCount,
        Organization organizations[], int &organizationCount,
        ResponseUnit units[], int &unitCount,
        DispatchRecord dispatches[], int &dispatchCount,
        bool &mapboxConfigured)
    {
        initializeOrganizations(organizations, organizationCount);
        initializeUnits(units, unitCount);
        loadData(incidents, incidentCount, units, unitCount, dispatches, dispatchCount, true);

        string tokenOut;
        string tokenErr;
        mapboxConfigured = validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr);
    }

    int parseAllocations(const JsonValue &arr, DispatchAllocationRequest allocationsOut[4])
    {
        if (arr.type != J_ARRAY)
            return 0;
        int count = 0;
        for (const auto &item : arr.arrVal)
        {
            if (count >= 4) break;
            if (item.type != J_OBJECT) continue;
            double orgNum = item.get("organizationID").asNumber(0);
            int orgId = (int)orgNum;
            string unitId = item.get("unitID").asString("");
            if (orgId > 0)
            {
                allocationsOut[count].organizationID = orgId;
                allocationsOut[count].unitID = unitId;
                count++;
            }
        }
        return count;
    }
}

int main()
{
    string inputJson((istreambuf_iterator<char>(cin)), istreambuf_iterator<char>());
    JsonValue req;
    string parseErr;
    JsonParser parser(inputJson);
    if (!parser.parse(req, parseErr) || req.type != J_OBJECT)
    {
        printError(400, parseErr.empty() ? "Expected JSON object command on stdin." : parseErr);
        return 0;
    }

    string command = req.get("command").asString("");
    if (command.empty())
    {
        printError(400, "Missing command field.");
        return 0;
    }

    Incident incidents[MAX_INCIDENTS];
    Organization organizations[MAX_ORGANIZATIONS];
    ResponseUnit units[MAX_UNITS];
    DispatchRecord dispatches[MAX_DISPATCH_RECORDS];
    int incidentCount = 0;
    int organizationCount = 0;
    int unitCount = 0;
    int dispatchCount = 0;
    bool mapboxConfigured = false;

    if (command == "validate_token")
    {
        string tokenOut;
        string tokenErr;
        bool valid = validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr);
        cout << "{\"ok\":true,\"valid\":" << (valid ? "true" : "false")
             << ",\"error\":" << jsonEscape(tokenErr) << "}\n";
        return 0;
    }

    if (command == "mapbox_select_routes")
    {
        string tokenOut;
        string tokenErr;
        bool valid = validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr);
        const JsonValue &legs = req.get("legs");
        ostringstream out;
        out << "{\"ok\":true,\"mapboxConfigured\":" << (valid ? "true" : "false") << ",\"routes\":{";
        bool firstEntry = true;
        if (valid && legs.type == J_ARRAY)
        {
            for (const auto &leg : legs.arrVal)
            {
                if (leg.type != J_OBJECT) continue;
                string id = leg.get("id").asString("");
                string rawJson = leg.get("mapboxJson").asString("");
                if (id.empty() || rawJson.empty()) continue;

                RouteResult rr = selectBestRouteFromJson(rawJson, true);
                if (!rr.success || rr.route.geometry.size() < 2)
                    continue;

                if (!firstEntry) out << ",";
                firstEntry = false;
                out << jsonEscape(id) << ":{"
                    << "\"routeName\":" << jsonEscape(rr.route.name) << ","
                    << "\"distanceKm\":" << jsonNumber(rr.route.distanceKm) << ","
                    << "\"estimatedMinutes\":" << jsonNumber(rr.route.estimatedMinutes) << ","
                    << "\"trafficLevel\":" << jsonEscape(rr.route.trafficLevel) << ","
                    << "\"geometry\":[";
                for (size_t k = 0; k < rr.route.geometry.size(); k++)
                {
                    if (k > 0) out << ",";
                    out << "[" << jsonNumber(rr.route.geometry[k].first)
                        << "," << jsonNumber(rr.route.geometry[k].second) << "]";
                }
                out << "]}";
            }
        }
        out << "}}\n";
        cout << out.str();
        return 0;
    }

    if (command == "mapbox_parse_test")
    {
        string tokenOut;
        string tokenErr;
        if (!validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr))
        {
            cout << "{\"ok\":true,\"configured\":false,\"connected\":false,\"message\":"
                 << jsonEscape(tokenErr) << "}\n";
            return 0;
        }
        string rawJson = req.get("mapboxJson").asString("");
        vector<RouteOption> routes;
        string parseError;
        if (!parseMapboxDirectionsJson(rawJson, routes, parseError))
        {
            cout << "{\"ok\":true,\"configured\":true,\"connected\":false,\"message\":"
                 << jsonEscape(parseError) << "}\n";
            return 0;
        }
        cout << "{\"ok\":true,\"configured\":true,\"connected\":true,"
             << "\"message\":\"Mapbox API connection successful. A valid driving-traffic route response was returned.\","
             << "\"sampleRoutesCount\":" << routes.size() << "}\n";
        return 0;
    }

    loadBackendState(
        incidents, incidentCount,
        organizations, organizationCount,
        units, unitCount,
        dispatches, dispatchCount,
        mapboxConfigured);

    if (command == "get_state")
    {
        cout << "{\"ok\":true,\"state\":"
             << serializeState(incidents, incidentCount, organizations, organizationCount,
                               units, unitCount, dispatches, dispatchCount, mapboxConfigured)
             << "}\n";
        return 0;
    }

    if (command == "register_incident")
    {
        Incident created;
        string err;
        bool ok = registerIncidentRecord(
            incidents, incidentCount,
            req.get("type").asString(""),
            req.get("location").asString(""),
            req.get("description").asString(""),
            req.get("priority").asString(""),
            req.get("longitude").asNumber(NAN),
            req.get("latitude").asNumber(NAN),
            created, err);
        if (!ok)
        {
            printError(400, err);
            return 0;
        }
        if (!saveData(incidents, incidentCount, units, unitCount, dispatches, dispatchCount, true))
        {
            printError(500, "Could not save incident to C++ storage.");
            return 0;
        }
        cout << "{\"ok\":true,\"incident\":" << serializeIncident(created)
             << ",\"state\":" << serializeState(incidents, incidentCount, organizations, organizationCount,
                                                units, unitCount, dispatches, dispatchCount, mapboxConfigured)
             << "}\n";
        return 0;
    }

    if (command == "update_incident_status")
    {
        Incident updated;
        string err;
        string incId = req.get("incidentId").asString("");
        string status = req.get("status").asString("");
        bool ok = setIncidentStatusRecord(incidents, incidentCount, incId, status, updated, err);
        if (!ok)
        {
            printError(err == "Incident not found." ? 404 : 400, err);
            return 0;
        }
        if (!saveData(incidents, incidentCount, units, unitCount, dispatches, dispatchCount, true))
        {
            printError(500, "Could not save incident status to C++ storage.");
            return 0;
        }
        cout << "{\"ok\":true,\"incident\":" << serializeIncident(updated)
             << ",\"state\":" << serializeState(incidents, incidentCount, organizations, organizationCount,
                                                units, unitCount, dispatches, dispatchCount, mapboxConfigured)
             << "}\n";
        return 0;
    }

    if (command == "search_incidents")
    {
        int matchedIndices[MAX_INCIDENTS];
        int matchCount = searchIncidentsMatching(
            incidents, incidentCount,
            req.get("query").asString(""),
            req.get("priority").asString("ALL"),
            req.get("category").asString("ALL"),
            req.get("status").asString("ALL"),
            matchedIndices, MAX_INCIDENTS);

        ostringstream out;
        out << "{\"ok\":true,\"totalCount\":" << incidentCount << ",\"incidents\":[";
        for (int i = 0; i < matchCount; i++)
        {
            if (i > 0) out << ",";
            out << serializeIncident(incidents[matchedIndices[i]]);
        }
        out << "]}\n";
        cout << out.str();
        return 0;
    }

    if (command == "update_unit_status")
    {
        ResponseUnit updated;
        string err;
        string unitId = req.get("unitId").asString("");
        string status = req.get("status").asString("");
        bool ok = setUnitStatusRecord(units, unitCount, unitId, status, updated, err);
        if (!ok)
        {
            printError(err == "Response unit not found." ? 404 : 400, err);
            return 0;
        }
        if (!saveData(incidents, incidentCount, units, unitCount, dispatches, dispatchCount, true))
        {
            printError(500, "Could not save unit status to C++ storage.");
            return 0;
        }
        cout << "{\"ok\":true,\"unit\":" << serializeUnit(updated)
             << ",\"state\":" << serializeState(incidents, incidentCount, organizations, organizationCount,
                                                units, unitCount, dispatches, dispatchCount, mapboxConfigured)
             << "}\n";
        return 0;
    }

    if (command == "dispatch_plan")
    {
        string incId = req.get("incidentId").asString("");
        DispatchPlanResult plan = buildDispatchPlanForIncident(
            incidents, incidentCount, organizations, organizationCount,
            units, unitCount, dispatches, dispatchCount, incId);
        if (!plan.foundIncident)
        {
            printError(404, "Incident not found.");
            return 0;
        }

        int incIdx = findIncidentByID(incidents, incidentCount, incId);
        ostringstream out;
        out << "{\"ok\":true,\"plan\":{"
            << "\"incident\":" << serializeIncident(incidents[incIdx]) << ","
            << "\"canDispatch\":" << (plan.canDispatch ? "true" : "false") << ",";
        if (!plan.reason.empty())
            out << "\"reason\":" << jsonEscape(plan.reason) << ",";
        out << "\"requiredOrganizations\":[";
        bool firstOrg = true;
        for (int i = 0; i < plan.requiredOrgCount; i++)
        {
            int orgIdx = findOrganizationByID(organizations, organizationCount, plan.requiredOrgIDs[i]);
            if (orgIdx == -1 || !organizations[orgIdx].available)
                continue;
            if (!firstOrg) out << ",";
            firstOrg = false;
            out << "{\"organization\":" << serializeOrganization(organizations[orgIdx])
                << ",\"eligibleUnits\":[";
            for (int k = 0; k < plan.eligibleUnitCounts[i]; k++)
            {
                if (k > 0) out << ",";
                out << serializeUnit(units[plan.eligibleUnitIndices[i][k]]);
            }
            out << "]}";
        }
        out << "],\"mapboxConfigured\":" << (mapboxConfigured ? "true" : "false") << "}}\n";
        cout << out.str();
        return 0;
    }

    if (command == "dispatch_prepare")
    {
        string tokenOut;
        string tokenErr;
        if (!validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr))
        {
            printError(400, tokenErr + " No unit was dispatched and no ETA was invented.");
            return 0;
        }

        string incId = req.get("incidentId").asString("");
        DispatchAllocationRequest allocations[4];
        int allocCount = parseAllocations(req.get("allocations"), allocations);

        int incIdx = -1;
        int reqCount = 0;
        int orgIndices[4] = {-1, -1, -1, -1};
        int unitIndices[4] = {-1, -1, -1, -1};
        string err;
        if (!validateAndPrepareDispatch(
                incidents, incidentCount, organizations, organizationCount,
                units, unitCount, dispatches, dispatchCount,
                incId, allocations, allocCount,
                incIdx, reqCount, orgIndices, unitIndices, err))
        {
            printError(err == "Incident not found." ? 404 : 400, err);
            return 0;
        }

        ostringstream out;
        out << "{\"ok\":true,\"incidentId\":" << jsonEscape(incidents[incIdx].id) << ",\"legs\":[";
        for (int i = 0; i < reqCount; i++)
        {
            if (i > 0) out << ",";
            const ResponseUnit &u = units[unitIndices[i]];
            const Organization &org = organizations[orgIndices[i]];
            const Incident &inc = incidents[incIdx];
            out << "{"
                << "\"organizationID\":" << org.id << ","
                << "\"organizationName\":" << jsonEscape(org.name) << ","
                << "\"unitID\":" << jsonEscape(u.id) << ","
                << "\"originLongitude\":" << jsonNumber(u.longitude) << ","
                << "\"originLatitude\":" << jsonNumber(u.latitude) << ","
                << "\"destinationLongitude\":" << jsonNumber(inc.longitude) << ","
                << "\"destinationLatitude\":" << jsonNumber(inc.latitude)
                << "}";
        }
        out << "]}\n";
        cout << out.str();
        return 0;
    }

    if (command == "dispatch_commit")
    {
        string tokenOut;
        string tokenErr;
        if (!validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr))
        {
            printError(400, tokenErr + " No unit was dispatched and no ETA was invented.");
            return 0;
        }

        string incId = req.get("incidentId").asString("");
        DispatchAllocationRequest allocations[4];
        int allocCount = parseAllocations(req.get("allocations"), allocations);

        const JsonValue &respArr = req.get("mapboxResponses");
        RouteResult routeResults[4];
        int respCount = 0;
        if (respArr.type == J_ARRAY)
        {
            for (const auto &item : respArr.arrVal)
            {
                if (respCount >= 4) break;
                string rawJson = item.asString("");
                routeResults[respCount++] = selectBestRouteFromJson(rawJson);
            }
        }

        DispatchRecord createdRecords[4];
        int createdCount = 0;
        string err;
        if (!commitDispatchTransaction(
                incidents, incidentCount, organizations, organizationCount,
                units, unitCount, dispatches, dispatchCount,
                incId, allocations, allocCount,
                routeResults, respCount, createdRecords, createdCount, err))
        {
            int status = (err == "Incident not found.") ? 404
                         : (err.find("Routing failed") != string::npos ? 502 : 400);
            printError(status, err);
            return 0;
        }

        if (!saveData(incidents, incidentCount, units, unitCount, dispatches, dispatchCount, true))
        {
            printError(500, "Dispatch could not be saved to disk; all dispatch changes were rolled back.");
            return 0;
        }

        ostringstream out;
        out << "{\"ok\":true,\"createdRecords\":[";
        for (int i = 0; i < createdCount; i++)
        {
            if (i > 0) out << ",";
            out << serializeDispatch(createdRecords[i]);
        }
        out << "],\"state\":"
            << serializeState(incidents, incidentCount, organizations, organizationCount,
                              units, unitCount, dispatches, dispatchCount, mapboxConfigured)
            << "}\n";
        cout << out.str();
        return 0;
    }

    if (command == "evaluate_auto_routes")
    {
        string tokenOut;
        string tokenErr;
        if (!validatePublicMapboxToken(getenv("MAPBOX_TOKEN"), tokenOut, tokenErr))
        {
            printError(400, tokenErr + " No route was fabricated.");
            return 0;
        }

        string incId = req.get("incidentId").asString("");
        DispatchAllocationRequest overrides[4];
        int overrideCount = parseAllocations(req.get("overrideAllocations"), overrides);

        vector<CandidateRouteEvaluation> evals;
        const JsonValue &candArr = req.get("candidates");
        if (candArr.type == J_ARRAY)
        {
            for (const auto &item : candArr.arrVal)
            {
                if (item.type != J_OBJECT) continue;
                int orgId = (int)item.get("organizationID").asNumber(0);
                string unitId = item.get("unitID").asString("");
                string rawJson = item.get("mapboxJson").asString("");
                string fetchErr = item.get("fetchError").asString("");

                CandidateRouteEvaluation ce;
                ce.organizationID = orgId;
                ce.unitID = unitId;
                if (!fetchErr.empty())
                {
                    ce.routeResult = RouteResult{false, fetchErr, RouteOption{"", 0.0, "", 0.0}};
                }
                else
                {
                    ce.routeResult = selectBestRouteFromJson(rawJson, true);
                }
                evals.push_back(ce);
            }
        }

        const CandidateRouteEvaluation *evalPtr = evals.empty() ? NULL : evals.data();
        AutoDispatchEvaluationResult res = selectFastestRoutesForIncident(
            incidents, incidentCount,
            organizations, organizationCount,
            units, unitCount,
            dispatches, dispatchCount,
            incId, overrides, overrideCount,
            evalPtr, (int)evals.size());

        if (!res.foundIncident)
        {
            printError(404, res.errorMessage);
            return 0;
        }

        DispatchPlanResult plan = buildDispatchPlanForIncident(
            incidents, incidentCount, organizations, organizationCount,
            units, unitCount, dispatches, dispatchCount, incId);
        int incIdx = findIncidentByID(incidents, incidentCount, incId);

        ostringstream out;
        out << "{\"ok\":true,\"evaluation\":{"
            << "\"incident\":" << serializeIncident(incidents[incIdx]) << ","
            << "\"canDispatch\":" << (res.canDispatch ? "true" : "false") << ","
            << "\"mapboxConfigured\":" << (mapboxConfigured ? "true" : "false") << ",";
        if (!res.errorMessage.empty())
            out << "\"errorMessage\":" << jsonEscape(res.errorMessage) << ",";

        // Include eligible units per org from buildDispatchPlanForIncident
        out << "\"requiredOrganizations\":[";
        bool firstOrg = true;
        for (int i = 0; i < plan.requiredOrgCount; i++)
        {
            int orgIdx = findOrganizationByID(organizations, organizationCount, plan.requiredOrgIDs[i]);
            if (orgIdx == -1 || !organizations[orgIdx].available)
                continue;
            if (!firstOrg) out << ",";
            firstOrg = false;
            out << "{\"organization\":" << serializeOrganization(organizations[orgIdx])
                << ",\"eligibleUnits\":[";
            for (int k = 0; k < plan.eligibleUnitCounts[i]; k++)
            {
                if (k > 0) out << ",";
                out << serializeUnit(units[plan.eligibleUnitIndices[i][k]]);
            }
            out << "]}";
        }
        out << "],\"selections\":[";

        for (int i = 0; i < res.orgCount; i++)
        {
            if (i > 0) out << ",";
            const OrgAutoRouteSelection &s = res.orgSelections[i];
            out << "{"
                << "\"organizationID\":" << s.organizationID << ","
                << "\"organizationName\":" << jsonEscape(s.organizationName) << ","
                << "\"hasSelection\":" << (s.hasSelection ? "true" : "false") << ","
                << "\"selectedUnitID\":" << jsonEscape(s.selectedUnitID) << ","
                << "\"status\":" << jsonEscape(s.status) << ","
                << "\"reason\":" << jsonEscape(s.reason) << ","
                << "\"evaluatedCandidateCount\":" << s.evaluatedCandidateCount;
            if (s.hasSelection)
            {
                const RouteOption &r = s.selectedRoute.route;
                out << ",\"route\":{"
                    << "\"routeName\":" << jsonEscape(r.name) << ","
                    << "\"distanceKm\":" << jsonNumber(r.distanceKm) << ","
                    << "\"estimatedMinutes\":" << jsonNumber(r.estimatedMinutes) << ","
                    << "\"trafficLevel\":" << jsonEscape(r.trafficLevel) << ","
                    << "\"geometry\":[";
                for (size_t k = 0; k < r.geometry.size(); k++)
                {
                    if (k > 0) out << ",";
                    out << "[" << jsonNumber(r.geometry[k].first)
                        << "," << jsonNumber(r.geometry[k].second) << "]";
                }
                out << "]}";
            }
            out << "}";
        }

        // Also expose evaluated metrics per candidate unit for UI comparison labels
        out << "],\"candidateRoutes\":{";
        bool firstCand = true;
        for (size_t c = 0; c < evals.size(); c++)
        {
            if (!firstCand) out << ",";
            firstCand = false;
            out << jsonEscape(evals[c].unitID) << ":{";
            if (evals[c].routeResult.success && evals[c].routeResult.route.geometry.size() >= 2)
            {
                const RouteOption &r = evals[c].routeResult.route;
                out << "\"ok\":true,"
                    << "\"routeName\":" << jsonEscape(r.name) << ","
                    << "\"distanceKm\":" << jsonNumber(r.distanceKm) << ","
                    << "\"estimatedMinutes\":" << jsonNumber(r.estimatedMinutes) << ","
                    << "\"trafficLevel\":" << jsonEscape(r.trafficLevel) << ","
                    << "\"geometry\":[";
                for (size_t k = 0; k < r.geometry.size(); k++)
                {
                    if (k > 0) out << ",";
                    out << "[" << jsonNumber(r.geometry[k].first)
                        << "," << jsonNumber(r.geometry[k].second) << "]";
                }
                out << "]";
            }
            else
            {
                out << "\"ok\":false,\"error\":" << jsonEscape(evals[c].routeResult.errorMessage);
            }
            out << "}";
        }
        out << "}}}\n";
        cout << out.str();
        return 0;
    }

    printError(400, "Unknown command: " + command);
    return 0;
}
