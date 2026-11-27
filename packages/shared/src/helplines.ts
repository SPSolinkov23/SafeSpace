/**
 * Helpline numbers, per country.
 *
 * ⚠️  DO NOT INVENT OR GUESS NUMBERS. Only the general emergency number 112 is
 *     filled in. Every other line is a clearly marked placeholder
 *     (`phone: null`, `verified: false`) that the project owner must replace
 *     with a number they have verified with the organisation that runs it.
 *     The UI shows placeholders as "number not yet added" and always falls
 *     back to the emergency number.
 *
 * Names and descriptions are translation keys (helplines.lines.<id>.*) so the
 * page reads naturally in every interface language.
 */

export interface Helpline {
  /** Stable id; also the translation key under helplines.lines.<id> */
  id: string;
  /** Digits as they should be dialled, e.g. "112". null = placeholder. */
  phone: string | null;
  /** Set to true only after the owner has verified the number. */
  verified: boolean;
  /** Who the line is for. */
  audience: 'everyone' | 'young_people' | 'adults';
  /** Optional website of the organisation (verified by the owner). */
  url?: string | null;
  /** Optional opening hours, e.g. "24/7". Shown as written. */
  hours?: string | null;
}

export interface CountryHelplines {
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  /** General emergency number shown in every crisis banner. */
  emergency: string;
  lines: Helpline[];
}

export const HELPLINES: Record<string, CountryHelplines> = {
  BG: {
    country: 'BG',
    emergency: '112',
    lines: [
      { id: 'emergency', phone: '112', verified: true, audience: 'everyone', hours: '24/7' },
      // TODO(owner): national helpline for children and young people — add the verified number.
      { id: 'child_helpline', phone: null, verified: false, audience: 'young_people' },
      // TODO(owner): emotional-support / suicide-prevention line — add the verified number.
      { id: 'emotional_support', phone: null, verified: false, audience: 'everyone' },
      // TODO(owner): line for people experiencing domestic violence or abuse — add the verified number.
      { id: 'domestic_violence', phone: null, verified: false, audience: 'everyone' },
    ],
  },
  // Template for another country — copy, set the code, fill in VERIFIED numbers only:
  // XX: {
  //   country: 'XX',
  //   emergency: '112',
  //   lines: [
  //     { id: 'emergency', phone: '112', verified: true, audience: 'everyone', hours: '24/7' },
  //     { id: 'child_helpline', phone: null, verified: false, audience: 'young_people' },
  //   ],
  // },
};

export const DEFAULT_HELPLINE_COUNTRY = 'BG';

export function getHelplines(country?: string | null): CountryHelplines {
  const code = (country ?? DEFAULT_HELPLINE_COUNTRY).toUpperCase();
  return HELPLINES[code] ?? HELPLINES[DEFAULT_HELPLINE_COUNTRY];
}
