CXX = g++
CXXFLAGS = -std=c++17 -Wall -pedantic

CORE_SRCS = source/incidents.cpp source/organizations.cpp source/response_units.cpp source/routing.cpp source/dispatch.cpp source/storage.cpp

all: response360_api response360

response360_api: source/api_bridge.cpp $(CORE_SRCS)
	$(CXX) $(CXXFLAGS) source/api_bridge.cpp $(CORE_SRCS) -o response360_api

response360: main.cpp $(CORE_SRCS)
	$(CXX) $(CXXFLAGS) main.cpp $(CORE_SRCS) -o response360

clean:
	rm -f response360_api response360
