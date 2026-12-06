// import React, { useEffect, useMemo, useState } from 'react';
// import { useSearchParams } from 'react-router-dom';
// import { foodOrderService } from '../../services/foodOrderService';
// import Table from '../../components/common/Table/Table';
// import SearchBar from '../../components/common/SearchBar/SearchBar';
// import Filter from '../../components/common/Filter/Filter';
// import Modal from '../../components/common/Modal/Modal';
// import { useToast } from '../../context/ToastContext';
// import '../administrator/adminOfferings.css';
// import '../administrator/OfferingsPage.css';
// import '../administrator/offeringsTheme.css';

// const CATEGORIES = ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'];

// const STATUS_FILTERS = [
//   { label: 'All Outlets', value: 'all' },
//   { label: 'Open Now', value: 'open' },
//   { label: 'Closed', value: 'closed' },
// ];

// const FULFILLMENT_FILTERS = [
//   { label: 'All', value: 'all' },
//   { label: 'Delivery Available', value: 'delivery' },
//   { label: 'Pickup Only', value: 'pickup' },
// ];

// const formatEgp = (amount) => `EGP ${Number(amount || 0).toFixed(2)}`;

// export default function AdvisorFoodOrdersPage() {
//   const { showSuccess, showError } = useToast();
//   const [searchParams, setSearchParams] = useSearchParams();

//   const [outlets, setOutlets] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState('');

//   const [searchTerm, setSearchTerm] = useState('');
//   const [statusFilter, setStatusFilter] = useState('all');
//   const [fulfillmentFilter, setFulfillmentFilter] = useState('all');
//   const [categoryFilter, setCategoryFilter] = useState('ALL');

//   // Active outlet & cart state
//   const [selectedOutletId, setSelectedOutletId] = useState(null);
//   const [cart, setCart] = useState({}); // { [menuItemId]: quantity }
//   const [orderType, setOrderType] = useState('PICKUP'); // 'PICKUP' | 'DELIVERY'
//   const [paymentMethod, setPaymentMethod] = useState('STRIPE'); // 'STRIPE' | 'GATEWAY' | 'CASH'
//   const [deliveryLocation, setDeliveryLocation] = useState('');
//   const [notes, setNotes] = useState('');
//   const [submittingOrder, setSubmittingOrder] = useState(false);

//   // Latest created / confirmed order receipt modal
//   const [activeOrder, setActiveOrder] = useState(null);
//   const [checkingOut, setCheckingOut] = useState(false);
//   const [confirmingSession, setConfirmingSession] = useState(false);

//   const loadOutlets = async () => {
//     try {
//       setLoading(true);
//       setError('');
//       const res = await foodOrderService.getActiveOutlets();
//       const list = Array.isArray(res?.data?.data)
//         ? res.data.data
//         : Array.isArray(res?.data)
//         ? res.data
//         : [];
//       setOutlets(list);
//       if (list.length > 0) {
//         setSelectedOutletId((prev) => prev || list[0]._id);
//       }
//     } catch (err) {
//       setError(err.response?.data?.message || err.message || 'Could not load campus food outlets.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     loadOutlets();
//   }, []);

//   // Confirm Stripe Checkout when returning with ?food_stripe_session=... or ?session_id=...
//   useEffect(() => {
//     const sessionId = searchParams.get('food_stripe_session') || searchParams.get('session_id');
//     const cancelled =
//       searchParams.get('food_stripe_cancelled') === '1' ||
//       searchParams.get('checkout_cancelled') === '1';

//     if (cancelled) {
//       showError(
//         'Stripe checkout was cancelled. You can retry payment from your order summary.',
//         'Payment cancelled'
//       );
//       setSearchParams({}, { replace: true });
//       return;
//     }

//     if (!sessionId) return;

//     let ignore = false;
//     (async () => {
//       try {
//         setConfirmingSession(true);
//         const res = await foodOrderService.confirmCheckoutSession(sessionId);
//         if (ignore) return;
//         const confirmedOrder = res?.data?.data?.order || res?.data?.order || res?.data || null;
//         if (confirmedOrder) {
//           setActiveOrder(confirmedOrder);
//         }
//         showSuccess('Your food order payment was confirmed.', 'Payment confirmed');
//       } catch (err) {
//         if (!ignore) {
//           showError(
//             err.response?.data?.message || err.message || 'Could not confirm Stripe checkout session.',
//             'Confirmation failed'
//           );
//         }
//       } finally {
//         if (!ignore) {
//           setConfirmingSession(false);
//           setSearchParams({}, { replace: true });
//         }
//       }
//     })();

