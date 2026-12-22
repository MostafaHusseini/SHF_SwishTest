const store = require('../lib/store');
const { finalizePaidOrder } = require('../lib/swish');

function getBaseUrl(req) {
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${protocol}://${host}`;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).send('Method not allowed');
  }

  try {
    const { payeePaymentReference, status } = req.body || {};
    console.log('[Swish Callback]', payeePaymentReference, status);

    const order = store.getOrder(payeePaymentReference);
    if (!order) {
      return res.status(404).send('Order not found');
    }

    if (status === 'PAID' && order.status !== 'PAID') {
      await finalizePaidOrder(order, getBaseUrl(req));
    }

    return res.status(200).send('OK');
  } catch (err) {
    console.error('Callback error:', err);
    return res.status(500).send('Error');
  }
};
