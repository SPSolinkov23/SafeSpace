/**
 * Cloudflare Turnstile verification (privacy-friendly captcha).
 * The visitor's IP is deliberately NOT sent to Cloudflare.
 * Without TURNSTILE_SECRET_KEY (local development) the check is skipped.
 */
import { config } from '../config';

export async function verifyCaptcha(token: string | undefined | null): Promise<boolean> {
  if (!config.turnstileSecret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: config.turnstileSecret, response: token });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    console.error('[captcha] verification failed', (err as Error).message);
    return false;
  }
}
