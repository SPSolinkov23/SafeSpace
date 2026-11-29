/**
 * Turns the human-friendly phrase lists in config/filter-rules.ts into regular
 * expressions. See the syntax notes at the top of that file.
 */
import type { FilterRules, LanguageId, RiskCategory, SoftWarning } from './types';
import { RISK_CATEGORIES, SOFT_WARNINGS } from './types';
import { baseNormalize } from './normalize';

const BEFORE = '(?<![\\p{L}\\p{N}])';
const AFTER = '(?![\\p{L}\\p{N}])';
const GAP = '(?:\\s+[\\p{L}\\p{N}]+){0,3}';

/** Canonical Bulgarian-Latin spelling → every common variant (order matters). */
const BG_LATN_EXPANSIONS: Array<[string, string]> = [
  ['sht', '(?:sht|st|sh)'],
  ['zh', '(?:zh|j|z)'],
  ['ch', '(?:ch|c)'],
  ['sh', '(?:sh|s)'],
  ['ts', '(?:ts|tz|c)'],
  ['ya', '(?:ya|ia|ja|a)'],
  ['yu', '(?:yu|iu|ju|u)'],
  ['y', '(?:y|i|j)'],
  ['ă', '(?:a|u|y|i)'],
];

function escapeChar(ch: string): string {
  return /[.+^${}[\]\\/-]/.test(ch) ? `\\${ch}` : ch;
}

function compileToken(token: string, lang: LanguageId): string {
  let out = '';
  let i = 0;
  while (i < token.length) {
    const ch = token[i];
    if (ch === '*') {
      out += '[\\p{L}\\p{N}]*';
      i++;
      continue;
    }
    if (ch === '(' || ch === ')' || ch === '|' || ch === '?') {
      out += ch;
      i++;
      continue;
    }
    if (lang === 'bgLatn') {
      const hit = BG_LATN_EXPANSIONS.find(([from]) => token.startsWith(from, i));
      if (hit) {
        out += hit[1];
        i += hit[0].length;
        continue;
      }
    }
    out += escapeChar(ch);
    i++;
  }
  return out;
}

function normalizePhrase(phrase: string, lang: LanguageId): string {
  // Keep "ă" (the bgLatn ъ marker) intact: baseNormalize does NFKC, which keeps it composed.
  let p = baseNormalize(phrase).trim();
  p = p.replace(/'/g, '');
  p = p.replace(/[-–—]/g, ' ');
  if (lang === 'bg') p = p.replace(/ѝ/g, 'и');
  // Same letter folding the bgLatn text view applies (w→v, q→ya, x→h).
  if (lang === 'bgLatn') p = p.replace(/w/g, 'v').replace(/q/g, 'ya').replace(/x/g, 'h');
  return p;
}

/** One phrase → regex source (whole-word, flexible whitespace). */
export function compilePhrase(phrase: string, lang: LanguageId): string {
  const tokens = normalizePhrase(phrase, lang).split(/\s+/).filter(Boolean);
  let body = '';
  tokens.forEach((token, index) => {
    if (token === '...') {
      body += GAP;
      return;
    }
    if (index > 0) body += '\\s+';
    body += compileToken(token, lang);
  });
  return `${BEFORE}(?:${body})${AFTER}`;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}

/**
 * "~ a b c" = the words a, b and c in ANY order, with up to three other words
 * between them: "~ еба ти майката" also matches "майката ти еба" and
 * "ти еба шибаната майката". Up to 4 words (24 orders).
 */
export function expandPhrase(phrase: string): string[] {
  const trimmed = phrase.trim();
  if (!trimmed.startsWith('~')) return [trimmed];
  const words = trimmed.slice(1).trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return [words.join(' ')];
  return permutations(words).map((order) => order.join(' ... '));
}

export function compileList(phrases: string[], lang: LanguageId, flags = 'u'): RegExp | null {
  if (phrases.length === 0) return null;
  const expanded = [...new Set(phrases.flatMap(expandPhrase))];
  return new RegExp(expanded.map((p) => compilePhrase(p, lang)).join('|'), flags);
}

export interface CompiledLanguage {
  categories: Partial<Record<RiskCategory, RegExp>>;
  softWarnings: Partial<Record<SoftWarning, RegExp>>;
  crisis: RegExp | null;
  platforms: RegExp | null;
  platformsGlobal: RegExp | null;
  contactGlobal: RegExp | null;
  addressStrong: RegExp[];
  addressWeak: RegExp[];
  handleStopwords: Set<string>;
}

export type CompiledRules = Record<LanguageId, CompiledLanguage>;

const cache = new WeakMap<FilterRules, CompiledRules>();

export function compileRules(rules: FilterRules): CompiledRules {
  const cached = cache.get(rules);
  if (cached) return cached;

  const compiled = {} as CompiledRules;
  for (const lang of Object.keys(rules.languages) as LanguageId[]) {
    const l = rules.languages[lang];
    const categories: Partial<Record<RiskCategory, RegExp>> = {};
    for (const cat of RISK_CATEGORIES) {
      const re = compileList(l.categories[cat] ?? [], lang);
      if (re) categories[cat] = re;
    }
    const softWarnings: Partial<Record<SoftWarning, RegExp>> = {};
    for (const code of SOFT_WARNINGS) {
      const re = compileList(l.softWarnings[code] ?? [], lang);
      if (re) softWarnings[code] = re;
    }
    compiled[lang] = {
      categories,
      softWarnings,
      crisis: compileList(l.crisis, lang),
      platforms: compileList(l.platforms, lang),
      platformsGlobal: compileList(l.platforms, lang, 'gu'),
      contactGlobal: compileList(l.contactPhrases, lang, 'gu'),
      addressStrong: l.address.strong.map((s) => new RegExp(s, 'iu')),
      addressWeak: l.address.weak.map((s) => new RegExp(s, 'iu')),
      handleStopwords: new Set(l.handleStopwords.map((w) => w.toLowerCase())),
    };
  }
  cache.set(rules, compiled);
  return compiled;
}