//     return () => {
//       ignore = true;
//     };
//   }, [searchParams, setSearchParams, showError, showSuccess]);

//   const selectedOutlet = useMemo(
//     () => outlets.find((o) => String(o._id) === String(selectedOutletId)) || null,
//     [outlets, selectedOutletId]
//   );

//   // Reset cart & category filter when switching outlets
//   const handleSelectOutlet = (outlet) => {
//     setSelectedOutletId(outlet._id);
//     setCart({});
//     setCategoryFilter('ALL');
//     if (!outlet.supportsDelivery) {
//       setOrderType('PICKUP');
//     }
//   };

//   const updateQty = (itemId, delta) => {
//     setCart((prev) => {
//       const nextQty = Math.max(0, (prev[itemId] || 0) + delta);
//       if (nextQty === 0) {
//         const copy = { ...prev };
//         delete copy[itemId];
//         return copy;
//       }
//       return { ...prev, [itemId]: nextQty };
//     });
//   };

//   const allMenuItems = selectedOutlet?.menuItems || [];

//   const visibleMenuItems = useMemo(() => {
//     if (categoryFilter === 'ALL') return allMenuItems;
//     return allMenuItems.filter(
//       (item) => String(item.category || '').toUpperCase() === categoryFilter
//     );
//   }, [allMenuItems, categoryFilter]);

//   const cartLines = useMemo(() => {
//     return allMenuItems
//       .filter((item) => (cart[item._id] || 0) > 0)
//       .map((item) => {
//         const quantity = cart[item._id];
//         const unitPrice = Number(item.price || 0);
//         return {
//           menuItemId: item._id,
//           name: item.name,
//           quantity,
//           unitPrice,
//           subtotal: unitPrice * quantity,
//         };
//       });
//   }, [allMenuItems, cart]);

//   const cartTotal = useMemo(
//     () => cartLines.reduce((sum, line) => sum + line.subtotal, 0),
//     [cartLines]
//   );

//   const filteredOutlets = useMemo(() => {
//     const q = searchTerm.trim().toLowerCase();
//     return outlets.filter((outlet) => {
//       if (statusFilter === 'open' && !outlet.isOpen) return false;
//       if (statusFilter === 'closed' && outlet.isOpen) return false;
//       if (fulfillmentFilter === 'delivery' && !outlet.supportsDelivery) return false;
//       if (fulfillmentFilter === 'pickup' && outlet.supportsDelivery) return false;
//       if (!q) return true;
//       return (
//         (outlet.name || '').toLowerCase().includes(q) ||
//         (outlet.location || '').toLowerCase().includes(q) ||
//         (outlet.menuItems || []).some((m) => (m.name || '').toLowerCase().includes(q))
//       );
//     });
//   }, [outlets, searchTerm, statusFilter, fulfillmentFilter]);

//   const handlePlaceOrder = async (e) => {
//     e.preventDefault();
//     if (!selectedOutlet) return;
//     if (!selectedOutlet.isOpen) {
//       showError(`${selectedOutlet.name} is currently closed for orders.`, 'Outlet closed');
//       return;
//     }
//     if (cartLines.length === 0) {
//       showError('Add at least one available menu item before placing an order.', 'Empty order');
//       return;
//     }
//     if (orderType === 'DELIVERY' && !deliveryLocation.trim()) {
//       showError('Please enter a campus delivery location.', 'Delivery location required');
//       return;
//     }

//     try {
//       setSubmittingOrder(true);
//       const res = await foodOrderService.createOrder({
//         outletId: selectedOutlet._id,
//         fulfillmentType: orderType,
//         deliveryLocation: orderType === 'DELIVERY' ? deliveryLocation.trim() : undefined,
//         specialInstructions: notes.trim() || undefined,
//         paymentMethod,
//         items: cartLines.map(({ menuItemId, quantity }) => ({ menuItemId, quantity })),
//       });
//       const responseData = res?.data?.data || res?.data || {};
//       const created = responseData.order || responseData;
//       setActiveOrder(created);
//       setCart({});
//       setNotes('');

