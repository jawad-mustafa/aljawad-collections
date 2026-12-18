import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { wishlistApi } from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [ids, setIds] = useState(new Set());

  useEffect(() => {
    if (!user) return setIds(new Set());
    wishlistApi.list().then((r) => setIds(new Set(r.data.map((p) => p.id)))).catch(() => {});
  }, [user]);

  const toggle = useCallback(
    async (product) => {
      if (!user) {
        toast('Log in to save perfumes to your wishlist', 'info');
        navigate('/login', { state: { from: window.location.pathname } });
        return;
      }
      const saved = ids.has(product.id);
      try {
        if (saved) await wishlistApi.remove(product.id);
        else await wishlistApi.add(product.id);
        setIds((prev) => {
          const next = new Set(prev);
          saved ? next.delete(product.id) : next.add(product.id);
          return next;
        });
        toast(saved ? `Removed ${product.name} from your wishlist` : `Saved ${product.name} to your wishlist`);
      } catch (err) {
        toast(err.message, 'error');
      }
    },
    [user, ids, toast, navigate]
  );

  return <WishlistContext.Provider value={{ ids, toggle, has: (id) => ids.has(id) }}>{children}</WishlistContext.Provider>;
}

export const useWishlist = () => useContext(WishlistContext);
