#ifndef STORAGE_H
#define STORAGE_H

#include "incidents.h"
#include "organizations.h"
#include "response_units.h"
#include "dispatch.h"

void loadData(
    Incident incidents[], int &incidentCount,
    ResponseUnit units[], int &unitCount,
    DispatchRecord dispatches[], int &dispatchCount,
    bool quiet = false
);

bool saveData(
    const Incident incidents[], int incidentCount,
    const ResponseUnit units[], int unitCount,
    const DispatchRecord dispatches[], int dispatchCount,
    bool quiet = false
);

#endif
