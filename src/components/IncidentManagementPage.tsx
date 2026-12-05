import { useEffect, useState } from 'react';
import { Building2, Download, ExternalLink, Plus, Search, Send, Siren, X } from 'lucide-react';
import {
  hasFiniteGeoCoords as isValidCoordinates,
  VALID_INCIDENT_PRIORITIES,
  VALID_INCIDENT_STATUSES,
  type DispatchRecord,
  type Incident,
  type IncidentPriority,
  type IncidentStatus,
  type Organization,
  type ResponseUnit,
} from '../types';
import { searchIncidents } from '../api/client';
import { TacticalMap } from './TacticalMap';
import { IncidentStatusBadge, PriorityBadge } from './StatusBadge';

interface IncidentManagementPageProps {
  incidents: Incident[];
  organizations: Organization[];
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
  organizations,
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

  const getRequiredOrgNames = (inc: Incident) =>
    (inc.requiredOrganizationIds ?? [])
      .map((id) => organizations.find((o) => o.id === id)?.name ?? `Org #${id}`);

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
    <div className="flex flex-col gap-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Siren className="w-4 h-4 text-[#D65353]" strokeWidth={1.75} />
            <h1 className="text-lg font-semibold text-[#F1F5F9]">
              Incident Management
            </h1>
          </div>
          <p className="text-xs text-[#A7B4C5] mt-0.5">
            Emergency incident intake, multi-agency requirements, status tracking, and dispatch handoff.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3.5 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#A7B4C5]" strokeWidth={1.75} />
            <span>Export Log</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setIsModalOpen(true);
            }}
            className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3.5 sm:px-4 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Create New Incident</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#1C2B40] border border-[#334155] rounded p-3 grid grid-cols-1 xs:grid-cols-2 md:grid-cols-12 gap-2.5">
        <div className="xs:col-span-2 md:col-span-6 relative">
          <Search
            className="w-3.5 h-3.5 text-[#A7B4C5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            aria-label="Filter incidents by ID, location, or keyword"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search by ID, location, or keyword..."
            className="w-full h-11 md:h-9 pl-8 pr-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] placeholder:text-[#A7B4C5]/70 focus:outline-none focus:border-[#D97745]"
          />
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full h-11 md:h-9 px-2.5 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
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
            className="w-full h-11 md:h-9 px-2.5 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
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

        <div className="xs:col-span-2 md:col-span-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full h-11 md:h-9 px-2.5 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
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

      {/* Main Split: Incident Queue (Cards on Mobile, Table on Tablet/Desktop) + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <section className="xl:col-span-7 bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#334155]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
              Incident Queue
            </h2>
            <span className="text-[11px] font-medium text-[#A7B4C5] tabular-telemetry">
              {filteredIncidents.length} Record{filteredIncidents.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Mobile Incident Cards (<768px) */}
          <div className="md:hidden flex flex-col gap-2.5 mt-3">
            {filteredIncidents.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#A7B4C5] bg-[#0D1726] border border-[#334155] rounded">
                {incidents.length === 0
                  ? 'No incidents registered yet. Tap "Create New Incident" to log an emergency.'
                  : 'No incidents match your current search or filter criteria.'}
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const active = selectedIncident?.id === inc.id;
                const reqOrgs = getRequiredOrgNames(inc);
                return (
                  <div
                    key={inc.id}
                    onClick={() => onSelectIncident(inc.id)}
                    className={`rounded border p-3 flex flex-col gap-2 transition-colors ${
                      active
                        ? 'bg-[#26374D] border-[#D97745]'
                        : 'bg-[#111C2D] border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-[#F1F5F9] tabular-telemetry">
                          {inc.id}
                        </span>
                        <span className="text-xs text-[#F1F5F9] truncate">{inc.type}</span>
                      </div>
                      <IncidentStatusBadge status={inc.status} />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#A7B4C5] truncate">{inc.location}</span>
                      <PriorityBadge priority={inc.priority} />
                    </div>

                    <div className="text-[11px] text-[#A7B4C5] truncate">
                      {reqOrgs.length > 0 ? reqOrgs.join(', ') : 'Manual org review'}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFullDetails(inc.id);
                        }}
                        className="min-h-[44px] px-3 rounded bg-[#1C2B40] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#26374D]"
                      >
                        Full Details
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDispatch(inc.id);
                        }}
                        className="min-h-[44px] px-3 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554]"
                      >
                        Dispatch
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Tablet & Desktop Table (>=768px) */}
          <div className="hidden md:block overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#26374D] border-b border-[#334155] text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                  <th className="py-2 px-3">ID</th>
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 px-3">Location &amp; Agencies</th>
                  <th className="py-2 px-3">Priority</th>
                  <th className="py-2 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#334155]/60 text-xs">
                {filteredIncidents.map((inc) => {
                  const active = selectedIncident?.id === inc.id;
                  const reqOrgs = getRequiredOrgNames(inc);
                  return (
                    <tr
                      key={inc.id}
                      onClick={() => onSelectIncident(inc.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[#26374D]' : 'hover:bg-[#26374D]/50'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-semibold text-[#F1F5F9] tabular-telemetry whitespace-nowrap">
                        {inc.id}
                      </td>
                      <td className="py-2.5 px-3 text-[#F1F5F9]">{inc.type}</td>
                      <td className="py-2.5 px-3 max-w-[210px]">
                        <div className="text-[#F1F5F9] truncate">{inc.location}</div>
                        <div className="text-[11px] text-[#A7B4C5] truncate">
                          {reqOrgs.length > 0 ? reqOrgs.join(', ') : 'Manual org review'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <PriorityBadge priority={inc.priority} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <IncidentStatusBadge status={inc.status} />
                      </td>
                    </tr>
                  );
                })}
                {filteredIncidents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-[#A7B4C5]">
                      {incidents.length === 0
                        ? 'No incidents registered yet. Click "Create New Incident" to log an emergency.'
                        : 'No incidents match your current search or filter criteria.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Inspector Panel */}
        <section className="xl:col-span-5 bg-[#1C2B40] border border-[#334155] rounded p-3.5 md:p-4 flex flex-col gap-3">
          {!selectedIncident ? (
            <div className="p-6 text-center text-xs text-[#A7B4C5]">
              Select an incident from the queue or register a new incident to inspect details.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#334155]">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                    Selected Incident
                  </div>
                  <div className="text-lg font-semibold text-[#F1F5F9] tabular-telemetry">
                    {selectedIncident.id}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <PriorityBadge priority={selectedIncident.priority} />
                  <IncidentStatusBadge status={selectedIncident.status} />
                </div>
              </div>

              <div className="bg-[#111C2D] border border-[#334155] rounded p-3 flex flex-col gap-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#F1F5F9]">{selectedIncident.type}</span>
                  <span className="text-[11px] text-[#A7B4C5] tabular-telemetry">
                    {isValidCoordinates(selectedIncident.longitude, selectedIncident.latitude)
                      ? `${selectedIncident.latitude.toFixed(4)}° N, ${selectedIncident.longitude.toFixed(4)}° E`
                      : 'No valid coordinates'}
                  </span>
                </div>
                <div className="text-[#F1F5F9] leading-relaxed">
                  {selectedIncident.description}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#334155]/60 text-[11px]">
                  <div>
                    <span className="text-[#A7B4C5]">Location: </span>
                    <span className="text-[#F1F5F9]">{selectedIncident.location}</span>
                  </div>
                  <div>
                    <span className="text-[#A7B4C5]">Log Timestamp: </span>
                    <span className="text-[#A7B4C5] tabular-telemetry">Not recorded</span>
                  </div>
                </div>
              </div>

              {/* Required Organizations */}
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1.5">
                  <Building2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Required Organizations</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {getRequiredOrgNames(selectedIncident).length > 0 ? (
                    getRequiredOrgNames(selectedIncident).map((name) => (
                      <span
                        key={name}
                        className="px-2 py-1 rounded-sm bg-[#26374D] border border-[#334155] text-[11px] font-medium text-[#F1F5F9]"
                      >
                        {name}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-[#A7B4C5]">
                      No automatic agency match — review required.
                    </span>
                  )}
                </div>
              </div>

              <TacticalMap
                incidents={[selectedIncident]}
                units={units}
                dispatches={assignedDispatches}
                selectedIncidentId={selectedIncident.id}
                heightClass="h-[190px]"
                compact
              />

              {/* Quick Status Update */}
              <div className="flex items-center justify-between gap-2 bg-[#111C2D] border border-[#334155] rounded p-2.5">
                <label
                  htmlFor="inspector-status-select"
                  className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]"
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
                  className="h-11 md:h-8 px-2.5 bg-[#1C2B40] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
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
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                    Assigned Units
                  </span>
                  <span className="text-[11px] text-[#A7B4C5] tabular-telemetry">
                    {assignedDispatches.length} Unit{assignedDispatches.length === 1 ? '' : 's'}
                  </span>
                </div>
                {assignedDispatches.length === 0 ? (
                  <div className="p-2.5 rounded bg-[#0D1726] border border-[#334155] text-[11px] text-[#A7B4C5]">
                    No units dispatched to {selectedIncident.id} yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {assignedDispatches.map((d) => (
                      <div
                        key={d.dispatchID}
                        className="px-2.5 py-2 rounded bg-[#111C2D] border border-[#334155] flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-[#F1F5F9] tabular-telemetry">
                          {d.unitID} · {d.organizationName}
                        </span>
                        <span className="text-[11px] font-medium text-[#7CE0BF] tabular-telemetry">
                          {d.estimatedMinutes.toFixed(1)} min
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenFullDetails(selectedIncident.id)}
                  className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#A7B4C5]" strokeWidth={1.75} />
                  <span>Full Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDispatch(selectedIncident.id)}
                  className="min-h-[44px] xl:min-h-[36px] xl:h-9 px-3 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Dispatch Units</span>
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create New Incident Modal (Full-screen scrollable sheet on Mobile <768px, centered modal on Tablet/Desktop) */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[1000] bg-[#0D1726]/85 flex items-end md:items-center justify-center md:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-incident-title"
        >
          <form
            onSubmit={handleFormSubmit}
            className="w-full h-full md:h-auto md:max-w-lg md:max-h-[90vh] bg-[#1C2B40] md:border md:border-[#334155] md:rounded flex flex-col overflow-hidden"
          >
            {/* Sticky Sheet Header */}
            <div className="px-4 md:px-5 py-3.5 border-b border-[#334155] flex items-center justify-between gap-2 shrink-0 bg-[#1C2B40]">
              <h2
                id="create-incident-title"
                className="text-base font-semibold text-[#F1F5F9] truncate"
              >
                Register New Emergency Incident
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsModalOpen(false)}
                className="min-w-[44px] min-h-[44px] xl:min-w-[32px] xl:min-h-[32px] -mr-2 md:mr-0 flex items-center justify-center rounded bg-[#26374D] border border-[#334155] text-[#A7B4C5] hover:text-[#F1F5F9] shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Independently Scrollable Body (keeps inputs clear of virtual keyboards) */}
            <div className="flex-1 overflow-y-auto p-4 md:p-5 flex flex-col gap-3.5">
              {formError && (
                <div className="p-2.5 rounded bg-[#D65353]/15 border border-[#D65353]/50 text-xs text-[#F5B8B8]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="inc-type"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1"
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
                    className="w-full h-11 md:h-9 px-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inc-priority"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1"
                  >
                    Priority
                  </label>
                  <select
                    id="inc-priority"
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as IncidentPriority)}
                    className="w-full h-11 md:h-9 px-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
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
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1"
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
                  className="w-full h-11 md:h-9 px-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
                />
              </div>

              <div>
                <label
                  htmlFor="inc-desc"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1"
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
                  className="w-full p-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] focus:outline-none focus:border-[#D97745]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
                    Tap Map or Select Sector Preset
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {ISLAMABAD_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setFormLon(String(preset.lon));
                        setFormLat(String(preset.lat));
                        if (!formLocation.trim()) setFormLocation(preset.label);
                      }}
                      className="min-h-[38px] md:min-h-0 px-2.5 py-1 rounded bg-[#26374D] border border-[#334155] text-[11px] text-[#A7B4C5] hover:text-[#F1F5F9] hover:bg-[#334155]/70"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mb-3">
                  <TacticalMap
                    incidents={[]}
                    units={[]}
                    dispatches={[]}
                    heightClass="h-[160px]"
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
                <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="inc-lon"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1"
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
                      className="w-full h-11 md:h-9 px-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] tabular-telemetry focus:outline-none focus:border-[#D97745]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inc-lat"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#A7B4C5] mb-1"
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
                      className="w-full h-11 md:h-9 px-3 bg-[#0D1726] border border-[#334155] rounded text-xs text-[#F1F5F9] tabular-telemetry focus:outline-none focus:border-[#D97745]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="px-4 md:px-5 py-3 border-t border-[#334155] bg-[#1C2B40] pb-safe grid grid-cols-2 md:flex md:items-center md:justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[44px] md:min-h-[36px] md:h-9 px-4 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] md:min-h-[36px] md:h-9 px-4 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold hover:bg-[#E38554] disabled:opacity-60"
              >
                {isSubmitting ? 'Saving...' : 'Register Incident'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
