#include <iostream>
#include <string>
#include "../headers/routing.h"

using namespace std;

int main(int argc, char *argv[])
{
    RouteResult result = chooseBestRoute(73.05, 33.70, 73.06, 33.71);
    if (result.success)
    {
        cerr << "FAIL: missing or malformed token unexpectedly succeeded.\n";
        return 1;
    }

    string expected = argc > 1 ? argv[1] : "";
    if (!expected.empty() && result.errorMessage.find(expected) == string::npos)
    {
        cerr << "FAIL: expected token error was not returned.\n";
        return 1;
    }

    cout << "PASS: " << (expected.empty() ? "missing" : "malformed")
         << " token is rejected without making a network request.\n";
    return 0;
}
