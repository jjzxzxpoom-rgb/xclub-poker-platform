const fs = require('fs');
const path = require('path');

const FLEX_DIR = __dirname;
const cache = new Map();

/**
 * Load a Flex Message JSON file and replace {{KEY}} placeholders safely.
 * @param {string} name File base name without .json
 * @param {Record<string, string>} [vars={}]
 * @returns {object}
 */
function loadFlex(name, vars = {}) {
  if (!cache.has(name)) {
    const filePath = path.join(FLEX_DIR, `${name}.json`);
    cache.set(name, fs.readFileSync(filePath, 'utf8'));
  }
  let raw = cache.get(name);
  for (const [key, value] of Object.entries(vars)) {
    const safeVal = JSON.stringify(String(value ?? '')).slice(1, -1);
    raw = raw.replaceAll(`{{${key}}}`, safeVal);
  }
  return JSON.parse(raw);
}

module.exports = { loadFlex };
