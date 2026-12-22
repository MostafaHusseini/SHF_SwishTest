const store = require('../lib/store');
const { finalizePaidOrder } = require('../lib/swish');

function getBaseUrl(req) {
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'shf-swish-test.vercel.app';
  return `${protocol}://${host}`;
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
    const body = parseBody(req);
    const { payeePaymentReference, status } = body;

    if (!payeePaymentReference) {
      return res.status(400).json({ error: 'payeePaymentReference saknas' });
    }

    const order = store.getOrder(payeePaymentReference);
    if (!order) {
      return res.status(404).json({ error: 'Beställningen hittades inte' });
    }

    if (status === 'PAID') {
      const ticket = await finalizePaidOrder(order, getBaseUrl(req));
      return res.status(200).json({ success: true, ticketId: ticket.id });
    } else {
      store.updateOrder(order.id, { status: status || 'DECLINED' });
      return res.status(200).json({ success: true, status });
    }
  } catch (err) {
    console.error('Callback error:', err);
    return res.status(500).json({ error: err.message });
  }
};
