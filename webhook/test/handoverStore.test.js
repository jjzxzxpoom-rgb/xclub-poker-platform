const test = require('node:test');
const assert = require('node:assert/strict');
const { HandoverStore } = require('../src/handoverStore');

test('HandoverStore pauses, checks status, and resumes user', () => {
  const store = new HandoverStore(10_000);
  const userId = 'U12345';
  const t0 = 1_000_000;

  assert.equal(store.isPaused(userId, t0), false);

  store.pause(userId, 'admin_command', t0);
  assert.equal(store.isPaused(userId, t0 + 5_000), true);
  assert.equal(store.getStatus(userId, t0 + 5_000).reason, 'admin_command');

  assert.equal(store.resume(userId), true);
  assert.equal(store.isPaused(userId, t0 + 5_000), false);
});

test('HandoverStore expires pause after TTL', () => {
  const store = new HandoverStore(5_000);
  const userId = 'U99999';
  const t0 = 2_000_000;

  store.pause(userId, 'user_requested_admin', t0);
  assert.equal(store.isPaused(userId, t0 + 4_999), true);
  assert.equal(store.isPaused(userId, t0 + 5_000), false);
});
