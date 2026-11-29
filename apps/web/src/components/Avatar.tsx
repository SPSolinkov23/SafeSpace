import type { ReactNode } from 'react';
import { avatarColor, type Avatar as AvatarData, type AvatarShape } from '@safespace/shared';

/**
 * The symbols inside the bubbles: one calm, nature-themed set, solid and
 * rounded like the heart in the logo, drawn on a 24-unit grid at one optical
 * size. The stored keys (circle, square, …) are kept, so existing avatars
 * simply get the new drawing. `c` is the bubble colour, for small cut-outs.
 */
const GLYPHS: Record<AvatarShape, (c: string) => ReactNode> = {
  // circle → sun
  circle: () => (
    <>
      <circle cx="12" cy="12" r="4.4" />
      <path
        d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </>
  ),
  // square → cloud
  square: () => <path d="M7.4 18.5a4.4 4.4 0 0 1-.7-8.75 5.8 5.8 0 0 1 11.1-1.2 4.9 4.9 0 0 1 .3 9.95Z" />,
  // triangle → mountain
  triangle: () => (
    <path d="M2.8 18.6 9 8.3a1.3 1.3 0 0 1 2.2 0l2.7 4.4 1.3-2.1a1.3 1.3 0 0 1 2.2 0l4.8 8Z" strokeLinejoin="round" stroke="#fff" strokeWidth="1.2" />
  ),
  // diamond → sparkle
  diamond: () => <path d="M12 2.5C12.9 8 16 11.1 21.5 12 16 12.9 12.9 16 12 21.5 11.1 16 8 12.9 2.5 12 8 11.1 11.1 8 12 2.5Z" />,
  // hexagon → wave
  hexagon: () => (
    <path
      d="M3 9.2c2.2 0 2.2-1.9 4.5-1.9s2.3 1.9 4.5 1.9 2.2-1.9 4.5-1.9 2.3 1.9 4.5 1.9M3 15.8c2.2 0 2.2-1.9 4.5-1.9s2.3 1.9 4.5 1.9 2.2-1.9 4.5-1.9 2.3 1.9 4.5 1.9"
      fill="none"
      stroke="#fff"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  ),
  // star → a softened five-point star
  star: () => (
    <path
      d="M12 3.6l2.6 5.3 5.8.85-4.2 4.1 1 5.8L12 16.9l-5.2 2.75 1-5.8-4.2-4.1 5.8-.85Z"
      stroke="#fff"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  ),
  // drop → water drop
  drop: () => <path d="M12 2.8s6.4 6.8 6.4 11.2a6.4 6.4 0 0 1-12.8 0C5.6 9.6 12 2.8 12 2.8Z" />,
  // leaf → leaf with a vein
  leaf: (c) => (
    <>
      <path d="M4.5 19.5C4.5 10.6 10.6 4.5 19.5 4.5c0 8.9-6.1 15-15 15Z" />
      <path d="M7.5 16.5 14.5 9.5" fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  // moon → crescent
  moon: () => <path d="M15.2 3.4a8.8 8.8 0 1 0 5.4 12.3A7 7 0 0 1 15.2 3.4Z" />,
  // flower → four petals around a small centre
  flower: (c) => (
    <>
      <circle cx="12" cy="7.3" r="3.9" />
      <circle cx="16.7" cy="12" r="3.9" />
      <circle cx="12" cy="16.7" r="3.9" />
      <circle cx="7.3" cy="12" r="3.9" />
      <circle cx="12" cy="12" r="2.1" fill={c} />
    </>
  ),
};

/** The speech bubble from the logo (tail to the lower left), drawn on the 40-unit grid. */
const BUBBLE = 'M12 3h16a9 9 0 0 1 9 9v11a9 9 0 0 1-9 9H15.5l-8 5.5 1.8-6.1A9 9 0 0 1 3 23V12a9 9 0 0 1 9-9Z';

/**
 * An anonymous avatar, never a photo: everyone is a voice. A speech bubble in
 * the person's colour with their symbol in white inside it, the way the logo's
 * bubble holds a heart. The data is still just a colour and a shape.
 */
export function Avatar({ avatar, size = 40, className = '' }: { avatar: AvatarData; size?: number; className?: string }) {
  const glyph = GLYPHS[avatar.shape] ?? GLYPHS.circle;
  // Older profiles still store pre-palette colours; draw them in the site's palette.
  const color = avatarColor(avatar.color);
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={BUBBLE} fill={color} />
      {/* Centred in the bubble's body (above the tail). */}
      <g fill="#fff" transform="translate(20 17.5) scale(0.8) translate(-12 -12)">
        {glyph(color)}
      </g>
    </svg>
  );
}
