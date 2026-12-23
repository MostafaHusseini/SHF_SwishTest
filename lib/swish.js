const https = require('https');
const crypto = require('crypto');
const store = require('./store');

let QRCode = null;
try {
  QRCode = require('qrcode');
} catch (e) {
  QRCode = null;
}

const SWISH_API_URL = process.env.SWISH_API_URL || 'https://mss.cpc.getswish.net/swish-cpcapi/api/v1/paymentrequests';
const SWISH_PAYEE_ALIAS = process.env.SWISH_PAYEE_ALIAS || '1231181189';

async function createPaymentRequest({ orderId, amount, payerAlias, message, callbackUrl }) {
  const formattedAmount = Number(amount).toFixed(2);
  const sanitizedPhone = payerAlias ? payerAlias.replace(/[^0-9]/g, '') : null;

  const payload = {
    payeePaymentReference: orderId,
    callbackUrl,
    payeeAlias: SWISH_PAYEE_ALIAS,
    amount: formattedAmount,
    currency: 'SEK',
    message: message || `Biljett ${orderId}`
  };

  if (sanitizedPhone) {
    payload.payerAlias = sanitizedPhone.startsWith('0') ? '46' + sanitizedPhone.slice(1) : sanitizedPhone;
  }

  // Check if live mTLS certificates are provided in env
  const cert = process.env.SWISH_CERT_CONTENT;
  const key = process.env.SWISH_KEY_CONTENT;

  if (cert && key && typeof fetch === 'function') {
    try {
      const agent = new https.Agent({
        cert,
        key,
        ca: process.env.SWISH_CA_CONTENT,
        rejectUnauthorized: false
      });

      const response = await fetch(SWISH_API_URL, {
        method: 'POST',
        agent,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const location = response.headers.get('location') || '';
      const token = location.split('/').pop() || orderId;

      return {
        success: true,
        mode: 'swish_sandbox_live',
        token,
        paymentRequestUrl: location,
        payeeAlias: SWISH_PAYEE_ALIAS,
        amount: formattedAmount
      };
    } catch (err) {
      console.warn('[Swish Live Error] Falling back to simulation:', err.message);
    }
  }

  // Default: Sandbox Simulation Token
  const token = 'SANDBOX-' + Math.random().toString(36).substring(2, 10).toUpperCase();
  return {
    success: true,
    mode: 'swish_sandbox_simulated',
    token,
    orderId,
    payeeAlias: SWISH_PAYEE_ALIAS,
    amount: formattedAmount,
    currency: 'SEK',
    message: payload.message,
    swishDeepLink: `swish://paymentrequest?token=${token}&callbackurl=auto`
  };
}

async function finalizePaidOrder(order, baseUrl) {
  // Update order status
  store.updateOrder(order.id, {
    status: 'PAID',
    paidAt: new Date().toISOString()
  });

  // Generate unique Ticket with self-contained payload
  const ticketId = 'T-' + Math.floor(1000 + Math.random() * 9000);
  const payload = {
    id: ticketId,
    oid: order.id,
    fn: order.firstName,
    ln: order.lastName,
    em: order.email,
    ph: order.phone || '',
    ex: order.hasExtraSandwich ? 1 : 0,
    amt: order.totalAmount,
    ts: Date.now()
  };
  const tokenData = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const ticketToken = `TKT_${ticketId}_${tokenData}`;

  // Generate QR code data URL (prefer local qrcode, fallback to API)
  let qrDataUrl = '';
  if (QRCode && typeof QRCode.toDataURL === 'function') {
    try {
      qrDataUrl = await QRCode.toDataURL(ticketToken, {
        width: 320,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff'
        }
      });
    } catch (e) {
      qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(ticketToken)}`;
    }
  } else {
    qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(ticketToken)}`;
  }

  const ticket = {
    id: ticketId,
    token: ticketToken,
    orderId: order.id,
    firstName: order.firstName,
    lastName: order.lastName,
    email: order.email,
    phone: order.phone,
    hasExtraSandwich: order.hasExtraSandwich,
    totalAmount: order.totalAmount,
    entered: false,
    enteredAt: null,
    foodClaimed: false,
    foodClaimedAt: null,
    qrDataUrl,
    createdAt: new Date().toISOString()
  };

  store.createTicket(ticket);
  return ticket;
}

module.exports = {
  createPaymentRequest,
  finalizePaidOrder
};
