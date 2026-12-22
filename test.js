const http = require('http');

function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, res => {
      let respData = '';
      res.on('data', chunk => respData += chunk);
      res.on('end', () => resolve(JSON.parse(respData)));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function runTest() {
  console.log('--- 1. [Vercel API] Creating Order with Extra Sandwich (130 SEK) ---');
  const orderRes = await post('/api/orders', {
    firstName: 'Mustafa',
    lastName: 'Husseini',
    email: 'test@forening.se',
    phone: '0701234567',
    hasExtraSandwich: true
  });
  console.log('Order created:', orderRes.orderId, 'Total:', orderRes.totalAmount, 'SEK');

  console.log('\n--- 2. [Vercel API] Simulating Swish Sandbox Payment Confirmation ---');
  const simRes = await post(`/api/simulate?orderId=${orderRes.orderId}`, {});
  console.log('Payment confirmed! Ticket created:', simRes.ticket.id, 'Token:', simRes.ticket.token);

  console.log('\n--- 3. [Vercel API] Testing Entrance Scan 1 (First arrival) ---');
  const scanEntrance1 = await post('/api/scan', {
    token: simRes.ticket.token,
    checkpoint: 'entrance',
    staffName: 'Entrédörr 1'
  });
  console.log('Status:', scanEntrance1.status, '| Color:', scanEntrance1.color, '| Title:', scanEntrance1.title);

  console.log('\n--- 4. [Vercel API] Testing Entrance Scan 2 (Repeat scan at entrance) ---');
  const scanEntrance2 = await post('/api/scan', {
    token: simRes.ticket.token,
    checkpoint: 'entrance',
    staffName: 'Entrédörr 1'
  });
  console.log('Status:', scanEntrance2.status, '| Color:', scanEntrance2.color, '| Title:', scanEntrance2.title);

  console.log('\n--- 5. [Vercel API] Testing Food Scan 1 (First food collection) ---');
  const scanFood1 = await post('/api/scan', {
    token: simRes.ticket.token,
    checkpoint: 'food',
    staffName: 'Köket'
  });
  console.log('Status:', scanFood1.status, '| Color:', scanFood1.color, '| Food details:', scanFood1.foodSummary);

  console.log('\n--- 6. [Vercel API] Testing Food Scan 2 (Repeat scan at food counter - MUST BE RED ALERT) ---');
  const scanFood2 = await post('/api/scan', {
    token: simRes.ticket.token,
    checkpoint: 'food',
    staffName: 'Köket'
  });
  console.log('Status:', scanFood2.status, '| Color:', scanFood2.color, '| ALERT Message:', scanFood2.title);
  console.log('Detailed warning:', scanFood2.message);
}

runTest().catch(console.error);
