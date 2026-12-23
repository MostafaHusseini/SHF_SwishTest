const store = require('../lib/store');

function parseQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const url = new URL(req.url, 'http://localhost');
    return Object.fromEntries(url.searchParams);
  } catch (e) {
    return {};
  }
}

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

  await store.syncFromCloud();

  const query = parseQuery(req);
  const token = query.token;
  const id = query.id;

  if (!token && !id) {
    return res.status(400).json({ error: 'Token eller biljetts-ID krävs.' });
  }

  const ticket = token ? store.getTicketByToken(token) : store.getTicketById(id);
  if (!ticket) {
    return res.status(404).json({ error: 'Biljetten hittades inte' });
  }

  return res.status(200).json({
    success: true,
    ticket
  });
};
