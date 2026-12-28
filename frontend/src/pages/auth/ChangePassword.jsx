import { Navigate, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { userUpdated } from '../../store';
import { Field } from '../../components/common/ui';
import { passwordRules } from '../../utils/rules';
import { useLogout } from '../../hooks/useLogout';

export default function ChangePassword() {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const logout = useLogout();
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm();

  if (!user) return <Navigate to="/agent/login" replace />;

  async function submit({ currentPassword, newPassword }) {
    try {
      const res = await api.patch('/auth/change-password', { currentPassword, newPassword });
      dispatch(userUpdated(res.data.data));
      toast.success('Password changed');
      navigate(`/${user.role}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <form onSubmit={handleSubmit(submit)} noValidate className="card w-full max-w-sm space-y-3 p-6">
        <h1 className="text-xl font-bold">{user.mustChangePassword ? 'Set your own password' : 'Change password'}</h1>
        {user.mustChangePassword && <p className="text-sm text-slate-600">Replace the temporary password before continuing.</p>}
        <Field label={user.mustChangePassword ? 'Temporary password' : 'Current password'} type="password" autoComplete="current-password" required error={errors.currentPassword} {...register('currentPassword', { required: 'Required' })} />
        <Field label="New password" type="password" autoComplete="new-password" required hint="8+ characters with upper case, lower case and a number" error={errors.newPassword} {...register('newPassword', passwordRules)} />
        <Field label="Confirm new password" type="password" autoComplete="new-password" required error={errors.confirm}
          {...register('confirm', { validate: (v) => v === watch('newPassword') || 'Passwords do not match' })} />
        <button type="submit" className="btn-primary btn-lg" disabled={isSubmitting}>Save password</button>
        <button type="button" className="btn-secondary w-full" onClick={user.mustChangePassword ? logout : () => navigate(-1)}>{user.mustChangePassword ? 'Log out' : 'Cancel'}</button>
      </form>
    </main>
  );
}