//       if (responseData.url || responseData.checkoutUrl) {
//         window.location.assign(responseData.url || responseData.checkoutUrl);
//         return;
//       }

//       showSuccess(`Order placed with ${selectedOutlet.name}.`, 'Order created');
//     } catch (err) {
//       showError(err.response?.data?.message || err.message || 'Could not place order.', 'Order failed');
//     } finally {
//       setSubmittingOrder(false);
//     }
//   };

//   const handleStartCheckout = async (order) => {
//     if (!order?._id) return;
//     try {
//       setCheckingOut(true);
//       const res = await foodOrderService.createCheckoutSession(order._id);
//       const checkoutUrl = res?.data?.data?.url || res?.data?.url;
//       if (checkoutUrl) {
//         window.location.assign(checkoutUrl);
//       } else {
//         showError('Stripe checkout URL was not returned by the server.', 'Checkout error');
//       }
//     } catch (err) {
//       showError(
//         err.response?.data?.message || err.message || 'Could not start Stripe checkout.',
//         'Checkout failed'
//       );
//     } finally {
//       setCheckingOut(false);
//     }
//   };

//   const menuColumns = [
//     {
//       title: 'Item',
//       key: 'name',
//       render: (_, item) => (
//         <div>
//           <div className="admin-offerings__course-code">{item.name}</div>
//           {item.description && (
//             <div className="admin-offerings__course-name">{item.description}</div>
//           )}
//         </div>
//       ),
//     },
//     {
//       title: 'Category',
//       key: 'category',
//       nowrap: true,
//       render: (_, item) => item.category || '—',
//     },
//     {
//       title: 'Prep',
//       key: 'prepTimeMinutes',
//       nowrap: true,
//       render: (_, item) => `${item.prepTimeMinutes || 10} min`,
//     },
//     {
//       title: 'Price',
//       key: 'price',
//       nowrap: true,
//       render: (_, item) => formatEgp(item.price),
//     },
//     {
//       title: 'Availability',
//       key: 'isAvailable',
//       nowrap: true,
//       render: (_, item) => (
//         <span className={`offering-status ${item.isAvailable ? 'is-published' : 'is-draft'}`}>
//           <span aria-hidden="true" />
//           {item.isAvailable ? 'Available' : 'Sold Out'}
//         </span>
//       ),
//     },
//     {
//       title: 'Quantity',
//       key: 'qty',
//       nowrap: true,
//       render: (_, item) => {
//         const qty = cart[item._id] || 0;
//         const canOrder = Boolean(selectedOutlet?.isOpen && item.isAvailable);
//         return (
//           <div className="admin-offerings__row-actions">
//             <button
//               type="button"
//               className="offering-btn offering-btn--cancel"
//               disabled={!canOrder || qty === 0}
//               onClick={() => updateQty(item._id, -1)}
//             >
//               −
//             </button>
//             <span>{qty}</span>
//             <button
//               type="button"
//               className="offering-btn offering-btn--primary"
//               disabled={!canOrder}
//               onClick={() => updateQty(item._id, 1)}
//             >
//               +
//             </button>
//           </div>
//         );
//       },
//     },
//   ];

//   return (
//     <div className="offerings-list">
//       {confirmingSession && (
//         <div className="offering-state">Confirming your Stripe checkout session…</div>
//       )}

//       {error && (
//         <div className="offering-state is-error" role="alert">
//           <p>{error}</p>
//         </div>
//       )}

//       <div className="filter-bar" aria-label="Campus food outlet filters">
//         <div className="filter-bar__field filter-bar__field--grow">
//           <label htmlFor="advisor-outlet-search">Search Outlets & Menu</label>
//           <SearchBar
//             id="advisor-outlet-search"
//             value={searchTerm}
//             onChange={setSearchTerm}
//             placeholder="Outlet name, building location, or dish"
//           />
//         </div>

//         <Filter
//           className="filter-bar__field filter-bar__field--fixed"
//           label="Status"
//           options={STATUS_FILTERS}
//           selected={statusFilter}
//           onChange={setStatusFilter}
//         />

//         <Filter
//           className="filter-bar__field filter-bar__field--wide"
//           label="Fulfillment"
//           options={FULFILLMENT_FILTERS}
//           selected={fulfillmentFilter}
//           onChange={setFulfillmentFilter}
//         />
//       </div>

