// Requirements: 91, 139 — the Stripe client (test mode)

/** The Stripe client, or null when no secret key is configured. */
const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  // eslint-disable-next-line global-require
  return require('stripe')(key);
};

module.exports = { getStripe };
