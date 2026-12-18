import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { products as productsApi } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { ErrorNote, Loading, NotesPyramid } from '../components/Common';
import { HeartIcon, Stars } from '../components/Icons';
import { number, rs, notes } from '../utils/format';

const GENDERS = [['', 'All'], ['Men', 'For him'], ['Women', 'For her'], ['Unisex', 'Unisex']];
const SORTS = [['featured', 'Our order'], ['price-asc', 'Price, low to high'], ['price-desc', 'Price, high to low'], ['rating', 'Best rated'], ['name', 'Name, A to Z']];

export default function CollectionPage() {
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const gender = params.get('gender') || '';
  const sort = params.get('sort') || 'featured';
  const search = params.get('q') || '';

  // Two quick changes (e.g. a filter click then typing) must both survive, so each change
  // builds on the newest filters kept in a ref rather than this render's copy of the URL
  const latest = useRef(params);
  latest.current = params;
  const set = (key, value) => {
    const next = new URLSearchParams(latest.current);
    value ? next.set(key, value) : next.delete(key);
    latest.current = next;
    setParams(next, { replace: true });
  };

  useEffect(() => {
    setError(null);
    let current = true; // ignore answers to older searches that arrive late
    const t = setTimeout(() => {
      productsApi
        .list({ gender: gender || undefined, sort, search: search || undefined })
        .then((r) => current && setList(sort === 'featured' ? [...r.data].sort((a, b) => a.sortOrder - b.sortOrder) : r.data))
        .catch((e) => current && setError(e.message));
    }, search ? 300 : 0);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [gender, sort, search]);

  return (
    <section className="collection container">
      <header className="collection-head">
        <h1>The collection</h1>
        <p>Five Eaux de Parfum, 50 ml each. Every bottle ships sealed with cash on delivery available.</p>
      </header>

      <div className="filters">
        <div className="segmented" role="group" aria-label="Who it is for">
          {GENDERS.map(([v, label]) => (
            <button key={v} className={gender === v ? 'is-active' : ''} onClick={() => set('gender', v)} aria-pressed={gender === v}>{label}</button>
          ))}
        </div>
        <input type="search" placeholder="Search a note, like saffron or rose" value={search} onChange={(e) => set('q', e.target.value)} aria-label="Search perfumes by name or note" />
        <label className="sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => set('sort', e.target.value === 'featured' ? '' : e.target.value)}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>

      <ErrorNote>{error}</ErrorNote>
      {!list ? (
        <Loading />
      ) : list.length === 0 ? (
        <div className="empty-block">
          <p>No perfume matches “{search}”.</p>
          <button className="btn btn-ghost" onClick={() => setParams({})}>Show all five</button>
        </div>
      ) : (
        <div className="editorial">
          {list.map((p, i) => <EditorialRow key={p.id} p={p} flip={i % 2 === 1} />)}
        </div>
      )}
    </section>
  );
}

function EditorialRow({ p, flip }) {
  const { add, busy } = useCart();
  const { has, toggle } = useWishlist();
  const toast = useToast();
  const v = p.variants.find((x) => x.stock > 0) || p.variants[0];
  const soldOut = !p.variants.some((x) => x.stock > 0);

  return (
    <article className={`ed-row ${flip ? 'is-flipped' : ''}`} style={{ '--glow': p.accent }}>
      <Link to={`/perfume/${p.slug}`} className="ed-visual" aria-label={`${p.name} details`}>
        <img src={p.image} alt={`${p.name} bottle`} loading="lazy" decoding="async" width="610" height="690" />
        {p.badge && <span className="ed-badge">{p.badge}</span>}
      </Link>
      <div className="ed-copy">
        <span className="ed-number">{number(p)}</span>
        <h2><Link to={`/perfume/${p.slug}`}>{p.name}</Link></h2>
        <p className="ed-tagline">{p.tagline}</p>
        <div className="stage-profile light">
          {notes(p.profile).map((n) => <span key={n}>{n}</span>)}
        </div>
        <NotesPyramid product={p} compact />
        <div className="ed-buy">
          <div className="ed-price">
            {v.compareAtPrice > v.price && <s>{rs(v.compareAtPrice)}</s>}
            <strong>{rs(v.price)}</strong>
            <span>{v.ml} ml · {p.gender === 'Unisex' ? 'Unisex' : p.gender === 'Men' ? 'For him' : 'For her'}</span>
          </div>
          {Number(p.reviewCount) > 0 && <span className="ed-rating"><Stars value={Number(p.rating)} /> ({p.reviewCount})</span>}
        </div>
        <div className="stage-actions">
          <button className="btn btn-primary" disabled={busy || soldOut} onClick={() => add(p, v).catch((e) => toast(e.message, 'error'))}>
            {soldOut ? 'Sold out' : 'Add to bag'}
          </button>
          <Link to={`/perfume/${p.slug}`} className="btn btn-ghost">Details and reviews</Link>
          <button className={`icon-btn wish-light ${has(p.id) ? 'is-on' : ''}`} onClick={() => toggle(p)} aria-label={has(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}>
            <HeartIcon filled={has(p.id)} />
          </button>
        </div>
      </div>
    </article>
  );
}
