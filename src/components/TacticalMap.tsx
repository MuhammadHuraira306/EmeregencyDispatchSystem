import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Minus, Plus } from 'lucide-react';
import {
  hasFiniteGeoCoords as isValidCoordinates,
  type DispatchRecord,
  type Incident,
  type ResponseUnit,
  type RouteGeometryInfo,
  type RouteLegRequest,
} from '../types';
import { fetchRouteGeometries } from '../api/client';

interface TacticalMapProps {
  incidents: Incident[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  selectedIncidentId?: string | null;
  onSelectIncident?: (incidentId: string) => void;
  onDispatchClick?: (incidentId: string) => void;
  onDetailsClick?: (incidentId: string) => void;
  heightClass?: string;
  compact?: boolean;
  previewUnitIds?: string[];
  onPreviewRoutesChange?: (routes: Record<string, RouteGeometryInfo>) => void;
  onPickCoordinates?: (lon: number, lat: number) => void;
  pickedCoords?: { lon: number; lat: number } | null;
}

const ISLAMABAD_CENTER: [number, number] = [33.696, 73.058];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function TacticalMap({
  incidents,
  units,
  dispatches,
  selectedIncidentId,
  onSelectIncident,
  onDispatchClick,
  onDetailsClick,
  heightClass = 'h-[400px]',
  compact = false,
  previewUnitIds = [],
  onPreviewRoutesChange,
  onPickCoordinates,
  pickedCoords = null,
}: TacticalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectIncident);
  const onPickRef = useRef(onPickCoordinates);
  const onPreviewRoutesRef = useRef(onPreviewRoutesChange);

  onSelectRef.current = onSelectIncident;
  onPickRef.current = onPickCoordinates;
  onPreviewRoutesRef.current = onPreviewRoutesChange;

  const [routeGeometries, setRouteGeometries] = useState<Record<string, RouteGeometryInfo>>({});
  const [tilesLoadedCount, setTilesLoadedCount] = useState(0);

