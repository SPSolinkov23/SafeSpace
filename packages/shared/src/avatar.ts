/**
 * Anonymous identity: a generated handle ("QuietFox4821") and an avatar made
 * of a colour and a shape. Users can reroll both but can never type a name or
 * upload an image.
 */

// One warm earth family taken from the site itself, so every avatar sits on the
// plaster ground: terracotta (the site's action colour), rust, clay, ochre, bronze
// and wine, and the browns walnut, umber, taupe and espresso. All are muted to the
// same depth; the white symbol is at least 4.2:1 on each. No greens, pinks, blues
// or violets: they read as a different app on warm paper.
export const AVATAR_COLORS = [
  '#B04F27', // terracotta (the site's --lagoon)
  '#9A4430', // rust
  '#A4603E', // clay
  '#A0722C', // ochre
  '#7D5B3F', // walnut
  '#6E4E46', // umber
  '#876726', // bronze
  '#7F3B36', // wine
  '#766458', // taupe
  '#4F3A2E', // espresso
] as const;

/**
 * Colours handed out before the palette went warm (blue, lavender, teal…) are
 * still stored on older profiles. Each maps to its nearest warm counterpart,
 * so nobody needs to reroll and nothing in the database has to change.
 */
const LEGACY_AVATAR_COLORS: Record<string, (typeof AVATAR_COLORS)[number]> = {
  '#5B8C85': '#766458', // sage → taupe
  '#6C8EBF': '#4F3A2E', // dusk blue → espresso
  '#C98B6B': '#A4603E', // clay → clay
  '#8E7CC3': '#6E4E46', // lavender → umber
  '#D4A24C': '#A0722C', // ochre → ochre
  '#5FA8A0': '#766458', // teal → taupe
  '#B5728A': '#9A4430', // rose → rust
  '#7A9E5B': '#876726', // moss → bronze
  '#4F7CAC': '#4F3A2E', // lake → espresso
  '#C0796B': '#B04F27', // terracotta → terracotta
  '#6E8B9E': '#6E4E46', // slate → umber
  '#A3845B': '#7D5B3F', // sand → walnut
  // The four greens of the earlier palette, now replaced by warm tones.
  '#5D6B4A': '#766458', // sage → taupe
  '#6C7244': '#876726', // olive → bronze
  '#55684F': '#7F3B36', // moss → wine
  '#4B5E55': '#4F3A2E', // pine → espresso
};

/** The colour to draw: a current palette colour as is, an older or unknown one mapped into the palette. */
export function avatarColor(stored: string): string {
  const color = stored.toUpperCase();
  if ((AVATAR_COLORS as readonly string[]).includes(color)) return color;
  const legacy = LEGACY_AVATAR_COLORS[color];
  if (legacy) return legacy;
  let hash = 0;
  for (const ch of color) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export const AVATAR_SHAPES = [
  'circle',
  'square',
  'triangle',
  'diamond',
  'hexagon',
  'star',
  'drop',
  'leaf',
  'moon',
  'flower',
] as const;

export type AvatarShape = (typeof AVATAR_SHAPES)[number];

export interface Avatar {
  color: string;
  shape: AvatarShape;
}

const ADJECTIVES = [
  'Quiet', 'Calm', 'Gentle', 'Brave', 'Kind', 'Bright', 'Soft', 'Steady',
  'Warm', 'Clever', 'Patient', 'Cozy', 'Sunny', 'Misty', 'Silver', 'Golden',
  'Wise', 'Swift', 'Merry', 'Humble', 'Lucky', 'Mellow', 'Velvet', 'Amber',
  'Cosmic', 'Hidden', 'Kindly', 'Polar', 'Rainy', 'Snowy', 'Starry', 'Tidal',
] as const;

const ANIMALS = [
  'Fox', 'Owl', 'Otter', 'Panda', 'Heron', 'Lynx', 'Badger', 'Hedgehog',
  'Robin', 'Koala', 'Dolphin', 'Turtle', 'Sparrow', 'Deer', 'Wolf', 'Bear',
  'Hare', 'Seal', 'Finch', 'Crane', 'Lemur', 'Beaver', 'Raven', 'Swan',
  'Bison', 'Gecko', 'Ibis', 'Puffin', 'Marten', 'Wren', 'Orca', 'Yak',
] as const;

/** Pass a source of randomness so the server can use crypto-grade values. */
export type RandomInt = (maxExclusive: number) => number;

const defaultRandom: RandomInt = (max) => Math.floor(Math.random() * max);

export function generateHandle(randomInt: RandomInt = defaultRandom): string {
  const adjective = ADJECTIVES[randomInt(ADJECTIVES.length)];
  const animal = ANIMALS[randomInt(ANIMALS.length)];
  const digits = String(1000 + randomInt(9000));
  return `${adjective}${animal}${digits}`;
}

export function generateAvatar(randomInt: RandomInt = defaultRandom): Avatar {
  return {
    color: AVATAR_COLORS[randomInt(AVATAR_COLORS.length)],
    shape: AVATAR_SHAPES[randomInt(AVATAR_SHAPES.length)],
  };
}

export function isAvatarShape(value: unknown): value is AvatarShape {
  return typeof value === 'string' && (AVATAR_SHAPES as readonly string[]).includes(value);
}
