import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import { admin, orders as ordersApi, products as productsApi } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ErrorNote, Field, Loading } from '../../components/Common';
import { date, PAYMENT_LABEL, PAYMENT_STATUS_LABEL, rs, STATUS_LABEL } from '../../utils/format';

export function AdminLayout() {
  return (
    <div className="admin container">
      <aside className="admin-nav">
        <h2>Store admin</h2>
        <NavLink end to="/admin">Overview</NavLink>
        <NavLink to="/admin/orders">Orders</NavLink>
        <NavLink to="/admin/products">Perfumes</NavLink>
        <NavLink to="/admin/customers">Customers</NavLink>
        <Link to="/" className="muted">View shop</Link>
      </aside>
      <div className="admin-main"><Outlet /></div>
    </div>
  );
}

// ---------- Overview ----------
export function AdminDashboard() {
  const [s, setS] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { admin.stats().then((r) => setS(r.data)).catch((e) => setErr(e.message)); }, []);
  if (err) return <ErrorNote>{err}</ErrorNote>;
  if (!s) return <Loading />;
  const pending = s.byStatus.pending || 0;

  return (
    <>
      <h1 className="admin-title">Overview</h1>
      {pending > 0 && (
        <Link to="/admin/orders?status=pending" className="admin-alert">
          {pending} new order{pending > 1 ? 's' : ''} waiting to be confirmed
        </Link>
      )}
      <div className="kpis">
        <div><span>Revenue</span><strong>{rs(s.revenue)}</strong><small>Excludes cancelled orders</small></div>
        <div><span>Orders</span><strong>{s.orders}</strong><small>Average {rs(s.averageOrder)}</small></div>
        <div><span>Customers</span><strong>{s.customers}</strong><small>Registered accounts</small></div>
      </div>
      <div className="admin-cols">
        <section className="admin-card">
          <h2>Best sellers</h2>
          {s.topProducts.length === 0 ? <p className="muted">No sales yet.</p> : (
            <table className="mini"><tbody>
              {s.topProducts.map((p) => <tr key={p.name}><td>{p.name}</td><td className="num">{p.sold} sold</td><td className="num">{rs(p.revenue)}</td></tr>)}
            </tbody></table>
          )}
        </section>
        <section className="admin-card">
          <h2>Low stock</h2>
          {s.lowStock.length === 0 ? <p className="muted">Every perfume has more than 5 bottles.</p> : (
            <table className="mini"><tbody>
              {s.lowStock.map((v) => <tr key={v.id}><td>{v.name} {v.ml} ml</td><td className={`num ${v.stock === 0 ? 'danger' : ''}`}>{v.stock === 0 ? 'Sold out' : `${v.stock} left`}</td></tr>)}
            </tbody></table>
          )}
        </section>
      </div>
      <section className="admin-card">
        <h2>Latest orders</h2>
        <OrdersTable rows={s.recentOrders} compact />
      </section>
    </>
  );
}

