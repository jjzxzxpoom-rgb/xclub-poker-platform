const LINE_API_BASE = 'https://api.line.me/v2/bot';

/**
 * Lightweight LINE Messaging API client using built-in fetch (Node >= 18).
 */
class LineClient {
  /**
   * @param {string} channelAccessToken
   */
  constructor(channelAccessToken) {
    this.token = channelAccessToken;
  }

  /**
   * @param {string} endpoint
   * @param {object} body
   */
  async _post(endpoint, body) {
    if (!this.token) {
      throw new Error('LINE_CHANNEL_ACCESS_TOKEN is not configured');
    }
    const res = await fetch(`${LINE_API_BASE}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`LINE API ${endpoint} failed (${res.status}): ${errText}`);
    }
    return res.json().catch(() => ({}));
  }

  /**
   * Reply to a webhook event using replyToken.
   * @param {string} replyToken
   * @param {Array<object>} messages
   */
  replyMessage(replyToken, messages) {
    return this._post('/message/reply', {
      replyToken,
      messages: Array.isArray(messages) ? messages : [messages],
    });
  }

  /**
   * Push messages to a user, group, or room ID.
   * @param {string} to
   * @param {Array<object>} messages
   */
  pushMessage(to, messages) {
    return this._post('/message/push', {
      to,
      messages: Array.isArray(messages) ? messages : [messages],
    });
  }

  /**
   * Fetch user profile (displayName, pictureUrl, statusMessage).
   * @param {string} userId
   */
  async getProfile(userId) {
    if (!this.token) return { userId, displayName: 'สมาชิก' };
    const res = await fetch(`${LINE_API_BASE}/profile/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${this.token}` },
    });
    if (!res.ok) return { userId, displayName: 'สมาชิก' };
    return res.json();
  }
}

module.exports = { LineClient };
