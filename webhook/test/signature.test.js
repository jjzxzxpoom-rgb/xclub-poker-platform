const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { verifyLineSignature, createServer } = require('../src/server');

test('verifyLineSignature accepts valid HMAC-SHA256 signature', () => {
  const secret = 'test_channel_secret';
  const body = Buffer.from(JSON.stringify({ events: [] }), 'utf8');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64');

  assert.equal(verifyLineSignature(body, sig, secret), true);
});

test('verifyLineSignature rejects invalid or tampered signature', () => {
  const secret = 'test_channel_secret';
  const body = Buffer.from(JSON.stringify({ events: [] }), 'utf8');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64');

  assert.equal(verifyLineSignature(Buffer.from('tampered'), sig, secret), false);
  assert.equal(verifyLineSignature(body, 'invalid_sig', secret), false);
  assert.equal(verifyLineSignature(body, '', secret), false);
});

test('HTTP server /health returns 200 and /webhook rejects bad signature with 401', async () => {
  const server = createServer({
    config: {
      channelSecret: 'my_secret',
      channelAccessToken: 'my_token',
      clubName: 'VIP TABLE - PRO',
      clubId: '123456',
      adminGroupId: '',
      adminUserIds: [],
      handoverTtlMs: 60000,
    },
  });

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const badWebhookRes = await fetch(`http://127.0.0.1:${port}/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-line-signature': 'wrong',
      },
      body: JSON.stringify({ events: [] }),
    });
    assert.equal(badWebhookRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
