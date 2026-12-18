import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { auth, orders as ordersApi, wishlistApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { ErrorNote, Field, Loading } from '../components/Common';
import { date, PAYMENT_LABEL, rs, STATUS_LABEL } from '../utils/format';

export function AccountPage() {
  const { user, logout, setUser } = useAuth();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [tab, setTab] = useState('orders');
  const [params] = useSearchParams();
  const paymentProblem = ['invalid', 'unknown'].includes(params.get('payment'));

  useEffect(() => {
    ordersApi.mine().then((r) => setList(r.data));
  }, []);

  return (
    <div className="account container page-pad">
      <header className="account-head">
        <div>
          <h1>Salaam, {user.name.split(' ')[0]}</h1>
          <p className="muted">{user.email}</p>
        </div>
        <button className="btn btn-ghost" onClick={() => { logout(); toast('You are logged out'); }}>Log out</button>
      </header>

      {paymentProblem && (
        <ErrorNote>We could not confirm that payment. If money was taken from your account, message us on WhatsApp with your order number.</ErrorNote>
      )}

      <div className="tabs" role="tablist">
        {[['orders', 'My orders'], ['profile', 'Profile'], ['password', 'Password']].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'orders' && (
        !list ? <Loading /> : list.length === 0 ? (
          <div className="empty-block">
            <p>You have not placed an order yet.</p>
            <Link to="/collection" className="btn btn-primary">Explore the collection</Link>
          </div>
        ) : (
          <ul className="order-list">
            {list.map((o) => (
              <li key={o.id}>
                <Link to={`/orders/${o.orderNumber}`}>
                  <span className="ol-thumbs">{o.items.slice(0, 3).map((i) => <img key={i.id} src={i.image} alt="" />)}</span>
                  <span className="ol-main">
                    <strong>{o.orderNumber}</strong>
                    <small>{date(o.createdAt)} · {o.items.reduce((n, i) => n + i.quantity, 0)} items · {PAYMENT_LABEL[o.paymentMethod]}</small>
                  </span>
                  <span className={`status status-${o.status}`}>{STATUS_LABEL[o.status]}</span>
                  <strong className="ol-total">{rs(o.total)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
      {tab === 'profile' && <ProfileForm user={user} onSaved={(u) => { setUser(u); toast('Profile saved'); }} />}
      {tab === 'password' && <PasswordForm onSaved={() => toast('Password changed')} />}
    </div>
  );
}

function ProfileForm({ user, onSaved }) {
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onSaved((await auth.update({ ...form, phone: form.phone || undefined })).data);
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="narrow-form" onSubmit={submit}>
      <Field label="Full name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <Field label="Mobile number" hint="Used to fill in checkout"><input value={form.phone} placeholder="0300-1234567" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
      <ErrorNote>{err}</ErrorNote>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
    </form>
  );
}

function PasswordForm({ onSaved }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await auth.changePassword(form);
      setForm({ currentPassword: '', newPassword: '' });
      onSaved();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="narrow-form" onSubmit={submit}>
      <Field label="Current password"><input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
      <Field label="New password" hint="At least 8 characters"><input type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} /></Field>
      <ErrorNote>{err}</ErrorNote>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</button>
    </form>
  );
}

export function WishlistPage() {
  const { user } = useAuth();
  const { ids, toggle } = useWishlist();
  const { add } = useCart();
  const toast = useToast();
  const [list, setList] = useState(null);

  useEffect(() => {
    if (!user) return;
    wishlistApi.list().then((r) => setList(r.data));
  }, [user, ids]);

  if (!user) {
    return (
      <div className="container page-pad empty-block">
        <h1>Your wishlist</h1>
        <p>Log in to save perfumes and come back to them later.</p>
        <Link to="/login" state={{ from: '/wishlist' }} className="btn btn-primary">Log in</Link>
      </div>
    );
  }
  if (!list) return <Loading />;

  return (
    <div className="container page-pad">
      <h1 className="page-title">Your wishlist</h1>
      {list.length === 0 ? (
        <div className="empty-block">
          <p>Nothing saved yet. Tap the heart on any perfume to keep it here.</p>
          <Link to="/collection" className="btn btn-primary">Explore the collection</Link>
        </div>
      ) : (
        <ul className="wish-grid">
          {list.map((p) => {
            const v = p.variants.find((x) => x.stock > 0) || p.variants[0];
            return (
              <li key={p.id} style={{ '--glow': p.accent }}>
                <Link to={`/perfume/${p.slug}`}><img src={p.image} alt={`${p.name} bottle`} /></Link>
                <h2><Link to={`/perfume/${p.slug}`}>{p.name}</Link></h2>
                <p className="muted">{rs(v.price)} · {v.ml} ml</p>
                <div className="wish-actions">
                  <button className="btn btn-primary" disabled={!v.stock} onClick={() => add(p, v).catch((e) => toast(e.message, 'error'))}>{v.stock ? 'Add to bag' : 'Sold out'}</button>
                  <button className="link-btn" onClick={() => toggle(p)}>Remove</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="container page-pad empty-block">
      <h1>This page doesn't exist</h1>
      <p>The link may be old or mistyped.</p>
      <Link to="/" className="btn btn-primary">Go to the home page</Link>
    </div>
  );
}
