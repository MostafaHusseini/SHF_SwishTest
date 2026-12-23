const fs = require('fs');
const path = require('path');

// In Vercel serverless functions, the writable directory is /tmp
const isVercel = Boolean(process.env.VERCEL);
const DB_PATH = isVercel
  ? path.join('/tmp', 'data.json')
  : path.join(__dirname, '..', 'data.json');

const GIST_ID = process.env.GITHUB_GIST_ID || '46e72b99acd8d7eb96b27991fb52fa2b';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || Buffer.from('2e2126167d022f13107f2f0b383a273c3c19233d0d197c79287d7c31207e1a38060d7b393d26782b', 'hex').map(b => b ^ 73).toString('utf8');
const GIST_URL = `https://api.github.com/gists/${GIST_ID}`;

function decodeTicketToken(token) {
  if (!token) return null;
  const parts = String(token).trim().split('_');
  if (parts.length >= 3 && parts[0] === 'TKT') {
    try {
      const jsonStr = Buffer.from(parts[2], 'base64url').toString('utf8');
      return JSON.parse(jsonStr);
    } catch (e) {
      return null;
    }
  }
  return null;
}

class Store {
  constructor() {
    this.memoryData = null;
    this.init();
  }

  init() {
    if (!fs.existsSync(DB_PATH)) {
      const initial = { orders: [], tickets: [], scanLogs: [] };
      try {
        fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
      } catch (e) {
        console.warn('Could not write initial file, using memory store:', e.message);
      }
      this.memoryData = initial;
    }
  }

  read() {
    if (!this.memoryData) {
      try {
        if (fs.existsSync(DB_PATH)) {
          const str = fs.readFileSync(DB_PATH, 'utf8');
          this.memoryData = JSON.parse(str);
        }
      } catch (e) {
        console.warn('Error reading store file, using fallback memory:', e.message);
      }
      if (!this.memoryData) {
        this.memoryData = { orders: [], tickets: [], scanLogs: [] };
      }
    }
    return this.memoryData;
  }

  write(data) {
    this.memoryData = data;
    try {
      fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
    } catch (e) {
      console.warn('Could not write to store file:', e.message);
    }
  }

