// Requirements: 116 — encryption of stored calendar OAuth tokens

const crypto = require('crypto');
const config = require('../config/env');

/**
 * AES-256-GCM envelope used for third-party OAuth tokens (Req. 116).
 *
 * OAuth access/refresh tokens are credentials: they must never be stored in
 * plaintext and never logged. The platform never sees, requests or stores a
 * calendar password - only the tokens Google hands back after consent.
 */
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

const secret = config.CALENDAR_TOKEN_SECRET || config.JWT_SECRET || 'guc-advising-calendar-fallback';
const KEY = crypto.createHash('sha256').update(String(secret)).digest();

function encrypt(plainText) {
  if (plainText === undefined || plainText === null || plainText === '') return null;

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [iv.toString('base64'), authTag.toString('base64'), ciphertext.toString('base64')].join('.');
}

function decrypt(payload) {
  if (payload === undefined || payload === null || payload === '') return null;

  const [ivPart, tagPart, dataPart] = String(payload).split('.');
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error('Encrypted token is malformed.');
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, Buffer.from(ivPart, 'base64'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64'));

  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

module.exports = { encrypt, decrypt };
