import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  LayoutGrid,
  Radio,
  Radar,
  RefreshCw,
  Search,
  ShieldAlert,
  Truck,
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
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'live-operations', label: 'Live Operations', icon: Radar },
  { id: 'incident-management', label: 'Incident Management', icon: AlertTriangle },
  { id: 'response-units', label: 'Response Units', icon: Truck },
  { id: 'dispatch-center', label: 'Dispatch Center', icon: Radio },
];

export function SidebarAndHeader({
  activePage,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  onRefresh,
  isRefreshing,
  mapboxConfigured,
}: SidebarAndHeaderProps) {
  const [pktTime, setPktTime] = useState<string>(() => formatPktClock(new Date()));

  useEffect(() => {
    const id = setInterval(() => setPktTime(formatPktClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  const currentNavHighlight =
    activePage === 'incident-details' ? 'incident-management' : activePage;

  return (
    <>
      <aside className="fixed left-0 top-0 bottom-0 w-60 bg-[#090e19] border-r border-[#424754] z-40 flex flex-col justify-between">
        <div>
          <div className="h-14 px-4 border-b border-[#424754] flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-[#4d8eff]/15 border border-[#4d8eff]/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-[#adc6ff]" />
            </div>
            <div className="min-w-0">
              <div className="font-display-plex text-[15px] font-semibold tracking-tight text-[#dee2f2] uppercase leading-tight">
                RESPONSE 360
              </div>
              <div className="text-[10px] font-medium tracking-wider uppercase text-[#c2c6d6]">
                ISLAMABAD EOC
              </div>
            </div>
          </div>

          <nav className="p-3 flex flex-col gap-1" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = currentNavHighlight === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded text-[13px] whitespace-nowrap text-left ${
                    isActive
                      ? 'bg-[#4d8eff] text-[#090e19] font-semibold'
                      : 'text-[#c2c6d6] hover:bg-[#252a36] hover:text-[#dee2f2]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-[#424754] flex flex-col gap-2.5 bg-[#090e19]">
          <div className="px-2.5 py-1.5 rounded bg-[#171b27] border border-[#424754] flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#c2c6d6]">
              Mapbox Routing
            </span>
            <span
              className={`text-[11px] font-semibold uppercase ${
                mapboxConfigured ? 'text-[#4edea3]' : 'text-[#ffb4ad]'
              }`}
            >
              {mapboxConfigured ? 'Token Set' : 'No Token'}
            </span>
          </div>
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-8 h-8 rounded bg-[#1b1f2b] border border-[#424754] flex items-center justify-center text-xs font-semibold text-[#adc6ff] shrink-0">
              EOC
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#dee2f2] truncate">
                Islamabad EOC
              </div>
              <div className="text-[11px] text-[#c2c6d6] truncate">
                Dispatch Control Room
              </div>
            </div>
          </div>
        </div>
      </aside>

      <header className="fixed top-0 left-60 right-0 h-14 bg-[#171b27] border-b border-[#424754] z-30 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-[#090e19] border border-[#424754] whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-[#c2c6d6]" />
            <span className="text-xs font-medium text-[#dee2f2] tabular-telemetry">
              {pktTime}
            </span>
          </div>
          <span className="hidden xl:inline text-xs text-[#c2c6d6] whitespace-nowrap">
            Emergency Response &amp; Multi-Agency Dispatch
          </span>
        </div>

        <div className="flex items-center gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onGlobalSearchSubmit();
            }}
            className="relative w-64"
          >
            <Search className="w-3.5 h-3.5 text-[#c2c6d6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search incidents or units"
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder="Search incidents, units, sectors..."
              className="w-full h-8 pl-8 pr-2.5 bg-[#090e19] border border-[#424754] rounded text-xs text-[#dee2f2] placeholder:text-[#8c909f] focus:outline-none focus:border-[#4d8eff]"
            />
          </form>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="h-8 px-3 rounded bg-[#252a36] border border-[#424754] text-xs font-semibold text-[#dee2f2] hover:bg-[#303541] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>
      </header>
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
