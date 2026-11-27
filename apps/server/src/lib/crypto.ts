/**
 * Application-level encryption at rest (AES-256-GCM) and hashing helpers.
 * Format of an encrypted value: "v1.<base64url(iv | authTag | ciphertext)>".
 */
import crypto from 'node:crypto';
import { config } from '../config';

const VERSION = 'v1';

export function encrypt(plain: string, key: Buffer = config.keys.data): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}.${Buffer.concat([iv, tag, ct]).toString('base64url')}`;
}

export function decrypt(value: string, key: Buffer = config.keys.data): string {
  const [version, payload] = value.split('.', 2);
  if (version !== VERSION || !payload) throw new Error('Unsupported ciphertext');
  const buf = Buffer.from(payload, 'base64url');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ct = buf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

export function encryptJson(value: unknown, key?: Buffer): string {
  return encrypt(JSON.stringify(value), key);
}

export function decryptJson<T>(value: string, key?: Buffer): T {
  return JSON.parse(decrypt(value, key)) as T;
}

export function sha256(data: string | Buffer): Buffer {
  return crypto.createHash('sha256').update(data).digest();
}

export function hmac(key: Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export const randomInt = (maxExclusive: number): number => crypto.randomInt(maxExclusive);

/** Human-friendly one-time code, e.g. "K7QX-M2PA-9DHT-WC4R" (no 0/O/1/I). */
export function recoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let s = '';
    for (let i = 0; i < 4; i++) s += alphabet[crypto.randomInt(alphabet.length)];
    groups.push(s);
  }
  return groups.join('-');
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Access keys are long random codes, so a plain SHA-256 is enough to look them up. */
export function accessKeyHash(key: string): Buffer {
  return sha256(`access-key:${normalizeRecoveryCode(key)}`);
}
