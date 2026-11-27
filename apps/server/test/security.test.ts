import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, hotp, totp, verifyTotp } from '../src/lib/totp';
import { decrypt, encrypt, normalizeRecoveryCode, recoveryCode } from '../src/lib/crypto';
import { computePriority } from '../src/moderation/priority';
import { gradeQuiz, QUIZ } from '../src/volunteers/training';

describe('TOTP (RFC 6238 / RFC 4226 test vectors)', () => {
  const rfcSecret = Buffer.from('12345678901234567890');

  it('matches the RFC 4226 HOTP values', () => {
    expect(hotp(rfcSecret, 0)).toBe('755224');
    expect(hotp(rfcSecret, 1)).toBe('287082');
    expect(hotp(rfcSecret, 9)).toBe('520489');
  });

  it('matches the RFC 6238 SHA-1 value at T=59s (8 digits truncated to 6)', () => {
    expect(totp(base32Encode(rfcSecret), 59_000)).toBe('287082');
  });

  it('round-trips base32', () => {
    expect(base32Decode(base32Encode(rfcSecret)).equals(rfcSecret)).toBe(true);
  });

  it('accepts the current code and ±1 step, rejects others', () => {
    const secret = base32Encode(rfcSecret);
    const now = 1_700_000_000_000;
    expect(verifyTotp(secret, totp(secret, now), now)).not.toBeNull();
    expect(verifyTotp(secret, totp(secret, now - 30_000), now)).not.toBeNull();
    expect(verifyTotp(secret, totp(secret, now - 120_000), now)).toBeNull();
    expect(verifyTotp(secret, 'abcdef', now)).toBeNull();
  });
});

describe('encryption at rest', () => {
  it('round-trips and never stores plaintext', () => {
    const enc = encrypt('Здравей, как си?');
    expect(enc.startsWith('v1.')).toBe(true);
    expect(enc).not.toContain('Здравей');
    expect(decrypt(enc)).toBe('Здравей, как си?');
  });

  it('uses a fresh IV every time', () => {
    expect(encrypt('same')).not.toBe(encrypt('same'));
  });

  it('detects tampering', () => {
    const enc = encrypt('hello');
    const tampered = enc.slice(0, -2) + (enc.endsWith('A') ? 'BB' : 'AA');
    expect(() => decrypt(tampered)).toThrow();
  });

  it('formats recovery codes readably and normalises input', () => {
    const code = recoveryCode();
    expect(code).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect(normalizeRecoveryCode(code.toLowerCase().replace(/-/g, ' '))).toBe(code.replace(/-/g, ''));
  });
});

describe('moderation queue priority', () => {
  const base = { kind: 'chat' as const, involvesMinor: false, againstVolunteer: false, reasons: ['report.harassment'], eventCount: 1 };

  it('puts chats involving minors first', () => {
    expect(computePriority({ ...base, involvesMinor: true })).toBeGreaterThan(computePriority({ ...base, againstVolunteer: true }));
  });

  it('puts reports against volunteers above ordinary reports', () => {
    expect(computePriority({ ...base, againstVolunteer: true })).toBeGreaterThan(
      computePriority({ ...base, reasons: ['auto.sexualExplicit'], eventCount: 10 }),
    );
  });

  it('keeps routine probation reviews at the bottom', () => {
    expect(computePriority({ ...base, kind: 'probation', reasons: ['probation.review'] })).toBeLessThan(computePriority(base));
  });
});

describe('volunteer quiz', () => {
  it('scores a perfect answer sheet 100', () => {
    expect(gradeQuiz(QUIZ.map((q) => q.correct))).toEqual({ score: 100, wrong: [] });
  });

  it('reports which questions were wrong', () => {
    const answers = QUIZ.map((q, i) => (i < 3 ? (q.correct + 1) % q.options : q.correct));
    expect(gradeQuiz(answers)).toEqual({ score: 70, wrong: ['q1', 'q2', 'q3'] });
  });
});
