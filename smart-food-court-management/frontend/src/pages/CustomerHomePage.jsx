import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Search, ShoppingBag, Star, Store } from 'lucide-react';
import CustomerLayout from '../layouts/CustomerLayout';
import FoodDetailModal from '../components/FoodDetailModal';
import { EmptyState, LoadingState } from '../components/CommonUI';
import { publicApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

const FALLBACK_FOOD =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80';

export default function CustomerHomePage() {
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const [vendors, setVendors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [search, setSearch] = useState('');
  const [selectedVendor, setSelectedVendor] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [vegOnly, setVegOnly] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [addingId, setAddingId] = useState(null);

  useEffect(() => {
    const loadInitial = async () => {
      setLoading(true);
      try {
        const [vRes, cRes, mRes] = await Promise.all([
          publicApi.listVendors(),
          publicApi.listCategories(),
          publicApi.listMenu(),
        ]);
        setVendors(vRes.data || []);
        setCategories(cRes.data || []);
        setMenuItems(mRes.data || []);
      } catch (err) {
        setError(err.message || 'Failed to load food court data');
      } finally {
        setLoading(false);
      }
    };
    loadInitial();
  }, []);

  useEffect(() => {
    const fetchFiltered = async () => {
      try {
        const params = {};
        if (search.trim()) params.search = search.trim();
        if (selectedVendor) params.vendor_id = selectedVendor;
        if (selectedCategory) params.category_id = selectedCategory;
        if (vegOnly) params.is_veg = 'true';
        const res = await publicApi.listMenu(params);
        setMenuItems(res.data || []);
      } catch (err) {
        setError(err.message || 'Filter request failed');
      }
    };
    fetchFiltered();
  }, [search, selectedVendor, selectedCategory, vegOnly]);

  const handleAdd = async (menuItemId, quantity = 1, notes = '') => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'CUSTOMER') {
      setError('Only customer accounts can add items to cart.');
      return;
    }
    setAddingId(menuItemId);
    setError('');
    try {
      await addToCart(menuItemId, quantity, notes);
      setToast('Added to cart!');
      setDetailItem(null);
      setTimeout(() => setToast(''), 2500);
    } catch (err) {
      setError(err.message || 'Could not add item to cart');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <CustomerLayout>
      <div className="container">
        <section className="hero-banner">
          <div style={{ maxWidth: 640 }}>
            <span className="badge" style={{ background: 'rgba(249,115,22,0.2)', color: '#fdba74', marginBottom: '0.65rem' }}>
              Multi-Vendor Digital Food Court
            </span>
            <h1 style={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1.2, marginBottom: '0.65rem' }}>
              Order from Multiple Stalls in One Seamless Checkout
            </h1>
            <p style={{ color: '#cbd5e1', fontSize: '0.96rem' }}>
              Mix pizza from Pizza Corner, burgers from Burger House, and fresh juices from Juice World — pay once and track every stall live.
            </p>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 14,
              padding: '1rem 1.25rem',
              minWidth: 230,
            }}
          >
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700 }}>
              Active Stalls Open
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--orange-500)' }}>
              {vendors.filter((v) => v.is_open).length} / {vendors.length}
            </div>
            <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>Live pickup token tracking</div>
          </div>
        </section>

        {error && <div className="alert alert-error">{error}</div>}
        {toast && <div className="alert alert-success">{toast}</div>}

        {/* Vendor Strip */}
        <section style={{ marginBottom: '1.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Food Court Vendors</h2>
            {selectedVendor && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedVendor('')}>
                Show All Vendors
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
            {vendors.map((v) => {
              const active = String(selectedVendor) === String(v.id);
              return (
                <div
                  key={v.id}
                  onClick={() => setSelectedVendor(active ? '' : String(v.id))}
                  className="card card-hover"
                  style={{
                    cursor: 'pointer',
                    borderColor: active ? 'var(--orange-500)' : 'var(--border-light)',
                    borderWidth: active ? 2 : 1,
                    padding: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--orange-600)' }}>
                        STALL {v.stall_number}
                      </span>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>{v.name}</h3>
                      <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>{v.cuisine_type}</p>
                    </div>
                    <span className={`badge ${v.is_open ? 'badge-approved' : 'badge-cancelled'}`}>
                      {v.is_open ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '1rem', marginTop: '0.75rem', fontSize: '0.8rem', color: 'var(--navy-600)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Star size={14} color="#f59e0b" fill="#f59e0b" /> {v.rating}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={14} /> {v.prep_time_mins} mins
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Store size={14} /> {v.menu_count ?? 0} items
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Search & Filters */}
        <section className="card" style={{ marginBottom: '1.5rem', padding: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={17} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--slate-400)' }} />
              <input
                type="text"
                className="form-control"
                style={{ width: '100%', paddingLeft: 38 }}
                placeholder="Search dishes, cuisines, or vendors..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="form-control"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ minWidth: 190 }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>
              <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
              Veg Only
            </label>
          </div>
        </section>

        {/* Menu Grid */}
        {loading ? (
          <LoadingState message="Loading food court menus..." />
        ) : menuItems.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="No dishes match your filters"
            description="Try clearing your search or selecting another food court stall."
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('');
                  setSelectedVendor('');
                  setVegOnly(false);
                }}
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="grid-cards">
            {menuItems.map((item) => (
              <article key={item.id} className="food-card">
                <img
                  src={item.image_url || FALLBACK_FOOD}
                  alt={item.name}
                  className="food-card-img"
                  onClick={() => setDetailItem(item)}
                  style={{ cursor: 'pointer' }}
                />
                <div className="food-card-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 600, color: 'var(--orange-600)' }}>
                      <span className={`veg-dot ${item.is_veg ? '' : 'non-veg'}`} />
                      {item.vendor_name}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>{item.category_name}</span>
                  </div>

                  <h3
                    style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.35rem', cursor: 'pointer' }}
                    onClick={() => setDetailItem(item)}
                  >
                    {item.name}
                  </h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--slate-500)', flex: 1, marginBottom: '0.9rem' }}>
                    {item.description}
                  </p>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>₹{Number(item.price).toFixed(2)}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--slate-500)' }}>~{item.prep_time_mins} mins</div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetailItem(item)}>
                        Details
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={addingId === item.id || !item.is_available || !item.vendor_is_open}
                        onClick={() => handleAdd(item.id, 1)}
                      >
                        {addingId === item.id ? 'Adding...' : 'Add +'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <FoodDetailModal
        item={detailItem}
        onClose={() => setDetailItem(null)}
        onAddToCart={handleAdd}
        adding={addingId === detailItem?.id}
      />
    </CustomerLayout>
  );
}
