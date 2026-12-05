#ifndef ORGANIZATIONS_H
#define ORGANIZATIONS_H

#include <string>
using namespace std;

const int MAX_ORGANIZATIONS = 10;

struct Organization
{
    int id;
    string name;
    string specialization;
    bool available;
};

void initializeOrganizations(Organization organizations[], int &count);
void displayOrganizations(const Organization organizations[], int count);
int findOrganizationByID(const Organization organizations[], int count, int id);

#endif
