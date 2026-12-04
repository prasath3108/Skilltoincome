import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Clock,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { JobPosting, Order, Product, ServiceItem, Shop, User } from '../types';
import { SafeImage } from './SafeImage';

interface MarketplaceViewProps {
  user: User | null;
  onRequireAuth: () => void;
  onSwitchToWorkerJobs: () => void;
  onAskAiCustomer: () => void;
}

interface CartEntry {
  itemType: 'product' | 'service';
  itemId: number;
  shopId: number;
  shopName: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export function MarketplaceView({
  user,
  onRequireAuth,
  onSwitchToWorkerJobs,
  onAskAiCustomer,
}: MarketplaceViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [catalogMode, setCatalogMode] = useState<'shops' | 'catalog' | 'orders'>('shops');

  const [shops, setShops] = useState<Shop[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogServices, setCatalogServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected shop detail
  const [activeShop, setActiveShop] = useState<Shop | null>(null);
  const [shopProducts, setShopProducts] = useState<Product[]>([]);
  const [shopServices, setShopServices] = useState<ServiceItem[]>([]);
  const [shopJobs, setShopJobs] = useState<JobPosting[]>([]);

  // Cart & Orders
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [myOrders, setMyOrders] = useState<Order[]>([]);

  const loadShops = async (q = searchQuery, cat = selectedCategory) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ shops?: Shop[] }>(
        `/api/shops?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}`
      );
      setShops(Array.isArray(res?.shops) ? res.shops : []);
    } catch {
      setShops([]);
    } finally {
      setLoading(false);
    }
  };

  const loadCatalogSearch = async (q = searchQuery) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ products?: Product[]; services?: ServiceItem[] }>(
        `/api/catalog/search?q=${encodeURIComponent(q)}`
      );
      setCatalogProducts(Array.isArray(res?.products) ? res.products : []);
      setCatalogServices(Array.isArray(res?.services) ? res.services : []);
    } catch {
      setCatalogProducts([]);
      setCatalogServices([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMyOrders = async () => {
    if (!user) {
      setMyOrders([]);
      return;
    }
    try {
      const res = await apiFetch<{ orders?: Order[] }>('/api/orders/my');
      setMyOrders(Array.isArray(res?.orders) ? res.orders : []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadShops('', 'All');
  }, []);

  useEffect(() => {
    if (user) {
      loadMyOrders();
    } else {
      setMyOrders([]);
    }
  }, [user]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (catalogMode === 'catalog') {
      loadCatalogSearch(searchQuery);
    } else {
      setActiveShop(null);
      loadShops(searchQuery, selectedCategory);
    }
  };

  const openShopDetail = async (shopId: number) => {
    setOrderFeedback(null);
    setOrderError(null);
    const res = await apiFetch<{
      shop: Shop;
      products: Product[];
      services: ServiceItem[];
      jobs: JobPosting[];
    }>(`/api/shops/${shopId}`);
    setActiveShop(res.shop);
    setShopProducts(res.products);
    setShopServices(res.services);
    setShopJobs(res.jobs);
  };

  const addToCart = (entry: Omit<CartEntry, 'quantity'>) => {
    setOrderFeedback(null);
    setOrderError(null);
    setCart((prev) => {
      // Keep single-shop cart clarity so each order routes cleanly to one shop
      const differentShop = prev.length > 0 && prev[0].shopId !== entry.shopId;
      const base = differentShop ? [] : prev;
      const existing = base.find(
        (i) => i.itemType === entry.itemType && i.itemId === entry.itemId
      );
      if (existing) {
        return base.map((i) =>
          i.itemType === entry.itemType && i.itemId === entry.itemId
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [...base, { ...entry, quantity: 1 }];
    });
  };

  const removeFromCart = (itemType: 'product' | 'service', itemId: number) => {
    setCart((prev) => prev.filter((i) => !(i.itemType === itemType && i.itemId === itemId)));
  };

  const placeOrder = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (cart.length === 0) return;

    setPlacingOrder(true);
    setOrderError(null);
    setOrderFeedback(null);
    try {
      const shopId = cart[0].shopId;
      const res = await apiFetch<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          shopId,
          items: cart.map((c) => ({
            itemType: c.itemType,
            itemId: c.itemId,
            quantity: c.quantity,
          })),
          notes: orderNotes,
          deliveryAddress: deliveryAddress || user.location,
        }),
      });
      setCart([]);
      setOrderNotes('');
      setOrderFeedback(`Order #${res.order.id} placed with ${cart[0].shopName}.`);
      await loadMyOrders();
      if (activeShop) await openShopDetail(activeShop.id);
      setCatalogMode('orders');
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const categories = ['All', 'Cafe & Bakery', 'Creative & Print', 'Fitness & Wellness', 'Electronics & Repair'];

  return (
    <div className="space-y-6">
      {/* Header & Customer / Worker Quick Switch */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Local Marketplace & Services
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Discover neighborhood shops, order products or book local services, and track live order fulfillment.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onAskAiCustomer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Ask AI Concierge
            </button>
            <button
              type="button"
              onClick={onSwitchToWorkerJobs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5" />
              Switch to Part-Time Worker Mode
            </button>
          </div>
        </div>

        {/* Mode Tabs + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
            <button
              type="button"
              onClick={() => {
                setCatalogMode('shops');
                setActiveShop(null);
                loadShops(searchQuery, selectedCategory);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                catalogMode === 'shops'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Local Shops
            </button>
            <button
              type="button"
              onClick={() => {
                setCatalogMode('catalog');
                setActiveShop(null);
                loadCatalogSearch(searchQuery);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                catalogMode === 'catalog'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Products & Services
            </button>
            <button
              type="button"
              onClick={() => {
                setCatalogMode('orders');
                setActiveShop(null);
                loadMyOrders();
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                catalogMode === 'orders'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              My Orders ({myOrders.length})
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex flex-1 max-w-xl gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shops, coffee, design, laptop repair..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              Search
            </button>
          </form>
        </div>

        {catalogMode === 'shops' && !activeShop && (
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  loadShops(searchQuery, cat);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {orderFeedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {orderFeedback}
        </div>
      )}

      {/* Main Content + Persistent Cart Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className={cart.length > 0 ? 'lg:col-span-8 space-y-6' : 'lg:col-span-12 space-y-6'}>
          {/* View A: Shop Detail */}
          {activeShop && (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setActiveShop(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to all shops
              </button>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
                <div className="md:col-span-5 h-56 md:h-auto">
                  <SafeImage
                    src={activeShop.image_url}
                    alt={activeShop.name}
                    fallbackTitle={activeShop.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="md:col-span-7 p-6 space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {activeShop.category} · {activeShop.location}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{activeShop.name}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeShop.description}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {activeShop.address || activeShop.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {activeShop.hours}
                    </span>
                  </div>
                </div>
              </div>

              {/* Products & Services */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Products ({shopProducts.length})
                  </h3>
                  {shopProducts.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No products listed yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {shopProducts.map((p) => (
                        <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}</div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{p.description}</p>
                            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                              ${p.price.toFixed(2)} / {p.unit} · {p.stock} in stock
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={p.stock <= 0}
                            onClick={() =>
                              addToCart({
                                itemType: 'product',
                                itemId: p.id,
                                shopId: activeShop.id,
                                shopName: activeShop.name,
                                name: p.name,
                                unitPrice: p.price,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                          >
                            {p.stock > 0 ? 'Add' : 'Sold out'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Services ({shopServices.length})
                  </h3>
                  {shopServices.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No services listed yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {shopServices.map((sv) => (
                        <div key={sv.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{sv.name}</div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{sv.description}</p>
                            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                              ${sv.price.toFixed(2)} · {sv.duration_minutes} min
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              addToCart({
                                itemType: 'service',
                                itemId: sv.id,
                                shopId: activeShop.id,
                                shopName: activeShop.name,
                                name: sv.name,
                                unitPrice: sv.price,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-600 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 whitespace-nowrap shrink-0"
                          >
                            Book
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Open Jobs at This Shop */}
              {shopJobs.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Open Part-Time Roles at {activeShop.name}
                    </h3>
                    <button
                      type="button"
                      onClick={onSwitchToWorkerJobs}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Apply in Jobs Hub
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {shopJobs.map((j) => (
                      <div key={j.id} className="py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{j.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {j.timings} · {j.work_type}
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                          ${j.pay_rate}/{j.pay_unit === 'hourly' ? 'hr' : j.pay_unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* View B: Shops Directory */}
          {!activeShop && catalogMode === 'shops' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
              {loading ? (
                <div className="col-span-full py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Loading local shops...
                </div>
              ) : shops.length === 0 ? (
                <div className="col-span-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No local shops matched your filters.
                  </p>
                </div>
              ) : (
                shops.map((shop) => (
                  <div
                    key={shop.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                  >
                    <div className="h-48 overflow-hidden">
                      <SafeImage
                        src={shop.image_url}
                        alt={shop.name}
                        fallbackTitle={shop.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-1.5">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {shop.category} · {shop.location}
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{shop.name}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {shop.description}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          {shop.product_count || 0} products · {shop.service_count || 0} services · {shop.open_job_count || 0} jobs
                        </span>
                        <button
                          type="button"
                          onClick={() => openShopDetail(shop.id)}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                        >
                          Explore Shop
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* View C: Cross-Shop Products & Services Search */}
          {!activeShop && catalogMode === 'catalog' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Matching Products ({catalogProducts.length})
                </h2>
                {catalogProducts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No products found.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {catalogProducts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {p.shop_name} · {p.shop_location}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}</div>
                          <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                            ${p.price.toFixed(2)} · {p.stock} left
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={p.stock <= 0}
                          onClick={() =>
                            addToCart({
                              itemType: 'product',
                              itemId: p.id,
                              shopId: p.shop_id,
                              shopName: p.shop_name || 'Shop',
                              name: p.name,
                              unitPrice: p.price,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 whitespace-nowrap"
                        >
                          Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Matching Services ({catalogServices.length})
                </h2>
                {catalogServices.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No services found.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {catalogServices.map((sv) => (
                      <div
                        key={sv.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {sv.shop_name} · {sv.shop_location}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{sv.name}</div>
                          <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                            ${sv.price.toFixed(2)} · {sv.duration_minutes} min
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            addToCart({
                              itemType: 'service',
                              itemId: sv.id,
                              shopId: sv.shop_id,
                              shopName: sv.shop_name || 'Shop',
                              name: sv.name,
                              unitPrice: sv.price,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-600 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 whitespace-nowrap"
                        >
                          Book
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* View D: Customer Order History & Live Status Tracker */}
          {!activeShop && catalogMode === 'orders' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Package className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Order History & Status Tracker
                </h2>
              </div>

              {!user ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Sign in to view your persisted orders and real-time status updates.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    Sign In
                  </button>
                </div>
              ) : myOrders.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
                  You haven’t placed any orders yet. Explore local shops to place your first order.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {myOrders.map((order) => (
                    <div key={order.id} className="py-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Order #{order.id} · {order.shop_name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {new Date(order.created_at + 'Z').toLocaleString()} · {order.delivery_address || 'Local pickup'}
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                            {order.status}
                          </span>
                          <span className="text-sm font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                            ${order.total_amount.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {order.items.map((it) => `${it.quantity}× ${it.item_name} ($${it.subtotal.toFixed(2)})`).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cart Drawer / Column */}
        {cart.length > 0 && (
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 sticky top-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Order Cart ({cart[0].shopName})
              </h3>
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-slate-500 hover:text-red-600"
              >
                Clear
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {cart.map((item) => (
                <div key={`${item.itemType}-${item.itemId}`} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.quantity}× {item.name}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      ${(item.unitPrice * item.quantity).toFixed(2)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.itemType, item.itemId)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Pickup or delivery address"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Order notes (optional)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            {orderError && (
              <p className="text-xs text-red-600 dark:text-red-400">{orderError}</p>
            )}

            <div className="flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-slate-100">
              <span>Total</span>
              <span className="font-mono-tabular">${cartTotal.toFixed(2)}</span>
            </div>

            <button
              type="button"
              disabled={placingOrder}
              onClick={placeOrder}
              className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {placingOrder ? 'Placing Order...' : user ? 'Place Order' : 'Sign In to Place Order'}
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
