/**
 * Street addresses: "ул. Витоша 15", "бл. 512 вх. Б", "ul. Vitosha 15",
 * "221B Baker Street". One strong pattern, or two different weak ones
 * ("вх. Б" + "ап. 12"), count as an address.
 */
import type { PiiHit } from '../types';
import type { CompiledRules } from '../compile';

export function detectAddresses(pii: string, compiled: CompiledRules): PiiHit[] {
  const weakHits: string[] = [];
  for (const lang of Object.values(compiled)) {
    for (const re of lang.addressStrong) {
      const m = pii.match(re);
      if (m) return [{ type: 'address', match: m[0] }];
    }
    for (const re of lang.addressWeak) {
      const m = pii.match(re);
      if (m && !weakHits.includes(m[0])) weakHits.push(m[0]);
    }
  }
  return weakHits.length >= 2 ? [{ type: 'address', match: weakHits.join(' … ') }] : [];
}
