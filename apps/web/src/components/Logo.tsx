/** Two shapes leaning towards each other: two anonymous people talking. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="17" r="8.5" fill="var(--lagoon)" />
      <path d="M21.5 6.5c.7 0 1.3.4 1.7 1l7.4 13.2c.8 1.4-.2 3.1-1.7 3.1H14.1c-1.5 0-2.5-1.7-1.7-3.1L19.8 7.5c.4-.6 1-1 1.7-1Z" fill="#D4A24C" opacity="0.92" />
    </svg>
  );
}