//       {loading ? (
//         <div className="offering-state">Loading active campus food outlets…</div>
//       ) : filteredOutlets.length === 0 ? (
//         <div className="offering-state">
//           <p>No campus food outlets match the current filters.</p>
//         </div>
//       ) : (
//         <>
//           <div className="admin-offerings__create-card">
//             <div className="admin-courses__section-header">
//               <div>
//                 <h3>Active Campus Outlets</h3>
//                 <span className="admin-courses__section-hint">
//                   Select an outlet to view its menu and build an order.
//                 </span>
//               </div>
//             </div>

//             <div className="admin-courses__prereq-table">
//               {filteredOutlets.map((outlet) => {
//                 const active = String(outlet._id) === String(selectedOutlet?._id);
//                 return (
//                   <button
//                     key={outlet._id}
//                     type="button"
//                     className={`admin-courses__prereq-row${active ? ' is-selected' : ''}`}
//                     onClick={() => handleSelectOutlet(outlet)}
//                   >
//                     <div>
//                       <div className="admin-offerings__course-code">{outlet.name}</div>
//                       <div className="admin-offerings__course-name">
//                         {outlet.location || 'Campus'} · {outlet.operatingHours || 'Hours vary'}
//                       </div>
//                       <div className="offering-status" style={{ marginTop: 4 }}>
//                         <span aria-hidden="true" />
//                         {outlet.isOpen ? 'Open' : 'Closed'} ·{' '}
//                         {outlet.supportsDelivery ? 'Delivery & Pickup' : 'Pickup Only'}
//                       </div>
//                     </div>
//                   </button>
//                 );
//               })}
//             </div>
//           </div>

//           {selectedOutlet && (
//             <div className="admin-offerings__create-card">
//               <div
//                 className="admin-courses__section-header"
//                 style={{ alignItems: 'center', flexWrap: 'wrap' }}
//               >
//                 <div>
//                   <h3>{selectedOutlet.name} — Menu</h3>
//                   <span className="admin-courses__section-hint">
//                     {selectedOutlet.location} · {selectedOutlet.operatingHours || 'Standard hours'} ·{' '}
//                     {selectedOutlet.isOpen ? 'Open for Ordering' : 'Currently Closed'}
//                   </span>
//                 </div>

//                 <div
//                   className="wallet-tabs"
//                   role="tablist"
//                   aria-label="Filter menu by food category"
//                 >
//                   {['ALL', ...CATEGORIES].map((cat) => (
//                     <button
//                       key={cat}
//                       type="button"
//                       role="tab"
//                       aria-selected={categoryFilter === cat}
//                       className={`chip${categoryFilter === cat ? ' is-active' : ''}`}
//                       onClick={() => setCategoryFilter(cat)}
//                     >
//                       {cat === 'ALL' ? 'All' : cat}
//                     </button>
//                   ))}
//                 </div>
//               </div>

//               <Table
//                 columns={menuColumns}
//                 data={visibleMenuItems}
//                 keyField="_id"
//                 className="offerings-table"
//                 emptyMessage={
//                   categoryFilter === 'ALL'
//                     ? 'No menu items published for this outlet yet.'
//                     : `No ${categoryFilter.toLowerCase()} items available in this outlet.`
//                 }
//               />

//               <form onSubmit={handlePlaceOrder} className="admin-courses__form">
//                 <div className="admin-courses__grid">
//                   <div className="admin-courses__field">
//                     <label htmlFor="advisor-order-type">Fulfillment Type</label>
//                     <select
//                       id="advisor-order-type"
//                       value={orderType}
//                       onChange={(e) => setOrderType(e.target.value)}
//                       disabled={submittingOrder}
//                     >
//                       <option value="PICKUP">Pickup at Outlet</option>
//                       {selectedOutlet.supportsDelivery && (
//                         <option value="DELIVERY">Campus Delivery</option>
//                       )}
//                     </select>
//                   </div>

//                   <div className="admin-courses__field">
//                     <label htmlFor="advisor-payment-method">Payment Method</label>
//                     <select
//                       id="advisor-payment-method"
//                       value={paymentMethod}
//                       onChange={(e) => setPaymentMethod(e.target.value)}
//                       disabled={submittingOrder}
//                     >
//                       <option value="STRIPE">Card (Stripe Checkout)</option>
//                       <option value="CASH">Cash</option>
//                     </select>
//                   </div>

