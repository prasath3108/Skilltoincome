import { useEffect, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Check,
  Package,
  Plus,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  JobApplication,
  JobPosting,
  Order,
  Product,
  ServiceItem,
  Shop,
  User,
  WorkSchedule,
} from '../types';

interface BusinessHubViewProps {
  user: User | null;
  onRequireAuth: () => void;
  onUserUpdated: (user: User) => void;
  onAskAiBusiness: () => void;
}

export function BusinessHubView({
  user,
  onRequireAuth,
  onUserUpdated,
  onAskAiBusiness,
}: BusinessHubViewProps) {
  const [activeTab, setActiveTab] = useState<'shops' | 'catalog' | 'orders' | 'jobs' | 'workers'>('shops');
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Shop form
  const [shopName, setShopName] = useState('');
  const [shopCategory, setShopCategory] = useState('Cafe & Bakery');
  const [shopLocation, setShopLocation] = useState('Downtown East');
  const [shopAddress, setShopAddress] = useState('');
  const [shopHours, setShopHours] = useState('08:00 - 18:00');
  const [shopDescription, setShopDescription] = useState('');

  // New Product form
  const [selectedShopId, setSelectedShopId] = useState<number>(0);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('General');
  const [prodPrice, setProdPrice] = useState('15.00');
  const [prodStock, setProdStock] = useState('20');
  const [prodDesc, setProdDesc] = useState('');

  // New Service form
  const [svcName, setSvcName] = useState('');
  const [svcPrice, setSvcPrice] = useState('45.00');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcDesc, setSvcDesc] = useState('');

  // New Job form
  const [jobShopId, setJobShopId] = useState<number>(0);
  const [jobTitle, setJobTitle] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [jobPayRate, setJobPayRate] = useState('22');
  const [jobPayUnit, setJobPayUnit] = useState<'hourly' | 'daily' | 'project'>('hourly');
  const [jobTimings, setJobTimings] = useState('Weekends 09:00 - 14:00');
  const [jobSkills, setJobSkills] = useState('');
  const [jobRequirements, setJobRequirements] = useState('');
  const [jobWorkType, setJobWorkType] = useState<'on-site' | 'remote' | 'hybrid'>('on-site');

  const loadDashboard = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        shops: Shop[];
        products: Product[];
        services: ServiceItem[];
        orders: Order[];
        jobs: JobPosting[];
        applications: JobApplication[];
        schedules: WorkSchedule[];
      }>('/api/business/dashboard');
      setShops(res.shops);
      setProducts(res.products);
      setServices(res.services);
      setOrders(res.orders);
      setJobs(res.jobs);
      setApplications(res.applications);
      setSchedules(res.schedules);
      if (res.shops.length > 0) {
        setSelectedShopId((prev) => prev || res.shops[0].id);
        setJobShopId((prev) => prev || res.shops[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load business dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadDashboard();
    }
  }, [user]);

  const enableBusinessRole = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await apiFetch<{ user: User }>('/api/auth/roles/enable', {
      method: 'POST',
      body: JSON.stringify({ role: 'business_owner' }),
    });
    onUserUpdated(res.user);
    await loadDashboard();
  };

  const handleCreateShop = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ shop: Shop; user: User }>('/api/business/shops', {
        method: 'POST',
        body: JSON.stringify({
          name: shopName,
          category: shopCategory,
          location: shopLocation,
          address: shopAddress,
          hours: shopHours,
          description: shopDescription,
        }),
      });
      onUserUpdated(res.user);
      setShopName('');
      setShopDescription('');
      setShopAddress('');
      setSelectedShopId(res.shop.id);
      setJobShopId(res.shop.id);
      setFeedback(`Shop "${res.shop.name}" created and live in the Marketplace.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create shop.');
    }
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedShopId) return;
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/business/shops/${selectedShopId}/products`, {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          category: prodCategory,
          price: Number(prodPrice),
          stock: Number(prodStock),
          description: prodDesc,
        }),
      });
      setProdName('');
      setProdDesc('');
      setFeedback('Product added to shop inventory.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add product.');
    }
  };

  const handleUpdateStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    await apiFetch(`/api/business/products/${product.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: nextStock }),
    });
    await loadDashboard();
  };

  const handleAddService = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedShopId) return;
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/business/shops/${selectedShopId}/services`, {
        method: 'POST',
        body: JSON.stringify({
          name: svcName,
          price: Number(svcPrice),
          durationMinutes: Number(svcDuration),
          description: svcDesc,
        }),
      });
      setSvcName('');
      setSvcDesc('');
      setFeedback('Service added to shop catalog.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add service.');
    }
  };

  const handleOrderStatus = async (orderId: number, status: string) => {
    await apiFetch(`/api/business/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setFeedback(`Order #${orderId} updated to "${status}". Customer notified.`);
    await loadDashboard();
  };

  const handlePostJob = async (e: FormEvent) => {
    e.preventDefault();
    if (!jobShopId) return;
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/business/jobs', {
        method: 'POST',
        body: JSON.stringify({
          shopId: jobShopId,
          title: jobTitle,
          description: jobDesc,
          payRate: Number(jobPayRate),
          payUnit: jobPayUnit,
          timings: jobTimings,
          requiredSkills: jobSkills,
          requirements: jobRequirements,
          workType: jobWorkType,
        }),
      });
      setJobTitle('');
      setJobDesc('');
      setJobSkills('');
      setJobRequirements('');
      setFeedback('Part-time job posted and indexed for AI matching.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post job.');
    }
  };

  const handleApplicationDecision = async (applicationId: number, status: 'shortlisted' | 'accepted' | 'rejected') => {
    await apiFetch(`/api/business/applications/${applicationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setFeedback(
      status === 'accepted'
        ? 'Applicant accepted and scheduled in Hired Workers.'
        : `Application marked as ${status}.`
    );
    await loadDashboard();
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
        <Store className="w-10 h-10 mx-auto text-indigo-600 dark:text-indigo-400" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Business Owner Hub
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in or register as a business owner to launch your shop, manage products & orders, post part-time jobs, and hire local workers.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Sign In / Register Business Account
        </button>
      </div>
    );
  }

  const isOwner = user.roles.includes('business_owner');
  if (!isOwner && shops.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
        <Store className="w-10 h-10 mx-auto text-indigo-600 dark:text-indigo-400" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Activate Business Owner Tools
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Enable the Business Owner role on your account ({user.email}) to register shops, receive customer orders, and hire part-time workers.
        </p>
        <button
          type="button"
          onClick={enableBusinessRole}
          className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Enable Business Owner Role
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Business Owner Operations Hub
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Manage your shops, inventory, customer orders, part-time job postings, and hired workers.
            </p>
          </div>
          <button
            type="button"
            onClick={onAskAiBusiness}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask AI Business Advisor
          </button>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {[
            { id: 'shops', label: `Shops (${shops.length})` },
            { id: 'catalog', label: `Inventory (${products.length + services.length})` },
            { id: 'orders', label: `Orders (${orders.length})` },
            { id: 'jobs', label: `Jobs & Applicants (${applications.length})` },
            { id: 'workers', label: `Hired Workers (${schedules.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Refreshing business records...</p>
      )}

      {/* TAB 1: Shops */}
      {activeTab === 'shops' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateShop}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Create New Shop
            </h2>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="Shop Name (e.g. Oakwood Artisanal Bakery)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={shopCategory}
                onChange={(e) => setShopCategory(e.target.value)}
                placeholder="Category"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                required
                value={shopLocation}
                onChange={(e) => setShopLocation(e.target.value)}
                placeholder="Neighborhood"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                placeholder="Street address"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={shopHours}
                onChange={(e) => setShopHours(e.target.value)}
                placeholder="08:00 - 18:00"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <textarea
              rows={3}
              value={shopDescription}
              onChange={(e) => setShopDescription(e.target.value)}
              placeholder="Describe your products, craft, or local services..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Launch Shop Profile
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Registered Shops
            </h2>
            {shops.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create your first shop on the left to start listing products, services, and part-time jobs.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {shops.map((s) => (
                  <div key={s.id} className="py-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{s.name}</h3>
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        {s.is_active ? 'Active in Marketplace' : 'Paused'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {s.category} · {s.location} · {s.hours}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{s.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Products & Services Inventory */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {shops.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs text-slate-500">
              Create a shop first to add products and services.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <form
                  onSubmit={handleAddProduct}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Add Product</h2>
                  <select
                    value={selectedShopId}
                    onChange={(e) => setSelectedShopId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Product Name"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      placeholder="Category"
                      className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      placeholder="Price"
                      className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      min="0"
                      required
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      placeholder="Stock"
                      className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <input
                    type="text"
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="Short product description"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    Add Product to Inventory
                  </button>
                </form>

                <form
                  onSubmit={handleAddService}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Add Service</h2>
                  <select
                    value={selectedShopId}
                    onChange={(e) => setSelectedShopId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    placeholder="Service Name"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={svcPrice}
                      onChange={(e) => setSvcPrice(e.target.value)}
                      placeholder="Price ($)"
                      className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      min="15"
                      required
                      value={svcDuration}
                      onChange={(e) => setSvcDuration(e.target.value)}
                      placeholder="Minutes"
                      className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <input
                    type="text"
                    value={svcDesc}
                    onChange={(e) => setSvcDesc(e.target.value)}
                    placeholder="Service description"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg text-xs font-semibold border border-indigo-600 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                  >
                    Add Service
                  </button>
                </form>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Product Inventory ({products.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {products.map((p) => (
                    <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{p.name}</div>
                        <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          ${p.price.toFixed(2)} · Stock: {p.stock} {p.unit}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateStock(p, -1)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateStock(p, 5)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          +5 Stock
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: Customer Orders Queue */}
      {activeTab === 'orders' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Package className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Incoming Customer Orders ({orders.length})
          </h2>
          {orders.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No customer orders received yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {orders.map((ord) => (
                <div key={ord.id} className="py-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Order #{ord.id} · {ord.customer_name} ({ord.shop_name})
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {ord.customer_email} · {ord.delivery_address || 'Pickup'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                        {ord.status}
                      </span>
                      <span className="text-sm font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                        ${ord.total_amount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {ord.items.map((it) => `${it.quantity}× ${it.item_name}`).join(' · ')}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {['accepted', 'preparing', 'ready', 'completed', 'rejected'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={ord.status === st}
                        onClick={() => handleOrderStatus(ord.id, st)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                          ord.status === st
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        Mark {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Part-Time Jobs & Applicants */}
      {activeTab === 'jobs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handlePostJob}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Post Part-Time Job Vacancy
            </h2>
            <select
              value={jobShopId}
              onChange={(e) => setJobShopId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Job Title (e.g. Part-Time Social Media Designer)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <textarea
              rows={3}
              required
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Job description & daily responsibilities..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min="1"
                required
                value={jobPayRate}
                onChange={(e) => setJobPayRate(e.target.value)}
                placeholder="Pay $"
                className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <select
                value={jobPayUnit}
                onChange={(e) => setJobPayUnit(e.target.value as 'hourly' | 'daily' | 'project')}
                className="px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="hourly">/ hour</option>
                <option value="daily">/ day</option>
                <option value="project">/ project</option>
              </select>
              <select
                value={jobWorkType}
                onChange={(e) => setJobWorkType(e.target.value as 'on-site' | 'remote' | 'hybrid')}
                className="px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="on-site">On-site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={jobTimings}
              onChange={(e) => setJobTimings(e.target.value)}
              placeholder="Timings (e.g. Weekdays 14:00-18:00)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={jobSkills}
              onChange={(e) => setJobSkills(e.target.value)}
              placeholder="Required skills (e.g. Canva, Graphic Design, Social Media)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={jobRequirements}
              onChange={(e) => setJobRequirements(e.target.value)}
              placeholder="Additional requirements"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Publish Part-Time Job
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Job Applicants ({applications.length})
              </h2>
              {applications.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No applications received yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {applications.map((app) => (
                    <div key={app.id} className="py-4 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {app.worker_name} · <span className="font-normal text-slate-600 dark:text-slate-400">{app.job_title}</span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {app.worker_headline || 'Applicant'} · Skills: {app.worker_skills || 'Not specified'}
                          </div>
                        </div>
                        <span className="text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                          {app.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{app.cover_note}</p>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Availability: {app.availability_note || app.availability_days || 'Flexible'}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleApplicationDecision(app.id, 'shortlisted')}
                          className="px-3 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Shortlist
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplicationDecision(app.id, 'accepted')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <Check className="w-3 h-3" />
                          Accept & Hire
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplicationDecision(app.id, 'rejected')}
                          className="px-3 py-1 rounded-md text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active Job Postings ({jobs.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((j) => (
                  <div key={j.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{j.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {j.shop_name} · ${j.pay_rate}/{j.pay_unit} · {j.timings}
                      </div>
                    </div>
                    <span className="text-xs uppercase font-medium text-emerald-700 dark:text-emerald-400">
                      {j.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Hired Workers */}
      {activeTab === 'workers' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Hired Part-Time Workers & Shifts ({schedules.length})
          </h2>
          {schedules.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Accept an applicant in the Jobs & Applicants tab to assign shifts and manage hired workers.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {schedules.map((sc) => (
                <div key={sc.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {sc.worker_name} — {sc.role_title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {sc.shop_name} · {sc.shift_day} · {sc.shift_time}
                    </div>
                  </div>
                  <span className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                    {sc.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
