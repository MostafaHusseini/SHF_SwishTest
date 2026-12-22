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
    const query = parseQuery(req);
    const body = parseBody(req);
    const orderId = query.orderId || body.orderId;

    if (!orderId) {
      return res.status(400).json({ error: 'orderId saknas' });
    }

    const order = store.getOrder(orderId);
    if (!order) {
      return res.status(404).json({ error: 'Beställningen hittades inte' });
    }

    // Finalize payment and generate ticket
    const ticket = await finalizePaidOrder(order, getBaseUrl(req));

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
