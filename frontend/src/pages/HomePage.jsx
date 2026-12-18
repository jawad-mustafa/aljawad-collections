import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { products as productsApi } from '../api/client';
import PosterCarousel from '../components/PosterCarousel';
import FiveStage from '../components/FiveStage';
import { ErrorNote, Loading } from '../components/Common';
import { CashIcon, GiftIcon, ShieldIcon, TruckIcon } from '../components/Icons';

export default function HomePage() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    setError(null);
    productsApi
      .all() // cached: a returning visitor sees the shop at once
      .then((all) => setProducts([...all].sort((a, b) => a.sortOrder - b.sortOrder)))
      .catch((e) => setError(e.message));
  };
  useEffect(load, []);

  if (error) return <div className="container"><ErrorNote onRetry={load}>{error}</ErrorNote></div>;
  if (!products) return <Loading />;

  return (
    <>
      <PosterCarousel products={products} />

      <section className="intro container">
        <h1>Five perfumes. Each one made to be remembered.</h1>
        <p>
          Al Jawad Collections is a small house with a short list: five Eaux de Parfum, from a royal oud to a fruit-and-flower bloom.
          Pick one below to see what it smells like from the first spray to the last hour.
        </p>
      </section>

      <FiveStage products={products} />

      <section className="promises container" id="delivery">
        <div><TruckIcon /><h3>Delivery across Pakistan</h3><p>2 to 4 working days. Free on orders over Rs 5,000.</p></div>
        <div><CashIcon /><h3>Cash on delivery</h3><p>Pay when the parcel reaches you, or by JazzCash and Easypaisa.</p></div>
        <div><GiftIcon /><h3>Gift wrapping</h3><p>Add a wrapped box with a handwritten card at checkout for Rs 300.</p></div>
        <div><ShieldIcon /><h3>Easy returns</h3><p>Sealed bottles can be returned within 7 days of delivery.</p></div>
      </section>

      <section className="finder-cta">
        <div className="container finder-inner">
          <div>
            <h2>Not sure which one is yours?</h2>
            <p>Answer three short questions and we will match you with one of the five.</p>
          </div>
          <Link to="/find-your-scent" className="btn btn-primary">Find your scent</Link>
        </div>
      </section>

      <section className="story" id="story">
        <img src="/brand/banner.webp" alt="Al Jawad Collections, essence of elegance, est. 2026" />
        <div className="story-copy container">
          <h2>Why only five</h2>
          <p>
            We started Al Jawad Collections in 2026 with one idea: a perfume should feel like a signature, not a sample.
            So instead of a hundred bottles we made five, each with its own character, and priced them so they can be worn every day.
          </p>
          <Link to="/collection" className="btn btn-ghost">Meet the collection</Link>
        </div>
      </section>
    </>
  );
}
