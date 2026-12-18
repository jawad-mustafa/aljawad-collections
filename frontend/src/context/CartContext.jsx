import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { cartApi } from '../api/client';
import { useAuth } from './AuthContext';

/**
 * One cart for everyone:
 * - logged-in users: stored in the database through /api/cart
 * - guests: stored in localStorage, then merged into the account cart on login
 */
const CartContext = createContext(null);
const GUEST_KEY = 'ajc_guest_cart';

const readGuest = () => {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY)) || [];
  } catch {
    return [];
  }
};
const writeGuest = (items) => localStorage.setItem(GUEST_KEY, JSON.stringify(items));

// Guest lines carry a copy of product info so the drawer can show them without the server
function guestCart(items) {
  const lines = items.map((i) => ({ ...i, id: `g-${i.variantId}`, lineTotal: i.price * i.quantity }));
  return {
    items: lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: lines.reduce((n, l) => n + l.lineTotal, 0),
  };
}

export function CartProvider({ children }) {
  const { user, ready } = useAuth();
  const [cart, setCart] = useState({ items: [], count: 0, subtotal: 0 });
  const [drawer, setDrawer] = useState({ open: false, highlight: null });
  const [busy, setBusy] = useState(false);

  // Load the right cart whenever the login state changes; merge the guest cart on login
  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setCart(guestCart(readGuest()));
      return;
    }
    const guest = readGuest();
    const load = guest.length
      ? cartApi.merge(guest.map(({ variantId, quantity }) => ({ variantId, quantity }))).then((r) => {
          localStorage.removeItem(GUEST_KEY);
          return r;
        })
      : cartApi.get();
    load.then((r) => setCart(r.data)).catch(() => {});
  }, [user, ready]);

  const openDrawer = useCallback((highlight = null) => setDrawer({ open: true, highlight }), []);
  const closeDrawer = useCallback(() => setDrawer((d) => ({ ...d, open: false })), []);

  /** product: the product object, variant: chosen size */
  const add = useCallback(
    async (product, variant, quantity = 1) => {
      setBusy(true);
      try {
        if (user) {
          const r = await cartApi.add(variant.id, quantity);
          setCart(r.data);
        } else {
          const items = readGuest();
          const existing = items.find((i) => i.variantId === variant.id);
          const newQty = (existing?.quantity || 0) + quantity;
          if (newQty > variant.stock) throw { message: variant.stock ? `Only ${variant.stock} left in stock` : 'This size is out of stock' };
          if (existing) existing.quantity = newQty;
          else
            items.push({
              variantId: variant.id,
              quantity,
              ml: variant.ml,
              price: variant.price,
              stock: variant.stock,
              product: { id: product.id, name: product.name, slug: product.slug, image: product.image, tagline: product.tagline, accent: product.accent },
            });
          writeGuest(items);
          setCart(guestCart(items));
        }
        openDrawer(variant.id);
      } finally {
        setBusy(false);
      }
    },
    [user, openDrawer]
  );

  const updateQty = useCallback(
    async (line, quantity) => {
      if (quantity < 1) return;
      if (user) {
        const r = await cartApi.update(line.id, quantity);
        setCart(r.data);
      } else {
        if (quantity > line.stock) throw { message: `Only ${line.stock} left in stock` };
        const items = readGuest().map((i) => (i.variantId === line.variantId ? { ...i, quantity } : i));
        writeGuest(items);
        setCart(guestCart(items));
      }
    },
    [user]
  );

  const remove = useCallback(
    async (line) => {
      if (user) {
        const r = await cartApi.remove(line.id);
        setCart(r.data);
      } else {
        const items = readGuest().filter((i) => i.variantId !== line.variantId);
        writeGuest(items);
        setCart(guestCart(items));
      }
    },
    [user]
  );

  const refresh = useCallback(async () => {
    if (user) setCart((await cartApi.get()).data);
    else setCart(guestCart(readGuest()));
  }, [user]);

  const value = useMemo(
    () => ({ cart, busy, add, updateQty, remove, refresh, drawer, openDrawer, closeDrawer }),
    [cart, busy, add, updateQty, remove, refresh, drawer, openDrawer, closeDrawer]
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
