const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files
app.use(express.static(__dirname));
app.use(express.static(path.join(__dirname, 'public')));

// Connect the Vercel serverless function handlers
const ordersHandler = require('./api/orders');
const swishCallbackHandler = require('./api/swish-callback');
const simulateHandler = require('./api/simulate');
const ticketsHandler = require('./api/tickets');
const scanHandler = require('./api/scan');
const adminHandler = require('./api/admin');

app.all('/api/orders', (req, res) => ordersHandler(req, res));
app.all('/api/swish-callback', (req, res) => swishCallbackHandler(req, res));
app.all('/api/simulate', (req, res) => simulateHandler(req, res));
app.all('/api/tickets', (req, res) => ticketsHandler(req, res));
app.all('/api/scan', (req, res) => scanHandler(req, res));
app.all('/api/admin', (req, res) => adminHandler(req, res));

// Fallback for ticket page routing
app.get('/ticket', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'ticket.html'));
});

// Start Server locally if run directly
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`=================================================`);
    console.log(`  Förening Swish Booking & QR System (Vercel Ready)`);
    console.log(`  Local server: http://localhost:${PORT}`);
    console.log(`  - Bokning:  http://localhost:${PORT}`);
    console.log(`  - Scanner:  http://localhost:${PORT}/scanner.html`);
    console.log(`  - Admin:    http://localhost:${PORT}/admin.html`);
    console.log(`=================================================`);
  });
}

module.exports = app;
