/**
 * Handle admin commands sent in the Admin Group or by configured Admin User IDs.
 * Commands:
 *   !groupid            -> Reply with current groupId/roomId
 *   !bot off <userId>   -> Pause bot auto-replies for userId (Human Handover)
 *   !bot on <userId>    -> Resume bot auto-replies for userId
 *   !status <userId>    -> Check whether bot is active or paused for userId
 *   !help               -> Show available admin commands
 */
async function handleAdminCommand(event, { lineClient, handoverStore, config }) {
  const text = (event.message?.text || '').trim();
  if (!text.startsWith('!')) return false;

  const source = event.source || {};
  const isFromAdminGroup = Boolean(config.adminGroupId && source.groupId === config.adminGroupId);
  const isFromAdminUser = Boolean(source.userId && config.adminUserIds.includes(source.userId));
  const isGroupSetupCommand = text.toLowerCase() === '!groupid';

  // Allow !groupid in any group so admin can discover the group ID during setup
  if (!isGroupSetupCommand && !isFromAdminGroup && !isFromAdminUser) {
    return false;
  }

  const [cmd, arg1, arg2] = text.split(/\s+/);
  const lowerCmd = cmd.toLowerCase();

  if (lowerCmd === '!groupid') {
    const id = source.groupId || source.roomId || source.userId || 'unknown';
    await lineClient.replyMessage(event.replyToken, {
      type: 'text',
      text: `🆔 Chat ID: ${id}\n(นำไปใส่ใน .env ช่อง ADMIN_GROUP_ID ได้เลยครับ)`,
    });
    return true;
  }

  if (lowerCmd === '!bot' && (arg1 === 'off' || arg1 === 'on')) {
    const targetUserId = arg2 || source.userId;
    if (!targetUserId) {
      await lineClient.replyMessage(event.replyToken, {
        type: 'text',
        text: '⚠️ กรุณาระบุ userId เช่น !bot off U123456...',
      });
      return true;
    }

    if (arg1 === 'off') {
      handoverStore.pause(targetUserId, 'admin_command');
      await lineClient.replyMessage(event.replyToken, {
        type: 'text',
        text: `🔇 ปิดบอทชั่วคราวสำหรับ ${targetUserId} แล้ว (แอดมินตอบเองได้เต็มที่)`,
      });
    } else {
      handoverStore.resume(targetUserId);
      await lineClient.replyMessage(event.replyToken, {
        type: 'text',
        text: `🤖 เปิดบอทอัตโนมัติสำหรับ ${targetUserId} เรียบร้อยแล้ว`,
      });
    }
    return true;
  }

  if (lowerCmd === '!status') {
    const targetUserId = arg1 || source.userId;
    const status = handoverStore.getStatus(targetUserId);
    const msg = status
      ? `🔇 ${targetUserId} อยู่ในโหมดแอดมินดูแลเอง (เหตุผล: ${status.reason})`
      : `🤖 ${targetUserId} อยู่ในโหมดบอทอัตโนมัติ`;
    await lineClient.replyMessage(event.replyToken, { type: 'text', text: msg });
    return true;
  }

  if (lowerCmd === '!help') {
    await lineClient.replyMessage(event.replyToken, {
      type: 'text',
      text: [
        '🛠️ คำสั่งแอดมิน VIP TABLE - PRO',
        '• !groupid — ดู Group ID ปัจจุบัน',
        '• !bot off <userId> — ปิดบอทให้แอดมินคุยเอง',
        '• !bot on <userId> — เปิดบอทกลับมาทำงาน',
        '• !status <userId> — เช็กสถานะบอทของลูกค้า',
      ].join('\n'),
    });
    return true;
  }

  return false;
}

module.exports = { handleAdminCommand };
