const fs = require('fs');
const path = require('path');

/**
 * Load simple KEY=VALUE pairs from a .env file if present (without overriding existing env vars).
 * @param {string} envPath
 */
function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

/**
 * Build runtime configuration object from environment variables.
 * @param {NodeJS.ProcessEnv} [env]
 */
function getConfig(env = process.env) {
  const adminUserIds = (env.ADMIN_USER_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const ttlMinutes = Number(env.HANDOVER_TTL_MINUTES || 30);

  return {
    port: Number(env.PORT || 3000),
    channelSecret: env.LINE_CHANNEL_SECRET || '',
    channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN || '',
    adminGroupId: (env.ADMIN_GROUP_ID || '').trim(),
    adminUserIds,
    clubName: env.CLUB_NAME || 'VIP TABLE - PRO',
    clubId: env.CLUB_ID || '000000',
    handoverTtlMs: (Number.isFinite(ttlMinutes) && ttlMinutes > 0 ? ttlMinutes : 30) * 60 * 1000,
  };
}

module.exports = { loadDotEnv, getConfig };
