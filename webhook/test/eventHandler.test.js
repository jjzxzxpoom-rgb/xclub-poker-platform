const test = require('node:test');
const assert = require('node:assert/strict');
const { HandoverStore } = require('../src/handoverStore');
const { handleEvent, matchKeywordAction } = require('../src/handlers/eventHandler');

function createMockDeps() {
  const replies = [];
  const pushes = [];
  const lineClient = {
    async replyMessage(replyToken, message) {
      replies.push({ replyToken, message });
    },
    async pushMessage(to, message) {
      pushes.push({ to, message });
    },
    async getProfile(userId) {
      return { userId, displayName: 'TestPlayer' };
    },
  };
  const handoverStore = new HandoverStore(60_000);
  const config = {
    clubName: 'VIP TABLE - PRO',
    clubId: '888999',
    adminGroupId: 'C_ADMIN_GROUP',
    adminUserIds: ['U_ADMIN_1'],
  };
  return { lineClient, handoverStore, config, replies, pushes };
}

test('matchKeywordAction maps Thai keywords accurately', () => {
  assert.equal(matchKeywordAction('เติมชิปครับ'), 'deposit');
  assert.equal(matchKeywordAction('ขอถอนหน่อย'), 'withdraw');
  assert.equal(matchKeywordAction('ขอ id คลับ'), 'club_guide');
  assert.equal(matchKeywordAction('มีโปรโมชั่นอะไรบ้าง'), 'promotion');
  assert.equal(matchKeywordAction('ดูกติกา'), 'rules');
  assert.equal(matchKeywordAction('ติดต่อแอดมิน'), 'contact_admin');
  assert.equal(matchKeywordAction('สวัสดีครับ'), null);
});

test('follow event sends greeting message', async () => {
  const deps = createMockDeps();
  await handleEvent(
    { type: 'follow', replyToken: 'rt1', source: { type: 'user', userId: 'U1' } },
    deps
  );
  assert.equal(deps.replies.length, 1);
  assert.match(deps.replies[0].message.text, /VIP TABLE - PRO/);
});

test('postback action=club_guide replies with Flex Message inviting admin assistance', async () => {
  const deps = createMockDeps();
  await handleEvent(
    {
      type: 'postback',
      replyToken: 'rt2',
      source: { type: 'user', userId: 'U1' },
      postback: { data: 'action=club_guide' },
    },
    deps
  );
  assert.equal(deps.replies.length, 1);
  assert.equal(deps.replies[0].message.type, 'flex');
  assert.match(JSON.stringify(deps.replies[0].message), /แอดมิน/);
});

test('image message notifies admin group and replies to user', async () => {
  const deps = createMockDeps();
  await handleEvent(
    {
      type: 'message',
      replyToken: 'rt3',
      source: { type: 'user', userId: 'U1' },
      message: { type: 'image', id: 'IMG_101' },
    },
    deps
  );
  assert.equal(deps.pushes.length, 1);
  assert.equal(deps.pushes[0].to, 'C_ADMIN_GROUP');
  assert.match(deps.pushes[0].message.text, /IMG_101/);
  assert.equal(deps.replies.length, 1);
  assert.match(deps.replies[0].message.text, /สลิป/);
});

test('admin commands !bot off and !bot on control Human Handover', async () => {
  const deps = createMockDeps();

  // Admin pauses bot for U1
  await handleEvent(
    {
      type: 'message',
      replyToken: 'rt4',
      source: { type: 'group', groupId: 'C_ADMIN_GROUP', userId: 'U_ADMIN_1' },
      message: { type: 'text', text: '!bot off U1' },
    },
    deps
  );
  assert.equal(deps.handoverStore.isPaused('U1'), true);

  // User sends keyword while paused -> bot stays silent
  await handleEvent(
    {
      type: 'message',
      replyToken: 'rt5',
      source: { type: 'user', userId: 'U1' },
      message: { type: 'text', text: 'เติมชิป' },
    },
    deps
  );
  assert.equal(deps.replies.length, 1); // Only the admin command reply

  // Admin resumes bot for U1
  await handleEvent(
    {
      type: 'message',
      replyToken: 'rt6',
      source: { type: 'group', groupId: 'C_ADMIN_GROUP', userId: 'U_ADMIN_1' },
      message: { type: 'text', text: '!bot on U1' },
    },
    deps
  );
  assert.equal(deps.handoverStore.isPaused('U1'), false);
});
