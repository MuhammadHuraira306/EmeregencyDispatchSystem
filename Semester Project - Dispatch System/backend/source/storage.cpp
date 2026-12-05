#include <iostream>
#include <fstream>
#include <iomanip>
#include <sstream>
#include <cstdio>
#include <cerrno>
#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <sys/stat.h>
#include <unistd.h>
#endif
#include "../headers/storage.h"

using namespace std;

namespace
{
    int getFileState(const string &path)
    {
#ifdef _WIN32
        DWORD attributes = GetFileAttributesA(path.c_str());
        if (attributes != INVALID_FILE_ATTRIBUTES)
            return 1;

        DWORD error = GetLastError();
        if (error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND)
            return 0;
        return -1;
#else
        struct stat st;
        if (stat(path.c_str(), &st) == 0)
            return 1;
        if (errno == ENOENT || errno == ENOTDIR)
            return 0;
        return -1;
#endif
    }

    bool deleteFileIfPresent(const string &path)
    {
#ifdef _WIN32
        if (DeleteFileA(path.c_str()))
            return true;

        DWORD error = GetLastError();
        return error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND;
#else
        if (unlink(path.c_str()) == 0)
            return true;
        return errno == ENOENT;
#endif
    }

    bool moveReplaceFile(const string &src, const string &dst)
    {
#ifdef _WIN32
        return MoveFileExA(src.c_str(), dst.c_str(),
                           MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) != 0;
#else
        return std::rename(src.c_str(), dst.c_str()) == 0;
#endif
    }

    bool cleanupTemporaryFiles(const string paths[], int count)
    {
        bool cleaned = true;
        for (int i = 0; i < count; i++)
        {
            if (!deleteFileIfPresent(paths[i]))
                cleaned = false;
        }
        return cleaned;
    }

    bool writeDataFiles(
        const Incident incidents[], int incidentCount,
        const ResponseUnit units[], int unitCount,
        const DispatchRecord dispatches[], int dispatchCount)
    {
        ofstream incidentFile("data/incidents.txt.tmp", ios::out | ios::trunc);
        if (!incidentFile)
            return false;
        for (int i = 0; i < incidentCount; i++)
        {
            incidentFile << quoted(incidents[i].id) << ' '
                         << quoted(incidents[i].type) << ' '
                         << quoted(incidents[i].location) << ' '
                         << quoted(incidents[i].description) << ' '
                         << quoted(incidents[i].priority) << ' '
                         << quoted(incidents[i].status) << ' '
                         << setprecision(12) << incidents[i].longitude << ' '
                         << setprecision(12) << incidents[i].latitude << '\n';
        }
        incidentFile.close();
        if (incidentFile.fail())
            return false;

        ofstream unitFile("data/units.txt.tmp", ios::out | ios::trunc);
        if (!unitFile)
            return false;
        for (int i = 0; i < unitCount; i++)
        {
            unitFile << quoted(units[i].id) << ' '
                     << units[i].organizationID << ' '
                     << quoted(units[i].type) << ' '
                     << quoted(units[i].status) << ' '
                     << setprecision(12) << units[i].longitude << ' '
                     << setprecision(12) << units[i].latitude << '\n';
        }
        unitFile.close();
        if (unitFile.fail())
            return false;

        ofstream dispatchFile("data/dispatches.txt.tmp", ios::out | ios::trunc);
        if (!dispatchFile)
            return false;
        for (int i = 0; i < dispatchCount; i++)
        {
            dispatchFile << quoted(dispatches[i].dispatchID) << ' '
                         << quoted(dispatches[i].incidentID) << ' '
                         << quoted(dispatches[i].unitID) << ' '
                         << dispatches[i].organizationID << ' '
                         << quoted(dispatches[i].organizationName) << ' '
                         << quoted(dispatches[i].routeName) << ' '
                         << setprecision(12) << dispatches[i].distanceKm << ' '
                         << quoted(dispatches[i].trafficLevel) << ' '
                         << setprecision(12) << dispatches[i].estimatedMinutes << ' '
                         << quoted(dispatches[i].status) << ' '
                         << setprecision(12) << dispatches[i].originLongitude << ' '
                         << setprecision(12) << dispatches[i].originLatitude << ' '
                         << setprecision(12) << dispatches[i].destinationLongitude << ' '
                         << setprecision(12) << dispatches[i].destinationLatitude << '\n';
        }
        dispatchFile.close();
        return !dispatchFile.fail();
    }

    bool restoreBackups(
        const string backupPaths[], const string targetPaths[],
        const bool hadOriginal[], int count)
    {
        bool restored = true;
        for (int i = count - 1; i >= 0; i--)
        {
            if (hadOriginal[i] && !moveReplaceFile(backupPaths[i], targetPaths[i]))
                restored = false;
        }
        return restored;
    }
}