  const selectedIncident =
    incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0] ?? null;

  const activeDispatchesForSelected = selectedIncident
    ? dispatches.filter(
        (d) =>
          d.incidentID === selectedIncident.id &&
          d.status !== 'Cancelled' &&
          d.status !== 'Resolved'
      )
    : [];

  // Build route geometry requests for active committed dispatches & Dispatch Center previews
  const routeLegs = useMemo<RouteLegRequest[]>(() => {
    const legs: RouteLegRequest[] = [];

    for (const d of dispatches) {
      if (d.status === 'Cancelled' || d.status === 'Resolved') continue;
      if (
        !isValidCoordinates(d.originLongitude, d.originLatitude) ||
        !isValidCoordinates(d.destinationLongitude, d.destinationLatitude)
      ) {
        continue;
      }
      legs.push({
        id: `dispatch-${d.dispatchID}`,
        originLon: d.originLongitude,
        originLat: d.originLatitude,
        destLon: d.destinationLongitude,
        destLat: d.destinationLatitude,
      });
    }

    if (
      selectedIncident &&
      isValidCoordinates(selectedIncident.longitude, selectedIncident.latitude)
    ) {
      for (const unitId of previewUnitIds) {
        const unit = units.find((u) => u.id === unitId);
        if (!unit || !isValidCoordinates(unit.longitude, unit.latitude)) continue;
        legs.push({
          id: `preview-${unit.id}`,
          originLon: unit.longitude,
          originLat: unit.latitude,
          destLon: selectedIncident.longitude,
          destLat: selectedIncident.latitude,
        });
      }
    }

    return legs;
  }, [dispatches, previewUnitIds, selectedIncident, units]);

  const legsKey = useMemo(
    () =>
      routeLegs
        .map(
          (l) =>
            `${l.id}:${l.originLon.toFixed(5)},${l.originLat.toFixed(5)}->${l.destLon.toFixed(5)},${l.destLat.toFixed(5)}`
        )
        .join('|'),
    [routeLegs]
  );

  // Fetch real Mapbox road-following geometries for active & preview legs
  useEffect(() => {
    if (routeLegs.length === 0) {
      setRouteGeometries({});
      onPreviewRoutesRef.current?.({});
      return;
    }

    let cancelled = false;
    fetchRouteGeometries(routeLegs)
      .then((res) => {
        if (cancelled) return;
        setRouteGeometries(res.routes);
        const previewOnly: Record<string, RouteGeometryInfo> = {};
        for (const [k, v] of Object.entries(res.routes)) {
          if (k.startsWith('preview-')) {
            previewOnly[k.slice('preview-'.length)] = v;
          }
        }
        onPreviewRoutesRef.current?.(previewOnly);
      })
      .catch(() => {
        if (cancelled) return;
        setRouteGeometries({});
        onPreviewRoutesRef.current?.({});
      });

    return () => {
      cancelled = true;
    };
  }, [legsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: ISLAMABAD_CENTER,
      zoom: 12,
      zoomControl: false,
      attributionControl: true,
    });

    const tiles = L.tileLayer('/api/map/tiles/{z}/{x}/{y}', {
      maxZoom: 19,
      minZoom: 10,
      tileSize: 256,
      attribution: '&copy; Mapbox &copy; OpenStreetMap',
    });

    tiles.on('tileload', () => {
      setTilesLoadedCount((c) => c + 1);
    });
    tiles.addTo(map);

    const layerGroup = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        onPickRef.current(
          Number(e.latlng.lng.toFixed(6)),
          Number(e.latlng.lat.toFixed(6))
        );
      }
    });

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Helper to fit map bounds cleanly around operational entities
  function fitMapToContext(map: L.Map) {
    const points: [number, number][] = [];

    if (pickedCoords && isValidCoordinates(pickedCoords.lon, pickedCoords.lat)) {
      map.setView([pickedCoords.lat, pickedCoords.lon], 13, { animate: true });
      return;
    }

    if (
      compact &&
      selectedIncident &&
      isValidCoordinates(selectedIncident.longitude, selectedIncident.latitude)
    ) {
      points.push([selectedIncident.latitude, selectedIncident.longitude]);
      for (const uId of previewUnitIds) {
        const u = units.find((unit) => unit.id === uId);
        if (u && isValidCoordinates(u.longitude, u.latitude)) {
          points.push([u.latitude, u.longitude]);
        }
      }
      for (const d of activeDispatchesForSelected) {
        if (isValidCoordinates(d.originLongitude, d.originLatitude)) {
          points.push([d.originLatitude, d.originLongitude]);
        }
      }
      if (points.length === 1) {
        map.setView(points[0], 13, { animate: false });
        return;
      }
    } else {
      for (const inc of incidents) {
        if (isValidCoordinates(inc.longitude, inc.latitude)) {
          points.push([inc.latitude, inc.longitude]);
        }
      }
      for (const u of units) {
        if (isValidCoordinates(u.longitude, u.latitude)) {
          points.push([u.latitude, u.longitude]);
        }
      }
    }

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [36, 36],
        maxZoom: 14,
        animate: false,
      });
    } else if (points.length === 1) {
      map.setView(points[0], 13, { animate: false });
    } else {
      map.setView(ISLAMABAD_CENTER, 12, { animate: false });
    }
  }

  // Render markers, routes, and picked pin whenever data or route geometries change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Committed active dispatch road-following polylines (from Mapbox GeoJSON)
    for (const d of dispatches) {
      if (d.status === 'Cancelled' || d.status === 'Resolved') continue;
      const route = routeGeometries[`dispatch-${d.dispatchID}`];
      if (route && route.geometry.length >= 2) {
        const latLngs: [number, number][] = route.geometry.map(([lon, lat]) => [lat, lon]);
        const line = L.polyline(latLngs, {
          color: '#4edea3',
          weight: 4,
          opacity: 0.9,
        });
        line.bindTooltip(
          `${escapeHtml(d.dispatchID)} · ${escapeHtml(d.unitID)} · ${d.distanceKm.toFixed(2)} km · ${d.estimatedMinutes.toFixed(1)} min`,
          { sticky: true, className: 'r360-map-tooltip' }
        );
        line.addTo(group);
      }
    }

    // 2. Dispatch Center preview road-following polylines (from Mapbox GeoJSON)
    if (selectedIncident) {
      for (const unitId of previewUnitIds) {
        const route = routeGeometries[`preview-${unitId}`];
        if (route && route.geometry.length >= 2) {
          const latLngs: [number, number][] = route.geometry.map(([lon, lat]) => [lat, lon]);
          const previewLine = L.polyline(latLngs, {
            color: '#4d8eff',
            weight: 3.5,
            dashArray: '8 6',
            opacity: 0.95,
          });
          previewLine.bindTooltip(
            `Preview ${escapeHtml(unitId)} → ${escapeHtml(selectedIncident.id)}: ${route.distanceKm.toFixed(2)} km · ${route.estimatedMinutes.toFixed(1)} min`,
            { sticky: true, className: 'r360-map-tooltip' }
          );
          previewLine.addTo(group);
        }
      }
    }

    // 3. Response unit markers
    for (const unit of units) {
      if (!isValidCoordinates(unit.longitude, unit.latitude)) continue;
      const isPreview = previewUnitIds.includes(unit.id);
      const color =
        unit.status === 'Available'
          ? '#4edea3'
          : unit.status === 'Dispatched' || unit.status === 'Responding'
          ? '#4d8eff'
          : '#8c909f';

      const icon = L.divIcon({
        className: 'r360-div-icon',
        iconSize: [74, 22],
        iconAnchor: [7, 11],
        html: `
          <div style="display:flex;align-items:center;gap:4px;pointer-events:auto;">
            <span style="
              width:12px;height:12px;border-radius:9999px;
              background:${color};
              border:2px solid #090e19;
              box-shadow:${isPreview ? '0 0 0 4px rgba(77,142,255,0.35)' : '0 1px 4px rgba(0,0,0,0.6)'};
              flex-shrink:0;
            "></span>
            <span style="
              background:rgba(9,14,25,0.88);
              border:1px solid ${isPreview ? '#4d8eff' : '#424754'};
              color:#dee2f2;
              font-family:'IBM Plex Sans',monospace;
              font-size:10px;
              font-weight:600;
              line-height:1;
              padding:2px 4px;
              border-radius:3px;
              white-space:nowrap;
            ">${escapeHtml(unit.id)}</span>
          </div>
        `,
      });

      const marker = L.marker([unit.latitude, unit.longitude], { icon });
      marker.bindTooltip(
        `${escapeHtml(unit.id)} · ${escapeHtml(unit.type)} (${escapeHtml(unit.status)})`,
        { direction: 'top', offset: [0, -8], className: 'r360-map-tooltip' }
      );
      marker.addTo(group);
    }

    // 4. Incident markers
    for (const inc of incidents) {
      if (!isValidCoordinates(inc.longitude, inc.latitude)) continue;
      const isSelected = selectedIncident?.id === inc.id;
      const fill =
        inc.priority === 'Critical' || inc.priority === 'High'
          ? '#ffb4ad'
          : inc.status === 'Resolved'
          ? '#4edea3'
          : '#4d8eff';

      const icon = L.divIcon({
        className: 'r360-div-icon',
        iconSize: [72, 34],
        iconAnchor: [36, 12],
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div style="
              position:relative;display:flex;align-items:center;justify-content:center;
              width:24px;height:24px;
              border-radius:9999px;
              background:${isSelected ? 'rgba(255,180,173,0.2)' : 'transparent'};
              border:${isSelected ? `1.5px solid ${fill}` : 'none'};
            ">
              <svg width="16" height="16" viewBox="0 0 16 16">
                <polygon points="8,1 15,14 1,14" fill="${fill}" stroke="#090e19" stroke-width="1.5" />
              </svg>
            </div>
            <span style="
              margin-top:1px;
              background:rgba(9,14,25,0.92);
              border:1px solid ${isSelected ? fill : '#424754'};
              color:#dee2f2;
              font-family:'IBM Plex Sans',monospace;
              font-size:10px;
              font-weight:700;
              line-height:1;
              padding:2px 5px;
              border-radius:3px;
              white-space:nowrap;
            ">${escapeHtml(inc.id)}</span>
          </div>
        `,
      });

      const marker = L.marker([inc.latitude, inc.longitude], { icon, zIndexOffset: isSelected ? 500 : 200 });
      marker.bindTooltip(
        `${escapeHtml(inc.id)} · ${escapeHtml(inc.type)} · ${escapeHtml(inc.location)} (${escapeHtml(inc.priority)})`,
        { direction: 'top', offset: [0, -10], className: 'r360-map-tooltip' }
      );
      marker.on('click', () => {
        onSelectRef.current?.(inc.id);
      });
      marker.addTo(group);
    }

    // 5. Optional coordinate-picker pin (Registration modal)
    if (pickedCoords && isValidCoordinates(pickedCoords.lon, pickedCoords.lat)) {
      const pinIcon = L.divIcon({
        className: 'r360-div-icon',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        html: `
          <div style="
            width:18px;height:18px;border-radius:9999px;
            background:rgba(77,142,255,0.28);
            border:2px solid #4d8eff;
            display:flex;align-items:center;justify-content:center;
          ">
            <span style="width:6px;height:6px;border-radius:9999px;background:#dee2f2;"></span>
          </div>
        `,
      });
      L.marker([pickedCoords.lat, pickedCoords.lon], { icon: pinIcon, zIndexOffset: 700 }).addTo(group);
    }
  }, [dispatches, incidents, pickedCoords, previewUnitIds, routeGeometries, selectedIncident, units]);

  // Refit map when selected incident or context changes
  const boundsContextKey = `${compact ? 'c' : 'f'}:${selectedIncident?.id ?? ''}:${incidents.length}:${previewUnitIds.join(',')}`;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    fitMapToContext(map);
  }, [boundsContextKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeRouteCount = Object.keys(routeGeometries).length;

  return (
    <div
      className="w-full bg-[#090e19] border border-[#424754] rounded overflow-hidden select-none flex flex-col"
      data-testid="tactical-map"
      data-tiles-loaded={tilesLoadedCount}
    >
      <div className={`relative isolate w-full ${heightClass} overflow-hidden`}>
        {/* Top-left coordinate & live map label */}
        <div className="absolute top-2.5 left-2.5 z-[500] flex flex-wrap items-center gap-2 pointer-events-none">
          <span className="px-2 py-1 rounded bg-[#171b27]/95 border border-[#424754] text-[11px] font-medium text-[#c2c6d6] tabular-telemetry">
            {pickedCoords && isValidCoordinates(pickedCoords.lon, pickedCoords.lat)
              ? `${pickedCoords.lat.toFixed(4)}° N, ${pickedCoords.lon.toFixed(4)}° E`
              : selectedIncident && isValidCoordinates(selectedIncident.longitude, selectedIncident.latitude)
              ? `${selectedIncident.latitude.toFixed(4)}° N, ${selectedIncident.longitude.toFixed(4)}° E`
              : '33.6844° N, 73.0479° E'}
          </span>
          {!compact && (
            <span className="px-2 py-1 rounded bg-[#171b27]/95 border border-[#424754] text-[11px] font-medium text-[#adc6ff]">
              ISLAMABAD · LIVE STREET MAP{activeRouteCount > 0 ? ` · ${activeRouteCount} ROUTES` : ''}
            </span>
          )}
        </div>

        {/* Top-right zoom controls */}
        {!compact && (
          <div className="absolute top-2.5 right-2.5 z-[500] flex flex-col gap-1">
            <button
              type="button"
              aria-label="Zoom in map"
              onClick={() => mapRef.current?.zoomIn()}
              className="w-7 h-7 flex items-center justify-center rounded bg-[#171b27] border border-[#424754] text-[#dee2f2] hover:bg-[#252a36] transition-colors shadow"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Zoom out map"
              onClick={() => mapRef.current?.zoomOut()}
              className="w-7 h-7 flex items-center justify-center rounded bg-[#171b27] border border-[#424754] text-[#dee2f2] hover:bg-[#252a36] transition-colors shadow"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Reset map view"
              onClick={() => {
                if (mapRef.current) fitMapToContext(mapRef.current);
              }}
              className="w-7 h-7 flex items-center justify-center rounded bg-[#171b27] border border-[#424754] text-[#dee2f2] hover:bg-[#252a36] transition-colors shadow"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Real interactive Leaflet street map */}
        <div
          ref={containerRef}
          className="w-full h-full"
          aria-label="Interactive Islamabad emergency operations map"
        />
      </div>

      {/* Docked Selected Incident & Legend strips */}
      {!compact && (
        <div className="border-t border-[#424754] bg-[#141925] px-3 py-2 flex flex-wrap items-center justify-between gap-3">
          {selectedIncident ? (
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="text-xs font-semibold text-[#adc6ff] tabular-telemetry">
                {selectedIncident.id}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#ffb4ad]">
                {selectedIncident.priority} · {selectedIncident.status}
              </span>
              <span className="text-xs text-[#dee2f2] truncate">
                {selectedIncident.type} · {selectedIncident.location}
              </span>
              <span className="text-[11px] text-[#c2c6d6]">
                {activeDispatchesForSelected.length > 0
                  ? `Units: ${activeDispatchesForSelected.map((d) => d.unitID).join(', ')}`
                  : 'Unassigned'}
              </span>
            </div>
          ) : (
            <span className="text-xs text-[#c2c6d6]">Select a marker on the map</span>
          )}

          {selectedIncident && (onDetailsClick || onDispatchClick) && (
            <div className="flex items-center gap-3 shrink-0">
              {onDetailsClick && (
                <button
                  type="button"
                  onClick={() => onDetailsClick(selectedIncident.id)}
                  className="text-xs font-semibold text-[#adc6ff] hover:text-[#dee2f2]"
                >
                  Open Details
                </button>
              )}
              {onDispatchClick && (
                <button
                  type="button"
                  onClick={() => onDispatchClick(selectedIncident.id)}
                  className="text-xs font-semibold text-[#4edea3] hover:text-[#dee2f2]"
                >
                  Open in Dispatch
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {!compact && (
        <div className="border-t border-[#252a36] bg-[#090e19] px-3 py-1.5 flex flex-wrap items-center gap-4 text-[11px] text-[#c2c6d6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#ffb4ad]" />
            High / Critical Incident
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#4edea3]" />
            Available Unit / Committed Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#4d8eff]" />
            Dispatched Unit / Preview Route
          </span>
        </div>
      )}
    </div>
  );
}
