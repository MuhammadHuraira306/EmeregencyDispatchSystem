import { useEffect, useState } from 'react';
import { Download, ExternalLink, Plus, Search, Send, X } from 'lucide-react';
import {
  hasFiniteGeoCoords as isValidCoordinates,
  VALID_INCIDENT_PRIORITIES,
  VALID_INCIDENT_STATUSES,
  type DispatchRecord,
  type Incident,
  type IncidentPriority,
  type IncidentStatus,
  type ResponseUnit,
} from '../types';
import { searchIncidents } from '../api/client';
import { TacticalMap } from './TacticalMap';
import { IncidentStatusBadge, PriorityBadge } from './StatusBadge';

interface IncidentManagementPageProps {
  incidents: Incident[];
  units: ResponseUnit[];
  dispatches: DispatchRecord[];
  selectedIncidentId: string | null;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  onSelectIncident: (id: string) => void;
  onOpenFullDetails: (id: string) => void;
  onOpenDispatch: (id: string) => void;
  onCreateIncident: (input: {
    type: string;
    location: string;
    description: string;
    priority: IncidentPriority;
    longitude: number;
    latitude: number;
  }) => Promise<void>;
  onUpdateStatus: (incidentId: string, status: IncidentStatus) => Promise<void>;
}

const ISLAMABAD_PRESETS = [
  { label: 'Blue Area (Jinnah Ave)', lon: 73.05, lat: 33.7 },
  { label: 'Sector F-7 Markaz', lon: 73.056, lat: 33.721 },
  { label: 'Sector G-9 Markaz', lon: 73.034, lat: 33.688 },
  { label: 'Zero Point / Srinagar Hwy', lon: 73.065, lat: 33.693 },
  { label: 'Sector I-8 Markaz', lon: 73.076, lat: 33.668 },
];