//                   {orderType === 'DELIVERY' && (
//                     <div className="admin-courses__field">
//                       <label htmlFor="advisor-delivery-location">Delivery Building / Office</label>
//                       <input
//                         id="advisor-delivery-location"
//                         type="text"
//                         placeholder="e.g. Building C, Room 204"
//                         value={deliveryLocation}
//                         onChange={(e) => setDeliveryLocation(e.target.value)}
//                         disabled={submittingOrder}
//                         required
//                       />
//                     </div>
//                   )}

//                   <div className="admin-courses__field">
//                     <label htmlFor="advisor-order-notes">Notes (Optional)</label>
//                     <input
//                       id="advisor-order-notes"
//                       type="text"
//                       placeholder="Allergies, utensil requests, etc."
//                       value={notes}
//                       onChange={(e) => setNotes(e.target.value)}
//                       disabled={submittingOrder}
//                     />
//                   </div>
//                 </div>

//                 <div className="admin-courses__modal-actions">
//                   <span
//                     className="admin-offerings__course-code"
//                     style={{ marginRight: 'auto', alignSelf: 'center' }}
//                   >
//                     Order Total ({cartLines.reduce((s, l) => s + l.quantity, 0)} items):{' '}
//                     {formatEgp(cartTotal)}
//                   </span>
//                   <button
//                     type="submit"
//                     className="offering-btn offering-btn--primary"
//                     disabled={submittingOrder || !selectedOutlet.isOpen || cartLines.length === 0}
//                   >
//                     {submittingOrder ? 'Placing Order…' : 'Place Order'}
//                   </button>
//                 </div>
//               </form>
//             </div>
//           )}
//         </>
//       )}

//       {activeOrder && (
//         <Modal
//           isOpen={Boolean(activeOrder)}
//           onClose={() => setActiveOrder(null)}
//           title={`Order ${
//             activeOrder.orderNumber || `#${String(activeOrder._id || '').slice(-6).toUpperCase()}`
//           }`}
//           className="admin-offerings__duplicate-modal"
//         >
//           <div className="admin-offerings__dup-form">
//             <p className="admin-offerings__dup-desc">
//               Status: <strong>{activeOrder.status || 'PLACED'}</strong> · Payment:{' '}
//               <strong>{activeOrder.paymentStatus || 'PENDING'}</strong>
//             </p>
//             <p className="admin-offerings__dup-desc">
//               Total Amount: <strong>{formatEgp(activeOrder.totalAmount ?? cartTotal)}</strong>
//             </p>
//             <div className="admin-offerings__dup-actions">
//               <button
//                 type="button"
//                 className="offering-btn offering-btn--cancel"
//                 onClick={() => setActiveOrder(null)}
//                 disabled={checkingOut}
//               >
//                 Close
//               </button>
//               {activeOrder.paymentStatus !== 'PAID' && (
//                 <button
//                   type="button"
//                   className="offering-btn offering-btn--primary"
//                   onClick={() => handleStartCheckout(activeOrder)}
//                   disabled={checkingOut}
//                 >
//                   {checkingOut ? 'Redirecting…' : 'Pay with Stripe'}
//                 </button>
//               )}
//             </div>
//           </div>
//         </Modal>
//       )}
//     </div>
//   );
// }






























































import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { foodOrderService } from '../../services/foodOrderService';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import Modal from '../../components/common/Modal/Modal';
import { useToast } from '../../context/ToastContext';
import '../administrator/adminOfferings.css';
import '../administrator/OfferingsPage.css';
import '../administrator/offeringsTheme.css';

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

const formatEgp = (amount) => `EGP ${Number(amount || 0).toFixed(2)}`;

