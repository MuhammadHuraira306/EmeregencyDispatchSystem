import { useEffect, useState } from 'react';
import {
  Clock,
  LayoutDashboard,
  Map,
  Menu,
  MoreHorizontal,
  PanelLeft,
  RadioTower,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
  Truck,
  X,
} from 'lucide-react';

export type NavPage =
  | 'overview'
  | 'live-operations'
  | 'incident-management'
  | 'response-units'
  | 'dispatch-center'
  | 'incident-details';

interface SidebarAndHeaderProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  onGlobalSearchSubmit: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  mapboxConfigured: boolean;
  mobileNavOpen: boolean;
  onMobileNavOpenChange: (open: boolean) => void;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'live-operations', label: 'Live Operations', shortLabel: 'Map', icon: Map },
  { id: 'dispatch-center', label: 'Dispatch Center', shortLabel: 'Dispatch', icon: RadioTower },
  { id: 'incident-management', label: 'Incidents', shortLabel: 'Incidents', icon: Siren },
  { id: 'response-units', label: 'Response Units', shortLabel: 'Units', icon: Truck },
];

const MOBILE_BOTTOM_TABS: Array<{ id: NavPage; label: string; icon: typeof Map }> = [
  { id: 'live-operations', label: 'Map', icon: Map },
  { id: 'dispatch-center', label: 'Dispatch', icon: RadioTower },
  { id: 'incident-management', label: 'Incidents', icon: Siren },
  { id: 'response-units', label: 'Units', icon: Truck },
];

const PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  'live-operations': 'Live Operations',
  'dispatch-center': 'Dispatch Center',
  'incident-management': 'Incidents',
  'incident-details': 'Incident Details',
  'response-units': 'Response Units',
};

