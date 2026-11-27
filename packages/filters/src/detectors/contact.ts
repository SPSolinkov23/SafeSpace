/**
 * E-mail addresses, links and social-media handles, including spelled-out
 * forms: "ivan at gmail dot com", "ivan [at] abv [dot] bg",
 * "иван маймунка абв точка бг", "example dot com", "t.me/abc", "@quietfox",
 * "insta: lily_07".
 */
import type { FilterRules, PiiHit } from '../types';
import type { CompiledRules } from '../compile';

function alt(words: string[]): string {
  return words
    .map((w) => w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length)
    .join('|');
}

interface ContactPatterns {
  bracketAt: RegExp;
  bracketDot: RegExp;
  wordAt: RegExp | null;
  spacedAtSymbol: RegExp;
  wordDotBeforeTld: RegExp;
  spacedDotBeforeTld: RegExp;
  email: RegExp;
  emailProviderNoTld: RegExp;
  plainAtProvider: RegExp;
  plainAtDomain: RegExp;
  url: RegExp;
  urlUnspaced: RegExp;
  urlAmbiguous: RegExp;
  urlSpaced: RegExp;
  handle: RegExp;
}

const cache = new WeakMap<FilterRules, ContactPatterns>();

function patterns(rules: FilterRules): ContactPatterns {
  const cached = cache.get(rules);
  if (cached) return cached;

  const langs = Object.values(rules.languages);
  const atWords = langs.flatMap((l) => l.atWords);
  const dotWords = langs.flatMap((l) => l.dotWords);
  const tldWords = langs.flatMap((l) => l.tldWords ?? []);
  const providers = [...rules.shared.emailProviders, ...langs.flatMap((l) => l.emailProviders ?? [])];
  const spacedTlds = alt([...rules.shared.spacedTlds, ...tldWords]);
  const tlds = alt([...rules.shared.tlds, ...tldWords]);
  const ambiguous = alt(rules.shared.ambiguousTlds);
  const dots = alt(dotWords);
  // Providers that are never ordinary words: "ivan at gmail" is enough.
  const plainProviders = alt(['gmail', 'abv', 'гмейл', 'джимейл', 'гмаил', 'абв']);

  const L = '[\\p{L}\\p{N}._%+\\-]';
  const p: ContactPatterns = {
    bracketAt: /[([{<]\s*(?:at|ат|@)\s*[)\]}>]/giu,
    bracketDot: new RegExp(`[(\\[{<]\\s*(?:\\.|${dots}|dot)\\s*[)\\]}>]`, 'giu'),
    wordAt: atWords.length ? new RegExp(`\\s*(?<![\\p{L}])(?:${alt(atWords)})(?![\\p{L}])\\s*`, 'giu') : null,
    spacedAtSymbol: /\s+@\s+/g, // "ivan @ gmail" (but not "find me @handle")
    wordDotBeforeTld: new RegExp(`\\s*(?<![\\p{L}])(?:${dots})(?![\\p{L}])\\s*(?=(?:${spacedTlds})(?![\\p{L}\\p{N}]))`, 'giu'),
    spacedDotBeforeTld: new RegExp(`(?<=[\\p{L}\\p{N}])(?:\\s+\\.\\s*|\\.\\s+)(?=(?:${spacedTlds})(?![\\p{L}\\p{N}]))`, 'giu'),
    email: new RegExp(`${L}+@[\\p{L}\\p{N}\\-]+(?:\\.[\\p{L}\\p{N}\\-]+)*\\.\\p{L}{2,}`, 'iu'),
    emailProviderNoTld: new RegExp(`${L}+@(?:${alt(providers)})(?![\\p{L}\\p{N}])`, 'iu'),
    plainAtProvider: new RegExp(`(?<![\\p{L}\\p{N}])${L}{2,}\\s+at\\s+(?:${plainProviders})(?![\\p{L}\\p{N}])`, 'iu'),
    plainAtDomain: new RegExp(`(?<![\\p{L}\\p{N}])${L}{2,}\\s+at\\s+[\\p{L}\\p{N}\\-]+\\.(?:${tlds})(?![\\p{L}\\p{N}])`, 'iu'),
    url: /(?:https?:\/\/|hxxps?:\/\/|www\.)\S+/iu,
    urlUnspaced: new RegExp(`(?<![\\p{L}\\p{N}@.])[\\p{L}\\p{N}\\-]+(?:\\.[\\p{L}\\p{N}\\-]+)*\\.(?:${tlds})(?![\\p{L}\\p{N}])`, 'iu'),
    urlAmbiguous: new RegExp(`(?<![\\p{L}\\p{N}@.])[\\p{L}\\p{N}\\-]+\\.(?:${ambiguous})\\/\\S*`, 'iu'),
    urlSpaced: new RegExp(
      `(?<![\\p{L}\\p{N}])[\\p{L}\\p{N}\\-]{2,}(?:\\s+(?:${dots}|dot)\\s+|\\s*\\[\\.\\]\\s*|\\s*\\(\\.\\)\\s*|\\s+\\.\\s*|\\.\\s+)(?:${spacedTlds})(?![\\p{L}\\p{N}])`,
      'iu',
    ),
    handle: /(?<![\p{L}\p{N}._%+\-])@[\p{L}\p{N}_.]{3,30}/u,
  };
  cache.set(rules, p);
  return p;
}

