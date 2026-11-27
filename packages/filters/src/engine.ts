import type {
  Analysis,
  BlockCode,
  Decision,
  FilterMode,
  FilterRules,
  LanguageId,
  PiiHit,
  RiskCategory,
  SoftWarning,
  Verdict,
} from './types';
import { buildViews, type TextViews } from './normalize';
import { compileRules, type CompiledRules } from './compile';
import { detectPhones } from './detectors/phone';
import { detectEmailsAndLinks, detectPlatformHandles } from './detectors/contact';
import { detectAddresses } from './detectors/address';
import defaultRules from '../config/filter-rules';

const LANGS: LanguageId[] = ['bg', 'bgLatn', 'en'];

/** Strongest reason first: this is the one the sender is told about. */
const BLOCK_PRECEDENCE: BlockCode[] = [
  'sexual_blocked',
  'off_platform_blocked',
  'meeting_blocked',
  'photo_blocked',
  'pii_blocked',
  'secrecy_blocked',
  'safety_blocked',
];

const CATEGORY_BLOCK_CODE: Partial<Record<RiskCategory, BlockCode>> = {
  sexualExplicit: 'sexual_blocked',
  sexualSuggestive: 'sexual_blocked',
  offPlatform: 'off_platform_blocked',
  meetInPerson: 'meeting_blocked',
  photoRequest: 'photo_blocked',
  secrecy: 'secrecy_blocked',
};

/** Blocking these counts as trying to get around the privacy filter. */
const STRIKE_CATEGORIES = new Set<RiskCategory>(['offPlatform', 'meetInPerson', 'photoRequest']);

function anyVariantMatches(re: RegExp | null | undefined, variants: string[]): boolean {
  return Boolean(re && variants.some((v) => re.test(v)));
}

function detectOffPlatform(views: TextViews, compiled: CompiledRules, proximity: number): boolean {
  for (const lang of LANGS) {
    const c = compiled[lang];
    if (!c.platformsGlobal || !c.contactGlobal) continue;
    for (const text of views.keyword[lang]) {
      const platforms = [...text.matchAll(c.platformsGlobal)];
      if (platforms.length === 0) continue;
      const contacts = [...text.matchAll(c.contactGlobal)];
      for (const p of platforms) {
        const pStart = p.index!;
        const pEnd = pStart + p[0].length;
        for (const k of contacts) {
          const kStart = k.index!;
          const kEnd = kStart + k[0].length;
          const gap = Math.max(pStart, kStart) - Math.min(pEnd, kEnd);
          if (gap <= proximity) return true;
        }
      }
    }
  }
  return false;
}

/** Find everything noteworthy in a message. Pure function, no side effects. */
export function analyzeMessage(text: string, rules: FilterRules = defaultRules): Analysis {
  const compiled = compileRules(rules);
  const views = buildViews(text);

  const pii: PiiHit[] = [
    ...detectPhones(views.raw, rules),
    ...detectEmailsAndLinks(views.pii, rules),
    ...detectPlatformHandles(views.pii, compiled),
    ...detectAddresses(views.pii, compiled),
  ];

  const categories = new Set<RiskCategory>();
  const softWarnings = new Set<SoftWarning>();
  let crisis = false;

  for (const lang of LANGS) {
    const c = compiled[lang];
    const variants = views.keyword[lang];
    for (const [cat, re] of Object.entries(c.categories) as [RiskCategory, RegExp][]) {
      if (!categories.has(cat) && anyVariantMatches(re, variants)) categories.add(cat);
    }
    for (const [code, re] of Object.entries(c.softWarnings) as [SoftWarning, RegExp][]) {
      if (!softWarnings.has(code) && anyVariantMatches(re, variants)) softWarnings.add(code);
    }
    if (!crisis && anyVariantMatches(c.crisis, variants)) crisis = true;
  }

  if (detectOffPlatform(views, compiled, rules.thresholds.contactProximityChars)) categories.add('offPlatform');

  return {
    pii,
    categories: [...categories],
    softWarnings: [...softWarnings],
    crisis,
  };
}

/** Turn an analysis into what should happen, for a normal or strict (under-18) chat. */
export function decide(analysis: Analysis, mode: FilterMode, rules: FilterRules = defaultRules): Decision {
  const blockCodes = new Set<BlockCode>();
  const flagReasons: RiskCategory[] = [];
  let personalQuestion = false;
  let strike = false;

  for (const cat of analysis.categories) {
    const action = rules.actions[cat][mode];
    const code = CATEGORY_BLOCK_CODE[cat] ?? 'safety_blocked';
    switch (action) {
      case 'notify':
        personalQuestion = true;
        break;
      case 'flag':
        flagReasons.push(cat);
        break;
      case 'block':
        blockCodes.add(code);
        if (STRIKE_CATEGORIES.has(cat)) strike = true;
        break;
      case 'block_flag':
        blockCodes.add(code);
        flagReasons.push(cat);
        if (STRIKE_CATEGORIES.has(cat)) strike = true;
        break;
      case 'none':
        break;
    }
  }

  if (analysis.pii.length > 0) {
    blockCodes.add('pii_blocked');
    strike = true;
  }

  const blockCode = BLOCK_PRECEDENCE.find((c) => blockCodes.has(c)) ?? null;
  const action: Decision['action'] = blockCode ? 'block' : analysis.softWarnings.length > 0 ? 'confirm' : 'deliver';

  return {
    action,
    blockCode,
    flagReasons,
    strike,
    personalQuestion,
    softWarnings: analysis.softWarnings,
    crisis: analysis.crisis,
  };
}

/** Analyse + decide in one call. `strict` = the chat involves an under-18 user. */
export function checkMessage(text: string, options: { strict: boolean }, rules: FilterRules = defaultRules): Verdict {
  const analysis = analyzeMessage(text, rules);
  return { ...decide(analysis, options.strict ? 'strict' : 'normal', rules), analysis };
}
