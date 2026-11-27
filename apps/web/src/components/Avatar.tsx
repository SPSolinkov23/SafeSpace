import type { Avatar as AvatarData, AvatarShape } from '@safespace/shared';

const SHAPES: Record<AvatarShape, React.ReactNode> = {
  circle: <circle cx="20" cy="20" r="12.5" />,
  square: <rect x="8" y="8" width="24" height="24" rx="6" />,
  triangle: <path d="M20 7.5c.9 0 1.7.5 2.2 1.3l11 19.6c1 1.7-.3 3.8-2.2 3.8H9c-2 0-3.2-2.1-2.2-3.8l11-19.6c.5-.8 1.3-1.3 2.2-1.3Z" />,
  diamond: <path d="M18.2 6.8a2.6 2.6 0 0 1 3.6 0l11.4 11.4a2.6 2.6 0 0 1 0 3.6L21.8 33.2a2.6 2.6 0 0 1-3.6 0L6.8 21.8a2.6 2.6 0 0 1 0-3.6Z" />,
  hexagon: <path d="M18.4 6.9a3.2 3.2 0 0 1 3.2 0l9.6 5.5a3.2 3.2 0 0 1 1.6 2.8v11a3.2 3.2 0 0 1-1.6 2.8l-9.6 5.5a3.2 3.2 0 0 1-3.2 0l-9.6-5.5a3.2 3.2 0 0 1-1.6-2.8v-11a3.2 3.2 0 0 1 1.6-2.8Z" />,
  star: <path d="M20 6.5l3.9 8 8.8 1.2-6.4 6.1 1.6 8.7L20 26.4l-7.9 4.1 1.6-8.7-6.4-6.1 8.8-1.2Z" strokeLinejoin="round" strokeWidth="2.4" stroke="currentColor" />,
  drop: <path d="M20 6.5s11 11.6 11 18.4a11 11 0 0 1-22 0C9 18.1 20 6.5 20 6.5Z" />,
  leaf: <path d="M9 31C9 17.5 17 9 31 9c0 14-8.5 22-22 22Z" />,
  moon: <path d="M24.5 7.2A13 13 0 1 0 32.8 25 10.5 10.5 0 0 1 24.5 7.2Z" />,
  flower: (
    <g>
      <circle cx="20" cy="12.5" r="6.5" />
      <circle cx="27.5" cy="20" r="6.5" />
      <circle cx="20" cy="27.5" r="6.5" />
      <circle cx="12.5" cy="20" r="6.5" />
    </g>
  ),
};

/** An anonymous avatar: a colour and a shape. Never a photo. */
export function Avatar({ avatar, size = 40, className = '' }: { avatar: AvatarData; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      style={{ color: avatar.color }}
    >
      <rect width="40" height="40" rx="12" fill="currentColor" opacity="0.16" />
      <g fill="currentColor">{SHAPES[avatar.shape] ?? SHAPES.circle}</g>
    </svg>
  );
}
