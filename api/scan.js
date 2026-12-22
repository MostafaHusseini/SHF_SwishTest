const store = require('../lib/store');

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
    const { token, checkpoint, staffName } = req.body || {};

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

    let ticket = store.getTicketByToken(cleanToken) || store.getTicketById(cleanToken);

    if (!ticket) {
      store.addScanLog({
        success: false,
        token: cleanToken,
        checkpoint,
        staffName: staffName || 'Personal',
        reason: 'TICKET_NOT_FOUND'
      });

      return res.status(404).json({
        success: false,
        status: 'INVALID',
        color: 'red',
        sound: 'error',
        title: 'OGILTIG BILJETT',
        message: 'Koden finns inte i systemet eller är felaktig!'
      });
    }

    const now = new Date();
    const formattedTime = now.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });

    // --- CHECKPOINT: ENTRÉ ---
    if (checkpoint === 'entrance') {
      if (ticket.entered) {
        const prevTime = new Date(ticket.enteredAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
        
        store.addScanLog({
          success: false,
          ticketId: ticket.id,
          attendee: `${ticket.firstName} ${ticket.lastName}`,
          checkpoint: 'entrance',
          staffName: staffName || 'Entrépersonal',
          reason: 'ALREADY_ENTERED'
        });

        return res.status(200).json({
          success: false,
          status: 'ALREADY_ENTERED',
          color: 'red',
          sound: 'error',
          title: 'NEKAD: REDAN INSLÄPPT!',
          message: `${ticket.firstName} ${ticket.lastName} släpptes redan in kl ${prevTime}!`,
          ticket: {
            id: ticket.id,
            name: `${ticket.firstName} ${ticket.lastName}`,
            enteredAt: ticket.enteredAt
          }
        });
      }

      // First time entrance: APPROVE
      store.updateTicket(ticket.id, {
        entered: true,
        enteredAt: now.toISOString()
      });

      store.addScanLog({
        success: true,
        ticketId: ticket.id,
        attendee: `${ticket.firstName} ${ticket.lastName}`,
        checkpoint: 'entrance',
        staffName: staffName || 'Entrépersonal'
      });

      return res.status(200).json({
        success: true,
        status: 'APPROVED',
        color: 'green',
        sound: 'success',
        title: 'GODKÄND - VÄLKOMMEN IN!',
        message: `${ticket.firstName} ${ticket.lastName} är nu insläppt (kl ${formattedTime}).`,
        ticket: {
          id: ticket.id,
          name: `${ticket.firstName} ${ticket.lastName}`,
          hasExtraSandwich: ticket.hasExtraSandwich,
          enteredAt: now.toISOString()
        }
      });
    }

    // --- CHECKPOINT: MAT & KÖK ---
    if (checkpoint === 'food') {
      // "OPS! If the stuff scans code once again it shall be red so they know that they 've already got their food."
      if (ticket.foodClaimed) {
        const prevTime = new Date(ticket.foodClaimedAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });

        store.addScanLog({
          success: false,
          ticketId: ticket.id,
          attendee: `${ticket.firstName} ${ticket.lastName}`,
          checkpoint: 'food',
          staffName: staffName || 'Kökspersonal',
          reason: 'FOOD_ALREADY_CLAIMED'
        });

        return res.status(200).json({
          success: false,
          status: 'FOOD_ALREADY_CLAIMED',
          color: 'red',
          sound: 'alarm',
          title: 'OPS! MATEN ÄR REDAN UTHÄMTAD!',
          message: `${ticket.firstName} ${ticket.lastName} HÄMTADE REDAN SIN MAT kl ${prevTime}! Ge INTE ut mer mat.`,
          ticket: {
            id: ticket.id,
            name: `${ticket.firstName} ${ticket.lastName}`,
            foodClaimedAt: ticket.foodClaimedAt,
            hasExtraSandwich: ticket.hasExtraSandwich
          }
        });
      }

      // First time food: APPROVE
      store.updateTicket(ticket.id, {
        foodClaimed: true,
        foodClaimedAt: now.toISOString()
      });

      store.addScanLog({
        success: true,
        ticketId: ticket.id,
        attendee: `${ticket.firstName} ${ticket.lastName}`,
        checkpoint: 'food',
        staffName: staffName || 'Kökspersonal'
      });

      const foodSummary = ticket.hasExtraSandwich
        ? '1x Varmrätt / Standardmat + 1x EXTRA SMÖRGÅS 🥪'
        : '1x Varmrätt / Standardmat (Ingen extra smörgås)';

      return res.status(200).json({
        success: true,
        status: 'APPROVED',
        color: 'green',
        sound: 'success',
        title: 'GODKÄND - LÄMNA UT MAT!',
        foodSummary,
        message: `Lämna ut till ${ticket.firstName} ${ticket.lastName}:`,
        hasExtraSandwich: ticket.hasExtraSandwich,
        ticket: {
          id: ticket.id,
          name: `${ticket.firstName} ${ticket.lastName}`,
          hasExtraSandwich: ticket.hasExtraSandwich,
          foodClaimedAt: now.toISOString()
        }
      });
    }

  } catch (err) {
    console.error('Scan error:', err);
    return res.status(500).json({ error: err.message });
  }
};
