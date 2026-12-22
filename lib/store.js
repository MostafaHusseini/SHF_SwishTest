const fs = require('fs');
const path = require('path');

// In Vercel serverless functions, the writable directory is /tmp
const isVercel = Boolean(process.env.VERCEL);
const DB_PATH = isVercel
  ? path.join('/tmp', 'data.json')
  : path.join(__dirname, '..', 'data.json');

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
    try {
      if (fs.existsSync(DB_PATH)) {
        const str = fs.readFileSync(DB_PATH, 'utf8');
        this.memoryData = JSON.parse(str);
        return this.memoryData;
      }
    } catch (e) {
      console.warn('Error reading store file, falling back to memory:', e.message);
    }
    if (!this.memoryData) {
      this.memoryData = { orders: [], tickets: [], scanLogs: [] };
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

  // --- Orders ---
  createOrder(order) {
    const data = this.read();
    data.orders.push(order);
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

  // --- Tickets ---
  createTicket(ticket) {
    const data = this.read();
    data.tickets.push(ticket);
    this.write(data);
    return ticket;
  }

  getTicketByToken(token) {
    const data = this.read();
    return data.tickets.find(t => t.token === token);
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
    const data = this.read();
    return data.tickets;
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
    data.scanLogs.push({
      ...log,
      timestamp: new Date().toISOString()
    });
    this.write(data);
  }

  getScanLogs() {
    const data = this.read();
    return data.scanLogs;
  }

  reset() {
    const initial = { orders: [], tickets: [], scanLogs: [] };
    this.write(initial);
  }
}

module.exports = new Store();
