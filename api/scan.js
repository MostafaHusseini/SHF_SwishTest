const store = require('../lib/store');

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
    await store.syncFromCloud();
    const body = parseBody(req);
    const { token, staffName } = body;
    const checkpoint = body.checkpoint || body.station;

    if (!token) {
      return res.status(400).json({ error: 'Ingen QR-kod angiven.' });
    }

    if (!checkpoint || !['entrance', 'food'].includes(checkpoint)) {
      return res.status(400).json({ error: 'Station måste vara "entrance" eller "food".' });
    }

    // Clean token if a full URL was scanned
    let cleanToken = token.trim();
    if (cleanToken.includes('token=')) {
      const match = cleanToken.match(/token=([A-Za-z0-9_-]+)/);
      if (match) cleanToken = match[1];
    } else if (cleanToken.includes('/ticket/')) {
      cleanToken = cleanToken.split('/ticket/').pop().split('?')[0];
    }

    const ticket = store.getTicketByToken(cleanToken);

    // 1. INVALID TICKET
    if (!ticket) {
      const logEntry = {
        token: cleanToken,
        checkpoint,
        staffName: staffName || 'Personal',
        status: 'INVALID',
        result: 'REJECTED',
        reason: 'Ticket not found',
        timestamp: new Date().toISOString()
      };
      store.addScanLog(logEntry);

      return res.status(404).json({
        success: false,
        status: 'INVALID',
        color: 'red',
        sound: 'error',
        title: 'OGILTIG BILJETT',
        message: 'Koden finns inte i systemet eller är felaktig!'
      });
    }

    // 2. ENTRANCE STATION LOGIC
    if (checkpoint === 'entrance') {
      if (ticket.entered) {
        // Repeated entrance attempt -> WARNING/RED
        const logEntry = {
          ticketId: ticket.id,
          token: ticket.token,
          attendee: `${ticket.firstName} ${ticket.lastName}`,
          checkpoint: 'entrance',
          staffName: staffName || 'Entrévärd',
          status: 'ALREADY_ENTERED',
          result: 'REJECTED',
          timestamp: new Date().toISOString()
        };
        store.addScanLog(logEntry);

        const enteredTime = new Date(ticket.enteredAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
        return res.status(200).json({
          success: false,
          status: 'ALREADY_ENTERED',
          color: 'red',
          sound: 'warning',
          title: 'NEKAD: REDAN INSLÄPPT!',
          message: `${ticket.firstName} ${ticket.lastName} checkade redan in kl ${enteredTime}!`,
          ticket: {
            id: ticket.id,
            name: `${ticket.firstName} ${ticket.lastName}`,
            enteredAt: ticket.enteredAt
          }
        });
      }

      // First time entry -> APPROVED/GREEN
      store.markEntered(ticket.token);
      const logEntry = {
        ticketId: ticket.id,
        token: ticket.token,
        attendee: `${ticket.firstName} ${ticket.lastName}`,
        checkpoint: 'entrance',
        staffName: staffName || 'Entrévärd',
        status: 'APPROVED',
        result: 'GRANTED',
        timestamp: new Date().toISOString()
      };
      store.addScanLog(logEntry);
      await store.saveToCloud();

      return res.status(200).json({
        success: true,
        status: 'APPROVED',
        color: 'green',
        sound: 'success',
        title: 'GODKÄND - VÄLKOMMEN IN!',
        message: `${ticket.firstName} ${ticket.lastName}`,
        hasExtraSandwich: ticket.hasExtraSandwich,
        ticket: {
          id: ticket.id,
          name: `${ticket.firstName} ${ticket.lastName}`,
          hasExtraSandwich: ticket.hasExtraSandwich
        }
      });
    }

    // 3. FOOD STATION LOGIC
    if (checkpoint === 'food') {
      if (ticket.foodClaimed) {
        // Repeated food collection -> VIVID RED ALERT
        const logEntry = {
          ticketId: ticket.id,
          token: ticket.token,
          attendee: `${ticket.firstName} ${ticket.lastName}`,
          checkpoint: 'food',
          staffName: staffName || 'Köksansvarig',
          status: 'FOOD_ALREADY_CLAIMED',
          result: 'REJECTED',
          timestamp: new Date().toISOString()
        };
        store.addScanLog(logEntry);

        const claimedTime = new Date(ticket.foodClaimedAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
        return res.status(200).json({
          success: false,
          status: 'FOOD_ALREADY_CLAIMED',
          color: 'red',
          sound: 'buzzer_alert',
          alertLevel: 'CRITICAL',
          title: 'OPS! MATEN ÄR REDAN UTHÄMTAD!',
          message: `${ticket.firstName} ${ticket.lastName} HÄMTADE REDAN SIN MAT kl ${claimedTime}! Ge INTE ut mer mat.`,
          ticket: {
            id: ticket.id,
            name: `${ticket.firstName} ${ticket.lastName}`,
            foodClaimedAt: ticket.foodClaimedAt,
            hasExtraSandwich: ticket.hasExtraSandwich
          }
        });
      }

      // First time food collection -> APPROVED/GREEN with sandwich info
      store.markFoodClaimed(ticket.token);
      const logEntry = {
        ticketId: ticket.id,
        token: ticket.token,
        attendee: `${ticket.firstName} ${ticket.lastName}`,
        checkpoint: 'food',
        staffName: staffName || 'Köksansvarig',
        status: 'FOOD_APPROVED',
        result: 'GRANTED',
        extraSandwichGiven: ticket.hasExtraSandwich,
        timestamp: new Date().toISOString()
      };
      store.addScanLog(logEntry);
      await store.saveToCloud();

      return res.status(200).json({
        success: true,
        status: 'APPROVED',
        color: 'green',
        sound: 'success',
        title: 'MATUTLÄMNING GODKÄND! 🍽️',
        message: `${ticket.firstName} ${ticket.lastName}`,
        hasExtraSandwich: ticket.hasExtraSandwich,
        foodSummary: `1x Varmrätt / Standardmat${ticket.hasExtraSandwich ? ' + 1x EXTRA SMÖRGÅS 🥪' : ''}`,
        foodDetails: {
          standardMeal: '1x Varmrätt / Standardmat',
          extraSandwich: ticket.hasExtraSandwich ? '1x EXTRA SMÖRGÅS 🥪' : 'Ingen extra smörgås',
          hasExtraSandwich: ticket.hasExtraSandwich
        },
        ticket: {
          id: ticket.id,
          name: `${ticket.firstName} ${ticket.lastName}`,
          hasExtraSandwich: ticket.hasExtraSandwich
        }
      });
    }

    return res.status(400).json({ error: 'Okänt fel' });
  } catch (err) {
    console.error('Scan error:', err);
    return res.status(500).json({ error: err.message });
  }
};
