// Locks and unlocks character files that may be used on the site but not shared (AES-256-GCM).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';

const MARK = Buffer.from('DRIVEIN1');
const SETTINGS = '.env.local';

/** The key from Cloudflare's build settings, or from .env.local on your own computer. */
export function readKey() {
  const local = fs.existsSync(SETTINGS) ? /^AVATAR_KEY=(.+)$/m.exec(fs.readFileSync(SETTINGS, 'utf8'))?.[1].trim() : undefined;
  const text = process.env.AVATAR_KEY?.trim() || local;
  if (!text) return;
  const key = Buffer.from(text, 'base64url');
  if (key.length !== 32) throw new Error('AVATAR_KEY is not complete. Copy the whole value, without quotes or spaces.');
  return key;
}
/** Makes a key the first time. It goes straight into .env.local, which Git ignores, and is never printed. */
export function readOrMakeKey() {
  const old = readKey();
  if (old) return old;
  const before = fs.existsSync(SETTINGS) ? fs.readFileSync(SETTINGS, 'utf8') : '';
  const key = randomBytes(32);
  fs.writeFileSync(SETTINGS, `${before}${before && !before.endsWith('\n') ? '\n' : ''}AVATAR_KEY=${key.toString('base64url')}\n`);
  console.log(`Made a new key and saved it as AVATAR_KEY in ${SETTINGS}.`);
  return key;
}
export function lock(data, key) {
  const once = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, once);
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([MARK, once, c.getAuthTag(), body]);
}
export function unlock(file, key) {
  if (!file.subarray(0, 8).equals(MARK)) throw new Error('This is not a locked character file.');
  const c = createDecipheriv('aes-256-gcm', key, file.subarray(8, 20));
  c.setAuthTag(file.subarray(20, 36));
  try {
    return Buffer.concat([c.update(file.subarray(36)), c.final()]);
  } catch {
    throw new Error('AVATAR_KEY does not open the locked characters. Check that it is the same key as in .env.local.');
  }
}
export const shortHash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);
