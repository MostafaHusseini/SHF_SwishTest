const https = require('https');
const fs = require('fs');
const axios = require('axios');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const store = require('./store');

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

  if (cert && key) {
    try {
      const agent = new https.Agent({
        cert,
        key,
        ca: process.env.SWISH_CA_CONTENT,
        rejectUnauthorized: false
      });

      const response = await axios.post(SWISH_API_URL, payload, {
        httpsAgent: agent,
        headers: { 'Content-Type': 'application/json' }
      });

      const location = response.headers['location'] || '';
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
      console.warn('[Swish Live Error] Falling back to simulation:', err.response?.data || err.message);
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

  // Generate unique Ticket
  const ticketToken = 'TKT-' + uuidv4().replace(/-/g, '').substring(0, 12).toUpperCase();
  const ticketId = 'T-' + Math.floor(1000 + Math.random() * 9000);

  // Generate high quality QR code data URL
  const qrDataUrl = await QRCode.toDataURL(ticketToken, {
    width: 320,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });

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
