/**
 * DEVELOPMENT ONLY: demo data for trying the site locally.
 *
 *   npm run seed
 *
 * Creates (if missing):
 *   admin / dev-admin-password  (role admin, prints the 2FA secret + QR)
 *   five demo identities with FIXED access keys (two adults, two under-18s,
 *   one approved Trained Volunteer). Paste a key at /restore to become one.
 *
 * `npm run seed -- --code` prints the admin's current 2FA code instead.
 */
import QRCode from 'qrcode';
import { generateAvatar, generateHandle, type AgeBracket, type SupportStyle } from '@liberhack/shared';
import { config } from '../config';
import { one, pool, query } from '../db';
import { migrate } from '../migrate';
import { accessKeyHash, decrypt, randomInt } from '../lib/crypto';
import { otpauthUrl, totp } from '../lib/totp';
import { createAdmin } from './create-admin';

if (config.isProd) {
  console.error('Refusing to seed demo data in production.');
  process.exit(1);
}

const ADMIN_PASSWORD = 'dev-admin-password';

interface Demo {
  label: string;
  /** Fixed demo access key so you can switch between demo identities. */
  key: string;
  bracket: AgeBracket;
  canHelp: string[];
  needsHelp: string[];
  style: SupportStyle;
  volunteer?: boolean;
}

const DEMOS: Demo[] = [
  { label: 'adult 1', key: 'ADLT-AAAA-2222-2222', bracket: 'adult', canHelp: ['work_burnout', 'loneliness'], needsHelp: ['breakups'], style: 'listen' },
  { label: 'adult 2', key: 'ADLT-BBBB-2222-2222', bracket: 'adult', canHelp: ['breakups', 'anxiety'], needsHelp: ['work_burnout'], style: 'listen' },
  { label: 'teen 1', key: 'TEEN-AAAA-2222-2222', bracket: 'under18', canHelp: ['friendships'], needsHelp: ['school_stress', 'exams'], style: 'advice' },
  { label: 'teen 2', key: 'TEEN-BBBB-2222-2222', bracket: 'under18', canHelp: ['exams', 'school_stress'], needsHelp: ['family'], style: 'advice' },
  {
    label: 'Trained Volunteer',
    key: 'VLNT-AAAA-2222-2222',
    bracket: 'adult',
    canHelp: ['school_stress', 'anxiety', 'loneliness', 'family'],
    needsHelp: [],
    style: 'listen',
    volunteer: true,
  },
];

async function seedAdmin() {
  const existing = await one(`SELECT 1 FROM admins WHERE username = 'admin'`);
  if (existing) {
    console.log('• admin already exists (use `npm run seed -- --code` for a 2FA code)');
    return;
  }
  const created = await createAdmin('admin', 'admin', ADMIN_PASSWORD);
  console.log(`• admin / ${ADMIN_PASSWORD}   2FA secret: ${created.secret}`);
  console.log(await QRCode.toString(created.url, { type: 'terminal', small: true }));
}

async function seedIdentity(demo: Demo) {
  const hash = accessKeyHash(demo.key);
  const exists = await one(`SELECT 1 FROM users WHERE access_key_hash = $1`, [hash]);
  if (!exists) {
    const user = await one<{ id: string }>(
      `INSERT INTO users (age_bracket, access_key_hash) VALUES ($1, $2) RETURNING id`,
      [demo.bracket, hash],
    );
    const avatar = generateAvatar(randomInt);
    await query(
      `INSERT INTO profiles (user_id, handle, avatar_color, avatar_shape, can_help, needs_help, style, setup_done)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
      [user!.id, generateHandle(randomInt), avatar.color, avatar.shape, demo.canHelp, demo.needsHelp, demo.style],
    );
    if (demo.volunteer) {
      await query(
        `INSERT INTO volunteer_applications (user_id, status, modules_completed, quiz_attempts, quiz_best_score, quiz_passed_at, decided_at)
         VALUES ($1, 'approved', ARRAY['listening','boundaries','crisis','privacy','platform'], 1, 100, now(), now())`,
        [user!.id],
      );
      await query(
        `INSERT INTO volunteers (user_id, status, probation_remaining, daily_cap_minutes) VALUES ($1, 'active', 0, $2)`,
        [user!.id, config.volunteers.defaultDailyCapMinutes],
      );
    }
  }
  console.log(`• ${demo.label.padEnd(18)} access key ${demo.key}${exists ? '  (already existed)' : ''}`);
}

async function printCode() {
  const admin = await one<{ totp_secret_enc: string }>(`SELECT totp_secret_enc FROM admins WHERE username = 'admin'`);
  if (!admin) {
    console.error('No "admin" account yet: run `npm run seed` first.');
    return;
  }
  const secret = decrypt(admin.totp_secret_enc);
  console.log(`Current 2FA code for "admin": ${totp(secret)}   (${otpauthUrl('LiberHack', 'admin', secret)})`);
}

async function main() {
  await migrate(() => {});
  if (process.argv.includes('--code')) {
    await printCode();
  } else {
    console.log('Seeding demo data (development only):');
    await seedAdmin();
    for (const demo of DEMOS) await seedIdentity(demo);
    console.log('\nDone. Paste an access key at http://localhost:3000/restore to become a demo person,');
    console.log('or just press "Start talking". Admin: http://localhost:3000/admin/login');
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