void loadData(
    Incident incidents[], int &incidentCount,
    ResponseUnit units[], int &unitCount,
    DispatchRecord dispatches[], int &dispatchCount,
    bool quiet)
{
    ifstream incidentFile("data/incidents.txt");
    incidentCount = 0;
    if (!incidentFile.is_open() && !quiet)
        cout << "\nWarning: Could not open data/incidents.txt for loading.\n";

    string incidentLine;
    while (getline(incidentFile, incidentLine) && incidentCount < MAX_INCIDENTS)
    {
        Incident item;
        item.longitude = -999.0;
        item.latitude = -999.0;
        istringstream incidentStream(incidentLine);
        if (!(incidentStream >> quoted(item.id)
                             >> quoted(item.type)
                             >> quoted(item.location)
                             >> quoted(item.description)
                             >> quoted(item.priority)
                             >> quoted(item.status)))
            continue;
        incidentStream >> item.longitude >> item.latitude;

        bool duplicate = false;
        for (int i = 0; i < incidentCount; i++)
        {
            if (incidents[i].id == item.id)
                duplicate = true;
        }
        if (!duplicate)
        {
            incidents[incidentCount] = item;
            incidentCount++;
        }
    }
    if (incidentFile.bad() && !quiet)
        cout << "\nWarning: An error occurred while reading data/incidents.txt.\n";

    ifstream unitFile("data/units.txt");
    int savedUnitCount = 0;
    if (!unitFile.is_open() && !quiet)
        cout << "\nWarning: Could not open data/units.txt for loading.\n";

    string unitLine;
    while (getline(unitFile, unitLine) && savedUnitCount < MAX_UNITS)
    {
        ResponseUnit item = {"", 0, "", "", -999.0, -999.0};
        istringstream unitStream(unitLine);
        if (!(unitStream >> quoted(item.id)
                         >> item.organizationID
                         >> quoted(item.type)
                         >> quoted(item.status)))
            continue;
        bool hasCoordinates = (bool)(unitStream >> item.longitude);
        if (hasCoordinates)
            hasCoordinates = (bool)(unitStream >> item.latitude);

        int existingIndex = -1;
        for (int i = 0; i < unitCount; i++)
        {
            if (units[i].id == item.id)
            {
                existingIndex = i;
                break;
            }
        }

        if (existingIndex >= 0)
        {
            if (hasCoordinates &&
                item.longitude >= -180.0 && item.longitude <= 180.0 &&
                item.latitude >= -90.0 && item.latitude <= 90.0)
            {
                units[existingIndex] = item;
            }
            else
            {
                units[existingIndex].status = item.status;
                units[existingIndex].organizationID = item.organizationID;
                units[existingIndex].type = item.type;
            }
        }
        else if (unitCount < MAX_UNITS)
        {
            units[unitCount] = item;
            unitCount++;
        }

        savedUnitCount++;
    }
    if (unitFile.bad() && !quiet)
        cout << "\nWarning: An error occurred while reading data/units.txt.\n";

    ifstream dispatchFile("data/dispatches.txt");
    dispatchCount = 0;
    if (!dispatchFile.is_open() && !quiet)
        cout << "\nWarning: Could not open data/dispatches.txt for loading.\n";

    string dispatchLine;
    while (getline(dispatchFile, dispatchLine) && dispatchCount < MAX_DISPATCH_RECORDS)
    {
        DispatchRecord item = {};
        item.originLongitude = -999.0;
        item.originLatitude = -999.0;
        item.destinationLongitude = -999.0;
        item.destinationLatitude = -999.0;
        istringstream dispatchStream(dispatchLine);
        if (!(dispatchStream >> quoted(item.dispatchID)
                             >> quoted(item.incidentID)
                             >> quoted(item.unitID)
                             >> item.organizationID
                             >> quoted(item.organizationName)
                             >> quoted(item.routeName)
                             >> item.distanceKm
                             >> quoted(item.trafficLevel)
                             >> item.estimatedMinutes
                             >> quoted(item.status)))
            continue;
        dispatchStream >> item.originLongitude
                       >> item.originLatitude
                       >> item.destinationLongitude
                       >> item.destinationLatitude;

        bool duplicate = false;
        for (int i = 0; i < dispatchCount; i++)
        {
            if (dispatches[i].dispatchID == item.dispatchID)
                duplicate = true;
        }
        if (!duplicate)
        {
            dispatches[dispatchCount] = item;
            dispatchCount++;
        }
    }
    if (dispatchFile.bad() && !quiet)
        cout << "\nWarning: An error occurred while reading data/dispatches.txt.\n";

    if (!quiet)
    {
        cout << "\nSaved data loaded. Incidents: " << incidentCount
             << ", units: " << unitCount
             << ", dispatch records: " << dispatchCount << "\n";
    }
}

