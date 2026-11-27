/**
 * Create an admin account with two-factor authentication.
 *
 *   npm run admin:create -- --username alex --role admin
 *
 * Prints a generated password and a QR code to scan with an authenticator
 * app (Aegis, 2FAS, Google Authenticator, …). Nothing is shown again.
 */
import { parseArgs } from 'node:util';
import QRCode from 'qrcode';
import { pool, isUniqueViolation } from '../db';
import { migrate } from '../migrate';
import { encrypt, randomToken } from '../lib/crypto';
import { hashSecret } from '../lib/passwords';
import { generateTotpSecret, otpauthUrl } from '../lib/totp';

export async function createAdmin(username: string, role: 'moderator' | 'admin', password?: string, totpSecret?: string) {
  const secret = totpSecret ?? generateTotpSecret();
  const pass = password ?? randomToken(15);
  await pool.query(`INSERT INTO admins (username, password_hash, totp_secret_enc, role) VALUES ($1, $2, $3, $4)`, [
    username,
    await hashSecret(pass),
    encrypt(secret),
    role,
  ]);
  return { password: pass, secret, url: otpauthUrl('SafeSpace', username, secret) };
}

async function main() {
  const { values } = parseArgs({
    options: { username: { type: 'string' }, role: { type: 'string', default: 'moderator' } },
  });
  const username = values.username?.trim();
  const role = values.role === 'admin' ? 'admin' : 'moderator';
  if (!username || !/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
    console.error('Usage: npm run admin:create -- --username <name> [--role moderator|admin]');
    process.exit(1);
  }
  await migrate(() => {});
  try {
    const created = await createAdmin(username, role);
    console.log(`\nAdmin "${username}" created with role "${role}".\n`);
    console.log(`  Password:     ${created.password}`);
    console.log(`  2FA secret:   ${created.secret}`);
    console.log(`  2FA URI:      ${created.url}\n`);
    console.log(await QRCode.toString(created.url, { type: 'terminal', small: true }));
    console.log('Scan the QR code with an authenticator app, then sign in at /admin/login.');
    console.log('Store the password in a password manager — it is not shown again.\n');
  } catch (err) {
    if (isUniqueViolation(err)) console.error(`An admin called "${username}" already exists.`);
    else throw err;
  } finally {
    await pool.end();
  }
}

if (process.argv[1]?.includes('create-admin')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