export function SidebarAndHeader({
  activePage,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  onRefresh,
  isRefreshing,
  mapboxConfigured,
  mobileNavOpen,
  onMobileNavOpenChange,
}: SidebarAndHeaderProps) {
  const [pktTime, setPktTime] = useState<string>(() => formatPktClock(new Date()));
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setPktTime(formatPktClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  const currentNavHighlight =
    activePage === 'incident-details' ? 'incident-management' : activePage;

  function handleSelectPage(page: NavPage) {
    onNavigate(page);
    onMobileNavOpenChange(false);
    setMobileSearchOpen(false);
  }

  return (
    <>
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-[#0D1726]/80 z-50 xl:hidden"
          onClick={() => onMobileNavOpenChange(false)}
          aria-hidden="true"
        />
      )}

      {/* Desktop persistent sidebar (>=1200px) & Tablet/Mobile collapsible drawer (<1200px) */}
      <aside
        aria-label="Workspace Sidebar"
        className={`fixed left-0 top-0 bottom-0 w-64 xl:w-60 bg-[#0D1726] border-r border-[#334155] z-[60] flex flex-col justify-between transition-transform duration-150 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full xl:translate-x-0'
        }`}
      >
        <div>
          <div className="h-14 px-4 border-b border-[#334155] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4 text-[#D97745]" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold tracking-tight text-[#F1F5F9] leading-tight">
                  RESPONSE 360
                </div>
                <div className="text-[11px] font-medium text-[#A7B4C5] leading-tight">
                  Islamabad EOC
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => onMobileNavOpenChange(false)}
              className="xl:hidden min-w-[44px] min-h-[44px] -mr-2 rounded flex items-center justify-center text-[#A7B4C5] hover:text-[#F1F5F9] hover:bg-[#1C2B40]"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="px-4 pt-4 pb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A7B4C5]">
              Operations Console
            </span>
          </div>

          <nav className="px-2.5 flex flex-col gap-1" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = currentNavHighlight === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPage(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full min-h-[44px] xl:min-h-[38px] flex items-center gap-2.5 px-3 py-2 rounded text-[13px] whitespace-nowrap text-left transition-colors ${
                    isActive
                      ? 'bg-[#1C2B40] text-[#F1F5F9] font-semibold border border-[#334155]'
                      : 'text-[#A7B4C5] hover:bg-[#1C2B40]/60 hover:text-[#F1F5F9] border border-transparent'
                  }`}
                >
                  {isActive && (
                    <span
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#D97745]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#D97745]' : 'text-[#A7B4C5]'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-[#334155] flex flex-col gap-2.5 bg-[#0D1726]">
          <div className="px-3 py-2 rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-between gap-2 xl:hidden">
            <span className="text-[11px] font-medium text-[#A7B4C5]">PKT Clock</span>
            <span className="text-[11px] font-medium text-[#F1F5F9] tabular-telemetry">
              {pktTime.slice(-12)}
            </span>
          </div>

          <div className="px-3 py-2 rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#A7B4C5]">
              Mapbox Routing
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium tabular-telemetry ${
                mapboxConfigured ? 'text-[#7CE0BF]' : 'text-[#F5B8B8]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  mapboxConfigured ? 'bg-[#299D78]' : 'bg-[#D65353]'
                }`}
              />
              {mapboxConfigured ? 'Configured' : 'No Token'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 px-1">
            <div className="w-8 h-8 rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center text-[11px] font-semibold tabular-telemetry text-[#F1F5F9] shrink-0">
              ISB
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-[#F1F5F9] truncate">
                Central Control Room
              </div>
              <div className="text-[11px] text-[#A7B4C5] truncate">
                Multi-Agency Coordination
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Top Application Header */}
      <header className="fixed top-0 left-0 xl:left-60 right-0 bg-[#0D1726] border-b border-[#334155] z-40">
        <div className="h-14 px-3 md:px-4 flex items-center justify-between gap-2 md:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Tablet collapsible sidebar toggle (768px-1199px) */}
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => onMobileNavOpenChange(true)}
              className="hidden md:flex xl:hidden min-w-[44px] min-h-[44px] rounded bg-[#1C2B40] border border-[#334155] items-center justify-center text-[#F1F5F9] hover:bg-[#26374D] shrink-0"
            >
              <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
            </button>

            {/* Mobile brand mark & page title (<768px) */}
            <div className="flex md:hidden items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4 text-[#D97745]" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A7B4C5] leading-none">
                  RESPONSE 360
                </div>
                <div className="text-xs font-semibold text-[#F1F5F9] truncate leading-tight mt-0.5">
                  {PAGE_TITLES[activePage]}
                </div>
              </div>
            </div>

            {/* Tablet & Desktop breadcrumbs */}
            <div className="hidden md:flex items-center gap-2 min-w-0 text-xs">
              <span className="text-[#A7B4C5]">Operations</span>
              <span className="text-[#334155]">/</span>
              <span className="font-semibold text-[#F1F5F9] truncate">
                {PAGE_TITLES[activePage]}
              </span>
            </div>

            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1C2B40] border border-[#334155] whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-[#A7B4C5]" strokeWidth={1.75} />
              <span className="text-[11px] font-medium text-[#F1F5F9] tabular-telemetry">
                {pktTime}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Tablet & Desktop inline search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onGlobalSearchSubmit();
              }}
              className="hidden md:block relative w-52 lg:w-64"
            >
              <Search
                className="w-3.5 h-3.5 text-[#A7B4C5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
              />
              <input
                type="text"
                aria-label="Search incidents or units"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search ID, unit, sector..."
                className="w-full h-9 xl:h-8 pl-8 pr-2.5 bg-[#1C2B40] border border-[#334155] rounded text-xs text-[#F1F5F9] placeholder:text-[#A7B4C5]/75 focus:outline-none focus:border-[#D97745]"
              />
            </form>

            {/* Mobile search toggle button (<768px) */}
            <button
              type="button"
              aria-label="Toggle search bar"
              aria-expanded={mobileSearchOpen}
              onClick={() => setMobileSearchOpen((v) => !v)}
              className={`md:hidden min-w-[44px] min-h-[44px] rounded border flex items-center justify-center transition-colors ${
                mobileSearchOpen
                  ? 'bg-[#26374D] border-[#D97745] text-[#F1F5F9]'
                  : 'bg-[#1C2B40] border-[#334155] text-[#A7B4C5] hover:text-[#F1F5F9]'
              }`}
            >
              <Search className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label="Refresh Data"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="min-w-[44px] min-h-[44px] xl:min-h-[32px] xl:h-8 px-2.5 md:px-3 rounded bg-[#26374D] border border-[#334155] text-xs font-medium text-[#F1F5F9] hover:bg-[#334155]/70 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 xl:w-3.5 xl:h-3.5 text-[#A7B4C5] ${isRefreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              <span className="hidden md:inline">Refresh Data</span>
            </button>

            <button
              type="button"
              aria-label="Open menu"
              onClick={() => onMobileNavOpenChange(true)}
              className="md:hidden min-w-[44px] min-h-[44px] rounded bg-[#1C2B40] border border-[#334155] flex items-center justify-center text-[#F1F5F9] hover:bg-[#26374D] shrink-0"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Mobile expandable search strip */}
        {mobileSearchOpen && (
          <div className="md:hidden px-3 pb-2.5 pt-1 border-t border-[#334155]/70 bg-[#0D1726]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onGlobalSearchSubmit();
                setMobileSearchOpen(false);
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 text-[#A7B4C5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  aria-label="Search incidents or units mobile"
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Search ID, unit, sector..."
                  className="w-full h-11 pl-9 pr-3 bg-[#1C2B40] border border-[#334155] rounded text-xs text-[#F1F5F9] placeholder:text-[#A7B4C5]/75 focus:outline-none focus:border-[#D97745]"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-4 rounded bg-[#D97745] text-[#0D1726] text-xs font-semibold shrink-0"
              >
                Go
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation Bar (<768px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D1726] border-t border-[#334155] pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentNavHighlight === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectPage(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  isActive ? 'text-[#F1F5F9]' : 'text-[#A7B4C5] hover:text-[#F1F5F9]'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 left-3 right-3 h-[2px] bg-[#D97745] rounded-b"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`w-[18px] h-[18px] ${isActive ? 'text-[#D97745]' : 'text-[#A7B4C5]'}`}
                  strokeWidth={1.75}
                />
                <span className="text-[10px] font-medium leading-none truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onMobileNavOpenChange(true)}
            aria-label="More navigation options"
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
              activePage === 'overview' || mobileNavOpen
                ? 'text-[#F1F5F9]'
                : 'text-[#A7B4C5] hover:text-[#F1F5F9]'
            }`}
          >
            {activePage === 'overview' && (
              <span
                className="absolute top-0 left-3 right-3 h-[2px] bg-[#D97745] rounded-b"
                aria-hidden="true"
              />
            )}
            <MoreHorizontal
              className={`w-[18px] h-[18px] ${
                activePage === 'overview' || mobileNavOpen ? 'text-[#D97745]' : 'text-[#A7B4C5]'
              }`}
              strokeWidth={1.75}
            />
            <span className="text-[10px] font-medium leading-none">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}

function formatPktClock(date: Date): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
    return `${formatted.toUpperCase()} PKT`;
  } catch {
    return date.toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  }
}
