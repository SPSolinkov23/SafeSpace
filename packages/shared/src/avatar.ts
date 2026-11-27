/**
 * Anonymous identity: a generated handle ("QuietFox4821") and an avatar made
 * of a colour and a shape. Users can reroll both but can never type a name or
 * upload an image.
 */

export const AVATAR_COLORS = [
  '#5B8C85', // sage
  '#6C8EBF', // dusk blue
  '#C98B6B', // clay
  '#8E7CC3', // lavender
  '#D4A24C', // ochre
  '#5FA8A0', // teal
  '#B5728A', // rose
  '#7A9E5B', // moss
  '#4F7CAC', // lake
  '#C0796B', // terracotta
  '#6E8B9E', // slate
  '#A3845B', // sand
] as const;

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
