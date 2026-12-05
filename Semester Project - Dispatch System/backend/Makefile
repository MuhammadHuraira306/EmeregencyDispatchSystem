CXX = g++
CXXFLAGS = -std=c++17 -Wall -pedantic

ifeq ($(OS),Windows_NT)
  EXT = .exe
  LDFLAGS = -lwininet
  RM = del /Q
else
  EXT =
  LDFLAGS =
  RM = rm -f
endif

CORE_SRCS = source/incidents.cpp source/organizations.cpp source/response_units.cpp source/routing.cpp source/dispatch.cpp source/storage.cpp

all: response360_api$(EXT) response360$(EXT)

response360_api$(EXT): source/api_bridge.cpp $(CORE_SRCS)
	$(CXX) $(CXXFLAGS) source/api_bridge.cpp $(CORE_SRCS) -o response360_api$(EXT) $(LDFLAGS)

response360$(EXT): main.cpp $(CORE_SRCS)
	$(CXX) $(CXXFLAGS) main.cpp $(CORE_SRCS) -o response360$(EXT) $(LDFLAGS)

clean:
	$(RM) response360_api$(EXT) response360$(EXT)

