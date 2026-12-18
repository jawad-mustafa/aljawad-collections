import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { goToPayment, orders } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { ErrorNote, Field, Loading } from '../components/Common';
import { CopyIcon, GiftIcon, ShieldIcon } from '../components/Icons';
import CheckoutSteps from '../components/CheckoutSteps';
import { CITIES, rs } from '../utils/format';

const PHONE = /^(\+92|0)3\d{2}-?\d{7}$/;
const DRAFT_KEY = 'ajc_checkout_draft';

// Same rules as the server, checked here first so mistakes show right away
function check(f, method) {
  const e = {};
  if (f.fullName.trim().length < 3) e.fullName = 'Enter your full name';
  if (!PHONE.test(f.phone.trim())) e.phone = 'Enter a mobile number like 0300-1234567';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (f.address.trim().length < 10) e.address = 'Enter house number, street and area';
  if (!f.city.trim()) e.city = 'Choose your city';
  if (f.postalCode && !/^\d{5}$/.test(f.postalCode)) e.postalCode = 'Postal code is 5 digits';
  if (method?.account && !/^[A-Za-z0-9-]{6,40}$/.test(f.transactionId.trim())) e.transactionId = 'Enter the transaction ID from your payment SMS';
  return e;
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const { cart, refresh } = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState(() => {
    // Address typed earlier is kept if the customer leaves and comes back
    let draft = {};
    try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || {}; } catch { /* ignore */ }
    return {
      fullName: user?.name || '',
      phone: user?.phone || '',
      email: user?.email || '',
      address: '',
      city: '',
      postalCode: '',
      notes: '',
      giftWrap: false,
      paymentMethod: 'cod',
      transactionId: '',
      ...draft,
    };
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [serverError, setServerError] = useState(null);

  useEffect(() => {
    orders.config().then((r) => setConfig(r.data));
    refresh().catch(() => {}); // make sure prices and stock are current
  }, [refresh]);

  useEffect(() => {
    const { transactionId, ...rest } = form; // never keep payment references
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(rest));
  }, [form]);

  // A saved draft may name a method that is no longer offered (e.g. online payment switched off)
  useEffect(() => {
    if (config && !config.paymentMethods.some((m) => m.id === form.paymentMethod)) setForm((f) => ({ ...f, paymentMethod: 'cod' }));
  }, [config, form.paymentMethod]);

  const method = config?.paymentMethods.find((m) => m.id === form.paymentMethod) || config?.paymentMethods[0];

  const totals = useMemo(() => {
    if (!config) return null;
    const shipping = cart.subtotal >= config.freeShippingOver ? 0 : config.shippingFee;
    const gift = form.giftWrap ? config.giftWrapFee : 0;
    return { shipping, gift, total: cart.subtotal + shipping + gift };
  }, [config, cart.subtotal, form.giftWrap]);

  const set = (k) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const next = { ...form, [k]: value };
    setForm(next);
    if (touched) setErrors(check(next, config.paymentMethods.find((m) => m.id === next.paymentMethod)));
  };

  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast('Account number copied'));

  const place = async (e) => {
    e.preventDefault();
    setTouched(true);
    const found = check(form, method);
    setErrors(found);
    if (Object.keys(found).length) {
      document.querySelector('.field.has-error input, .field.has-error select')?.focus();
      return;
    }
    setPlacing(true);
    setServerError(null);
    try {
      const r = await orders.create({
        ...form,
        postalCode: form.postalCode || undefined,
        transactionId: method.account ? form.transactionId : undefined,
      });
      sessionStorage.removeItem(DRAFT_KEY);
      if (r.payment) {
        // Online payment: go to Safepay or JazzCash. They send the customer back to the order page.
        setRedirecting(true);
        goToPayment(r.payment);
        return;
      }
      await refresh();
      navigate(`/orders/${r.data.orderNumber}`, { state: { justPlaced: true } });
    } catch (err) {
      setServerError(err.message);
      setErrors((x) => ({ ...x, ...err.fields }));
      refresh().catch(() => {});
    } finally {
      setPlacing(false);
    }
  };

  const gatewayName = form.paymentMethod === 'safepay' ? 'Safepay' : 'JazzCash';
  if (!config) return <Loading />;
  if (redirecting) {
    return (
      <div className="redirecting">
        <span className="loading-mark" />
        <h1>Taking you to {gatewayName}…</h1>
        <p className="muted">Complete the payment there. You will come back here automatically.</p>
      </div>
    );
  }
  if (cart.items.length === 0) {
    return (
      <div className="container page-pad empty-block">
        <h1>Your bag is empty</h1>
        <p>Add a perfume to your bag to check out.</p>
        <Link to="/collection" className="btn btn-primary">Explore the collection</Link>
      </div>
    );
  }

  const cta = placing
    ? 'Placing your order…'
    : method.online
      ? `Continue to payment · ${rs(totals.total)}`
      : form.paymentMethod === 'cod'
        ? `Place order · pay ${rs(totals.total)} on delivery`
        : `Place order · ${rs(totals.total)}`;

  return (
    <div className="container">
      <CheckoutSteps current={1} />
      <form className="checkout" onSubmit={place} noValidate>
        <div className="checkout-main">
          <h1>Checkout</h1>

          <fieldset className="co-section">
            <legend>Delivery details</legend>
            <div className="grid-2">
              <Field label="Full name" error={errors.fullName}><input value={form.fullName} onChange={set('fullName')} autoComplete="name" /></Field>
              <Field label="Mobile number" error={errors.phone} hint="The rider will call this number"><input value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="0300-1234567" inputMode="tel" /></Field>
            </div>
            <Field label="Email" error={errors.email} hint="We send your order confirmation here"><input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
            <Field label="Address" error={errors.address}><input value={form.address} onChange={set('address')} autoComplete="street-address" placeholder="House 12, Street 4, Satellite Town" /></Field>
            <div className="grid-2">
              <Field label="City" error={errors.city}>
                <input list="cities" value={form.city} onChange={set('city')} autoComplete="address-level2" placeholder="Start typing your city" />
                <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Postal code (optional)" error={errors.postalCode}><input value={form.postalCode} onChange={set('postalCode')} inputMode="numeric" maxLength={5} autoComplete="postal-code" /></Field>
            </div>
            <Field label="Delivery notes (optional)"><input value={form.notes} onChange={set('notes')} maxLength={300} placeholder="e.g. Call before coming, near the green mosque" /></Field>
          </fieldset>

          <fieldset className="co-section">
            <legend>Payment</legend>
            <div className="pay-options" role="radiogroup">
              {config.paymentMethods.map((m) => (
                <label key={m.id} className={`pay-option ${form.paymentMethod === m.id ? 'is-active' : ''}`}>
                  <input type="radio" name="paymentMethod" value={m.id} checked={form.paymentMethod === m.id} onChange={set('paymentMethod')} />
                  <span className="pay-name">
                    {m.label}
                    {m.online && <em className="pay-tag">{m.sandbox ? 'Test mode' : 'Instant'}</em>}
                  </span>
                  <span className="pay-desc">{m.description}</span>
                </label>
              ))}
            </div>

            {method.online && (
              <div className="pay-details secure">
                <ShieldIcon />
                <p>
                  Your {form.paymentMethod === 'safepay' ? 'card' : 'card or wallet'} details are entered on {gatewayName}’s own secure page, never on this website.
                  Your order is confirmed automatically once the payment goes through.
                  {method.sandbox && ' This shop is in test mode, so no real money is charged.'}
                </p>
              </div>
            )}

            {method.account && (
              <div className="pay-details">
                <p>Send <strong>{rs(totals.total)}</strong> to this account, then enter the transaction ID from the SMS you receive.</p>
                <div className="account-box">
                  <div><span>Account title</span><strong>{method.accountTitle}</strong></div>
                  <div><span>Account number</span><strong>{method.account}</strong></div>
                  <button type="button" className="icon-btn" onClick={() => copy(method.account)} aria-label="Copy account number"><CopyIcon /></button>
                </div>
                <Field label="Transaction ID" error={errors.transactionId} hint="We confirm your order once the payment is verified">
                  <input value={form.transactionId} onChange={set('transactionId')} placeholder="e.g. 0123456789" />
                </Field>
              </div>
            )}
          </fieldset>

          <label className={`gift ${form.giftWrap ? 'is-active' : ''}`}>
            <input type="checkbox" checked={form.giftWrap} onChange={set('giftWrap')} />
            <GiftIcon />
            <span>
              <strong>Gift wrap this order (+{rs(config.giftWrapFee)})</strong>
              <small>Wrapped in our maroon box with a handwritten card. Prices are not included inside.</small>
            </span>
          </label>
        </div>

        <aside className="checkout-summary">
          <h2>Order summary</h2>
          <ul>
            {cart.items.map((l) => (
              <li key={l.id}>
                <span className="sum-thumb"><img src={l.product.image} alt="" width="60" height="68" /><em>{l.quantity}</em></span>
                <span className="sum-name">{l.product.name}<small>{l.ml} ml</small></span>
                <span>{rs(l.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl>
            <div><dt>Subtotal</dt><dd>{rs(cart.subtotal)}</dd></div>
            <div><dt>Delivery</dt><dd>{totals.shipping === 0 ? 'Free' : rs(totals.shipping)}</dd></div>
            {totals.gift > 0 && <div><dt>Gift wrap</dt><dd>{rs(totals.gift)}</dd></div>}
            <div className="sum-total"><dt>Total</dt><dd>{rs(totals.total)}</dd></div>
          </dl>
          {totals.shipping > 0 && (
            <p className="muted small">Add {rs(config.freeShippingOver - cart.subtotal)} more for free delivery.</p>
          )}
          <ErrorNote>{serverError}</ErrorNote>
          <button className="btn btn-primary btn-block" disabled={placing}>{cta}</button>
          <p className="muted small">By placing your order you agree to our 7-day return policy for sealed bottles.</p>
        </aside>
      </form>
    </div>
  );
}
