import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  BadgeCheck, BarChart3, Bell, BookUser, ChevronDown, ClipboardList, Clock, LayoutDashboard, LogOut, Map, MapPinned,
  Menu, PanelLeftClose, PanelLeftOpen, Settings, Users,
} from 'lucide-react';
import Brand from '../components/common/Brand';
import NotificationBell from '../components/common/NotificationBell';
import { Spinner } from '../components/common/ui';
import { useLogout } from '../hooks/useLogout';

const NAV = [
  ['/admin', 'Dashboard', LayoutDashboard],
  ['/admin/agents', 'Manage Agents', Users],
  ['/admin/tracking', 'Live Agent Tracking', MapPinned],
  ['/admin/areas', 'Area Management', Map],
  ['/admin/surveys', 'All Surveys', ClipboardList],
  ['/admin/verification', 'Survey Verification', BadgeCheck],
  ['/admin/directory', 'Business Directory', BookUser],
  ['/admin/attendance', 'Attendance', Clock],
  ['/admin/reports', 'Reports and Analytics', BarChart3],
  ['/admin/notifications', 'Notifications', Bell],
  ['/admin/settings', 'Settings', Settings],
];

export default function AdminLayout() {
  const user = useSelector((s) => s.auth.user);
  const online = useSelector((s) => s.ui.online);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const logout = useLogout();
  const { pathname } = useLocation();
  const item = `flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium ${collapsed ? 'lg:justify-center' : ''}`;

  return (
    <div className="flex min-h-screen">
      {mobileOpen && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-secondary transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileOpen ? '' : '-translate-x-full'} ${collapsed ? 'lg:w-18' : ''}`}>
        <Link to="/admin" className="flex h-16 items-center px-4"><Brand light compact={collapsed} /></Link>
        <nav aria-label="Admin" className="flex-1 space-y-1 overflow-y-auto px-3">
          {NAV.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/admin'} title={label} onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `${item} ${isActive ? 'bg-primary text-white' : 'text-slate-300 hover:bg-white/10'}`}>
              <Icon className="size-5 shrink-0" aria-hidden /><span className={collapsed ? 'lg:sr-only' : ''}>{label}</span>
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={logout} className={`${item} m-3 cursor-pointer text-slate-300 hover:bg-white/10`}>
          <LogOut className="size-5 shrink-0" aria-hidden /><span className={collapsed ? 'lg:sr-only' : ''}>Logout</span>
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-slate-200 bg-white px-4">
          <button type="button" aria-label="Open menu" className="grid size-10 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></button>
          <button type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="hidden size-10 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 lg:grid" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
          <div className="flex-1">{!online && <span role="status" className="text-sm font-semibold text-danger">You are offline</span>}</div>
          <NotificationBell to="/admin/notifications" />
          <details className="relative" key={pathname}>
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
              <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-white">{user.name[0]}</span>
              <span className="hidden text-sm font-medium sm:block">{user.name}</span>
              <ChevronDown className="size-4" aria-hidden />
            </summary>
            <div className="absolute right-0 z-30 mt-1 w-56 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
              <p className="truncate px-3 py-2 text-xs text-slate-500">{user.email}</p>
              <Link className="block rounded px-3 py-2 text-sm hover:bg-slate-100" to="/change-password">Change password</Link>
              <Link className="block rounded px-3 py-2 text-sm hover:bg-slate-100" to="/admin/settings">Settings</Link>
              <button type="button" onClick={logout} className="block w-full cursor-pointer rounded px-3 py-2 text-left text-sm text-danger hover:bg-red-50">Logout</button>
            </div>
          </details>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">
          <Suspense fallback={<Spinner />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
}
