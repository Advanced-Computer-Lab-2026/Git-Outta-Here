import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { foodOrderService } from '../../services/foodOrderService';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import friendsImg from '../../assets/images/friends2.png';
import laromaImg from '../../assets/images/laroma4.png';
import mulliriImg from '../../assets/images/mulliri2.png';
import tbsImg from '../../assets/images/tbs2.png';
import './FoodOrdersPage.css';

const CATEGORIES = ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'];

const formatCategory = (cat) =>
  cat ? cat.charAt(0).toUpperCase() + cat.slice(1).toLowerCase() : '';

const OUTLET_IMAGES = {
  friends: friendsImg,
  laroma: laromaImg,
  'l-aroma': laromaImg,
  'l aroma': laromaImg,
  "l'aroma": laromaImg,
  mulliri: mulliriImg,
  tbs: tbsImg,
  'the bakery shop': tbsImg,
};

const getOutletImage = (outlet) => {
  if (outlet?.imageUrl) return outlet.imageUrl;
  if (outlet?.image) return outlet.image;
  const key = String(outlet?.name || '').trim().toLowerCase();
  if (OUTLET_IMAGES[key]) return OUTLET_IMAGES[key];
  const matchedKey = Object.keys(OUTLET_IMAGES).find((k) => key.includes(k));
  return matchedKey ? OUTLET_IMAGES[matchedKey] : tbsImg;
};

const formatEgp = (amount) => `EGP ${Number(amount || 0).toFixed(2)}`;

export default function AdvisorOutletMenuPage() {
  const { outletId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const initialOutlet = location.state?.outlet || null;
  const [outlet, setOutlet] = useState(initialOutlet);
  const [loading, setLoading] = useState(!initialOutlet);
  const [error, setError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        if (!initialOutlet) setLoading(true);
        setError('');
        const res = await foodOrderService.getOutletMenu(outletId);
        if (ignore) return;
        const data = res?.data?.data || res?.data || null;
        if (data) setOutlet(data);
      } catch (err) {
        if (!ignore && !initialOutlet) {
          setError(err.response?.data?.message || err.message || 'Could not load outlet menu.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    })();

    return () => {
      ignore = true;
    };
  }, [outletId, initialOutlet]);

  const filteredItems = useMemo(() => {
    const items = outlet?.menuItems || [];
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat =
        categoryFilter === 'ALL' ||
        String(item.category || '').toUpperCase() === categoryFilter;
      const matchesSearch =
        !q ||
        (item.name || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [outlet, categoryFilter, searchTerm]);

  const columns = [
    {
      title: 'Item',
      key: 'name',
      render: (_, item) => (
        <div>
          <div className="food-orders-page__item-title">{item.name}</div>
          {item.description && (
            <div className="food-orders-page__item-desc">{item.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Category',
      key: 'category',
      nowrap: true,
      render: (_, item) => formatCategory(item.category) || '—',
    },
    {
      title: 'Prep',
      key: 'prepTimeMinutes',
      nowrap: true,
      render: (_, item) => `${item.prepTimeMinutes || 10} min`,
    },
    {
      title: 'Price',
      key: 'price',
      nowrap: true,
      render: (_, item) => formatEgp(item.price),
    },
    {
      title: 'Availability',
      key: 'isAvailable',
      nowrap: true,
      render: (_, item) => (
        <span
          className={`food-orders-page__status ${
            item.isAvailable
              ? 'food-orders-page__status--open'
              : 'food-orders-page__status--closed'
          }`}
        >
          <span aria-hidden="true" />
          {item.isAvailable ? 'Available' : 'Sold Out'}
        </span>
      ),
    },
  ];

  return (
    <div className="food-orders-page">
      <div className="food-orders-page__card">
        <div className="food-orders-page__progress-top">
          <div>
            <div className="food-orders-page__eyebrow">Outlet Menu</div>
            <h3 className="food-orders-page__title">{outlet?.name || 'Campus Outlet'}</h3>
            {outlet && (
              <span className="food-orders-page__subtitle">
                {outlet.location || 'Campus'} · {outlet.operatingHours || 'Hours vary'} ·{' '}
                {outlet.supportsDelivery ? 'Delivery & Pickup' : 'Pickup Only'}
              </span>
            )}
          </div>

          <div className="food-orders-page__actions">
            {outlet && (
              <span
                className={`food-orders-page__status ${
                  outlet.isOpen
                    ? 'food-orders-page__status--open'
                    : 'food-orders-page__status--closed'
                }`}
              >
                <span aria-hidden="true" />
                {outlet.isOpen ? 'Open' : 'Closed'}
              </span>
            )}

            <button
              type="button"
              className="food-orders-page__btn food-orders-page__btn--primary"
              disabled={!outlet?._id && !outletId}
              onClick={() =>
                navigate('/advisor/food-orders?step=menu', {
                  state: { outletId: outlet?._id || outletId, outlet },
                })
              }
            >
              Proceed to Order →
            </button>
          </div>
        </div>

        {outlet && (
          <div
            className="food-orders-page__outlet-media"
            style={{ marginTop: 16, height: 190, borderRadius: 8, border: '1px solid #e6dfcc' }}
          >
            <img
              src={getOutletImage(outlet)}
              alt={outlet.name || 'Campus food outlet'}
              className="food-orders-page__outlet-img"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="food-orders-page__state food-orders-page__state--error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="food-orders-page__state">Loading menu…</div>
      ) : (
        <div className="food-orders-page__card">
          <div className="food-orders-page__section-header">
            <div>
              <h3 className="food-orders-page__title">Menu ({filteredItems.length})</h3>
              <span className="food-orders-page__subtitle">
                Browse available dishes, prep times, and prices.
              </span>
            </div>
          </div>

          <div className="food-orders-page__menu-toolbar">
            <div className="food-orders-page__filter-field food-orders-page__menu-search">
              <SearchBar
                id="outlet-standalone-menu-search"
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Search dishes by name or description…"
              />
            </div>

            <div
              className="food-orders-page__chips"
              role="tablist"
              aria-label="Filter menu by food category"
            >
              {['ALL', ...CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === cat}
                  className={`food-orders-page__chip${categoryFilter === cat ? ' is-active' : ''}`}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat === 'ALL' ? 'All' : formatCategory(cat)}
                </button>
              ))}
            </div>
          </div>

          <Table
            columns={columns}
            data={filteredItems}
            keyField="_id"
            emptyMessage="No menu items match the current filter."
          />
        </div>
      )}
    </div>
  );
}