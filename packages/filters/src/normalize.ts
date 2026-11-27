/**
 * Text normalisation. A message is turned into several "views" so one rule can
 * match the many ways people write (or disguise) the same thing:
 *
 *   pii      lower-case, look-alike letters fixed, s p a c e d letters joined,
 *            punctuation KEPT (needed for e-mails, links, addresses)
 *   bg       Cyrillic words, with Latin look-alikes inside them mapped to Cyrillic
 *   bgLatn   everything transliterated to Latin, shlyokavitsa digits/letters
 *            normalised (4→ch, 6→sh, q→ya, w→v, x→h)
 *   en       Latin, Cyrillic look-alikes mapped to Latin, leetspeak undone
 *
 * Each keyword view comes in two variants: "spaced" (punctuation → space) and
 * "joined" (punctuation inside a word removed: "in.sta" → "insta").
 */
import type { LanguageId } from './types';

const INVISIBLE = /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤ㅤ﻿]/g;

/** Unicode NFKC (folds fullwidth / math / circled letters), lower-case, invisible chars removed. */
export function baseNormalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .toLowerCase()
    .replace(/[‘’‚‛′´`]/g, "'")
    .replace(/[“”„‟«»]/g, '"')
    .replace(/[‐-―−]/g, '-');
}

/* ------------------------------------------------------------ char tables */

export const CYR_TO_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h',
  ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya', ѝ: 'i',
  // letters from neighbouring alphabets people sometimes type
  ё: 'yo', э: 'e', ы: 'a', і: 'i', ї: 'yi', є: 'ye', ґ: 'g', ў: 'u', ј: 'j', ѕ: 'dz', ђ: 'dj', ћ: 'ch', џ: 'dzh', љ: 'ly', њ: 'ny',
};

/** Cyrillic letters that look like Latin ones (used inside mostly-Latin words). */
const CYR_LOOKALIKE_TO_LAT: Record<string, string> = {
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y',
  х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ӏ: 'l', ԛ: 'q', ԝ: 'w', ү: 'y',
};

/** Latin letters / digits that look like Cyrillic ones (used inside mostly-Cyrillic words). */
const LAT_LOOKALIKE_TO_CYR: Record<string, string> = {
  a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х',
  y: 'у', '0': 'о', '3': 'з', '6': 'б',
};

/** Letters from other Cyrillic alphabets → the Bulgarian letter they stand for. */
const CYR_VARIANTS_TO_BG: Record<string, string> = { ё: 'е', э: 'е', ы: 'ъ', і: 'и', ї: 'и', є: 'е', ѝ: 'и', ґ: 'г' };

const LEET_TO_LAT: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '$': 's', '@': 'a' };

/* ------------------------------------------------------------ helpers */

function isCyrillic(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return c >= 0x0400 && c <= 0x052f;
}

function isLatinLetter(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return (c >= 0x61 && c <= 0x7a) || (c >= 0xdf && c <= 0x24f && c !== 0xf7);
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

interface ScriptCount {
  cyr: number;
  lat: number;
  digits: number;
}

function countScripts(word: string): ScriptCount {
  let cyr = 0;
  let lat = 0;
  let digits = 0;
  for (const ch of word) {
    if (isCyrillic(ch)) cyr++;
    else if (isLatinLetter(ch)) lat++;
    else if (isDigit(ch)) digits++;
  }
  return { cyr, lat, digits };
}

function mapChars(word: string, table: Record<string, string>): string {
  let out = '';
  for (const ch of word) out += table[ch] ?? ch;
  return out;
}

function stripDiacritics(word: string): string {
  return word.normalize('NFD').replace(/\p{M}+/gu, '');
}

const WORD_RE = /[\p{L}\p{N}]+/gu;

function mapWords(text: string, fn: (word: string) => string): string {
  return text.replace(WORD_RE, fn);
}

/* ------------------------------------------------------------ word transforms */

/** Cyrillic view: fix Latin look-alikes inside Cyrillic words. */
export function toCyrillicWord(word: string): string {
  const s = countScripts(word);
  if (s.cyr === 0) return word;
  let w = mapChars(word, CYR_VARIANTS_TO_BG);
  if (s.cyr >= s.lat && (s.lat > 0 || s.digits > 0)) w = mapChars(w, LAT_LOOKALIKE_TO_CYR);
  return w;
}

/** Full Bulgarian → Latin transliteration of one word. */
export function transliterate(word: string): string {
  return mapChars(word, CYR_TO_LAT);
}

/** English view: Latin, look-alikes fixed, leetspeak undone. */
export function toEnglishWord(word: string): string {
  const s = countScripts(word);
  let w = word;
  if (s.cyr > s.lat) w = transliterate(w);
  else if (s.cyr > 0) w = mapChars(w, CYR_LOOKALIKE_TO_LAT);
  if (s.digits > 0 && (s.lat > 0 || s.cyr > 0)) w = mapChars(w, LEET_TO_LAT);
  return stripDiacritics(w);
}

/** Bulgarian-in-Latin view: transliterate, then normalise shlyokavitsa spellings. */
export function toBgLatinWord(word: string): string {
  const s = countScripts(word);
  let w = word;
  if (s.cyr > s.lat) w = transliterate(w);
  else if (s.cyr > 0) w = mapChars(w, CYR_LOOKALIKE_TO_LAT);
  w = stripDiacritics(w);
  if (s.cyr + s.lat > 0) {
    w = w.replace(/4/g, 'ch').replace(/6/g, 'sh').replace(/q/g, 'ya').replace(/w/g, 'v').replace(/x/g, 'h');
  }
  return w;
}

/** PII view: only fix look-alike letters, keep everything else as typed. */
export function toPiiWord(word: string): string {
  const s = countScripts(word);
  if (s.cyr === 0) return word;
  if (s.lat > s.cyr) return mapChars(word, CYR_LOOKALIKE_TO_LAT);
  return toCyrillicWord(word);
}

/* ------------------------------------------------------------ separators */

/** "s n a p" / "s.n.a.p" (after punctuation removal) → "snap" — runs of ≥3 single characters. */
export function collapseSingleLetters(text: string): string {
  const parts = text.split(' ');
  const out: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length >= 3) out.push(run.join(''));
    else out.push(...run);
    run = [];
  };
  for (const p of parts) {
    if ([...p].length === 1 && /[\p{L}\p{N}]/u.test(p)) run.push(p);
    else {
      flush();
      out.push(p);
    }
  }
  flush();
  return out.join(' ');
}

function spacedVariant(text: string): string {
  return text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function joinedVariant(text: string): string {
  return text
    .replace(/(?<=[\p{L}\p{N}])[^\p{L}\p{N}\s]+(?=[\p{L}\p{N}])/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/* ------------------------------------------------------------ views */

export interface TextViews {
  /** NFKC + lower-case, punctuation kept. */
  raw: string;
  /** For e-mail / link / handle / address detection. */
  pii: string;
  /** For phrase rules: [spaced, joined] per language. */
  keyword: Record<LanguageId, string[]>;
}

const WORD_FN: Record<LanguageId, (w: string) => string> = {
  bg: toCyrillicWord,
  bgLatn: toBgLatinWord,
  en: toEnglishWord,
};

function apostrophes(text: string, lang: LanguageId): string {
  // Between letters: dropped in English ("don't" → "dont"); in Bulgarian Latin
  // it usually stands for ъ ("k'de" = "къде") so it becomes "a".
  const replacement = lang === 'bgLatn' ? 'a' : '';
  return text.replace(/(?<=\p{L})['"](?=\p{L})/gu, replacement);
}

export function buildViews(text: string): TextViews {
  const raw = baseNormalize(text);

  const pii = collapseSpacedChars(mapWords(raw, toPiiWord));

  const keyword = {} as Record<LanguageId, string[]>;
  for (const lang of ['bg', 'bgLatn', 'en'] as LanguageId[]) {
    const prepared = apostrophes(raw, lang);
    const variants = [spacedVariant(prepared), joinedVariant(prepared)].map((v) =>
      collapseSingleLetters(mapWords(v, WORD_FN[lang])),
    );
    keyword[lang] = variants[0] === variants[1] ? [variants[0]] : variants;
  }

  return { raw, pii, keyword };
}

/** Like collapseSingleLetters, but keeps punctuation: "i v a n @ a b v" → "ivan @ abv". */
function collapseSpacedChars(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}] ){2,}[\p{L}\p{N}](?![\p{L}\p{N}])/gu, (m) => m.replace(/ /g, ''));
}
