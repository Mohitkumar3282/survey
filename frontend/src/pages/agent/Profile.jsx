import { Link } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import { assetUrl } from '../../services/api';
import { useFetch } from '../../hooks';
import { useLogout } from '../../hooks/useLogout';
import { Async, PageHeader, Section } from '../../components/common/ui';
import { Facts } from '../../components/common/SurveyDetails';
import { fmtDate } from '../../utils/format';

export default function Profile() {
  const state = useFetch('/auth/me');
  const logout = useLogout();
  return (
    <>
      <PageHeader title="My Profile" />
      <Async state={state}>
        {(u) => (
          <Section>
            {u.photoUrl && <img src={assetUrl(u.photoUrl)} alt={u.name} className="mb-3 size-24 rounded-full object-cover" />}
            <Facts items={[['Name', u.name], ['Agent ID', u.profile?.agentId], ['Email', u.email], ['Mobile', u.phone], ['Address', u.profile?.address],
              ['City', u.profile?.city], ['State', u.profile?.state], ['PIN code', u.profile?.pinCode], ['Joined', fmtDate(u.profile?.joiningDate)],
              ['Assigned areas', u.profile?.assignedAreas?.map((a) => a.name)], ['Daily target', u.profile?.dailyTarget], ['Monthly target', u.profile?.monthlyTarget]]} />
            <p className="mt-3 text-xs text-slate-500">Ask your administrator to change any of these details.</p>
          </Section>
        )}
      </Async>
      <div className="mt-4 space-y-2">
        <Link to="/change-password" className="btn-secondary btn-lg"><KeyRound className="size-5" />Change password</Link>
        <button type="button" className="btn-secondary btn-lg !text-danger" onClick={logout}><LogOut className="size-5" />Logout</button>
      </div>
    </>
  );
}
