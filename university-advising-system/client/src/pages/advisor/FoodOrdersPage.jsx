import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { foodOrderService } from '../../services/foodOrderService';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import Modal from '../../components/common/Modal/Modal';
import { useToast } from '../../context/ToastContext';
import friendsImg from '../../assets/images/friends3.png';
import laromaImg from '../../assets/images/laroma4.png';
import mulliriImg from '../../assets/images/mulliri2.png';
import tbsImg from '../../assets/images/tbs2.png';
import './FoodOrdersPage.css';

const STEPS = [
  { key: 'outlet', number: 1, title: 'Select Outlet' },
  { key: 'menu', number: 2, title: 'Menu & Items' },
  { key: 'checkout', number: 3, title: 'Fulfillment & Payment' },
];

const CATEGORIES = ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'];

const STATUS_FILTERS = [
  { label: 'All Outlets', value: 'all' },
  { label: 'Open Now', value: 'open' },
  { label: 'Closed', value: 'closed' },
];

const FULFILLMENT_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Delivery Available', value: 'delivery' },
  { label: 'Pickup Only', value: 'pickup' },
];

const PAYMENT_OPTIONS = [
  { label: 'Card (Stripe Checkout)', value: 'STRIPE' },
  { label: 'Cash', value: 'CASH' },
];

const OUTLET_IMAGES = {
  friends: friendsImg,
  laroma: laromaImg,
  'l-aroma': laromaImg,
  'l aroma': laromaImg,
  "la aroma": laromaImg,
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

const formatCategory = (cat) =>
  cat ? cat.charAt(0).toUpperCase() + cat.slice(1).toLowerCase() : '';

function MenuLineIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      <line x1="9" y1="7" x2="16" y2="7" />
      <line x1="9" y1="11" x2="14" y2="11" />
    </svg>
  );
}

