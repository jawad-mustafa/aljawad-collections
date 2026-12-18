import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { products as productsApi } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { rs } from '../utils/format';
import { CloseIcon, CheckIcon } from './Icons';
import QtyStepper from './QtyStepper';

const FREE_OVER = 5000;

export default function CartDrawer() {
  const { cart, drawer, closeDrawer, updateQty, remove, add, busy } = useCart();
  const [catalog, setCatalog] = useState([]);
  const toast = useToast();
  const navigate = useNavigate();
  const [pending, setPending] = useState(null);

  // Close with Escape, lock page scroll while open
  useEffect(() => {
    if (!drawer.open) return;
    const onKey = (e) => e.key === 'Escape' && closeDrawer();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawer.open, closeDrawer]);

  useEffect(() => {
    if (drawer.open && !catalog.length) productsApi.all().then(setCatalog).catch(() => {});
  }, [drawer.open, catalog.length]);

  const run = async (line, fn) => {
    setPending(line.id);
    try {
      await fn();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setPending(null);
    }
  };

  const added = cart.items.find((l) => l.variantId === drawer.highlight);
  const toFree = Math.max(0, FREE_OVER - cart.subtotal);
  const progress = Math.min(100, (cart.subtotal / FREE_OVER) * 100);

  // Suggest one perfume not in the bag: the cheapest that unlocks free delivery,
  // or, if none is enough on its own, the one that gets closest
  const inBag = new Set(cart.items.map((l) => l.product.id));
  const candidates =
    toFree > 0 && cart.items.length > 0
      ? catalog.filter((p) => !inBag.has(p.id)).map((p) => ({ p, v: p.variants.find((x) => x.stock > 0) })).filter(({ v }) => v)
      : [];
  const suggestion =
    candidates.filter(({ v }) => v.price >= toFree).sort((a, b) => a.v.price - b.v.price)[0] ||
    candidates.sort((a, b) => b.v.price - a.v.price)[0] ||
    null;
  const leftAfter = suggestion ? Math.max(0, toFree - suggestion.v.price) : 0;

  return (
    <>
      <div className={`drawer-scrim ${drawer.open ? 'is-open' : ''}`} onClick={closeDrawer} />
      <aside className={`drawer ${drawer.open ? 'is-open' : ''}`} aria-label="Your bag" aria-hidden={!drawer.open}>
        <div className="drawer-head">
          <h2>Your bag {cart.count > 0 && <span>({cart.count})</span>}</h2>
          <button className="icon-btn" onClick={closeDrawer} aria-label="Close bag"><CloseIcon /></button>
        </div>

        {added && (
          <div className="drawer-added" key={drawer.highlight}>
            <CheckIcon width={18} height={18} /> Added {added.product.name} to your bag
          </div>
        )}

        {cart.items.length === 0 ? (
          <div className="drawer-empty">
            <img src="/brand/mark-maroon.png" alt="" width="40" />
            <p>Your bag is empty.</p>
            <Link to="/collection" className="btn btn-primary" onClick={closeDrawer}>Explore the five perfumes</Link>
          </div>
        ) : (
          <>
            <div className="free-ship">
              <p>{toFree > 0 ? <>Add <strong>{rs(toFree)}</strong> more for free delivery</> : <>Your order qualifies for <strong>free delivery</strong></>}</p>
              <div className="free-ship-bar"><span style={{ width: `${progress}%` }} /></div>
            </div>

            <ul className="drawer-lines">
              {cart.items.map((line) => (
                <li key={line.id} className={`drawer-line ${line.variantId === drawer.highlight ? 'is-new' : ''} ${pending === line.id ? 'is-busy' : ''}`}>
                  <Link to={`/perfume/${line.product.slug}`} onClick={closeDrawer} className="drawer-thumb">
                    <img src={line.product.image} alt="" />
                  </Link>
                  <div className="drawer-info">
                    <Link to={`/perfume/${line.product.slug}`} onClick={closeDrawer} className="drawer-name">{line.product.name}</Link>
                    <span className="drawer-meta">{line.ml} ml Eau de Parfum</span>
                    <div className="drawer-row">
                      <QtyStepper
                        value={line.quantity}
                        max={Math.min(20, line.stock)}
                        onChange={(q) => run(line, () => updateQty(line, q))}
                        small
                      />
                      <button className="link-btn" onClick={() => run(line, () => remove(line))}>Remove</button>
                    </div>
                  </div>
                  <span className="drawer-price">{rs(line.lineTotal)}</span>
                </li>
              ))}
            </ul>

            {suggestion && (
              <div className="drawer-suggest">
                <img src={suggestion.p.image} alt="" width="52" height="58" />
                <span>
                  <small>{leftAfter === 0 ? 'Add this and delivery is free' : `Add this and you are ${rs(leftAfter)} from free delivery`}</small>
                  <strong>{suggestion.p.name}</strong> {rs(suggestion.v.price)}
                </span>
                <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => add(suggestion.p, suggestion.v).catch((e) => toast(e.message, 'error'))}>Add</button>
              </div>
            )}

            <div className="drawer-foot">
              <div className="drawer-total">
                <span>Subtotal</span>
                <strong>{rs(cart.subtotal)}</strong>
              </div>
              <p className="muted small">Delivery and gift wrap are added at checkout.</p>
              <button className="btn btn-primary btn-block" onClick={() => { closeDrawer(); navigate('/checkout'); }}>
                Go to checkout
              </button>
              <button className="btn btn-ghost btn-block" onClick={closeDrawer}>Keep shopping</button>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
