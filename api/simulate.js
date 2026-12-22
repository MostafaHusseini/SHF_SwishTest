const store = require('../lib/store');
const { finalizePaidOrder } = require('../lib/swish');

function getBaseUrl(req) {
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${protocol}://${host}`;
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
    const orderId = req.query.orderId || req.body?.orderId;
    if (!orderId) {
      return res.status(400).json({ error: 'orderId saknas' });
    }

    const order = store.getOrder(orderId);
    if (!order) {
      return res.status(404).json({ error: 'Beställningen hittades inte' });
    }

    if (order.status === 'PAID') {
      const ticket = store.getTicketByOrderId(order.id);
      return res.status(200).json({ success: true, message: 'Redan betald', ticket });
    }

    const ticket = await finalizePaidOrder(order, getBaseUrl(req));
    return res.status(200).json({
      success: true,
      message: 'Swish-betalning simulerad och godkänd!',
      ticket
    });
  } catch (err) {
    console.error('Simulate error:', err);
    return res.status(500).json({ error: err.message });
  }
};
