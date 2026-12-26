const { loadFlex } = require('../flex/loader');
const { handleAdminCommand } = require('./adminCommandHandler');

/**
 * Parse query-like postback data string such as "action=deposit&tab=1".
 * @param {string} data
 */
function parsePostbackData(data = '') {
  const params = new URLSearchParams(data);
  return Object.fromEntries(params.entries());
}

/**
 * Map Thai keywords to Rich Menu actions.
 * @param {string} text
 * @returns {string|null}
 */
function matchKeywordAction(text = '') {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;

  if (/(เติมชิป|เติม|ฝาก|เลขบัญชี)/.test(normalized)) return 'deposit';
  if (/(ถอนชิป|ถอน|แลกชิป)/.test(normalized)) return 'withdraw';
  if (/(เข้าคลับ|คลับ|โหลด|วิธีเล่น|id คลับ)/.test(normalized)) return 'club_guide';
  if (/(โปรโมชั่น|โปร|กิจกรรม|โบนัส)/.test(normalized)) return 'promotion';
  if (/(กติกา|เรทชิป|เรท|เงื่อนไข)/.test(normalized)) return 'rules';
  if (/(แอดมิน|ติดต่อ|สอบถาม|มีปัญหา)/.test(normalized)) return 'contact_admin';
  return null;
}

/**
 * Notify admin group if ADMIN_GROUP_ID is configured.
 */
async function notifyAdminGroup(lineClient, config, text) {
  if (!config.adminGroupId) return;
  await lineClient.pushMessage(config.adminGroupId, { type: 'text', text });
}

/**
 * Build action reply message(s) for user menus.
 */
async function handleAction(action, event, deps) {
  const { lineClient, handoverStore, config } = deps;
  const userId = event.source?.userId;

  switch (action) {
    case 'deposit':
      return lineClient.replyMessage(
        event.replyToken,
        loadFlex('depositForm', { CLUB_NAME: config.clubName })
      );

    case 'withdraw':
      return lineClient.replyMessage(
        event.replyToken,
        loadFlex('withdrawForm', { CLUB_NAME: config.clubName })
      );

    case 'club_guide':
      return lineClient.replyMessage(
        event.replyToken,
        loadFlex('clubGuide', { CLUB_NAME: config.clubName, CLUB_ID: config.clubId })
      );

    case 'promotion':
      return lineClient.replyMessage(
        event.replyToken,
        loadFlex('promotion', { CLUB_NAME: config.clubName })
      );

    case 'rules':
      return lineClient.replyMessage(
        event.replyToken,
        loadFlex('rulesAndRate', { CLUB_NAME: config.clubName })
      );

    case 'contact_admin': {
      if (userId) {
        handoverStore.pause(userId, 'user_requested_admin');
        const profile = await lineClient.getProfile(userId);
        await notifyAdminGroup(
          lineClient,
          config,
          `🛎️ ลูกค้าขอติดต่อแอดมิน\n👤 ชื่อ: ${profile.displayName}\n🆔 userId: ${userId}\n(บอทหยุดตอบอัตโนมัติชั่วคราวแล้ว — พิมพ์ !bot on ${userId} เมื่อดูแลเสร็จ)`
        );
      }
      return lineClient.replyMessage(event.replyToken, {
        type: 'text',
        text: '🛎️ กำลังประสานงานแอดมินเข้าดูแลครับ สามารถพิมพ์รายละเอียดหรือส่งภาพทิ้งไว้ได้เลย แอดมินจะรีบตอบกลับทันทีครับ 🙏',
      });
    }

    default:
      return null;
  }
}

/**
 * Process a single LINE webhook event.
 * @param {object} event
 * @param {{ lineClient: any, handoverStore: any, config: any }} deps
 */
async function handleEvent(event, deps) {
  const { lineClient, handoverStore, config } = deps;

  // 1. Handle admin commands first (in group or from admin users)
  if (event.type === 'message' && event.message?.type === 'text') {
    const handledAdmin = await handleAdminCommand(event, deps);
    if (handledAdmin) return;
  }

  // Ignore non-user group chatter unless it was an admin command
  if (event.source?.type && event.source.type !== 'user') {
    return;
  }

  const userId = event.source?.userId;

  // 2. Follow event (Greeting)
  if (event.type === 'follow') {
    return lineClient.replyMessage(event.replyToken, {
      type: 'text',
      text: [
        `ยินดีต้อนรับสู่ ${config.clubName} ครับ ♠️✨`,
        'ศูนย์บริการดูแลสมาชิก เติม–ถอนชิป รวดเร็ว ปลอดภัย ตลอด 24 ชั่วโมง',
        '',
        '1️⃣ กด "วิธีเข้าคลับ" — แอดมินจะเข้ามาดูแลและแนะนำขั้นตอนให้ครับ',
        '2️⃣ กด "เติมชิป" แล้วแจ้ง User / ID ในเกม',
        '3️⃣ โอนยอดและส่งสลิปที่มี QR Code — แอดมินเติมชิปให้ทันทีครับ',
      ].join('\n'),
    });
  }

  // 3. Postback from Rich Menu or Flex buttons
  if (event.type === 'postback') {
    const { action } = parsePostbackData(event.postback?.data);
    if (action) {
      return handleAction(action, event, deps);
    }
    return;
  }

  // 4. Image message (Slip upload)
  if (event.type === 'message' && event.message?.type === 'image') {
    const profile = userId ? await lineClient.getProfile(userId) : { displayName: 'สมาชิก' };
    await notifyAdminGroup(
      lineClient,
      config,
      [
        '🧾 มีลูกค้าส่งรูปภาพ/สลิปเข้ามาใหม่!',
        `👤 ชื่อ: ${profile.displayName}`,
        `🆔 userId: ${userId || 'unknown'}`,
        `🖼️ messageId: ${event.message.id}`,
        `💡 ปิดบอทชั่วคราว: !bot off ${userId || ''}`,
      ].join('\n')
    );

    if (!userId || !handoverStore.isPaused(userId)) {
      return lineClient.replyMessage(event.replyToken, {
        type: 'text',
        text: 'ได้รับภาพ/สลิปเรียบร้อยครับ แอดมินกำลังตรวจสอบยอดเงินและดำเนินการเติมชิปให้สักครู่นะครับ ⏳',
      });
    }
    return;
  }

  // 5. Text message
  if (event.type === 'message' && event.message?.type === 'text') {
    // If human handover is active, do not interrupt admin conversation
    if (userId && handoverStore.isPaused(userId)) {
      return;
    }

    const matchedAction = matchKeywordAction(event.message.text);
    if (matchedAction) {
      return handleAction(matchedAction, event, deps);
    }
  }
}

module.exports = {
  handleEvent,
  parsePostbackData,
  matchKeywordAction,
};