export function IncidentManagementPage({
  incidents,
  units,
  dispatches,
  selectedIncidentId,
  searchQuery,
  onSearchQueryChange,
  onSelectIncident,
  onOpenFullDetails,
  onOpenDispatch,
  onCreateIncident,
  onUpdateStatus,
}: IncidentManagementPageProps) {
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Registration form state
  const [formType, setFormType] = useState('Fire');
  const [formLocation, setFormLocation] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState<IncidentPriority>('Critical');
  const [formLon, setFormLon] = useState('73.0550');
  const [formLat, setFormLat] = useState('33.7020');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusUpdatePending, setStatusUpdatePending] = useState(false);
  const [filteredIncidents, setFilteredIncidents] = useState<Incident[]>(incidents);

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    priorityFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  useEffect(() => {
    if (!hasActiveFilter) {
      setFilteredIncidents(incidents);
    }
  }, [hasActiveFilter, incidents]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      () => {
        searchIncidents({
          q: searchQuery,
          priority: priorityFilter,
          category: categoryFilter,
          status: statusFilter,
        })
          .then((res) => {
            if (!cancelled) {
              setFilteredIncidents(res.incidents);
            }
          })
          .catch(() => {
            if (!cancelled && !hasActiveFilter) {
              setFilteredIncidents(incidents);
            }
          });
      },
      searchQuery.trim() ? 100 : 0
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, priorityFilter, categoryFilter, statusFilter, incidents, hasActiveFilter]);

  const selectedIncident =
    filteredIncidents.find((i) => i.id === selectedIncidentId) ??
    incidents.find((i) => i.id === selectedIncidentId) ??
    filteredIncidents[0] ??
    null;

  const assignedDispatches = selectedIncident
    ? dispatches.filter((d) => d.incidentID === selectedIncident.id && d.status !== 'Cancelled')
    : [];

  function handleExportCsv() {
    const headers = ['ID', 'Type', 'Location', 'Description', 'Priority', 'Status', 'Longitude', 'Latitude'];
    const rows = filteredIncidents.map((i) =>
      [i.id, i.type, i.location, i.description, i.priority, i.status, i.longitude, i.latitude]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'response360-incidents.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!formType.trim()) {
      setFormError('Incident category is required.');
      return;
    }
    if (!formLocation.trim()) {
      setFormError('Incident location is required.');
      return;
    }
    if (!formDescription.trim()) {
      setFormError('Incident description is required.');
      return;
    }
    const lon = Number.parseFloat(formLon);
    const lat = Number.parseFloat(formLat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      setFormError('Coordinates must be valid numbers.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateIncident({
        type: formType.trim(),
        location: formLocation.trim(),
        description: formDescription.trim(),
        priority: formPriority,
        longitude: lon,
        latitude: lat,
      });
      setIsModalOpen(false);
      setFormLocation('');
      setFormDescription('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register incident.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#adc6ff]">
            EOC-ISB · RECORDS
          </div>
          <h1 className="font-display-plex text-[22px] font-semibold text-[#dee2f2]">
            Incident Management
          </h1>
          <p className="text-xs text-[#c2c6d6]">
            Active &amp; Historical Emergency Records — Islamabad
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Log</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setIsModalOpen(true);
            }}
            className="h-9 px-3.5 rounded bg-[#4d8eff] text-[#00285d] text-xs font-semibold hover:bg-[#adc6ff] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Incident</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#171b27] border border-[#424754] rounded p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-6 relative">
          <Search className="w-3.5 h-3.5 text-[#c2c6d6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Filter incidents by ID, location, or keyword"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search by ID, location, or keyword..."
            className="w-full h-9 pl-8 pr-3 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] placeholder:text-[#8c909f] focus:outline-none focus:border-[#4d8eff]"
          />
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
          >
            <option value="ALL">Priority: All</option>
            {VALID_INCIDENT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                Priority: {p}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
          >
            <option value="ALL">Category: All</option>
            <option value="fire">Category: Fire</option>
            <option value="medical">Category: Medical</option>
            <option value="accident">Category: Accident</option>
            <option value="collapse">Category: Collapse</option>
            <option value="rescue">Category: Rescue</option>
            <option value="flood">Category: Flood</option>
            <option value="other">Category: Other</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
          >
            <option value="ALL">Status: All</option>
            {VALID_INCIDENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Incident Queue Table + Selected Incident Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <section className="lg:col-span-7 bg-[#171b27] border border-[#424754] rounded p-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#424754]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#dee2f2]">
              INCIDENT QUEUE
            </h2>
            <span className="text-[11px] font-semibold text-[#c2c6d6] tabular-telemetry">
              {filteredIncidents.length} RECORDS
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#424754] text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                  <th className="py-2 px-2">INCIDENT ID</th>
                  <th className="py-2 px-2">CATEGORY</th>
                  <th className="py-2 px-2">LOCATION</th>
                  <th className="py-2 px-2">PRIORITY</th>
                  <th className="py-2 px-2 text-right">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252a36] text-xs">
                {filteredIncidents.map((inc) => {
                  const active = selectedIncident?.id === inc.id;
                  return (
                    <tr
                      key={inc.id}
                      onClick={() => onSelectIncident(inc.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[#252a36]' : 'hover:bg-[#1b1f2b]'
                      }`}
                    >
                      <td className="py-2.5 px-2 font-semibold text-[#adc6ff] tabular-telemetry whitespace-nowrap">
                        {inc.id}
                      </td>
                      <td className="py-2.5 px-2 text-[#dee2f2]">{inc.type}</td>
                      <td className="py-2.5 px-2 text-[#c2c6d6] max-w-[180px] truncate">
                        {inc.location}
                      </td>
                      <td className="py-2.5 px-2">
                        <PriorityBadge priority={inc.priority} />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <IncidentStatusBadge status={inc.status} />
                      </td>
                    </tr>
                  );
                })}
                {filteredIncidents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-[#c2c6d6]">
                      No incidents match your current search or filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Inspector Panel */}
        <section className="lg:col-span-5 bg-[#171b27] border border-[#424754] rounded p-3.5 flex flex-col gap-3">
          {!selectedIncident ? (
            <div className="p-6 text-center text-xs text-[#c2c6d6]">
              Select an incident from the queue or register a new incident.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#424754]">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                    SELECTED INCIDENT
                  </div>
                  <div className="font-display-plex text-lg font-semibold text-[#adc6ff] tabular-telemetry">
                    {selectedIncident.id}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <PriorityBadge priority={selectedIncident.priority} />
                  <IncidentStatusBadge status={selectedIncident.status} />
                </div>
              </div>

              <div className="bg-[#1b1f2b] border border-[#424754] rounded p-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#dee2f2]">
                  {selectedIncident.type}
                </span>
                <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
                  {isValidCoordinates(selectedIncident.longitude, selectedIncident.latitude)
                    ? `${selectedIncident.latitude.toFixed(4)}° N, ${selectedIncident.longitude.toFixed(4)}° E`
                    : 'No valid coordinates'}
                </span>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1">
                  INCIDENT SUMMARY
                </div>
                <p className="text-xs text-[#dee2f2] leading-relaxed">
                  {selectedIncident.description}
                </p>
                <p className="text-[11px] text-[#c2c6d6] mt-1">
                  Location: {selectedIncident.location}
                </p>
              </div>

              <TacticalMap
                incidents={[selectedIncident]}
                units={units}
                dispatches={assignedDispatches}
                selectedIncidentId={selectedIncident.id}
                heightClass="h-[175px]"
                compact
              />

              {/* Quick Status Update */}
              <div className="flex items-center justify-between gap-2 bg-[#1b1f2b] border border-[#424754] rounded p-2.5">
                <label
                  htmlFor="inspector-status-select"
                  className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]"
                >
                  Update Status
                </label>
                <select
                  id="inspector-status-select"
                  disabled={statusUpdatePending}
                  value={selectedIncident.status}
                  onChange={async (e) => {
                    setStatusUpdatePending(true);
                    try {
                      await onUpdateStatus(
                        selectedIncident.id,
                        e.target.value as IncidentStatus
                      );
                    } finally {
                      setStatusUpdatePending(false);
                    }
                  }}
                  className="h-8 px-2 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
                >
                  {VALID_INCIDENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                    ASSIGNED UNITS
                  </span>
                  <span className="text-[11px] text-[#c2c6d6] tabular-telemetry">
                    {assignedDispatches.length} UNITS
                  </span>
                </div>
                {assignedDispatches.length === 0 ? (
                  <div className="p-2.5 rounded bg-[#090e19] border border-[#424754] text-[11px] text-[#c2c6d6]">
                    No units dispatched to {selectedIncident.id} yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {assignedDispatches.map((d) => (
                      <div
                        key={d.dispatchID}
                        className="px-2.5 py-1.5 rounded bg-[#1b1f2b] border border-[#424754] flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#dee2f2] tabular-telemetry">
                          {d.unitID} · {d.organizationName}
                        </span>
                        <span className="text-[11px] text-[#4edea3] tabular-telemetry">
                          {d.estimatedMinutes.toFixed(1)} min
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenFullDetails(selectedIncident.id)}
                  className="h-9 px-3 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDispatch(selectedIncident.id)}
                  className="h-9 px-3 rounded bg-[#4d8eff] text-[#00285d] text-xs font-semibold hover:bg-[#adc6ff] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Dispatch Units</span>
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create New Incident Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[1000] bg-[#090e19]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-incident-title"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#171b27] border border-[#424754] rounded p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#424754]">
              <h2
                id="create-incident-title"
                className="font-display-plex text-base font-semibold text-[#dee2f2]"
              >
                Register New Emergency Incident
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded bg-[#252a36] text-[#c2c6d6] hover:text-[#dee2f2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="mt-4 flex flex-col gap-3">
              {formError && (
                <div className="p-2.5 rounded bg-[#a40217]/30 border border-[#ffb4ad]/40 text-xs text-[#ffb4ad]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="inc-type"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1"
                  >
                    Incident Category / Type
                  </label>
                  <input
                    id="inc-type"
                    type="text"
                    required
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    placeholder="Fire, Medical, Accident, Collapse, Rescue..."
                    className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inc-priority"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1"
                  >
                    Priority
                  </label>
                  <select
                    id="inc-priority"
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as IncidentPriority)}
                    className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
                  >
                    {VALID_INCIDENT_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="inc-location"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1"
                >
                  Location / Sector
                </label>
                <input
                  id="inc-location"
                  type="text"
                  required
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="e.g. Blue Area, Jinnah Avenue, Islamabad"
                  className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
                />
              </div>

              <div>
                <label
                  htmlFor="inc-desc"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1"
                >
                  Description
                </label>
                <textarea
                  id="inc-desc"
                  rows={2}
                  required
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Enter emergency details reported by caller..."
                  className="w-full p-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] focus:outline-none focus:border-[#4d8eff]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
                    Click Map or Select Sector Preset
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {ISLAMABAD_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setFormLon(String(preset.lon));
                        setFormLat(String(preset.lat));
                        if (!formLocation.trim()) setFormLocation(preset.label);
                      }}
                      className="px-2 py-1 rounded bg-[#252a36] border border-[#424754] text-[11px] text-[#c2c6d6] hover:text-[#dee2f2] hover:bg-[#303541]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mb-2.5">
                  <TacticalMap
                    incidents={[]}
                    units={[]}
                    dispatches={[]}
                    heightClass="h-[150px]"
                    compact
                    pickedCoords={
                      isValidCoordinates(Number.parseFloat(formLon), Number.parseFloat(formLat))
                        ? { lon: Number.parseFloat(formLon), lat: Number.parseFloat(formLat) }
                        : null
                    }
                    onPickCoordinates={(lon, lat) => {
                      setFormLon(lon.toFixed(4));
                      setFormLat(lat.toFixed(4));
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="inc-lon"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1"
                    >
                      Longitude (-180 to 180)
                    </label>
                    <input
                      id="inc-lon"
                      type="number"
                      step="any"
                      required
                      value={formLon}
                      onChange={(e) => setFormLon(e.target.value)}
                      className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] tabular-telemetry focus:outline-none focus:border-[#4d8eff]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inc-lat"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6] mb-1"
                    >
                      Latitude (-90 to 90)
                    </label>
                    <input
                      id="inc-lat"
                      type="number"
                      step="any"
                      required
                      value={formLat}
                      onChange={(e) => setFormLat(e.target.value)}
                      className="w-full h-9 px-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] tabular-telemetry focus:outline-none focus:border-[#4d8eff]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#424754]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-9 px-4 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-9 px-4 rounded bg-[#4d8eff] text-[#00285d] text-xs font-semibold hover:bg-[#adc6ff] disabled:opacity-60"
                >
                  {isSubmitting ? 'Saving...' : 'Register Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
