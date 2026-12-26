/**
 * In-memory Human Handover store.
 * Tracks users whose bot auto-replies are paused so an admin can chat directly.
 */
class HandoverStore {
  /**
   * @param {number} [ttlMs=1800000] Default pause duration in milliseconds (30 minutes).
   */
  constructor(ttlMs = 30 * 60 * 1000) {
    this.ttlMs = ttlMs;
    /** @type {Map<string, { pausedUntil: number, reason: string }>} */
    this.pausedUsers = new Map();
  }

  /**
   * Pause bot responses for a user.
   * @param {string} userId
   * @param {string} [reason='admin']
   * @param {number} [now=Date.now()]
   */
  pause(userId, reason = 'admin', now = Date.now()) {
    if (!userId) return;
    this.pausedUsers.set(userId, {
      pausedUntil: now + this.ttlMs,
      reason,
    });
  }

  /**
   * Resume bot responses for a user.
   * @param {string} userId
   * @returns {boolean} True if user was previously paused.
   */
  resume(userId) {
    return this.pausedUsers.delete(userId);
  }

  /**
   * Check whether bot responses are currently paused for a user.
   * Automatically clears expired entries.
   * @param {string} userId
   * @param {number} [now=Date.now()]
   * @returns {boolean}
   */
  isPaused(userId, now = Date.now()) {
    const entry = this.pausedUsers.get(userId);
    if (!entry) return false;
    if (now >= entry.pausedUntil) {
      this.pausedUsers.delete(userId);
      return false;
    }
    return true;
  }

  /**
   * Get pause metadata for a user if active.
   * @param {string} userId
   * @param {number} [now=Date.now()]
   */
  getStatus(userId, now = Date.now()) {
    if (!this.isPaused(userId, now)) return null;
    return this.pausedUsers.get(userId);
  }
}

module.exports = { HandoverStore };