function OrdersTable({ rows, compact, onUpdate }) {
  if (!rows.length) return <p className="muted">No orders yet.</p>;
  return (
    <div className="table-wrap">
      <table className="admin-table">
        <thead><tr><th>Order</th><th>Customer</th>{!compact && <th>Items</th>}<th>Payment</th><th className="num">Total</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.orderNumber}>
              <td><Link to={`/admin/orders/${o.orderNumber}`}>{o.orderNumber}</Link><small>{date(o.createdAt, true)}</small></td>
              <td>{o.fullName}{o.city && <small>{o.city} · {o.phone}</small>}</td>
              {!compact && <td>{o.items?.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</td>}
              <td>{PAYMENT_LABEL[o.paymentMethod]}{o.paymentStatus && <small>{PAYMENT_STATUS_LABEL[o.paymentStatus]}</small>}</td>
              <td className="num">{rs(o.total)}</td>
              <td>
                {onUpdate ? (
                  <select className={`status-select status-${o.status}`} value={o.status} disabled={o.status === 'cancelled'} onChange={(e) => onUpdate(o, { status: e.target.value })} aria-label={`Status of ${o.orderNumber}`}>
                    {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                ) : <span className={`status status-${o.status}`}>{STATUS_LABEL[o.status]}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Orders ----------
export function AdminOrders() {
  const toast = useToast();
  const [params, setParams] = useState(() => ({ status: new URLSearchParams(window.location.search).get('status') || '', search: '', page: 1 }));
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback(() => {
    ordersApi.adminList({ ...params, status: params.status || undefined, search: params.search || undefined, limit: 10 })
      .then((r) => setData(r)).catch((e) => setErr(e.message));
  }, [params]);
  useEffect(() => { const t = setTimeout(load, params.search ? 300 : 0); return () => clearTimeout(t); }, [load, params.search]);

  const update = async (o, change) => {
    if (change.status === 'cancelled' && !window.confirm(`Cancel ${o.orderNumber}? Stock will be returned.`)) return;
    try {
      await ordersApi.adminUpdate(o.orderNumber, change);
      toast(`${o.orderNumber} set to ${STATUS_LABEL[change.status] || change.paymentStatus}`);
      load();
    } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <>
      <h1 className="admin-title">Orders</h1>
      <div className="admin-filters">
        <input type="search" placeholder="Search order number, name, phone or city" value={params.search} onChange={(e) => setParams({ ...params, search: e.target.value, page: 1 })} />
        <select value={params.status} onChange={(e) => setParams({ ...params, status: e.target.value, page: 1 })} aria-label="Filter by status">
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <ErrorNote>{err}</ErrorNote>
      {!data ? <Loading /> : (
        <>
          <OrdersTable rows={data.data} onUpdate={update} />
          {data.pagination.totalPages > 1 && (
            <div className="pager">
              <button className="btn btn-ghost" disabled={params.page <= 1} onClick={() => setParams({ ...params, page: params.page - 1 })}>Previous</button>
              <span>Page {params.page} of {data.pagination.totalPages} · {data.pagination.totalItems} orders</span>
              <button className="btn btn-ghost" disabled={params.page >= data.pagination.totalPages} onClick={() => setParams({ ...params, page: params.page + 1 })}>Next</button>
            </div>
          )}
        </>
      )}
    </>
  );
}

export function AdminOrderDetail() {
  const { orderNumber } = useParams();
  const toast = useToast();
  const [o, setO] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => { ordersApi.get(orderNumber).then((r) => setO(r.data)); }, [orderNumber]);
  if (!o) return <Loading />;

  const save = async (change) => {
    try {
      const r = await ordersApi.adminUpdate(orderNumber, { ...change, ...(note && { note }) });
      setO({ ...o, ...r.data });
      setNote('');
      toast('Order updated');
    } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <>
      <Link to="/admin/orders" className="back">All orders</Link>
      <h1 className="admin-title">Order {o.orderNumber}</h1>
      <div className="admin-cols">
        <section className="admin-card">
          <h2>Items</h2>
          <table className="mini"><tbody>
            {o.items.map((i) => <tr key={i.id}><td>{i.name} {i.ml} ml</td><td className="num">× {i.quantity}</td><td className="num">{rs(i.price * i.quantity)}</td></tr>)}
            <tr><td>Delivery</td><td /><td className="num">{rs(o.shippingFee)}</td></tr>
            {o.giftWrapFee > 0 && <tr><td>Gift wrap</td><td /><td className="num">{rs(o.giftWrapFee)}</td></tr>}
            <tr className="total"><td>Total</td><td /><td className="num">{rs(o.total)}</td></tr>
          </tbody></table>
          <h2>Customer</h2>
          <p>{o.fullName}<br />{o.phone} · {o.email}<br />{o.address}, {o.city} {o.postalCode}</p>
          {o.notes && <p className="muted">Note: {o.notes}</p>}
        </section>
        <section className="admin-card">
          <h2>Status</h2>
          <div className="status-buttons">
            {Object.entries(STATUS_LABEL).map(([k, l]) => (
              <button key={k} className={`btn ${o.status === k ? 'btn-primary' : 'btn-ghost'}`} disabled={o.status === k || o.status === 'cancelled'} onClick={() => save({ status: k })}>{l}</button>
            ))}
          </div>
          <Field label="Note for this change (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sent with TCS, tracking 123456" /></Field>
          <h2>Payment</h2>
          <p>{PAYMENT_LABEL[o.paymentMethod]}{o.transactionId && ` · Transaction ID ${o.transactionId}`}</p>
          <select className="status-select" value={o.paymentStatus} onChange={(e) => save({ paymentStatus: e.target.value })} aria-label="Payment status">
            {Object.entries(PAYMENT_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <h2>History</h2>
          <ol className="history">
            {[...(o.statusHistory || [])].reverse().map((h, i) => <li key={i}><strong>{STATUS_LABEL[h.status]}</strong> {h.note && `· ${h.note}`}<small>{date(h.at, true)}</small></li>)}
          </ol>
        </section>
      </div>
    </>
  );
}

// ---------- Products ----------
export function AdminProducts() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const load = () => productsApi.list({ includeInactive: true, sort: 'featured' }).then((r) => setList(r.data));
  useEffect(() => { load(); }, []);

  const remove = async (p) => {
    if (!window.confirm(`Delete ${p.name}?`)) return;
    try { toast((await productsApi.remove(p.id)).message); load(); } catch (e) { toast(e.message, 'error'); }
  };

  if (!list) return <Loading />;
  return (
    <>
      <div className="admin-head-row">
        <h1 className="admin-title">Perfumes</h1>
        <Link to="/admin/products/new" className="btn btn-primary">Add a perfume</Link>
      </div>
      <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>Perfume</th><th>Sizes and stock</th><th>Rating</th><th>Shown</th><th /></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className={p.active ? '' : 'is-hidden'}>
                <td className="prod-cell"><img src={p.image} alt="" /><span><strong>{p.name}</strong><small>{p.family} · {p.gender}</small></span></td>
                <td>{p.variants.map((v) => <div key={v.id}>{v.ml} ml · {rs(v.price)} · <span className={v.stock <= 5 ? 'danger' : ''}>{v.stock} in stock</span></div>)}</td>
                <td>{p.rating ? `${p.rating} (${p.reviewCount})` : 'None yet'}</td>
                <td>{p.active ? 'In shop' : 'Hidden'}</td>
                <td className="actions"><Link to={`/admin/products/${p.id}`} className="btn btn-ghost btn-small">Edit</Link><button className="link-btn danger" onClick={() => remove(p)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const EMPTY = { name: '', tagline: '', description: '', family: 'Woody', mood: 'Evening', gender: 'Unisex', profile: '', notesTop: '', notesHeart: '', notesBase: '', badge: '', inspiredBy: '', longevity: 4, sillage: 3, image: '', poster: '', accent: '#6B0F1A', featured: false, active: true, sortOrder: 0 };

export function AdminProductForm() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [variants, setVariants] = useState([{ ml: 50, price: '', compareAtPrice: '', stock: '' }]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (isNew) return;
    productsApi.get(id).then((r) => {
      const p = r.data;
      setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] ?? EMPTY[k]])));
      setVariants(p.variants.map((v) => ({ id: v.id, ml: v.ml, price: v.price, compareAtPrice: v.compareAtPrice ?? '', stock: v.stock })));
      setLoading(false);
    });
  }, [id, isNew]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setV = (i, k) => (e) => setVariants(variants.map((v, n) => (n === i ? { ...v, [k]: e.target.value } : v)));

  const upload = (field) => async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(field);
    try {
      const r = await productsApi.upload(file);
      setForm((f) => ({ ...f, [field]: r.data.url }));
      toast('Image uploaded');
    } catch (x) { toast(x.message, 'error'); } finally { setUploading(''); }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    const payload = {
      ...form,
      variants: variants.map((v) => ({ ...v, compareAtPrice: v.compareAtPrice === '' ? undefined : v.compareAtPrice })),
    };
    try {
      if (isNew) await productsApi.create(payload);
      else await productsApi.update(id, payload);
      toast(`${form.name} saved`);
      navigate('/admin/products');
    } catch (x) { setErr(x.message); } finally { setSaving(false); }
  };

  if (loading) return <Loading />;
  return (
    <form className="admin-form" onSubmit={submit}>
      <Link to="/admin/products" className="back">All perfumes</Link>
      <h1 className="admin-title">{isNew ? 'Add a perfume' : `Edit ${form.name}`}</h1>

      <section className="admin-card">
        <h2>About the perfume</h2>
        <div className="grid-2">
          <Field label="Name"><input required value={form.name} onChange={set('name')} /></Field>
          <Field label="Tagline"><input value={form.tagline} onChange={set('tagline')} placeholder="A fragrance that…" /></Field>
        </div>
        <Field label="Description"><textarea rows={3} value={form.description} onChange={set('description')} /></Field>
        <div className="grid-4">
          <Field label="Family"><input value={form.family} onChange={set('family')} /></Field>
          <Field label="Best worn"><select value={form.mood} onChange={set('mood')}>{['Daytime', 'Everyday', 'Evening', 'Occasion'].map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="For"><select value={form.gender} onChange={set('gender')}><option>Unisex</option><option>Men</option><option>Women</option></select></Field>
          <Field label="Badge"><input value={form.badge} onChange={set('badge')} placeholder="e.g. Best seller" /></Field>
        </div>
      </section>

      <section className="admin-card">
        <h2>Scent</h2>
        <Field label="Scent profile" hint="Comma separated, e.g. Rose, Saffron, Oud"><input value={form.profile} onChange={set('profile')} /></Field>
        <div className="grid-3">
          <Field label="Top notes"><input value={form.notesTop} onChange={set('notesTop')} /></Field>
          <Field label="Heart notes"><input value={form.notesHeart} onChange={set('notesHeart')} /></Field>
          <Field label="Base notes"><input value={form.notesBase} onChange={set('notesBase')} /></Field>
        </div>
        <div className="grid-4">
          <Field label="How long it lasts (1–5)"><input type="number" min="1" max="5" value={form.longevity} onChange={set('longevity')} /></Field>
          <Field label="Projection (1–5)"><input type="number" min="1" max="5" value={form.sillage} onChange={set('sillage')} /></Field>
          <Field label="Impression of"><input value={form.inspiredBy} onChange={set('inspiredBy')} /></Field>
          <Field label="Stage colour"><input type="color" value={form.accent} onChange={set('accent')} /></Field>
        </div>
      </section>

      <section className="admin-card">
        <h2>Sizes, prices and stock</h2>
        {variants.map((v, i) => (
          <div key={i} className="variant-row">
            <Field label="Size (ml)"><input type="number" min="1" required value={v.ml} onChange={setV(i, 'ml')} /></Field>
            <Field label="Price (Rs)"><input type="number" min="0" required value={v.price} onChange={setV(i, 'price')} /></Field>
            <Field label="Old price (optional)"><input type="number" min="0" value={v.compareAtPrice} onChange={setV(i, 'compareAtPrice')} /></Field>
            <Field label="Stock"><input type="number" min="0" required value={v.stock} onChange={setV(i, 'stock')} /></Field>
            <button type="button" className="link-btn danger" disabled={variants.length === 1} onClick={() => setVariants(variants.filter((_, n) => n !== i))}>Remove</button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => setVariants([...variants, { ml: 100, price: '', compareAtPrice: '', stock: '' }])}>Add another size</button>
      </section>

      <section className="admin-card">
        <h2>Images</h2>
        <div className="grid-2">
          {[['image', 'Bottle image'], ['poster', 'Campaign poster']].map(([k, label]) => (
            <div key={k} className="upload">
              <span className="field-label">{label}</span>
              {form[k] ? <img src={form[k]} alt="" /> : <div className="upload-empty">No image yet</div>}
              <label className="btn btn-ghost">
                {uploading === k ? 'Uploading…' : form[k] ? 'Replace image' : 'Upload image'}
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={upload(k)} />
              </label>
            </div>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={form.featured} onChange={set('featured')} /> Featured</label>
        <label className="check"><input type="checkbox" checked={form.active} onChange={set('active')} /> Show in the shop</label>
      </section>

      <ErrorNote>{err}</ErrorNote>
      <div className="form-actions">
        <Link to="/admin/products" className="btn btn-ghost">Cancel</Link>
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : isNew ? 'Add perfume' : 'Save changes'}</button>
      </div>
    </form>
  );
}

// ---------- Customers ----------
export function AdminCustomers() {
  const [list, setList] = useState(null);
  useEffect(() => { admin.customers().then((r) => setList(r.data)); }, []);
  if (!list) return <Loading />;
  return (
    <>
      <h1 className="admin-title">Customers</h1>
      <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>Name</th><th>Contact</th><th className="num">Orders</th><th className="num">Spent</th><th>Joined</th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}><td>{c.name}</td><td>{c.email}<small>{c.phone}</small></td><td className="num">{c.orderCount}</td><td className="num">{rs(c.totalSpent)}</td><td>{date(c.createdAt)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
