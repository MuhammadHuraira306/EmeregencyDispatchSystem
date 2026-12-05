#ifndef RESPONSE_UNITS_H
#define RESPONSE_UNITS_H

#include <string>
using namespace std;

const int MAX_UNITS = 50;

struct ResponseUnit
{
    string id;
    int organizationID;
    string type;
    string status;
    double longitude;
    double latitude;
};

void initializeUnits(ResponseUnit units[], int &count);
void displayUnits(const ResponseUnit units[], int count);
void updateUnitStatus(ResponseUnit units[], int count);
int findAvailableUnitIndex(const ResponseUnit units[], int count, int organizationID);

// Non-interactive authoritative unit operations
bool isValidUnitStatus(const string &status);
int findUnitByID(const ResponseUnit units[], int count, const string &unitID);
bool setUnitStatusRecord(
    ResponseUnit units[], int count,
    const string &unitID,
    const string &newStatus,
    ResponseUnit &updatedOut,
    string &errorOut
);

#endif
