const store = require('../lib/store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  await store.syncFromCloud();

  // GET: Overview data
  if (req.method === 'GET') {
    const tickets = store.getAllTickets();
    const logs = store.getScanLogs();

    const totalTickets = tickets.length;
    const totalEntered = tickets.filter(t => t.entered).length;
    const totalFoodClaimed = tickets.filter(t => t.foodClaimed).length;
    const totalExtraSandwiches = tickets.filter(t => t.hasExtraSandwich).length;
    const totalRevenue = tickets.reduce((sum, t) => sum + (t.totalAmount || 0), 0);

    const emails = tickets.map(t => ({
      recipientName: `${t.firstName} ${t.lastName}`,
      to: t.email,
      subject: `Bokningsbekräftelse & Biljett: Föreningens Festkväll (${t.id})`,
      sentAt: t.createdAt,
      text: `Hej ${t.firstName}!\n\nTack för din betalning via Swish på ${t.totalAmount} SEK.\nDin biljett är nu bekräftad!\n\nBiljett-ID: ${t.id}\nMatval: 1x Varmrätt${t.hasExtraSandwich ? ' + 1x Extra Smörgås (30 kr)' : ''}\n\nVisa upp din QR-kod vid ankomst:\nhttps://shfswishtest.vercel.app/ticket.html?token=${t.token}\n\nVarmt välkommen!`
    }));

    return res.status(200).json({
      stats: {
        totalTickets,
        totalEntered,
        totalFoodClaimed,
        totalExtraSandwiches,
        totalRevenue
      },
      tickets,
      emails,
      logs: logs.slice(-20).reverse()
    });
  }

  // POST: Reset demo data
  if (req.method === 'POST') {
    const emptyData = store.reset();
    await store.saveToCloud(emptyData);
    return res.status(200).json({ success: true, message: 'Demodata har återställts.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
