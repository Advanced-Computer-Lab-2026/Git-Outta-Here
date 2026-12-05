import React from 'react';

export default function ChefOrdersPage({ outlet, liveOrders, socketStatus }) {
  return (
    <div className="chef-page">
      <section className="chef-card">
        <div className="chef-card__head">
          <div>
            <h2 className="chef-card__title">Incoming Kitchen Orders ({liveOrders.length})</h2>
            <p className="chef-card__sub">
              Real-time orders placed for {outlet?.name || 'your outlet'} from the Advising Portal.
            </p>
          </div>
          <span className={`chef-status ${socketStatus === 'connected' ? 'is-active' : 'is-danger'}`}>
            <span className="chef-status__dot" aria-hidden="true" />
            {socketStatus === 'connected' ? 'Connected to Socket.IO' : 'Reconnecting…'}
          </span>
        </div>

        <div className="chef-table-wrap">
          <table className="chef-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Fulfillment</th>
                <th>Total</th>
                <th>Received</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {liveOrders.map((order) => (
                <tr key={order.orderId}>
                  <td>
                    <strong>{order.orderNumber}</strong>
                  </td>
                  <td>
                    <span className="chef-cat-pill">{order.fulfillmentType}</span>
                  </td>
                  <td className="chef-money">
                    <strong>EGP {Number(order.totalAmount || 0).toFixed(2)}</strong>
                  </td>
                  <td>{order.receivedAt}</td>
                  <td>
                    <span className="chef-status is-pending">
                      <span className="chef-status__dot" aria-hidden="true" />
                      PLACED
                    </span>
                  </td>
                </tr>
              ))}
              {liveOrders.length === 0 && (
                <tr>
                  <td colSpan={5} className="chef-table__empty">
                    No new orders received in this session yet. Keep this tab open to receive orders live.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}