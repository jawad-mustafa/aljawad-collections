import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import CartDrawer from './CartDrawer';
import { Loading } from './Common';
import { BagIcon, CloseIcon, HeartIcon, MenuIcon, UserIcon } from './Icons';
import { WHATSAPP_DISPLAY, whatsappLink } from '../utils/format';

export default function Layout() {
  const { user, isAdmin } = useAuth();
  const { cart, openDrawer } = useCart();
  const { ids } = useWishlist();
  const location = useLocation();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [bump, setBump] = useState(false);
  const lastCount = useRef(cart.count);

  // A short pulse on the bag icon when something is added
  useEffect(() => {
    if (cart.count > lastCount.current) {
      setBump(true);
      const t = setTimeout(() => setBump(false), 500);
      lastCount.current = cart.count;
      return () => clearTimeout(t);
    }
    lastCount.current = cart.count;
  }, [cart.count]);

  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="announce">Free delivery across Pakistan on orders over Rs 5,000. Cash on delivery available.</div>
      <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="header-inner">
          <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu"><MenuIcon /></button>

          <nav className={`main-nav ${menu ? 'is-open' : ''}`} aria-label="Main">
            <button className="icon-btn menu-close" onClick={() => setMenu(false)} aria-label="Close menu"><CloseIcon /></button>
            <NavLink to="/collection">The collection</NavLink>
            <NavLink to="/find-your-scent">Find your scent</NavLink>
            <Link to="/#story">Our story</Link>
            {isAdmin && <NavLink to="/admin">Admin</NavLink>}
          </nav>

          <Link to="/" className="brand" aria-label="Al Jawad Collections home">
            <img src="/brand/logo-maroon.png" alt="Al Jawad Collections" width="208" height="52" fetchPriority="high" />
          </Link>

          <div className="header-actions">
            <Link to={user ? '/account' : '/login'} className="icon-btn" aria-label={user ? 'My account' : 'Log in'}>
              <UserIcon />
              <span className="icon-label">{user ? user.name.split(' ')[0] : 'Log in'}</span>
            </Link>
            <Link to="/wishlist" className="icon-btn" aria-label="Wishlist">
              <HeartIcon />
              {ids.size > 0 && <span className="count">{ids.size}</span>}
            </Link>
            <button className={`icon-btn ${bump ? 'bump' : ''}`} onClick={() => openDrawer()} aria-label={`Bag, ${cart.count} items`}>
              <BagIcon />
              {cart.count > 0 && <span className="count">{cart.count}</span>}
            </button>
          </div>
        </div>
      </header>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}

      <main id="main">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>

      <Footer />
      <CartDrawer />
    </>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <img src="/brand/logo-white.png" alt="Al Jawad Collections" width="220" height="55" />
          <p>Five signature perfumes, made to be remembered. Est. 2026.</p>
        </div>
        <div>
          <h3>Shop</h3>
          <Link to="/collection">All perfumes</Link>
          <Link to="/collection?gender=Men">For him</Link>
          <Link to="/collection?gender=Women">For her</Link>
          <Link to="/find-your-scent">Find your scent</Link>
        </div>
        <div>
          <h3>Help</h3>
          <Link to="/account">Track an order</Link>
          <Link to="/#delivery">Delivery and returns</Link>
          <a href={whatsappLink('Hi, I have a question about Al Jawad Collections')} target="_blank" rel="noreferrer">WhatsApp {WHATSAPP_DISPLAY}</a>
        </div>
        <div>
          <h3>We accept</h3>
          <p>Cash on delivery<br />Debit and credit cards (via JazzCash)<br />JazzCash and Easypaisa wallets</p>
        </div>
      </div>
      <div className="footer-base">© {new Date().getFullYear()} Al Jawad Collections. Essence of elegance.</div>
    </footer>
  );
}
