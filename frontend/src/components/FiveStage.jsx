import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { number, rs, notes } from '../utils/format';
import { NotesPyramid } from './Common';
import { ArrowLeft, ArrowRight, HeartIcon, Stars } from './Icons';

/**
 * "The Five": one perfume on stage at a time, the other four waiting on the rail below.
 * Choosing a bottle changes the stage's glow, name, notes and price.
 */
export default function FiveStage({ products }) {
  const [index, setIndex] = useState(0);
  const { add, busy } = useCart();
  const { has, toggle } = useWishlist();
  const toast = useToast();
  const railRef = useRef(null);

  if (!products.length) return null;
  const p = products[index];
  const variant = p.variants.find((v) => v.stock > 0) || p.variants[0];
  const soldOut = !p.variants.some((v) => v.stock > 0);

  const go = (i) => setIndex((i + products.length) % products.length);

  const onRailKey = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + products.length) % products.length;
    go(next);
    railRef.current?.querySelectorAll('button')[next]?.focus();
  };

  const addToBag = async () => {
    try {
      await add(p, variant, 1);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <section className="stage" style={{ '--glow': p.accent }} aria-roledescription="carousel" aria-label="The five perfumes">
      <div className="stage-inner">
        <div className="stage-visual">
          <div className="stage-glow" key={`g-${p.id}`} />
          <img key={p.id} src={p.image} alt={`${p.name} bottle`} className="stage-bottle" width="610" height="690" decoding="async" />
          <button className="stage-arrow left" onClick={() => go(index - 1)} aria-label="Previous perfume"><ArrowLeft /></button>
          <button className="stage-arrow right" onClick={() => go(index + 1)} aria-label="Next perfume"><ArrowRight /></button>
        </div>

        <div className="stage-copy" key={`c-${p.id}`} aria-live="polite">
          <span className="stage-number">{number(p)}</span>
          <h2 className="stage-name">{p.name}</h2>
          <p className="stage-tagline">{p.tagline}</p>
          <p className="stage-desc">{p.description}</p>

          <div className="stage-profile">
            {notes(p.profile).map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>

          <NotesPyramid product={p} compact />

          <div className="stage-buy">
            <div className="stage-price">
              {variant.compareAtPrice > variant.price && <s>{rs(variant.compareAtPrice)}</s>}
              <strong>{rs(variant.price)}</strong>
              <span>{variant.ml} ml · {p.gender === 'Unisex' ? 'For him and her' : p.gender === 'Men' ? 'For him' : 'For her'}</span>
            </div>
            {Number(p.reviewCount) > 0 && (
              <span className="stage-rating"><Stars value={Number(p.rating)} /> {p.reviewCount} {Number(p.reviewCount) === 1 ? 'review' : 'reviews'}</span>
            )}
          </div>

          <div className="stage-actions">
            <button className="btn btn-gold" onClick={addToBag} disabled={busy || soldOut}>
              {soldOut ? 'Sold out' : 'Add to bag'}
            </button>
            <Link to={`/perfume/${p.slug}`} className="btn btn-outline-light">See full details</Link>
            <button className={`icon-btn wish ${has(p.id) ? 'is-on' : ''}`} onClick={() => toggle(p)} aria-label={has(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}>
              <HeartIcon filled={has(p.id)} />
            </button>
          </div>
        </div>
      </div>

      <div className="stage-rail" role="tablist" aria-label="Choose a perfume" ref={railRef} onKeyDown={onRailKey}>
        {products.map((x, i) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={i === index}
            tabIndex={i === index ? 0 : -1}
            className={`rail-item ${i === index ? 'is-active' : ''}`}
            onClick={() => go(i)}
            style={{ '--glow': x.accent }}
          >
            <img src={x.image} alt="" width="52" height="60" loading="lazy" decoding="async" />
            <span className="rail-number">{number(x)}</span>
            <span className="rail-name">{x.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