/** Re-writes spelled-out "@" and "." so ordinary regexes can find e-mails. */
function emailView(pii: string, p: ContactPatterns): string {
  let v = pii.replace(p.bracketAt, '@').replace(p.bracketDot, '.');
  if (p.wordAt) v = v.replace(p.wordAt, '@');
  v = v.replace(p.spacedAtSymbol, '@');
  v = v.replace(p.wordDotBeforeTld, '.').replace(p.spacedDotBeforeTld, '.');
  return v;
}

export function detectEmailsAndLinks(pii: string, rules: FilterRules): PiiHit[] {
  const p = patterns(rules);
  const hits: PiiHit[] = [];
  const v = emailView(pii, p);

  const email = v.match(p.email) ?? v.match(p.emailProviderNoTld) ?? v.match(p.plainAtProvider) ?? v.match(p.plainAtDomain);
  if (email) hits.push({ type: 'email', match: email[0] });

  // Links: look in the original (pii) view and in the re-written view.
  for (const text of email ? [pii] : [pii, v]) {
    const url = text.match(p.url) ?? text.match(p.urlAmbiguous) ?? text.match(p.urlSpaced) ?? (email ? null : text.match(p.urlUnspaced));
    if (url) {
      hits.push({ type: 'url', match: url[0] });
      break;
    }
  }

  const handle = pii.match(p.handle);
  if (handle) hits.push({ type: 'social', match: handle[0] });

  return hits;
}

/**
 * "insta: lily_07", "my snap is fox.123", "telegram -> @quiet": a platform name
 * followed by something that looks like a username.
 */
export function detectPlatformHandles(pii: string, compiled: CompiledRules): PiiHit[] {
  const hits: PiiHit[] = [];
  for (const lang of Object.values(compiled)) {
    const re = lang.platformsGlobal;
    if (!re) continue;
    re.lastIndex = 0;
    for (const m of pii.matchAll(re)) {
      const after = pii.slice(m.index! + m[0].length, m.index! + m[0].length + 48);
      const found = after.match(
        /^\s*(?:(?<sep>[:=>\-–]+)\s*|(?:(?:account|acc|name|username|handle|профил|акаунт|акаунтът|името|е|e|is|mi e|ми е|ми)\s+)+)?(?<at>@)?(?<name>[\p{L}\p{N}_.]{3,30})/u,
      );
      if (!found?.groups) continue;
      const name = found.groups.name.replace(/\.+$/, '');
      if (name.length < 3 || lang.handleStopwords.has(name)) continue;
      const strongSeparator = Boolean(found.groups.sep || found.groups.at);
      const looksLikeHandle = /[\d_.]/.test(name);
      if (strongSeparator || looksLikeHandle) hits.push({ type: 'social', match: m[0] + after.slice(0, found[0].length) });
    }
  }
  return hits;
}
