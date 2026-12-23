const store = require('../lib/store');

function parseQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const url = new URL(req.url, 'http://localhost');
    return Object.fromEntries(url.searchParams);
  } catch (e) {
    return {};
  }
}

function parseBody(req) {
  if (!req.body) return {};
  if (Buffer.isBuffer(req.body)) {
    try { return JSON.parse(req.body.toString('utf8')); } catch (e) { return {}; }
  }
  if (typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch (e) { return {}; }
  }
  return {};
}

module.exports = async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    try {
      await store.syncFromCloud();
    } catch (e) {
      // Offline fallback
    }

    const query = parseQuery(req);
    const body = parseBody(req);

    // GET: Check order status
    if (req.method === 'GET') {
      const orderId = query.orderId || query.id;
      if (!orderId) {
        return res.status(400).json({ error: 'orderId saknas' });
      }

      const order = store.getOrder(orderId);
      if (!order) {
        return res.status(404).json({ error: 'Beställningen hittades inte' });
      }

      const ticket = store.getTicketByOrderId(order.id);
      return res.status(200).json({ order, ticket: ticket || null });
    }

    // POST: Create new order
    if (req.method === 'POST') {
      const { firstName, lastName, email, phone, hasExtraSandwich } = body;

      if (!firstName || !lastName || !email) {
        return res.status(400).json({ error: 'Förnamn, efternamn och e-post är obligatoriska.' });
      }

      const basePrice = 100;
      const extraPrice = hasExtraSandwich ? 30 : 0;
      const totalAmount = basePrice + extraPrice;

      const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);

      const order = {
        id: orderId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: (phone || '').trim(),
        hasExtraSandwich: Boolean(hasExtraSandwich),
        basePrice,
        extraPrice,
        totalAmount,
        status: 'PENDING_PAYMENT',
        createdAt: new Date().toISOString()
      };

      store.createOrder(order);

      const swishRes = store.createPaymentRequest({
        orderId,
        amount: totalAmount,
        payerAlias: phone,
        message: `Förening Biljett (${orderId})`
      });

      store.updateOrder(orderId, {
        swishToken: swishRes.token,
        swishMode: swishRes.mode,
        payeeAlias: swishRes.payeeAlias
      });

      try {
        await store.saveToCloud();
      } catch (e) {
        // Cloud store fallback
      }

      return res.status(200).json({
        success: true,
        orderId,
        totalAmount,
        swish: swishRes
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Order error:', err);
    return res.status(500).json({ error: err.message });
  }
};
