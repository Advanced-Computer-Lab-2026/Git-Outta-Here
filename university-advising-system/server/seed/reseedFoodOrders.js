// Requirements: none — reseed only the FoodOrder collection
//
// Wipes FoodOrder and re-inserts the sample orders from seed/data/foodOrders.json,
// using the same user/outlet/menu-item resolution logic as seed.js. Does NOT touch
// any other collection — users, outlets, courses, terms, wallets, etc. stay as-is.
//
// Run from server/:
//   node seed/reseedFoodOrders.js
//
// ⚠️  Deletes every FoodOrder. Only safe on a dev database.

const dns = require('dns');
const net = require('net');
if (dns.setDefaultResultOrder) dns.setDefaultResultOrder('ipv4first');
if (net.setDefaultAutoSelectFamily) net.setDefaultAutoSelectFamily(false);

const mongoose = require('mongoose');
const config = require('../config/env');

const User = require('../models/User');
const FoodOutlet = require('../models/FoodOutlet');
const FoodOrder = require('../models/FoodOrder');

const foodOrdersData = require('./data/foodOrders.json');

const MONGO_URI = config.MONGO_URI;

async function connect() {
  // Same retry logic as seed.js — home/ISP routes to Atlas can drop attempts.
  const MAX_ATTEMPTS = 6;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await mongoose.connect(MONGO_URI, {
        family: 4,
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000,
        socketTimeoutMS: 60000,
        maxPoolSize: 5,
        minPoolSize: 0,
        maxConnecting: 1,
      });
      return;
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS) throw err;
      console.log(`Connect attempt ${attempt}/${MAX_ATTEMPTS} failed (${err.code || err.name}); retrying...`);
      await mongoose.disconnect().catch(() => {});
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

async function reseed() {
  try {
    console.log(
      'Using:',
      String(config.MONGO_URI).replace(/\/\/([^:/@]+):[^@]*@/, '//$1:****@'),
    );
    await connect();
    console.log('Connected to MongoDB');

    // 1. Wipe FoodOrder only — nothing else is touched.
    const deleted = await FoodOrder.deleteMany({});
    console.log(`Deleted ${deleted.deletedCount} existing food order(s)`);

    // 2. Build a map of outlet name -> outlet document, so each order can resolve its outlet.
    const outlets = await FoodOutlet.find({}).lean();
    const outletByName = new Map(
      outlets.map((o) => [String(o.name || '').toLowerCase(), o]),
    );

    // 3. Insert each order, resolving the customer, outlet and menu items.
    let inserted = 0;
    let skipped = 0;

    for (const ordCfg of foodOrdersData) {
      const customerEmail = String(ordCfg.customerEmail || '').toLowerCase();
      const customerUser = customerEmail ? await User.findOne({ email: customerEmail }) : null;
      const outletDoc = outletByName.get(String(ordCfg.outletName || '').toLowerCase());

      if (!customerUser || !outletDoc) {
        console.warn(
          `Skipping ${ordCfg.orderNumber || '(no number)'} — ` +
          `${!customerUser ? `no user for ${customerEmail}` : ''}` +
          `${!customerUser && !outletDoc ? '; ' : ''}` +
          `${!outletDoc ? `no outlet for "${ordCfg.outletName}"` : ''}`,
        );
        skipped += 1;
        continue;
      }

      // Match each item by name on the outlet's menu; a missing item is skipped (the seed
      // lets a partially-matched order through if at least one item resolves).
      let totalAmount = 0;
      const itemSnapshots = [];
      for (const reqItem of ordCfg.items || []) {
        const matchedMenu = (outletDoc.menuItems || []).find(
          (m) => String(m.name || '').toLowerCase() === String(reqItem.itemName || '').toLowerCase(),
        );
        if (!matchedMenu) {
          console.warn(
            `  ${ordCfg.orderNumber}: menu item "${reqItem.itemName}" not found on "${outletDoc.name}" — skipped`,
          );
          continue;
        }
        const qty = Math.max(1, Number(reqItem.quantity) || 1);
        const subtotal = matchedMenu.price * qty;
        totalAmount += subtotal;
        itemSnapshots.push({
          menuItemId: matchedMenu._id,
          name: matchedMenu.name,
          price: matchedMenu.price,
          quantity: qty,
          subtotal,
        });
      }

      if (itemSnapshots.length === 0) {
        console.warn(`Skipping ${ordCfg.orderNumber} — no menu items matched on "${outletDoc.name}"`);
        skipped += 1;
        continue;
      }

      // Timestamps: `minutesAgo` sets both `createdAt` and `updatedAt` so the FE sorts correctly.
      const createdAt = new Date(
        Date.now() - (Number(ordCfg.minutesAgo) || 5) * 60 * 1000,
      );
      const estimatedMinutes = ordCfg.estimatedMinutes ?? null;
      const estReadyAt =
        estimatedMinutes != null
          ? new Date(createdAt.getTime() + Number(estimatedMinutes) * 60 * 1000)
          : null;

      // statusHistory mirrors seed.js: one entry per seed, attributed to the customer.
      const statusHistory = [
        {
          status: ordCfg.status || 'PLACED',
          updatedBy: customerUser._id,
          note: 'Seeded demo order',
          timestamp: createdAt,
        },
      ];

      try {
        await FoodOrder.create({
          orderNumber: ordCfg.orderNumber,
          customer: customerUser._id,
          outlet: outletDoc._id,
          items: itemSnapshots,
          fulfillmentType: ordCfg.fulfillmentType || 'PICKUP',
          deliveryLocation:
            (ordCfg.fulfillmentType || 'PICKUP') === 'DELIVERY'
              ? ordCfg.deliveryLocation
              : outletDoc.location,
          specialInstructions: ordCfg.specialInstructions || '',
          totalAmount,
          currency: 'EGP',
          paymentMethod: ordCfg.paymentMethod || 'CASH',
          paymentStatus: ordCfg.paymentStatus || 'PENDING',
          // Only set these on the methods that actually have them.
          cardLast4:
            (ordCfg.paymentMethod === 'STRIPE' || ordCfg.paymentMethod === 'GATEWAY')
              ? ordCfg.cardLast4 || undefined
              : undefined,
          cardBrand:
            (ordCfg.paymentMethod === 'STRIPE' || ordCfg.paymentMethod === 'GATEWAY')
              ? ordCfg.cardBrand || undefined
              : undefined,
          stripeSessionId: ordCfg.stripeSessionId ?? undefined,
          stripePaymentIntentId: ordCfg.stripePaymentIntentId ?? undefined,
          paidAt:
            ordCfg.paidAt
              ? new Date(ordCfg.paidAt)
              : ordCfg.paymentStatus === 'PAID'
                ? createdAt
                : null,
          status: ordCfg.status || 'PLACED',
          estimatedMinutes,
          estimatedReadyAt: estReadyAt,
          cancellationReason: ordCfg.cancellationReason || '',
          statusHistory,
          createdAt,
          updatedAt: createdAt,
        });
        inserted += 1;
      } catch (err) {
        if (err.code === 11000) {
          console.warn(`Skipping ${ordCfg.orderNumber} — duplicate orderNumber (already in DB?)`);
        } else {
          console.warn(`Failed to insert ${ordCfg.orderNumber}: ${err.message}`);
        }
        skipped += 1;
      }
    }

    console.log(`Inserted ${inserted} food order(s); skipped ${skipped}`);
    console.log('Done.');
    process.exit(0);
  } catch (err) {
    console.error('Reseed failed:', err);
    process.exit(1);
  }
}

reseed();