const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data.json');

class Database {
  constructor() {
    this.init();
  }

  init() {
    if (!fs.existsSync(DB_PATH)) {
      const initialData = {
        orders: [],
        tickets: [],
        scanLogs: []
      };
      fs.writeFileSync(DB_PATH, JSON.stringify(initialData, null, 2));
    }
  }

  read() {
    try {
      const data = fs.readFileSync(DB_PATH, 'utf8');
      return JSON.parse(data);
    } catch (err) {
      console.error('Error reading database:', err);
      return { orders: [], tickets: [], scanLogs: [] };
    }
  }

  write(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
  }

  // --- Orders ---
  createOrder(order) {
    const db = this.read();
    db.orders.push(order);
    this.write(db);
    return order;
  }

  getOrder(id) {
    const db = this.read();
    return db.orders.find(o => o.id === id);
  }

  updateOrder(id, updates) {
    const db = this.read();
    const index = db.orders.findIndex(o => o.id === id);
    if (index !== -1) {
      db.orders[index] = { ...db.orders[index], ...updates };
      this.write(db);
      return db.orders[index];
    }
    return null;
  }

  // --- Tickets ---
  createTicket(ticket) {
    const db = this.read();
    db.tickets.push(ticket);
    this.write(db);
    return ticket;
  }

  getTicketById(id) {
    const db = this.read();
    return db.tickets.find(t => t.id === id);
  }

  getTicketByToken(token) {
    const db = this.read();
    return db.tickets.find(t => t.token === token);
  }

  getTicketByOrderId(orderId) {
    const db = this.read();
    return db.tickets.find(t => t.orderId === orderId);
  }

  getAllTickets() {
    const db = this.read();
    return db.tickets;
  }

  updateTicket(id, updates) {
    const db = this.read();
    const index = db.tickets.findIndex(t => t.id === id);
    if (index !== -1) {
      db.tickets[index] = { ...db.tickets[index], ...updates };
      this.write(db);
      return db.tickets[index];
    }
    return null;
  }

  // --- Scan Logs ---
  addScanLog(log) {
    const db = this.read();
    db.scanLogs.push({
      ...log,
      timestamp: new Date().toISOString()
    });
    this.write(db);
  }

  getScanLogs() {
    const db = this.read();
    return db.scanLogs;
  }
}

module.exports = new Database();
