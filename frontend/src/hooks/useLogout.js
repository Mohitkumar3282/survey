import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { logoutRequest } from '../services/api';
import { clearLocalData, listLocalDrafts } from '../services/drafts';
import { signedOut } from '../store';

export function useLogout() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  return async function logout() {
    if (user?.role === 'agent') {
      const drafts = await listLocalDrafts(user._id);
      const message = `${drafts.length} survey(s) exist only on this device and will be permanently deleted. Log out anyway?`;
      if (drafts.length && !window.confirm(message)) return;
    }
    try {
      await logoutRequest();
    } catch {
      toast.error('You are offline, so the server session could not be ended. Log in and out again when connected.');
    }
    if (user) await clearLocalData(user._id);
    dispatch(signedOut());
  };
}
