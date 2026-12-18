import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from './Icons';

// The brand's campaign posters, one at a time. Advances every 6 s unless the visitor
// hovers, focuses it, or prefers reduced motion.
export default function PosterCarousel({ products }) {
  const slides = products.filter((p) => p.poster);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (paused || reduce || slides.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [paused, slides.length]);

  if (!slides.length) return null;
  const go = (n) => setI((n + slides.length) % slides.length);
  const s = slides[i];

  return (
    <section
      className="posters"
      aria-roledescription="carousel"
      aria-label="Campaign posters"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="posters-frame">
        {slides.map((p, n) => (
          <Link
            key={p.id}
            to={`/perfume/${p.slug}`}
            className={`poster ${n === i ? 'is-active' : ''}`}
            aria-hidden={n !== i}
            tabIndex={n === i ? 0 : -1}
          >
            <img src={p.poster} alt={`${p.name}: ${p.tagline}`} loading={n === 0 ? 'eager' : 'lazy'} fetchPriority={n === 0 ? 'high' : 'low'} decoding="async" width="1600" height="711" />
          </Link>
        ))}
        <button className="poster-arrow left" onClick={() => go(i - 1)} aria-label="Previous poster"><ArrowLeft /></button>
        <button className="poster-arrow right" onClick={() => go(i + 1)} aria-label="Next poster"><ArrowRight /></button>
      </div>
      <div className="posters-bar">
        <div className="poster-dots">
          {slides.map((p, n) => (
            <button key={p.id} className={n === i ? 'is-active' : ''} onClick={() => go(n)} aria-label={`Show ${p.name}`} aria-current={n === i} />
          ))}
        </div>
        <Link to={`/perfume/${s.slug}`} className="poster-cta">Shop {s.name}</Link>
      </div>
    </section>
  );
}
