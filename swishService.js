const https = require('https');
const fs = require('fs');
const axios = require('axios');
const path = require('path');

class SwishService {
  constructor() {
    this.sandboxBaseUrl = process.env.SWISH_API_URL || 'https://mss.cpc.getswish.net/swish-cpcapi/api/v1/paymentrequests';
    this.payeeAlias = process.env.SWISH_PAYEE_ALIAS || '1231181189'; // Official Swish sandbox test number
    this.certPath = process.env.SWISH_CERT_PATH;
    this.keyPath = process.env.SWISH_KEY_PATH;
    this.caPath = process.env.SWISH_CA_PATH;

    this.httpsAgent = null;
    this.hasRealCertificates = false;

    this.initAgent();
  }

  initAgent() {
    try {
      if (this.certPath && this.keyPath && fs.existsSync(this.certPath) && fs.existsSync(this.keyPath)) {
        const cert = fs.readFileSync(this.certPath);
        const key = fs.readFileSync(this.keyPath);
        const ca = this.caPath && fs.existsSync(this.caPath) ? fs.readFileSync(this.caPath) : undefined;

        this.httpsAgent = new https.Agent({
          cert,
          key,
          ca,
          rejectUnauthorized: false
        });
        this.hasRealCertificates = true;
        console.log('[Swish] mTLS certificates loaded successfully for live sandbox.');
      } else {
        console.log('[Swish] No mTLS certificates detected. Running in Sandbox Simulation Mode.');
      }
    } catch (err) {
      console.warn('[Swish] Certificate load warning:', err.message);
      this.hasRealCertificates = false;
    }
  }

  async createPaymentRequest({ orderId, amount, payerAlias, message, callbackUrl }) {
    const formattedAmount = Number(amount).toFixed(2);
    const sanitizedPhone = payerAlias ? payerAlias.replace(/[^0-9]/g, '') : null;

    const payload = {
      payeePaymentReference: orderId,
      callbackUrl: callbackUrl,
      payeeAlias: this.payeeAlias,
      amount: formattedAmount,
      currency: 'SEK',
      message: message || 'Förening Biljett & Mat'
    };

    if (sanitizedPhone) {
      // Swish format: 467xxxxxxxx or 07xxxxxxxx
      payload.payerAlias = sanitizedPhone.startsWith('0') ? '46' + sanitizedPhone.slice(1) : sanitizedPhone;
    }

    // If real Swish certificates exist, call live Swish Sandbox API
    if (this.hasRealCertificates && this.httpsAgent) {
      try {
        const response = await axios.post(this.sandboxBaseUrl, payload, {
          httpsAgent: this.httpsAgent,
          headers: {
            'Content-Type': 'application/json'
          }
        });

        const locationHeader = response.headers['location'] || '';
        const token = locationHeader.split('/').pop() || response.data?.token || orderId;

        return {
          success: true,
          mode: 'swish_sandbox_live',
          token,
          paymentRequestUrl: locationHeader,
          payeeAlias: this.payeeAlias,
          amount: formattedAmount,
          currency: 'SEK'
        };
      } catch (err) {
        console.error('[Swish Sandbox Live Error]', err.response?.data || err.message);
        // Fallback to simulation if network or sandbox is unreachable
        return this.createSimulatedPayment(orderId, formattedAmount, payload);
      }
    }

    // Default: Sandbox Mock/Simulation
    return this.createSimulatedPayment(orderId, formattedAmount, payload);
  }

  createSimulatedPayment(orderId, amount, payload) {
    const token = 'SANDBOX-' + Math.random().toString(36).substring(2, 10).toUpperCase();
    return {
      success: true,
      mode: 'swish_sandbox_simulated',
      token,
      orderId,
      payeeAlias: this.payeeAlias,
      amount,
      currency: 'SEK',
      message: payload.message,
      payerAlias: payload.payerAlias || null,
      swishDeepLink: `swish://paymentrequest?token=${token}&callbackurl=auto`
    };
  }
}

module.exports = new SwishService();
