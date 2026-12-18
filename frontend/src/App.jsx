import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { Loading, RequireAuth } from './components/Common';
import HomePage from './pages/HomePage';
import CollectionPage from './pages/CollectionPage';
import ProductPage from './pages/ProductPage';

// Pages most visitors never open are downloaded only when needed, so the shop loads faster
const QuizPage = lazy(() => import('./pages/QuizPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderPage = lazy(() => import('./pages/OrderPage'));
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const AccountPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.AccountPage })));
const WishlistPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.WishlistPage })));
const NotFoundPage = lazy(() => import('./pages/AccountPages').then((m) => ({ default: m.NotFoundPage })));
const admin = () => import('./pages/admin/Admin');
const AdminLayout = lazy(() => admin().then((m) => ({ default: m.AdminLayout })));
const AdminDashboard = lazy(() => admin().then((m) => ({ default: m.AdminDashboard })));
const AdminOrders = lazy(() => admin().then((m) => ({ default: m.AdminOrders })));
const AdminOrderDetail = lazy(() => admin().then((m) => ({ default: m.AdminOrderDetail })));
const AdminProducts = lazy(() => admin().then((m) => ({ default: m.AdminProducts })));
const AdminProductForm = lazy(() => admin().then((m) => ({ default: m.AdminProductForm })));
const AdminCustomers = lazy(() => admin().then((m) => ({ default: m.AdminCustomers })));

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="collection" element={<CollectionPage />} />
          <Route path="perfume/:slug" element={<ProductPage />} />
          <Route path="find-your-scent" element={<QuizPage />} />
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="checkout" element={<RequireAuth><CheckoutPage /></RequireAuth>} />
          <Route path="orders/:orderNumber" element={<RequireAuth><OrderPage /></RequireAuth>} />
          <Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="admin" element={<RequireAuth admin><AdminLayout /></RequireAuth>}>
            <Route index element={<AdminDashboard />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/:orderNumber" element={<AdminOrderDetail />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/:id" element={<AdminProductForm />} />
            <Route path="customers" element={<AdminCustomers />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
