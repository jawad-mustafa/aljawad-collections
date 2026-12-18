import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { goToPayment, orders, payments } from '../api/client';
import { useCart } from '../context/CartContext';
import CheckoutSteps from '../components/CheckoutSteps';
import { useToast } from '../context/ToastContext';
import { ErrorNote, Loading } from '../components/Common';
import { CheckIcon, CopyIcon } from '../components/Icons';
import { date, PAYMENT_LABEL, PAYMENT_STATUS_LABEL, rs, STATUS_LABEL, whatsappLink } from '../utils/format';

const STEPS = ['pending', 'confirmed', 'shipped', 'delivered'];

export default function OrderPage() {
  const { orderNumber } = useParams();
  const location = useLocation();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [params] = useSearchParams();
  const { refresh } = useCart();
  const payment = params.get('payment'); // set when Safepay or JazzCash sends the customer back
  const justPlaced = location.state?.justPlaced || payment === 'success' || payment === 'pending';

  useEffect(() => {
    orders.get(orderNumber).then((r) => setOrder(r.data)).catch((e) => setError(e.message));
    if (payment) refresh().catch(() => {}); // the bag was emptied when the order was placed
  }, [orderNumber, payment, refresh]);

  const payNow = async () => {
    setPaying(true);
    try {
      goToPayment((await payments.start(orderNumber)).data);
    } catch (e) {
      toast(e.message, 'error');
      setPaying(false);
    }
  };

  const [checking, setChecking] = useState(false);
  const checkAgain = async () => {
    setChecking(true);
    try {
      await payments.verifySafepay(orderNumber);
      const r = await orders.get(orderNumber);
      setOrder(r.data);
      toast(r.data.paymentStatus === 'paid' ? 'Payment received' : 'The payment is not confirmed yet', r.data.paymentStatus === 'paid' ? undefined : 'error');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setChecking(false);
    }
  };

  const copyNumber = () => navigator.clipboard?.writeText(order.orderNumber).then(() => toast('Order number copied'));

  const cancel = async () => {
    if (!window.confirm('Cancel this order? This cannot be undone.')) return;
    setCancelling(true);
    try {
      const r = await orders.cancel(orderNumber);
      setOrder(r.data);
      toast('Your order was cancelled');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (error) return <div className="container page-pad"><ErrorNote>{error}</ErrorNote></div>;
  if (!order) return <Loading />;

  const reached = STEPS.indexOf(order.status);
  const gateway = order.paymentMethod === 'safepay' ? 'Safepay' : 'JazzCash';
  const awaitingOnline = ['jazzcash_online', 'safepay'].includes(order.paymentMethod) && order.paymentStatus === 'unpaid' && order.status !== 'cancelled';
  const bannerTitle =
    payment === 'failed' ? 'The payment did not go through'
      : payment === 'cancelled' ? 'You cancelled the payment'
        : payment === 'pending' ? 'We are confirming your payment'
          : 'This order is waiting for payment';
  const whenFor = (s) => order.statusHistory?.find((h) => h.status === s)?.at;

  return (
    <div className="order container page-pad">
      {justPlaced && <CheckoutSteps current={3} />}

      {awaitingOnline && (
        <div className={`pay-banner ${payment === 'failed' ? 'is-error' : ''}`} role="status">
          <div>
            <strong>{bannerTitle}</strong>
            <p>
              {payment === 'failed' && order.paymentMessage ? `${gateway} said: ${order.paymentMessage.replace(/[.\s]+$/, '')}. ` : ''}
              {payment === 'pending'
                ? 'If money was taken from your card, press “Check payment” in a minute. Otherwise try again.'
                : 'Your perfumes are held for you. Try again, or contact us to switch to cash on delivery.'}
            </p>
          </div>
          <div className="pay-banner-actions">
            {order.paymentMethod === 'safepay' && payment === 'pending' && (
              <button className="btn btn-ghost" onClick={checkAgain} disabled={checking}>{checking ? 'Checking…' : 'Check payment'}</button>
            )}
            <button className="btn btn-primary" onClick={payNow} disabled={paying}>{paying ? `Opening ${gateway}…` : `Pay ${rs(order.total)} now`}</button>
          </div>
        </div>
      )}

      {justPlaced && !awaitingOnline ? (
        <header className="order-thanks">
          <span className="thanks-mark"><CheckIcon width={28} height={28} /></span>
          <h1>
            {payment === 'success' ? `Payment received. Thank you, ${order.fullName.split(' ')[0]}.` : `Thank you, ${order.fullName.split(' ')[0]}. Your order is placed.`}
          </h1>
          <p>
            Order <strong>{order.orderNumber}</strong>
            <button className="icon-btn inline-copy" onClick={copyNumber} aria-label="Copy order number"><CopyIcon width={16} height={16} /></button>.{' '}
            {order.paymentMethod === 'cod'
              ? `Please keep ${rs(order.total)} ready in cash. We will call ${order.phone} before delivery.`
              : order.paymentStatus === 'paid'
                ? `Your order is confirmed and will be packed within one working day.`
                : `We are checking your ${PAYMENT_LABEL[order.paymentMethod]} payment and will confirm by SMS.`}
          </p>
        </header>
      ) : (
        <header className="order-head">
          <Link to="/account" className="back">My orders</Link>
          <h1>Order {order.orderNumber}</h1>
          <p className="muted">Placed on {date(order.createdAt, true)}</p>
        </header>
      )}

      {order.status === 'cancelled' ? (
        <p className="cancelled-note">This order was cancelled{whenFor('cancelled') ? ` on ${date(whenFor('cancelled'))}` : ''}.</p>
      ) : (
        <ol className="tracker" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} className={i <= reached ? 'is-done' : ''} aria-current={i === reached ? 'step' : undefined}>
              <span className="tracker-dot">{i <= reached && <CheckIcon width={14} height={14} />}</span>
              <span className="tracker-label">{STATUS_LABEL[s]}</span>
              {whenFor(s) && <span className="tracker-date">{date(whenFor(s))}</span>}
            </li>
          ))}
        </ol>
      )}

      <div className="order-grid">
        <section className="order-box">
          <h2>Items</h2>
          <ul className="order-items">
            {order.items.map((i) => (
              <li key={i.id}>
                <img src={i.image} alt="" />
                <span>
                  {i.product?.slug ? <Link to={`/perfume/${i.product.slug}`}>{i.name}</Link> : i.name}
                  <small>{i.ml} ml × {i.quantity}</small>
                </span>
                <strong>{rs(i.price * i.quantity)}</strong>
              </li>
            ))}
          </ul>
          <dl className="order-totals">
            <div><dt>Subtotal</dt><dd>{rs(order.subtotal)}</dd></div>
            <div><dt>Delivery</dt><dd>{order.shippingFee ? rs(order.shippingFee) : 'Free'}</dd></div>
            {order.giftWrapFee > 0 && <div><dt>Gift wrap</dt><dd>{rs(order.giftWrapFee)}</dd></div>}
            <div className="sum-total"><dt>Total</dt><dd>{rs(order.total)}</dd></div>
          </dl>
        </section>

        <section className="order-box">
          <h2>Delivery</h2>
          <p>{order.fullName}<br />{order.address}<br />{order.city}{order.postalCode ? ` ${order.postalCode}` : ''}<br />{order.phone}</p>
          {order.notes && <p className="muted">Note: {order.notes}</p>}
          <h2>Payment</h2>
          <p>
            {PAYMENT_LABEL[order.paymentMethod]} · {PAYMENT_STATUS_LABEL[order.paymentStatus]}
            {order.transactionId && <><br /><span className="muted">Transaction ID {order.transactionId}</span></>}
          </p>
          {order.giftWrap && <p>Gift wrapped</p>}
          <a className="help-link" href={whatsappLink(`Hi, I have a question about order ${order.orderNumber}`)} target="_blank" rel="noreferrer">
            Questions about this order? Message us on WhatsApp
          </a>
          {order.status === 'pending' && (
            <button className="link-btn danger" onClick={cancel} disabled={cancelling}>{cancelling ? 'Cancelling…' : 'Cancel this order'}</button>
          )}
        </section>
      </div>

      {justPlaced && !awaitingOnline && (
        <div className="order-next">
          <Link to="/account" className="btn btn-ghost">See all my orders</Link>
          <Link to="/collection" className="btn btn-primary">Continue shopping</Link>
        </div>
      )}
    </div>
  );
}
