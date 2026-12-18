import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorNote, Field } from '../components/Common';

function AuthShell({ title, intro, children }) {
  return (
    <section className="auth">
      <div className="auth-art">
        <img src="/posters/oud-al-royale.webp" alt="" />
      </div>
      <div className="auth-panel">
        <img src="/brand/mark-maroon.png" alt="" width="34" className="auth-mark" />
        <h1>{title}</h1>
        <p className="muted">{intro}</p>
        {children}
      </div>
    </section>
  );
}

export function LoginPage() {
  const { login, user } = useAuth();
  const toast = useToast();
  const from = useLocation().state?.from || '/';
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Admins land on the dashboard unless they were heading somewhere specific
  if (user) return <Navigate to={user.role === 'admin' && from === '/' ? '/admin' : from} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(form.email, form.password);
      toast(`Welcome back, ${u.name.split(' ')[0]}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Log in" intro="Log in to check out, track orders and keep a wishlist.">
      <form onSubmit={submit} className="auth-form">
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password"><input type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="auth-switch">New to Al Jawad? <Link to="/register" state={{ from }}>Create an account</Link></p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register, user } = useAuth();
  const toast = useToast();
  const from = useLocation().state?.from || '/';
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (form.name.trim().length < 2) found.name = 'Enter your name';
    if (form.password.length < 8) found.password = 'Use at least 8 characters';
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) found.password = 'Use at least one letter and one number';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    try {
      const u = await register({ ...form, phone: form.phone || undefined });
      toast(`Welcome to Al Jawad Collections, ${u.name.split(' ')[0]}`);
    } catch (err) {
      setError(err.message);
      setErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create an account" intro="It takes a minute. Your bag is kept when you sign up.">
      <form onSubmit={submit} className="auth-form" noValidate>
        <Field label="Full name" error={errors.name}><input autoComplete="name" value={form.name} onChange={set('name')} /></Field>
        <Field label="Email" error={errors.email}><input type="email" autoComplete="email" value={form.email} onChange={set('email')} /></Field>
        <Field label="Mobile number (optional)" error={errors.phone} hint="Saves time at checkout"><input autoComplete="tel" placeholder="0300-1234567" value={form.phone} onChange={set('phone')} /></Field>
        <Field label="Password" error={errors.password} hint="At least 8 characters with a letter and a number"><input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating your account…' : 'Create account'}</button>
      </form>
      <p className="auth-switch">Already have an account? <Link to="/login" state={{ from }}>Log in</Link></p>
    </AuthShell>
  );
}
