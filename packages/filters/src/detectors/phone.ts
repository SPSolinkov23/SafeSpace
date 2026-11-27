/**
 * Phone numbers, including obfuscated ones:
 *   "0888 123 456", "0 8 8 8 1 2 3 4 5 6", "+359 (888) 12-34-56",
 *   "нула осем осем осем ...", "nula osem 4etiri ...", "zero eight double five ...",
 *   and any mix of digits and number words.
 */
import type { FilterRules, PiiHit } from '../types';
import { toBgLatinWord, toCyrillicWord } from '../normalize';

// Things that look like digit runs but are not phone numbers.
const NOT_PHONE: RegExp[] = [
  // 27.11.2026, 1/2/24 — only real day/month values, and not part of a longer digit chain
  /(?<![\d./-])(?:0?[1-9]|[12]\d|3[01])[./-](?:0?[1-9]|1[0-2])[./-](?:\d{4}|\d{2})(?!\d|[./-]\d)/g,
  /(?<![\d./-])(?:19|20)\d{2}[./-](?:0?[1-9]|1[0-2])[./-](?:0?[1-9]|[12]\d|3[01])(?!\d|[./-]\d)/g, // 2026-11-27
  /(?<!\d)(?:19|20)\d{2}\s*[-–/]\s*(?:19|20)?\d{2}(?!\d)/g, // 2019-2023, 2019/20
  /(?<!\d)\d{1,2}:\d{2}(?::\d{2})?(?!\d)/g, // 10:30
  /(?<![\p{L}\p{N}])\d[\d\s.,']*\s*(?:лв|лева|lv|leva|bgn|eur|euro|евро|€|\$|usd|dollars?|долар\p{L}*|£|pounds?|%|процента?|percent)(?![\p{L}])/giu,
  /[€$£]\s*\d[\d\s.,']*/g,
];

const PUNCT_FILLERS = new Set(['-', '.', ',', '(', ')', '/', '+', '_', '*', '#', '|', '~', ':']);

interface NumberLexicon {
  words: Map<string, number>;
  multipliers: Map<string, number>;
  fillers: Set<string>;
}

const lexiconCache = new WeakMap<FilterRules, NumberLexicon>();

function lexicon(rules: FilterRules): NumberLexicon {
  const cached = lexiconCache.get(rules);
  if (cached) return cached;
  const words = new Map<string, number>();
  const multipliers = new Map<string, number>();
  const fillers = new Set<string>();
  for (const lang of Object.values(rules.languages)) {
    for (const [w, n] of Object.entries(lang.numberWords)) words.set(w.toLowerCase(), n);
    for (const [w, n] of Object.entries(lang.numberMultipliers ?? {})) multipliers.set(w.toLowerCase(), n);
    for (const f of lang.numberFillers) fillers.add(f.toLowerCase());
  }
  const lex = { words, multipliers, fillers };
  lexiconCache.set(rules, lex);
  return lex;
}

/** Single token → digit string, or null. Handles "0888", "o888" (letter o), "осем", "4etiri". */
function tokenValue(token: string, lex: NumberLexicon): number | string | null {
  if (/^\d+$/.test(token)) return token;
  // "o888l23" → letters standing in for digits
  if (/^[\dоoli|]+$/u.test(token) && (token.match(/\d/g)?.length ?? 0) >= 2) {
    return token.replace(/[оo]/gu, '0').replace(/[li|]/g, '1');
  }
  const direct = lex.words.get(token);
  if (direct !== undefined) return direct;
  const cyr = lex.words.get(toCyrillicWord(token));
  if (cyr !== undefined) return cyr;
  const lat = lex.words.get(toBgLatinWord(token));
  if (lat !== undefined) return lat;
  return null;
}

export function detectPhones(raw: string, rules: FilterRules): PiiHit[] {
  const lex = lexicon(rules);
  let text = raw;
  for (const re of NOT_PHONE) text = text.replace(re, ' § ');

  const tokens = text.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [];
  const hits: PiiHit[] = [];

  let digits = '';
  let parts: string[] = [];
  let numericParts: string[] = [];
  let fillerStreak = 0;

  const endRun = () => {
    const allYears = numericParts.length > 1 && numericParts.every((p) => /^(?:19|20)\d{2}$/.test(p));
    if (digits.length >= rules.thresholds.phoneMinDigits && !allYears) {
      hits.push({ type: 'phone', match: parts.join(' ') });
    }
    digits = '';
    parts = [];
    numericParts = [];
    fillerStreak = 0;
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    // "double five" → 55
    const mult = lex.multipliers.get(token);
    if (mult !== undefined && i + 1 < tokens.length) {
      const next = tokenValue(tokens[i + 1], lex);
      if (typeof next === 'number' && next < 10) {
        digits += String(next).repeat(mult);
        parts.push(token, tokens[i + 1]);
        numericParts.push(String(next).repeat(mult));
        fillerStreak = 0;
        i++;
        continue;
      }
    }

    const value = tokenValue(token, lex);
    if (value !== null) {
      let chunk = typeof value === 'number' ? String(value) : value;
      parts.push(token);
      // "осемдесет и осем" / "eighty-eight" → 88
      if (typeof value === 'number' && value >= 20 && value % 10 === 0) {
        let j = i + 1;
        if (j < tokens.length && (lex.fillers.has(tokens[j]) || tokens[j] === '-')) j++;
        const unit = j < tokens.length ? tokenValue(tokens[j], lex) : null;
        if (typeof unit === 'number' && unit > 0 && unit < 10) {
          chunk = String(value + unit);
          parts.push(...tokens.slice(i + 1, j + 1));
          i = j;
        }
      }
      digits += chunk;
      numericParts.push(chunk);
      fillerStreak = 0;
      continue;
    }

    const isFiller = PUNCT_FILLERS.has(token) || lex.fillers.has(token);
    if (isFiller && digits.length > 0 && fillerStreak < 2) {
      fillerStreak++;
      parts.push(token);
      continue;
    }

    if (digits.length > 0) endRun();
  }
  if (digits.length > 0) endRun();

  return hits;
}