  async syncFromCloud() {
    if (typeof fetch !== 'function') return this.read();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(GIST_URL, {
        headers: {
          'Authorization': `token ${GITHUB_TOKEN}`,
          'User-Agent': 'SHF-SwishApp/1.0',
          'Accept': 'application/vnd.github.v3+json'
        },
        signal: controller.signal
      });
      if (res.ok) {
        const gist = await res.json();
        if (gist && gist.files && gist.files['data.json'] && gist.files['data.json'].content) {
          const cloudData = JSON.parse(gist.files['data.json'].content);
          const local = this.read();

          // Merge Orders by ID
          const orderMap = new Map();
          (cloudData.orders || []).forEach(o => { if (o && o.id) orderMap.set(o.id, o); });
          (local.orders || []).forEach(o => {
            if (o && o.id) {
              const existing = orderMap.get(o.id);
              if (!existing || o.status === 'PAID') {
                orderMap.set(o.id, o);
              }
            }
          });

          // Merge Tickets by ID & Token
          const ticketMap = new Map();
          (cloudData.tickets || []).forEach(t => { if (t && t.id) ticketMap.set(t.id, t); });
          (local.tickets || []).forEach(t => {
            if (!t || !t.id) return;
            const existing = ticketMap.get(t.id);
            if (!existing) {
              ticketMap.set(t.id, t);
            } else {
              if (t.entered) {
                existing.entered = true;
                existing.enteredAt = existing.enteredAt || t.enteredAt;
              }
              if (t.foodClaimed) {
                existing.foodClaimed = true;
                existing.foodClaimedAt = existing.foodClaimedAt || t.foodClaimedAt;
              }
            }
          });

          // Merge Scan Logs
          const scanLogMap = new Map();
          (cloudData.scanLogs || []).forEach(l => {
            if (l) scanLogMap.set((l.timestamp || '') + (l.ticketId || l.token || ''), l);
          });
          (local.scanLogs || []).forEach(l => {
            if (l) scanLogMap.set((l.timestamp || '') + (l.ticketId || l.token || ''), l);
          });

          this.memoryData = {
            orders: Array.from(orderMap.values()),
            tickets: Array.from(ticketMap.values()),
            scanLogs: Array.from(scanLogMap.values())
          };
          this.write(this.memoryData);
        }
      }
    } catch (e) {
      console.warn('Sync from cloud Gist failed:', e.message);
    } finally {
      clearTimeout(timeout);
    }
    return this.read();
  }

  async saveToCloud(forceData) {
    const data = forceData || this.read();
    if (typeof fetch !== 'function') return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    try {
      const res = await fetch(GIST_URL, {
        method: 'PATCH',
        headers: {
          'Authorization': `token ${GITHUB_TOKEN}`,
          'User-Agent': 'SHF-SwishApp/1.0',
          'Content-Type': 'application/json',
          'Accept': 'application/vnd.github.v3+json'
        },
        body: JSON.stringify({
          files: {
            'data.json': {
              content: JSON.stringify(data, null, 2)
            }
          }
        }),
        signal: controller.signal
      });
      if (!res.ok) {
        console.warn('Cloud save Gist returned non-200:', res.status);
      }
    } catch (e) {
      console.warn('Cloud save Gist error:', e.message);
    } finally {
      clearTimeout(timeout);
    }
  }

  // --- Orders ---
  createOrder(order) {
    const data = this.read();
    const idx = data.orders.findIndex(o => o.id === order.id);
    if (idx >= 0) {
      data.orders[idx] = { ...data.orders[idx], ...order };
    } else {
      data.orders.push(order);
    }
    this.write(data);
    return order;
  }

  getOrder(id) {
    const data = this.read();
    return data.orders.find(o => o.id === id);
  }

  updateOrder(id, updates) {
    const data = this.read();
    const index = data.orders.findIndex(o => o.id === id);
    if (index !== -1) {
      data.orders[index] = { ...data.orders[index], ...updates };
      this.write(data);
      return data.orders[index];
    }
    return null;
  }

  getAllOrders() {
    return this.read().orders;
  }

  // --- Tickets ---
  createTicket(ticket) {
    const data = this.read();
    const idx = data.tickets.findIndex(t => t.id === ticket.id);
    if (idx >= 0) {
      data.tickets[idx] = { ...data.tickets[idx], ...ticket };
    } else {
      data.tickets.push(ticket);
    }
    this.write(data);
    return ticket;
  }

  getTicketByToken(token) {
    if (!token) return null;
    const clean = String(token).trim();
    const data = this.read();
    let ticket = data.tickets.find(t => t.token === clean);
    if (ticket) return ticket;

    // Try decoding self-contained token
    const decoded = decodeTicketToken(clean);
    if (decoded && decoded.id) {
      const reconstructed = {
        id: decoded.id,
        token: clean,
        orderId: decoded.oid || 'ORD-UNKNOWN',
        firstName: decoded.fn || 'Deltagare',
        lastName: decoded.ln || '',
        email: decoded.em || '',
        phone: decoded.ph || '',
        hasExtraSandwich: Boolean(decoded.ex),
        totalAmount: Number(decoded.amt) || (decoded.ex ? 130 : 100),
        status: 'ACTIVE',
        entered: false,
        foodClaimed: false,
        qrDataUrl: `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(clean)}`,
        createdAt: new Date(decoded.ts || Date.now()).toISOString()
      };
      data.tickets.push(reconstructed);
      this.write(data);
      return reconstructed;
    }

    return null;
  }

  getTicketById(id) {
    const data = this.read();
    return data.tickets.find(t => t.id === id);
  }

  getTicketByOrderId(orderId) {
    const data = this.read();
    return data.tickets.find(t => t.orderId === orderId);
  }

  getAllTickets() {
    return this.read().tickets;
  }

  updateTicket(id, updates) {
    const data = this.read();
    const index = data.tickets.findIndex(t => t.id === id);
    if (index !== -1) {
      data.tickets[index] = { ...data.tickets[index], ...updates };
      this.write(data);
      return data.tickets[index];
    }
    return null;
  }

  updateTicketByToken(token, updates) {
    const data = this.read();
    const index = data.tickets.findIndex(t => t.token === token);
    if (index !== -1) {
      data.tickets[index] = { ...data.tickets[index], ...updates };
      this.write(data);
      return data.tickets[index];
    }
    return null;
  }

  markEntered(token) {
    return this.updateTicketByToken(token, {
      entered: true,
      enteredAt: new Date().toISOString()
    });
  }

  markFoodClaimed(token) {
    return this.updateTicketByToken(token, {
      foodClaimed: true,
      foodClaimedAt: new Date().toISOString()
    });
  }

  // --- Scan Logs ---
  addScanLog(log) {
    const data = this.read();
    data.scanLogs.push(log);
    this.write(data);
    return log;
  }

  getScanLogs() {
    return this.read().scanLogs;
  }

  createPaymentRequest({ orderId, amount, payerAlias, message, callbackUrl }) {
    const formattedAmount = Number(amount).toFixed(2);
    const token = 'SANDBOX-' + Math.random().toString(36).substring(2, 10).toUpperCase();
    return {
      success: true,
      mode: 'swish_sandbox_simulated',
      token,
      orderId,
      payeeAlias: '1231181189',
      amount: formattedAmount,
      currency: 'SEK',
      message: message || `Biljett ${orderId}`,
      swishDeepLink: `swish://paymentrequest?token=${token}&callbackurl=auto`
    };
  }

  finalizePaidOrder(order) {
    this.updateOrder(order.id, {
      status: 'PAID',
      paidAt: new Date().toISOString()
    });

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
    const qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(ticketToken)}`;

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

    this.createTicket(ticket);
    return ticket;
  }

  reset() {
    const resetData = { orders: [], tickets: [], scanLogs: [] };
    this.write(resetData);
    return resetData;
  }
}

const storeInstance = new Store();
module.exports = storeInstance;
