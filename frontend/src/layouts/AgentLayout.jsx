import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { BarChart3, ClipboardList, Clock, LayoutDashboard, LogOut, Map, Menu, PlusCircle, User, Wifi, WifiOff } from 'lucide-react';
import Brand from '../components/common/Brand';
import NotificationBell from '../components/common/NotificationBell';
import { Modal } from '../components/common/ui';
import { DutyProvider } from '../hooks/useDuty';
import { useLogout } from '../hooks/useLogout';
import { selectOnline } from '../store';

const MAIN = [
  ['/agent', 'Home', LayoutDashboard],
  ['/agent/surveys', 'My Surveys', ClipboardList],
  ['/agent/survey/new', 'New Survey', PlusCircle],
  ['/agent/attendance', 'Attendance', Clock],
];
const MORE = [
  ['/agent/areas', 'Assigned Areas', Map],
  ['/agent/performance', 'My Performance', BarChart3],
  ['/agent/profile', 'My Profile', User],
];

export default function AgentLayout() {
  const online = useSelector(selectOnline);
  const [menu, setMenu] = useState(false);
  const logout = useLogout();
  const tab = ({ isActive }) => `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? 'text-primary' : 'text-slate-500'}`;

  return (
    <DutyProvider>
      <div className="min-h-screen pb-24">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
            <Link to="/agent" className="flex-1"><Brand /></Link>
            <span role="status" aria-label={online ? 'Online' : 'Offline'} title={online ? 'Online' : 'Offline'} className={online ? 'text-success' : 'text-danger'}>
              {online ? <Wifi className="size-5" /> : <WifiOff className="size-5" />}
            </span>
            <NotificationBell to="/agent/notifications" />
          </div>
          {!online && <p className="bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-900">Offline. Surveys are saved on this device; submit them once you are back online.</p>}
        </header>
        <main className="mx-auto max-w-2xl p-4"><Outlet /></main>
        <nav aria-label="Agent" className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-2xl">
            {MAIN.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/agent'} className={tab}><Icon className="size-6" aria-hidden />{label}</NavLink>
            ))}
            <button type="button" className={`${tab({})} cursor-pointer`} onClick={() => setMenu(true)}><Menu className="size-6" aria-hidden />More</button>
          </div>
        </nav>
        {menu && (
          <Modal title="Menu" onClose={() => setMenu(false)}>
            <div className="space-y-2">
              {MORE.map(([to, label, Icon]) => (
                <Link key={to} to={to} onClick={() => setMenu(false)} className="btn-secondary btn-lg !justify-start"><Icon className="size-5" aria-hidden />{label}</Link>
              ))}
              <button type="button" className="btn-secondary btn-lg !justify-start !text-danger" onClick={() => { setMenu(false); logout(); }}><LogOut className="size-5" aria-hidden />Logout</button>
            </div>
          </Modal>
        )}
      </div>
    </DutyProvider>
  );
}
