const http = require('http');
const crypto = require('crypto');
const path = require('path');
const { loadDotEnv, getConfig } = require('./config');
const { HandoverStore } = require('./handoverStore');
const { LineClient } = require('./services/lineClient');
const { handleEvent } = require('./handlers/eventHandler');

/**
 * Verify LINE X-Line-Signature header using HMAC-SHA256 and constant-time comparison.
 * @param {Buffer|string} rawBody
 * @param {string} signature
 * @param {string} channelSecret
 * @returns {boolean}
 */
function verifyLineSignature(rawBody, signature, channelSecret) {
  if (!rawBody || !signature || !channelSecret) return false;
  const expected = crypto
    .createHmac('sha256', channelSecret)
    .update(rawBody)
    .digest('base64');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Read full request body as Buffer.
 * @param {http.IncomingMessage} req
 * @returns {Promise<Buffer>}
 */
function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Create HTTP server instance (exported for testing).
 * @param {object} [customDeps]
 */
function createServer(customDeps = {}) {
  const config = customDeps.config || getConfig();
  const handoverStore = customDeps.handoverStore || new HandoverStore(config.handoverTtlMs);
  const lineClient = customDeps.lineClient || new LineClient(config.channelAccessToken);

  return http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: config.clubName }));
      return;
    }

    if (req.method === 'POST' && req.url === '/webhook') {
      try {
        const rawBody = await readRawBody(req);
        const signature = req.headers['x-line-signature'];

        if (!verifyLineSignature(rawBody, String(signature || ''), config.channelSecret)) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid signature' }));
          return;
        }

        const payload = JSON.parse(rawBody.toString('utf8'));
        const events = Array.isArray(payload.events) ? payload.events : [];

        // Respond 200 immediately as recommended by LINE, process events asynchronously
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));

        await Promise.allSettled(
          events.map((event) => handleEvent(event, { lineClient, handoverStore, config }))
        );
      } catch (err) {
        console.error('[Webhook Error]', err);
        if (!res.headersSent) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Bad Request' }));
        }
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });
}

if (require.main === module) {
  loadDotEnv(path.resolve(__dirname, '..', '.env'));
  const config = getConfig();
  const server = createServer({ config });
  server.listen(config.port, () => {
    console.log(`♠️ ${config.clubName} LINE Webhook listening on port ${config.port}`);
  });
}

module.exports = { createServer, verifyLineSignature };