export default function AdvisorFoodOrdersPage() {
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const stepParam = searchParams.get('step');
  const currentStepIndex = useMemo(() => {
    const idx = STEPS.findIndex((s) => s.key === stepParam);
    return idx >= 0 ? idx : 0;
  }, [stepParam]);
  const currentStep = STEPS[currentStepIndex];

  const [outlets, setOutlets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Active outlet & cart state
  const [selectedOutletId, setSelectedOutletId] = useState(null);
  const [cart, setCart] = useState({}); // { [menuItemId]: quantity }
  const [orderType, setOrderType] = useState('PICKUP'); // 'PICKUP' | 'DELIVERY'
  const [paymentMethod, setPaymentMethod] = useState('STRIPE'); // 'STRIPE' | 'CASH'
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [stepReadyForSubmit, setStepReadyForSubmit] = useState(false);

  // Latest created / confirmed order receipt modal
  const [activeOrder, setActiveOrder] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [confirmingSession, setConfirmingSession] = useState(false);

  useEffect(() => {
    if (currentStepIndex === STEPS.length - 1) {
      const timer = setTimeout(() => setStepReadyForSubmit(true), 0);
      return () => clearTimeout(timer);
    }
    setStepReadyForSubmit(false);
    return undefined;
  }, [currentStepIndex]);

  const goToStep = (index) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, index));
    const nextKey = STEPS[clamped].key;
    setSearchParams(nextKey === 'outlet' ? {} : { step: nextKey });
  };

  const loadOutlets = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await foodOrderService.getActiveOutlets();
      const list = Array.isArray(res?.data?.data)
        ? res.data.data
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setOutlets(list);
      if (list.length > 0) {
        setSelectedOutletId((prev) => prev || list[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load campus food outlets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOutlets();
  }, []);

  // Confirm Stripe Checkout when returning with ?food_stripe_session=... or ?session_id=...
  useEffect(() => {
    const sessionId = searchParams.get('food_stripe_session') || searchParams.get('session_id');
    const cancelled =
      searchParams.get('food_stripe_cancelled') === '1' ||
      searchParams.get('checkout_cancelled') === '1';

    if (cancelled) {
      showError(
        'Stripe checkout was cancelled. You can retry payment from your order summary.',
        'Payment cancelled'
      );
      setSearchParams({}, { replace: true });
      return;
    }

    if (!sessionId) return;

    let ignore = false;
    (async () => {
      try {
        setConfirmingSession(true);
        const res = await foodOrderService.confirmCheckoutSession(sessionId);
        if (ignore) return;
        const confirmedOrder = res?.data?.data?.order || res?.data?.order || res?.data || null;
        // if (confirmedOrder) {
        //   setActiveOrder(confirmedOrder);
        // }
        if (confirmedOrder) {
          setActiveOrder(confirmedOrder);
          const items = (confirmedOrder.items || []).map((item) => {
            const quantity = Number(item.quantity || 1);
            const unitPrice = Number(item.price ?? item.unitPrice ?? 0);
            const lineTotal = Number(item.subtotal ?? unitPrice * quantity);
            return {
              menuItemId: item.menuItemId || item._id,
              name: item.name,
              quantity,
              unitPrice,
              lineTotal,
            };
          });
          setReceiptOrder({
            ...confirmedOrder,
            outletName:
              confirmedOrder.outlet?.name ||
              selectedOutlet?.name ||
              'Campus Food Outlet',
            fulfillmentType: confirmedOrder.fulfillmentType || orderType,
            deliveryLocation: confirmedOrder.deliveryLocation || '',
            items,
            totalAmount: Number(
              confirmedOrder.totalAmount ??
                items.reduce((sum, line) => sum + line.lineTotal, 0)
            ),
          });
        }
        showSuccess('Your food order payment was confirmed.', 'Payment confirmed');
      } catch (err) {
        if (!ignore) {
          showError(
            err.response?.data?.message || err.message || 'Could not confirm Stripe checkout session.',
            'Confirmation failed'
          );
        }
      } finally {
        if (!ignore) {
          setConfirmingSession(false);
          setSearchParams({}, { replace: true });
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [searchParams, setSearchParams, showError, showSuccess]);

  const selectedOutlet = useMemo(
    () => outlets.find((o) => String(o._id) === String(selectedOutletId)) || null,
    [outlets, selectedOutletId]
  );

  const fulfillmentOptions = useMemo(() => {
    const opts = [{ label: 'Pickup at Outlet', value: 'PICKUP' }];
    if (selectedOutlet?.supportsDelivery) {
      opts.push({ label: 'Campus Delivery', value: 'DELIVERY' });
    }
    return opts;
  }, [selectedOutlet]);

  // Guard URL jumps to later steps if no outlet is selected yet
  useEffect(() => {
    if (loading) return;
    if (currentStepIndex >= 1 && !selectedOutlet) {
      setSearchParams({}, { replace: true });
    }
  }, [loading, currentStepIndex, selectedOutlet, setSearchParams]);

  const handleSelectOutlet = (outlet) => {
    if (String(outlet._id) !== String(selectedOutletId)) {
      setSelectedOutletId(outlet._id);
      setCart({});
      setCategoryFilter('ALL');
      if (!outlet.supportsDelivery) {
        setOrderType('PICKUP');
      }
    }
  };

  const handleViewOutletMenu = (e, outlet) => {
    e.stopPropagation();
    if (outlet?.menuUrl) {
      window.location.assign(outlet.menuUrl);
      return;
    }
    navigate(`/advisor/food-orders/outlets/${outlet._id}/menu`, { state: { outlet } });
  };

  const updateQty = (itemId, delta) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[itemId] || 0) + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: nextQty };
    });
  };

  const allMenuItems = selectedOutlet?.menuItems || [];

  const visibleMenuItems = useMemo(() => {
    if (categoryFilter === 'ALL') return allMenuItems;
    return allMenuItems.filter(
      (item) => String(item.category || '').toUpperCase() === categoryFilter
    );
  }, [allMenuItems, categoryFilter]);

  const cartLines = useMemo(() => {
    return allMenuItems
      .filter((item) => (cart[item._id] || 0) > 0)
      .map((item) => {
        const quantity = cart[item._id];
        const unitPrice = Number(item.price || 0);
        return {
          menuItemId: item._id,
          name: item.name,
          quantity,
          unitPrice,
          subtotal: unitPrice * quantity,
        };
      });
  }, [allMenuItems, cart]);

  const totalItems = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.quantity, 0),
    [cartLines]
  );

  const cartTotal = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.subtotal, 0),
    [cartLines]
  );

  const filteredOutlets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return outlets.filter((outlet) => {
      if (statusFilter === 'open' && !outlet.isOpen) return false;
      if (statusFilter === 'closed' && outlet.isOpen) return false;
      if (fulfillmentFilter === 'delivery' && !outlet.supportsDelivery) return false;
      if (fulfillmentFilter === 'pickup' && outlet.supportsDelivery) return false;
      if (!q) return true;
      return (
        (outlet.name || '').toLowerCase().includes(q) ||
        (outlet.location || '').toLowerCase().includes(q) ||
        (outlet.menuItems || []).some((m) => (m.name || '').toLowerCase().includes(q))
      );
    });
  }, [outlets, searchTerm, statusFilter, fulfillmentFilter]);

  const activeFilterChips = [
    ...(searchTerm.trim() ? [{ key: 'search', label: `Search: ${searchTerm.trim()}` }] : []),
    ...(statusFilter !== 'all'
      ? [
          {
            key: 'status',
            label: `Status: ${STATUS_FILTERS.find((o) => o.value === statusFilter)?.label || statusFilter}`,
          },
        ]
      : []),
    ...(fulfillmentFilter !== 'all'
      ? [
          {
            key: 'fulfillment',
            label: `Fulfillment: ${
              FULFILLMENT_FILTERS.find((o) => o.value === fulfillmentFilter)?.label || fulfillmentFilter
            }`,
          },
        ]
      : []),
  ];

  const clearOutletFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setFulfillmentFilter('all');
  };

  const removeOutletFilterChip = (key) => {
    if (key === 'search') setSearchTerm('');
    if (key === 'status') setStatusFilter('all');
    if (key === 'fulfillment') setFulfillmentFilter('all');
  };

  const canAdvanceFromStep = () => {
    if (currentStepIndex === 0) {
      return Boolean(selectedOutlet && selectedOutlet.isOpen);
    }
    if (currentStepIndex === 1) {
      return Boolean(selectedOutlet && selectedOutlet.isOpen && cartLines.length > 0);
    }
    return false;
  };

  const handleNext = (e) => {
    if (e) e.preventDefault();
    if (currentStepIndex === 0 && !selectedOutlet?.isOpen) {
      showError('Please choose an open campus outlet before continuing.', 'Outlet unavailable');
      return;
    }
    if (currentStepIndex === 1 && cartLines.length === 0) {
      showError('Select at least one menu item before proceeding to fulfillment.', 'Cart empty');
      return;
    }
    goToStep(currentStepIndex + 1);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (currentStepIndex !== STEPS.length - 1 || !stepReadyForSubmit) return;
    if (!selectedOutlet) return;
    if (!selectedOutlet.isOpen) {
      showError(`${selectedOutlet.name} is currently closed for orders.`, 'Outlet closed');
      return;
    }
    if (cartLines.length === 0) {
      showError('Add at least one available menu item before placing an order.', 'Empty order');
      return;
    }
    if (orderType === 'DELIVERY' && !deliveryLocation.trim()) {
      showError('Please enter a campus delivery location.', 'Delivery location required');
      return;
    }

    try {
      setSubmittingOrder(true);
      const res = await foodOrderService.createOrder({
        outletId: selectedOutlet._id,
        fulfillmentType: orderType,
        deliveryLocation: orderType === 'DELIVERY' ? deliveryLocation.trim() : undefined,
        specialInstructions: notes.trim() || undefined,
        paymentMethod,
        items: cartLines.map(({ menuItemId, quantity }) => ({ menuItemId, quantity })),
      });
      const responseData = res?.data?.data || res?.data || {};
      const created = responseData.order || responseData;
      const receiptItems =
        Array.isArray(created.items) && created.items.length > 0
          ? created.items.map((item) => {
              const quantity = Number(item.quantity || 1);
              const unitPrice = Number(item.price ?? item.unitPrice ?? 0);
              const lineTotal = Number(item.subtotal ?? unitPrice * quantity);
              return {
                menuItemId: item.menuItemId || item._id,
                name: item.name,
                quantity,
                unitPrice,
                lineTotal,
              };
            })
          : cartLines.map((line) => ({
              menuItemId: line.menuItemId,
              name: line.name,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              lineTotal: line.subtotal,
            }));
      const receiptTotal = Number(
        created.totalAmount ??
          receiptItems.reduce((sum, line) => sum + line.lineTotal, 0)
      );
      setActiveOrder(created);
      setReceiptOrder({
        ...created,
        outletName: created.outlet?.name || selectedOutlet.name,
        fulfillmentType: created.fulfillmentType || orderType,
        deliveryLocation:
          created.deliveryLocation ||
          (orderType === 'DELIVERY' ? deliveryLocation.trim() : selectedOutlet.location),
        items: receiptItems,
        totalAmount: receiptTotal,
      });
      setCart({});
      setNotes('');

      if (responseData.url || responseData.checkoutUrl) {
        window.location.assign(responseData.url || responseData.checkoutUrl);
        return;
      }

      showSuccess(`Order placed with ${selectedOutlet.name}.`, 'Order created');
      goToStep(0);
    } catch (err) {
      showError(err.response?.data?.message || err.message || 'Could not place order.', 'Order failed');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleStartCheckout = async (order) => {
    if (!order?._id) return;
    try {
      setCheckingOut(true);
      const res = await foodOrderService.createCheckoutSession(order._id);
      const checkoutUrl = res?.data?.data?.url || res?.data?.url;
      if (checkoutUrl) {
        window.location.assign(checkoutUrl);
      } else {
        showError('Stripe checkout URL was not returned by the server.', 'Checkout error');
      }
    } catch (err) {
      showError(
        err.response?.data?.message || err.message || 'Could not start Stripe checkout.',
        'Checkout failed'
      );
    } finally {
      setCheckingOut(false);
    }
  };

  const menuColumns = [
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
    {
      title: 'Quantity',
      key: 'qty',
      nowrap: true,
      render: (_, item) => {
        const qty = cart[item._id] || 0;
        const canOrder = Boolean(selectedOutlet?.isOpen && item.isAvailable);
        return (
          <div className="food-orders-page__qty-box">
            <button
              type="button"
              className="food-orders-page__qty-icon"
              aria-label={`Decrease quantity for ${item.name}`}
              disabled={!canOrder || qty === 0}
              onClick={() => updateQty(item._id, -1)}
            >
              <MinusIcon />
            </button>
            <span className="food-orders-page__qty-val">{qty}</span>
            <button
              type="button"
              className="food-orders-page__qty-icon"
              aria-label={`Increase quantity for ${item.name}`}
              disabled={!canOrder}
              onClick={() => updateQty(item._id, 1)}
            >
              <PlusIcon />
            </button>
          </div>
        );
      },
    },
  ];

  const progressPercent = Math.round(((currentStepIndex + 1) / STEPS.length) * 100);

  function PlusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

  return (
    <div className="food-orders-page">
      {/* Top Step Progress Bar */}
      <div className="food-orders-page__card" aria-label="Order progress">
        <div className="food-orders-page__progress-top">
          <div>
            <div className="food-orders-page__eyebrow">
              Step {currentStep.number} of {STEPS.length}
            </div>
            <h3 className="food-orders-page__title">{currentStep.title}</h3>
          </div>

          <div className="food-orders-page__chips" role="tablist" aria-label="Order steps">
            {STEPS.map((step, idx) => {
              const isCurrent = idx === currentStepIndex;
              const isDone = idx < currentStepIndex;
              return (
                <button
                  key={step.key}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  disabled={idx > currentStepIndex && !canAdvanceFromStep()}
                  className={`food-orders-page__chip${isCurrent ? ' is-active' : ''}`}
                  onClick={() => goToStep(idx)}
                >
                  {step.number}. {step.title}
                  {isDone ? ' ✓' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={currentStep.number}
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-label={`Step ${currentStep.number} of ${STEPS.length}`}
          className="food-orders-page__progress-track"
        >
          <div
            className="food-orders-page__progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {confirmingSession && (
        <div className="food-orders-page__state">Confirming your Stripe checkout session…</div>
      )}

      {error && (
        <div className="food-orders-page__state food-orders-page__state--error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {/* Step 1: Select Outlet */}
      {currentStepIndex === 0 && (
        <>
          <div className="food-orders-page__filters filter-bar" aria-label="Campus food outlet filters">
            <div className="food-orders-page__search food-orders-page__filter-field filter-bar__field filter-bar__field--grow">
              <label htmlFor="advisor-outlet-search">Search Outlets & Menu</label>
              <SearchBar
                id="advisor-outlet-search"
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Outlet name, building location, or dish"
              />
            </div>

            <Filter
              className="food-orders-page__status-filter food-orders-page__filter-field filter-bar__field filter-bar__field--fixed"
              label="Status"
              options={STATUS_FILTERS}
              selected={statusFilter}
              onChange={setStatusFilter}
            />

            <Filter
              className="food-orders-page__fulfillment-filter food-orders-page__filter-field filter-bar__field filter-bar__field--wide"
              label="Fulfillment"
              options={FULFILLMENT_FILTERS}
              selected={fulfillmentFilter}
              onChange={setFulfillmentFilter}
            />
          </div>

          {activeFilterChips.length > 0 && (
            <div className="active-filters">
              {activeFilterChips.map((chip) => (
                <span key={chip.key} className="active-filters__chip">
                  {chip.label}
                  <button
                    type="button"
                    aria-label={`Remove ${chip.label}`}
                    onClick={() => removeOutletFilterChip(chip.key)}
                  >
                    ×
                  </button>
                </span>
              ))}
              <button
                type="button"
                className="active-filters__clear"
                onClick={clearOutletFilters}
              >
                Clear All
              </button>
            </div>
          )}

          {loading ? (
            <div className="food-orders-page__state">Loading active campus food outlets…</div>
          ) : filteredOutlets.length === 0 ? (
            <div className="food-orders-page__state">
              <p>No campus food outlets match the current filters.</p>
            </div>
          ) : (
            <div className="food-orders-page__card">
              <div className="food-orders-page__section-header">
                <div>
                  <h3 className="food-orders-page__title">Active Campus Outlets</h3>
                  <span className="food-orders-page__subtitle">
                    Choose an open outlet to continue to its menu.
                  </span>
                </div>
              </div>

              <div className="food-orders-page__outlet-grid">
                {filteredOutlets.map((outlet) => {
                  const active = String(outlet._id) === String(selectedOutlet?._id);
                  const imgSrc = getOutletImage(outlet);
                  return (
                    <div key={outlet._id} className="food-orders-page__outlet-card-wrap">
                      <button
                        type="button"
                        className="food-orders-page__outlet-menu-btn"
                        title={`View ${outlet.name} menu`}
                        aria-label={`View ${outlet.name} menu`}
                        onClick={(e) => handleViewOutletMenu(e, outlet)}
                      >
                        <MenuLineIcon />
                      </button>

                      <button
                        type="button"
                        className={`food-orders-page__outlet-card${active ? ' is-selected' : ''}`}
                        onClick={() => handleSelectOutlet(outlet)}
                      >
                        <div className="food-orders-page__outlet-media">
                          <img
                            src={imgSrc}
                            alt={outlet.name || 'Campus food outlet'}
                            className="food-orders-page__outlet-img"
                          />
                        </div>

                        <div className="food-orders-page__outlet-body">
                          <div className="food-orders-page__outlet-name">{outlet.name}</div>
                          <div className="food-orders-page__outlet-meta">
                            {outlet.location || 'Campus'} · {outlet.operatingHours || 'Hours vary'}
                          </div>
                          <div className="food-orders-page__outlet-meta">
                            {outlet.supportsDelivery ? 'Delivery & Pickup' : 'Pickup Only'}
                          </div>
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
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Step 2: Menu & Items */}
      {currentStepIndex === 1 && selectedOutlet && (
        <div className="food-orders-page__card">
          <div className="food-orders-page__section-header">
            <div>
              <h3 className="food-orders-page__title">{selectedOutlet.name} — Menu</h3>
              <span className="food-orders-page__subtitle">
                {selectedOutlet.location} · {selectedOutlet.operatingHours || 'Standard hours'} ·{' '}
                {selectedOutlet.isOpen ? 'Open for Ordering' : 'Currently Closed'}
              </span>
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
            columns={menuColumns}
            data={visibleMenuItems}
            keyField="_id"
            emptyMessage={
              categoryFilter === 'ALL'
                ? 'No menu items published for this outlet yet.'
                : `No ${categoryFilter.toLowerCase()} items available in this outlet.`
            }
          />
        </div>
      )}

      {/* Step 3: Fulfillment & Payment */}
      {currentStepIndex === 2 && selectedOutlet && (
        <form
          id="advisor-food-order-form"
          onSubmit={handlePlaceOrder}
          className="food-orders-page__card"
        >
          <div className="food-orders-page__section-header">
            <div>
              <h3 className="food-orders-page__title">
                {selectedOutlet.name} — Fulfillment & Payment
              </h3>
              {/* <span className="food-orders-page__subtitle">
                {totalItems} item(s) selected · Total {formatEgp(cartTotal)}
              </span> */}
            </div>
          </div>

          <div className="food-orders-page__form-grid">
            <Filter
              className="food-orders-page__field2 filter-bar__field"
              label="Fulfillment Type"
              options={fulfillmentOptions}
              selected={orderType}
              onChange={setOrderType}
            />

            <Filter
              className="food-orders-page__field2 filter-bar__field"
              label="Payment Method"
              options={PAYMENT_OPTIONS}
              selected={paymentMethod}
              onChange={setPaymentMethod}
            />

            {orderType === 'DELIVERY' && (
              <div className="food-orders-page__field">
                <label htmlFor="advisor-delivery-location">Delivery Building / Office</label>
                <input
                  id="advisor-delivery-location"
                  type="text"
                  placeholder="e.g. Building C, Room 204"
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  disabled={submittingOrder}
                  required
                />
              </div>
            )}

            <div className="food-orders-page__field">
              <label htmlFor="advisor-order-notes">Notes (Optional)</label>
              <input
                id="advisor-order-notes"
                type="text"
                placeholder="Allergies, utensil requests, etc."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={submittingOrder}
              />
            </div>
          </div>
        </form>
      )}

      {/* Bottom Step Navigation Bar with Arrows */}
      <div className="food-orders-page__card">
        <div className="food-orders-page__footer">
          <span className="food-orders-page__summary">
            {selectedOutlet ? `${selectedOutlet.name} · ` : ''}
            {totalItems} item(s) · {formatEgp(cartTotal)}
          </span>

          <div className="food-orders-page__actions">
            {currentStepIndex > 0
              // <button
              //   key="wizard-back-btn"
              //   type="button"
              //   className="food-orders-page__btn food-orders-page__btn--secondary"
              //   onClick={() => goToStep(currentStepIndex - 1)}
              //   disabled={submittingOrder}
              // >
              //   ← Back
              // </button>
            }

            {currentStepIndex < STEPS.length - 1 ? (
              <button
                key="wizard-next-btn"
                type="button"
                className="food-orders-page__btn food-orders-page__btn--primary"
                onClick={handleNext}
                disabled={
                  loading ||
                  (currentStepIndex === 0 && !selectedOutlet?.isOpen) ||
                  (currentStepIndex === 1 && cartLines.length === 0)
                }
              >
                Next
              </button>
            ) : (
              <button
                key="wizard-submit-btn"
                type="submit"
                form="advisor-food-order-form"
                className="food-orders-page__btn food-orders-page__btn--primary"
                disabled={
                  !stepReadyForSubmit ||
                  submittingOrder ||
                  !selectedOutlet?.isOpen ||
                  cartLines.length === 0
                }
              >
                {submittingOrder ? 'Placing Order…' : 'Place Order'}
              </button>
            )}
          </div>
        </div>
      </div>

      {activeOrder && (
        <Modal
          isOpen={Boolean(activeOrder)}
          onClose={() => {
            setActiveOrder(null);
            setReceiptOrder(null);
          }}
          title={`${receiptOrder.outletName} · ${
            activeOrder.orderNumber || `#${String(activeOrder._id || '').slice(-6).toUpperCase()}`
          }`}
          className="food-orders-page__receipt-modal"
        >
          {(() => {
            const displayOrder = receiptOrder || activeOrder;
            const lines = (displayOrder.items || []).map((item, idx) => {
              const quantity = Number(item.quantity || 1);
              const unitPrice = Number(item.price ?? item.unitPrice ?? 0);
              const lineTotal = Number(item.subtotal ?? item.lineTotal ?? unitPrice * quantity);
              return {
                key: item.menuItemId || item._id || idx,
                name: item.name,
                quantity,
                unitPrice,
                lineTotal,
              };
            });
            const computedTotal = Number(
              displayOrder.totalAmount ??
                lines.reduce((sum, line) => sum + line.lineTotal, 0)
            );
            const outletLabel =
              displayOrder.outletName || displayOrder.outlet?.name || 'Campus Outlet';
            const fulfillmentLabel =
              displayOrder.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup';

            return (
              <div className="food-orders-page__receipt">
                {/* <p className="food-orders-page__receipt-summary">
                  <strong>{outletLabel}</strong>
                  <span aria-hidden="true">·</span>
                  <span>{fulfillmentLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Status: {displayOrder.status || 'PLACED'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Payment: {displayOrder.paymentStatus || 'PENDING'}</span>
                </p> */}

                <div
                  className="food-orders-page__receipt-items"
                  role="region"
                  aria-label="Receipt items"
                >
                  <div className="food-orders-page__receipt-head">
                    <span>Qty</span>
                    <span>Item</span>
                    <span>Unit</span>
                    <span>Subtotal</span>
                  </div>

                  {lines.length === 0 ? (
                    <div className="food-orders-page__receipt-empty">No itemized lines returned.</div>
                  ) : (
                    <ul className="food-orders-page__receipt-list">
                      {lines.map((line) => (
                        <li key={line.key} className="food-orders-page__receipt-item">
                          <span className="food-orders-page__receipt-qty">{line.quantity}×</span>
                          <span className="food-orders-page__receipt-name">{line.name}</span>
                          <span className="food-orders-page__receipt-unit">
                            {formatEgp(line.unitPrice)}
                          </span>
                          <strong className="food-orders-page__receipt-line-total">
                            {formatEgp(line.lineTotal)}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="food-orders-page__receipt-total">
                  <span>Order Total</span>
                  <strong>{formatEgp(computedTotal)}</strong>
                </div>

                <div className="food-orders-page__modal-actions">
                  {/* <button
                    type="button"
                    className="food-orders-page__btn food-orders-page__btn--secondary"
                    onClick={() => {
                      setActiveOrder(null);
                      setReceiptOrder(null);
                    }}
                    disabled={checkingOut}
                  >
                    Close
                  </button> */}
                  {activeOrder.paymentStatus !== 'PAID' && (
                    <button
                      type="button"
                      className="food-orders-page__btn food-orders-page__btn--primary"
                      onClick={() => handleStartCheckout(activeOrder)}
                      disabled={checkingOut}
                    >
                      {checkingOut ? 'Redirecting…' : 'Pay with Card'}
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}