bool saveData(
    const Incident incidents[], int incidentCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    bool quiet)
{
    if (incidentCount < 0 || incidentCount > MAX_INCIDENTS ||
        unitCount < 0 || unitCount > MAX_UNITS ||
        dispatchCount < 0 || dispatchCount > MAX_DISPATCH_RECORDS)
    {
        if (!quiet)
            cout << "\nWarning: Data counts are invalid; nothing was saved.\n";
        return false;
    }

    const string targets[3] = {
        "data/incidents.txt", "data/units.txt", "data/dispatches.txt"
    };
    const string temporary[3] = {
        "data/incidents.txt.tmp", "data/units.txt.tmp", "data/dispatches.txt.tmp"
    };
    const string backups[3] = {
        "data/incidents.txt.bak", "data/units.txt.bak", "data/dispatches.txt.bak"
    };
    bool hadOriginal[3] = {false, false, false};

    for (int i = 0; i < 3; i++)
    {
        if (!deleteFileIfPresent(temporary[i]))
        {
            if (!quiet)
                cout << "\nWarning: Could not clear temporary file " << temporary[i]
                     << "; nothing was saved.\n";
            return false;
        }
        if (getFileState(backups[i]) != 0)
        {
            if (!quiet)
                cout << "\nWarning: Backup file " << backups[i]
                     << " already exists or could not be checked. Nothing was saved.\n";
            return false;
        }
    }

    if (!writeDataFiles(incidents, incidentCount, units, unitCount,
                        dispatches, dispatchCount))
    {
        bool cleaned = cleanupTemporaryFiles(temporary, 3);
        if (!quiet)
        {
            cout << "\nWarning: Could not write all temporary data files. Existing data was not replaced.\n";
            if (!cleaned)
                cout << "Warning: One or more temporary files could not be removed.\n";
        }
        return false;
    }

    for (int i = 0; i < 3; i++)
    {
        int state = getFileState(targets[i]);
        if (state < 0)
        {
            bool restored = restoreBackups(backups, targets, hadOriginal, i);
            bool cleaned = cleanupTemporaryFiles(temporary, 3);
            if (!quiet)
            {
                cout << "\nWarning: Could not check " << targets[i]
                     << ". " << (restored ? "Existing data was restored."
                                            : "Rollback was incomplete; inspect the .bak files.")
                     << "\n";
                if (!cleaned)
                    cout << "Warning: One or more temporary files could not be removed.\n";
            }
            return false;
        }
        hadOriginal[i] = state == 1;

        if (hadOriginal[i] && !moveReplaceFile(targets[i], backups[i]))
        {
            bool restored = restoreBackups(backups, targets, hadOriginal, i);
            bool cleaned = cleanupTemporaryFiles(temporary, 3);
            if (!quiet)
            {
                cout << "\nWarning: Could not prepare " << targets[i]
                     << " for replacement. Existing data "
                     << (restored ? "was restored." : "could not be fully restored; check the .bak files.")
                     << "\n";
                if (!cleaned)
                    cout << "Warning: One or more temporary files could not be removed.\n";
            }
            return false;
        }
    }

    int installedCount = 0;
    for (int i = 0; i < 3; i++)
    {
        if (!moveReplaceFile(temporary[i], targets[i]))
        {
            bool rollbackOk = true;
            for (int j = 0; j < installedCount; j++)
            {
                if (!deleteFileIfPresent(targets[j]))
                    rollbackOk = false;
            }
            if (!restoreBackups(backups, targets, hadOriginal, 3))
                rollbackOk = false;
            bool cleaned = cleanupTemporaryFiles(temporary, 3);
            if (!quiet)
            {
                cout << "\nWarning: Could not replace " << targets[i]
                     << ". " << (rollbackOk ? "Previous data was restored."
                                             : "Rollback was incomplete; inspect the .bak files.")
                     << "\n";
                if (!cleaned)
                    cout << "Warning: One or more temporary files could not be removed.\n";
            }
            return false;
        }
        installedCount++;
    }

    bool backupsRemoved = true;
    for (int i = 0; i < 3; i++)
    {
        if (hadOriginal[i] && !deleteFileIfPresent(backups[i]))
            backupsRemoved = false;
    }
    if (!backupsRemoved && !quiet)
        cout << "\nWarning: Data was saved, but one or more backup files could not be removed.\n";

    return true;
}
