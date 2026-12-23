const store = require('../lib/store');
const { finalizePaidOrder } = require('../lib/swish');

function getBaseUrl(req) {
  const headers = req.headers || {};
  const protocol = headers['x-forwarded-proto'] || 'https';
  const host = headers['x-forwarded-host'] || headers.host || 'shf-swish-test.vercel.app';
  return `${protocol}://${host}`;
}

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
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await store.syncFromCloud();

    const query = parseQuery(req);
    const body = parseBody(req);
    const orderId = query.orderId || body.orderId || ('ORD-' + Math.floor(100000 + Math.random() * 900000));

    let order = store.getOrder(orderId);
    if (!order) {
      // Reconstruct order from submitted body or fallbacks
      const firstName = (body.firstName || 'Deltagare').trim();
      const lastName = (body.lastName || '').trim();
      const email = (body.email || 'kontakt@foreningen.se').trim();
      const phone = (body.phone || '').trim();
      const hasExtraSandwich = Boolean(body.hasExtraSandwich);
      const totalAmount = Number(body.totalAmount) || (hasExtraSandwich ? 130 : 100);

      order = {
        id: orderId,
        firstName,
        lastName,
        email,
        phone,
        hasExtraSandwich,
        basePrice: 100,
        extraPrice: hasExtraSandwich ? 30 : 0,
        totalAmount,
        status: 'PENDING_PAYMENT',
        createdAt: new Date().toISOString()
      };
      store.createOrder(order);
    }

    // Finalize payment and generate ticket
    const ticket = await finalizePaidOrder(order, getBaseUrl(req));

    // Persist to cloud store
    await store.saveToCloud();

    return res.status(200).json({
      success: true,
      message: 'Swish-betalning simulerad och godkänd i Sandbox!',
      orderId: order.id,
      ticket
    });
  } catch (err) {
    console.error('Simulation error:', err);
    return res.status(500).json({ error: err.message });
  }
};
