import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { products as productsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { ErrorNote, Field, Loading, LONGEVITY, Meter, NotesPyramid, SILLAGE } from '../components/Common';
import { HeartIcon, Stars, TruckIcon, CashIcon } from '../components/Icons';
import QtyStepper from '../components/QtyStepper';
import { date, number, rs, notes } from '../utils/format';

export default function ProductPage() {
  const { slug } = useParams();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('bottle');
  const [variantId, setVariantId] = useState(null);
  const [qty, setQty] = useState(1);
  const { add, busy } = useCart();
  const { has, toggle } = useWishlist();
  const toast = useToast();
  const buyRef = useRef(null);
  const [showBar, setShowBar] = useState(false);

  // Show a slim "Add to bag" bar once the main button has scrolled out of view
  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [p]);

  const load = useCallback(() => {
    setError(null);
    productsApi
      .get(slug)
      .then((r) => {
        setP(r.data);
        setVariantId((cur) => cur ?? (r.data.variants.find((v) => v.stock > 0) || r.data.variants[0])?.id);
        document.title = `${r.data.name} | Al Jawad Collections`;
      })
      .catch((e) => setError(e.message));
  }, [slug]);

  useEffect(() => {
    setP(null);
    setVariantId(null);
    setQty(1);
    setView('bottle');
    load();
  }, [load]);

  if (error) return <div className="container page-pad"><ErrorNote>{error}</ErrorNote><Link to="/collection">Back to the collection</Link></div>;
  if (!p) return <Loading />;

  const v = p.variants.find((x) => x.id === variantId) || p.variants[0];
  const soldOut = v.stock === 0;

  const addToBag = () => add(p, v, qty).catch((e) => toast(e.message, 'error'));

  return (
    <div className="product container" style={{ '--glow': p.accent }}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/collection">The collection</Link> <span aria-hidden="true">/</span> <span>{p.name}</span>
      </nav>

      <div className="product-top">
        <div className="product-gallery">
          <div className={`gallery-main ${view}`}>
            <img src={view === 'poster' && p.poster ? p.poster : p.image} alt={view === 'poster' ? `${p.name} campaign poster` : `${p.name} bottle`} width="610" height="690" fetchPriority="high" />
          </div>
          {p.poster && (
            <div className="gallery-thumbs">
              <button className={view === 'bottle' ? 'is-active' : ''} onClick={() => setView('bottle')} aria-label="Show bottle"><img src={p.image} alt="" /></button>
              <button className={view === 'poster' ? 'is-active' : ''} onClick={() => setView('poster')} aria-label="Show campaign poster"><img src={p.poster} alt="" /></button>
            </div>
          )}
        </div>

        <div className="product-info">
          <span className="ed-number">{number(p)}</span>
          <h1>{p.name}</h1>
          <p className="ed-tagline">{p.tagline}</p>
          {Number(p.reviewCount) > 0 && (
            <a href="#reviews" className="product-rating"><Stars value={Number(p.rating)} /> {p.rating} from {p.reviewCount} {Number(p.reviewCount) === 1 ? 'review' : 'reviews'}</a>
          )}

          <div className="product-price">
            {v.compareAtPrice > v.price && <s>{rs(v.compareAtPrice)}</s>}
            <strong>{rs(v.price)}</strong>
            {v.compareAtPrice > v.price && <span className="save">Save {rs(v.compareAtPrice - v.price)}</span>}
          </div>

          <p className="product-desc">{p.description}</p>

          {p.variants.length > 1 ? (
            <div className="sizes" role="radiogroup" aria-label="Bottle size">
              {p.variants.map((x) => (
                <button
                  key={x.id}
                  role="radio"
                  aria-checked={x.id === v.id}
                  className={x.id === v.id ? 'is-active' : ''}
                  onClick={() => { setVariantId(x.id); setQty(1); }}
                  disabled={x.stock === 0}
                >
                  <strong>{x.ml} ml</strong>
                  <span>{x.stock === 0 ? 'Sold out' : rs(x.price)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="size-single">{v.ml} ml Eau de Parfum · {p.gender === 'Unisex' ? 'For him and her' : p.gender === 'Men' ? 'For him' : 'For her'}</p>
          )}

          <p className={`stock ${v.stock <= 5 ? 'low' : ''}`}>
            {soldOut ? 'Sold out. Save it to your wishlist and check back soon.' : v.stock <= 5 ? `Only ${v.stock} left` : 'In stock, ships in 1 to 2 days'}
          </p>

          <div className="buy-row" ref={buyRef}>
            <QtyStepper value={qty} onChange={setQty} max={Math.max(1, Math.min(20, v.stock))} />
            <button className="btn btn-primary btn-grow" onClick={addToBag} disabled={busy || soldOut}>
              {soldOut ? 'Sold out' : `Add to bag · ${rs(v.price * qty)}`}
            </button>
            <button className={`icon-btn wish-light ${has(p.id) ? 'is-on' : ''}`} onClick={() => toggle(p)} aria-label={has(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}>
              <HeartIcon filled={has(p.id)} />
            </button>
          </div>

          <ul className="product-perks">
            <li><TruckIcon /> Free delivery over Rs 5,000. Otherwise Rs 250.</li>
            <li><CashIcon /> Cash on delivery, JazzCash or Easypaisa</li>
          </ul>
          {p.inspiredBy && <p className="muted small">Impression of {p.inspiredBy}.</p>}
        </div>
      </div>

      <section className="product-scent">
        <div>
          <h2>How it smells</h2>
          <div className="stage-profile light">
            {notes(p.profile).map((n) => <span key={n}>{n}</span>)}
          </div>
          <div className="meters">
            <Meter label="Lasts" value={p.longevity} words={LONGEVITY} />
            <Meter label="Projection" value={p.sillage} words={SILLAGE} />
          </div>
        </div>
        <NotesPyramid product={p} />
      </section>

      <ProductFaq product={p} />
      <Reviews product={p} onChange={load} />
      <Related current={p} />

      <div className={`buy-bar ${showBar ? 'is-visible' : ''}`} aria-hidden={!showBar}>
        <div className="container buy-bar-inner">
          <img src={p.image} alt="" width="44" height="50" />
          <span className="buy-bar-name">{p.name}<small>{v.ml} ml · {rs(v.price)}</small></span>
          <button className="btn btn-primary" onClick={addToBag} disabled={busy || soldOut} tabIndex={showBar ? 0 : -1}>
            {soldOut ? 'Sold out' : 'Add to bag'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductFaq({ product }) {
  const items = [
    ['How should I apply it?', 'Spray 2 to 3 times from about 15 cm onto pulse points: the neck, wrists and behind the ears. Do not rub your wrists together; it breaks down the top notes faster.'],
    ['How long will it last?', `${product.name} lasts about ${LONGEVITY[product.longevity - 1]} on skin and longer on clothes. Heat and dry skin shorten it; moisturiser first helps it last.`],
    ['When will it arrive?', 'Orders ship within 1 to 2 working days and reach most cities in 2 to 4 days. Delivery is free over Rs 5,000, otherwise Rs 250.'],
    ['Can I return it?', 'Sealed, unused bottles can be returned within 7 days of delivery. Message us on WhatsApp with your order number to start a return.'],
  ];
  return (
    <section className="faq">
      <h2>Good to know</h2>
      {items.map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </section>
  );
}

function Related({ current }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    productsApi.all().then((all) => setList(all.filter((x) => x.id !== current.id).sort((a, b) => a.sortOrder - b.sortOrder))).catch(() => {});
  }, [current.id]);
  if (!list.length) return null;
  return (
    <section className="related">
      <h2>The rest of the collection</h2>
      <ul>
        {list.map((x) => {
          const xv = x.variants[0];
          return (
            <li key={x.id} style={{ '--glow': x.accent }}>
              <Link to={`/perfume/${x.slug}`}>
                <img src={x.image} alt="" loading="lazy" decoding="async" width="305" height="345" />
                <span className="ed-number">{number(x)}</span>
                <strong>{x.name}</strong>
                <span className="muted">{x.tagline}</span>
                <span className="related-price">{rs(xv.price)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Reviews({ product, onChange }) {
  const { user } = useAuth();
  const toast = useToast();
  const mine = product.reviews.find((r) => r.userId === user?.id);
  const [form, setForm] = useState({ rating: mine?.rating || 0, title: mine?.title || '', comment: mine?.comment || '' });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.rating) return setErr('Choose a star rating');
    setSaving(true);
    setErr(null);
    try {
      await productsApi.saveReview(product.id, form);
      toast(mine ? 'Your review was updated' : 'Thank you, your review is posted');
      setOpen(false);
      onChange();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const removeMine = async () => {
    await productsApi.deleteReview(mine.id);
    toast('Your review was deleted');
    setForm({ rating: 0, title: '', comment: '' });
    onChange();
  };

  return (
    <section className="reviews" id="reviews">
      <div className="reviews-head">
        <h2>Reviews</h2>
        {Number(product.reviewCount) > 0 && (
          <p className="reviews-score"><strong>{product.rating}</strong> <Stars value={Number(product.rating)} size={18} /> from {product.reviewCount}</p>
        )}
        {user ? (
          <button className="btn btn-ghost" onClick={() => setOpen((o) => !o)}>{mine ? 'Edit your review' : 'Write a review'}</button>
        ) : (
          <Link to="/login" state={{ from: `/perfume/${product.slug}` }} className="btn btn-ghost">Log in to write a review</Link>
        )}
      </div>

      {open && (
        <form className="review-form" onSubmit={submit}>
          <div className="star-input" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} role="radio" aria-checked={form.rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= form.rating ? 'on' : ''} onClick={() => setForm((f) => ({ ...f, rating: n }))}>★</button>
            ))}
          </div>
          <Field label="Title"><input value={form.title} maxLength={100} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Lasts all day" /></Field>
          <Field label="Your review"><textarea rows={3} value={form.comment} maxLength={1000} onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))} placeholder="How does it smell on you? How long does it last?" /></Field>
          <ErrorNote>{err}</ErrorNote>
          <div className="form-actions">
            {mine && <button type="button" className="link-btn danger" onClick={removeMine}>Delete my review</button>}
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Posting…' : mine ? 'Update review' : 'Post review'}</button>
          </div>
        </form>
      )}

      {product.reviews.length === 0 ? (
        <p className="muted">No reviews yet. Be the first to share how {product.name} wears.</p>
      ) : (
        <ul className="review-list">
          {product.reviews.map((r) => (
            <li key={r.id}>
              <div className="review-top">
                <Stars value={r.rating} />
                {r.title && <strong>{r.title}</strong>}
              </div>
              {r.comment && <p>{r.comment}</p>}
              <span className="review-by">
                {r.user?.name} · {date(r.createdAt)}
                {r.verifiedBuyer && <em className="verified">Verified buyer</em>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
