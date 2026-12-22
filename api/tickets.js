const store = require('../lib/store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const token = req.query.token;
  const id = req.query.id;

  let ticket = null;
  if (token) {
    ticket = store.getTicketByToken(token);
  } else if (id) {
    ticket = store.getTicketById(id);
  }

  if (!ticket) {
    return res.status(404).json({ error: 'Biljetten hittades inte' });
  }

  return res.status(200).json({ ticket });
};
