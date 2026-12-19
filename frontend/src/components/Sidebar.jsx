import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  CalendarRange,
  Users,
  Boxes,
  ShieldAlert,
  Sparkles,
  BarChart3,
  Settings,
  X,
  LogOut,
  ShieldCheck,
  Building2,
  GitBranch,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/planner', label: 'Crisis Planner', icon: GitBranch },
  { to: '/scoring', label: 'Case Scoring', icon: Trophy },
  { to: '/venues', label: 'Venues (10)', icon: Building2 },
  { to: '/events', label: 'Events (30)', icon: CalendarRange },
  { to: '/volunteers', label: 'Volunteers (50)', icon: Users },
  { to: '/budget', label: 'Budget & Expenses', icon: Wallet },
  { to: '/resources', label: 'Resources', icon: Boxes },
  { to: '/crises', label: 'Crisis Monitor', icon: ShieldAlert, alertBadge: true },
  { to: '/recommendations', label: 'AI Recommendations', icon: Sparkles },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Festival Settings', icon: Settings },
];

export default function Sidebar({ open, onClose, criticalCount = 0, activeAlerts = 0 }) {
  const { user, logout } = useAuth();

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-navy-950/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-navy-900 text-slate-200 flex flex-col border-r border-white/10 transition-transform duration-200 ease-out lg:translate-x-0 no-print ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-900/40">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-display font-extrabold text-white tracking-tight text-lg leading-none block">
                FestGuard
              </span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
                Crisis Manager
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll py-4 px-3 space-y-1">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Command Center
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-white/12 text-white shadow-xs ring-1 ring-white/10'
                      : 'text-slate-400 hover:text-white hover:bg-white/6'
                  }`
                }
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.alertBadge && activeAlerts > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      criticalCount > 0
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-500 text-navy-950'
                    }`}
                  >
                    {activeAlerts}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-3 px-2.5 py-2 rounded-xl bg-white/5">
            <div className="w-9 h-9 rounded-full bg-indigo-500/30 text-indigo-200 ring-1 ring-indigo-400/30 flex items-center justify-center font-bold text-xs shrink-0">
              {user?.avatarInitials || 'FG'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{user?.name || 'Admin'}</p>
              <p className="text-[11px] text-slate-400 truncate capitalize">{user?.role || 'admin'}</p>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
