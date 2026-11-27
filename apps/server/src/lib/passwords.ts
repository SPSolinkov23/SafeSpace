import argon2 from 'argon2';

const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashSecret(secret: string): Promise<string> {
  return argon2.hash(secret, OPTIONS);
}

export async function verifySecret(hash: string, secret: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, secret);
  } catch {
    return false;
  }
}

// Verifying against a dummy hash when the account doesn't exist keeps the
// response time the same, so attackers can't probe which usernames exist.
let dummyHash: Promise<string> | null = null;
export async function burnVerifyTime(secret: string): Promise<void> {
  dummyHash ??= hashSecret('safespace-dummy-password');
  await verifySecret(await dummyHash, secret);
}
