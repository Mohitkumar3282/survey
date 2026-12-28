import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff } from 'lucide-react';
import { api, errorMessage } from '../../services/api';
import { signedIn } from '../../store';
import { Field } from '../../components/common/ui';
import Brand from '../../components/common/Brand';
import { useLogout } from '../../hooks/useLogout';

export default function Login({ portal }) {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const location = useLocation();
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const logout = useLogout();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm();

  // One browser holds one session, so say who is signed in instead of silently redirecting.
  if (user && user.role !== portal) {
    const current = user.role === 'admin' ? 'administrator' : 'survey agent';
    return (
      <main className="grid min-h-screen place-items-center bg-secondary p-4">
        <div className="card w-full max-w-sm space-y-3 p-6">
          <Link to="/"><Brand /></Link>
          <h1 className="text-xl font-bold">You are already signed in</h1>
          <p className="text-sm text-slate-600">
            This browser is signed in as {current} <strong>{user.name}</strong>. Sign out to continue to the {portal === 'admin' ? 'admin' : 'agent'} sign in.
            To use both at once, open the other one in a private window.
          </p>
          <button type="button" className="btn-primary btn-lg" onClick={logout}>Sign out and continue</button>
          <Link className="btn-secondary w-full" to={`/${user.role}`}>Stay signed in</Link>
        </div>
      </main>
    );
  }

  if (user) {
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    const from = location.state?.from;
    return <Navigate to={from?.startsWith(`/${user.role}`) ? from : `/${user.role}`} replace />;
  }

  async function submit(values) {
    setError('');
    try {
      const res = await api.post('/auth/login', { ...values, portal });
      dispatch(signedIn(res.data.data));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const isAdmin = portal === 'admin';
  return (
    <main className="grid min-h-screen place-items-center bg-secondary p-4">
      <div className="card w-full max-w-sm p-6">
        <Link to="/"><Brand /></Link>
        <h1 className="mt-5 text-xl font-bold">{isAdmin ? 'Admin sign in' : 'Survey agent sign in'}</h1>
        <p className="mb-4 text-sm text-slate-500">{isAdmin ? 'Manage agents, surveys and reports.' : 'Use the email and password given by your administrator.'}</p>
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-3">
          <Field label="Email" type="email" autoComplete="username" required error={errors.email} {...register('email', { required: 'Enter your email' })} />
          <div className="relative">
            <Field label="Password" type={visible ? 'text' : 'password'} autoComplete="current-password" required error={errors.password} {...register('password', { required: 'Enter your password' })} />
            <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)} className="absolute top-7 right-1 grid size-10 cursor-pointer place-items-center text-slate-500">
              {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
          <button type="submit" className="btn-primary btn-lg" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
        {!isAdmin && <p className="mt-4 text-xs text-slate-500">Your location is recorded only while you are on duty. Forgot your password? Ask your administrator to reset it.</p>}
        <p className="mt-3 text-center text-sm">
          <Link className="text-primary" to={isAdmin ? '/agent/login' : '/admin/login'}>{isAdmin ? 'Agent login' : 'Admin login'}</Link>
        </p>
      </div>
    </main>
  );
}