export default function AdvisorFoodOrdersPage() {
  const { showSuccess, showError } = useToast();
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
        if (confirmedOrder) {
          setActiveOrder(confirmedOrder);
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
      setActiveOrder(created);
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
          <div className="admin-offerings__course-code">{item.name}</div>
          {item.description && (
            <div className="admin-offerings__course-name">{item.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Category',
      key: 'category',
      nowrap: true,
      render: (_, item) => item.category || '—',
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
        <span className={`offering-status ${item.isAvailable ? 'is-published' : 'is-draft'}`}>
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
          <div className="admin-offerings__row-actions">
            <button
              type="button"
              className="offering-btn offering-btn--cancel"
              disabled={!canOrder || qty === 0}
              onClick={() => updateQty(item._id, -1)}
            >
              −
            </button>
            <span>{qty}</span>
            <button
              type="button"
              className="offering-btn offering-btn--primary"
              disabled={!canOrder}
              onClick={() => updateQty(item._id, 1)}
            >
              +
            </button>
          </div>
        );
      },
    },
  ];

  const progressPercent = Math.round(((currentStepIndex + 1) / STEPS.length) * 100);

  return (
    <div className="offerings-list">
      {/* Top Step Progress Bar */}
      <div className="admin-offerings__create-card" aria-label="Order progress">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="admin-offerings__eyebrow">
              Step {currentStep.number} of {STEPS.length}
            </div>
            <h3 style={{ margin: '2px 0 0' }}>{currentStep.title}</h3>
          </div>

          <div className="wallet-tabs" role="tablist" aria-label="Order steps">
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
                  className={`chip${isCurrent ? ' is-active' : ''}`}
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
          style={{
            width: '100%',
            height: 8,
            borderRadius: 999,
            background: '#efeee9',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${progressPercent}%`,
              height: '100%',
              background: '#6d5e0f',
              transition: 'width 200ms ease',
            }}
          />
        </div>
      </div>

      {confirmingSession && (
        <div className="offering-state">Confirming your Stripe checkout session…</div>
      )}

      {error && (
        <div className="offering-state is-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {/* Step 1: Select Outlet */}
      {currentStepIndex === 0 && (
        <>
          <div className="filter-bar" aria-label="Campus food outlet filters">
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="advisor-outlet-search">Search Outlets & Menu</label>
              <SearchBar
                id="advisor-outlet-search"
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Outlet name, building location, or dish"
              />
            </div>

            <Filter
              className="filter-bar__field filter-bar__field--fixed"
              label="Status"
              options={STATUS_FILTERS}
              selected={statusFilter}
              onChange={setStatusFilter}
            />

            <Filter
              className="filter-bar__field filter-bar__field--wide"
              label="Fulfillment"
              options={FULFILLMENT_FILTERS}
              selected={fulfillmentFilter}
              onChange={setFulfillmentFilter}
            />
          </div>

          {loading ? (
            <div className="offering-state">Loading active campus food outlets…</div>
          ) : filteredOutlets.length === 0 ? (
            <div className="offering-state">
              <p>No campus food outlets match the current filters.</p>
            </div>
          ) : (
            <div className="admin-offerings__create-card">
              <div className="admin-courses__section-header">
                <div>
                  <h3>Active Campus Outlets</h3>
                  <span className="admin-courses__section-hint">
                    Choose an open outlet to continue to its menu.
                  </span>
                </div>
              </div>

              <div className="admin-courses__prereq-table">
                {filteredOutlets.map((outlet) => {
                  const active = String(outlet._id) === String(selectedOutlet?._id);
                  return (
                    <button
                      key={outlet._id}
                      type="button"
                      className={`admin-courses__prereq-row${active ? ' is-selected' : ''}`}
                      onClick={() => handleSelectOutlet(outlet)}
                    >
                      <div>
                        <div className="admin-offerings__course-code">{outlet.name}</div>
                        <div className="admin-offerings__course-name">
                          {outlet.location || 'Campus'} · {outlet.operatingHours || 'Hours vary'}
                        </div>
                        <div className="offering-status" style={{ marginTop: 4 }}>
                          <span aria-hidden="true" />
                          {outlet.isOpen ? 'Open' : 'Closed'} ·{' '}
                          {outlet.supportsDelivery ? 'Delivery & Pickup' : 'Pickup Only'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Step 2: Menu & Items */}
      {currentStepIndex === 1 && selectedOutlet && (
        <div className="admin-offerings__create-card">
          <div
            className="admin-courses__section-header"
            style={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <div>
              <h3>{selectedOutlet.name} — Menu</h3>
              <span className="admin-courses__section-hint">
                {selectedOutlet.location} · {selectedOutlet.operatingHours || 'Standard hours'} ·{' '}
                {selectedOutlet.isOpen ? 'Open for Ordering' : 'Currently Closed'}
              </span>
            </div>

            <div
              className="wallet-tabs"
              role="tablist"
              aria-label="Filter menu by food category"
            >
              {['ALL', ...CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === cat}
                  className={`chip${categoryFilter === cat ? ' is-active' : ''}`}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat === 'ALL' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>

          <Table
            columns={menuColumns}
            data={visibleMenuItems}
            keyField="_id"
            className="offerings-table"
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
          className="admin-offerings__create-card"
        >
          <div className="admin-courses__section-header">
            <div>
              <h3>{selectedOutlet.name} — Fulfillment & Payment</h3>
              <span className="admin-courses__section-hint">
                {totalItems} item(s) selected · Total {formatEgp(cartTotal)}
              </span>
            </div>
          </div>

          <div className="admin-courses__grid">
            <div className="admin-courses__field">
              <label htmlFor="advisor-order-type">Fulfillment Type</label>
              <select
                id="advisor-order-type"
                value={orderType}
                onChange={(e) => setOrderType(e.target.value)}
                disabled={submittingOrder}
              >
                <option value="PICKUP">Pickup at Outlet</option>
                {selectedOutlet.supportsDelivery && (
                  <option value="DELIVERY">Campus Delivery</option>
                )}
              </select>
            </div>

            <div className="admin-courses__field">
              <label htmlFor="advisor-payment-method">Payment Method</label>
              <select
                id="advisor-payment-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                disabled={submittingOrder}
              >
                <option value="STRIPE">Card (Stripe Checkout)</option>
                <option value="CASH">Cash</option>
              </select>
            </div>

            {orderType === 'DELIVERY' && (
              <div className="admin-courses__field">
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

            <div className="admin-courses__field">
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
      <div className="admin-offerings__create-card">
        <div
          className="admin-courses__modal-actions"
          style={{ marginTop: 0, alignItems: 'center' }}
        >
          <span
            className="admin-offerings__course-code"
            style={{ marginRight: 'auto' }}
          >
            {selectedOutlet ? `${selectedOutlet.name} · ` : ''}
            {totalItems} item(s) · {formatEgp(cartTotal)}
          </span>

          {currentStepIndex > 0 && (
            <button
              key="wizard-back-btn"
              type="button"
              className="offering-btn offering-btn--cancel"
              onClick={() => goToStep(currentStepIndex - 1)}
              disabled={submittingOrder}
            >
              ← Back
            </button>
          )}

          {currentStepIndex < STEPS.length - 1 ? (
            <button
              key="wizard-next-btn"
              type="button"
              className="offering-btn offering-btn--primary"
              onClick={handleNext}
              disabled={
                loading ||
                (currentStepIndex === 0 && !selectedOutlet?.isOpen) ||
                (currentStepIndex === 1 && cartLines.length === 0)
              }
            >
              Next →
            </button>
          ) : (
            <button
              key="wizard-submit-btn"
              type="submit"
              form="advisor-food-order-form"
              className="offering-btn offering-btn--primary"
              disabled={
                !stepReadyForSubmit ||
                submittingOrder ||
                !selectedOutlet?.isOpen ||
                cartLines.length === 0
              }
            >
              {submittingOrder ? 'Placing Order…' : 'Place Order →'}
            </button>
          )}
        </div>
      </div>

      {activeOrder && (
        <Modal
          isOpen={Boolean(activeOrder)}
          onClose={() => setActiveOrder(null)}
          title={`Order ${
            activeOrder.orderNumber || `#${String(activeOrder._id || '').slice(-6).toUpperCase()}`
          }`}
          className="admin-offerings__duplicate-modal"
        >
          <div className="admin-offerings__dup-form">
            <p className="admin-offerings__dup-desc">
              Status: <strong>{activeOrder.status || 'PLACED'}</strong> · Payment:{' '}
              <strong>{activeOrder.paymentStatus || 'PENDING'}</strong>
            </p>
            <p className="admin-offerings__dup-desc">
              Total Amount: <strong>{formatEgp(activeOrder.totalAmount ?? cartTotal)}</strong>
            </p>
            <div className="admin-offerings__dup-actions">
              <button
                type="button"
                className="offering-btn offering-btn--cancel"
                onClick={() => setActiveOrder(null)}
                disabled={checkingOut}
              >
                Close
              </button>
              {activeOrder.paymentStatus !== 'PAID' && (
                <button
                  type="button"
                  className="offering-btn offering-btn--primary"
                  onClick={() => handleStartCheckout(activeOrder)}
                  disabled={checkingOut}
                >
                  {checkingOut ? 'Redirecting…' : 'Pay with Stripe'}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}