/**
 * The SafeSpace logo (docs/brand/logo-sheet.png: two overlapping speech bubbles, a heart in the
 * front one). The shape is fixed; the colours are always the site's warm light, in every theme:
 * a terracotta front bubble with a light heart, an ochre-tan back bubble and "Space" in terracotta
 * (the --logo-* tokens in globals.css). `onDark` is for surfaces that are always dark whatever the
 * theme (the admin sidebar and sign-in panel), so it uses the dark-ground values directly.
 */
const ON_DARK = { back: 'rgba(212, 162, 76, 0.7)', front: '#e58a5c', heart: '#2e221d', space: '#e58a5c' };

export function LogoMark({ size = 28, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {/* Back bubble, tail to the lower right */}
      <path
        d="M19.5 3.5h13a5 5 0 0 1 5 5v9a5 5 0 0 1-3.2 4.7l2.7 4.3-6.8-4H19.5a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5Z"
        fill={onDark ? ON_DARK.back : 'var(--logo-back)'}
      />
      {/* Front bubble, tail to the lower left */}
      <path
        d="M8 12.5h16a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H12.6l-7.1 5 1.6-5.2A5 5 0 0 1 3 27.5v-10a5 5 0 0 1 5-5Z"
        fill={onDark ? ON_DARK.front : 'var(--logo-front)'}
      />
      <path
        d="M16 28.2s-5.4-3.3-5.4-7.1a2.9 2.9 0 0 1 5.4-1.5 2.9 2.9 0 0 1 5.4 1.5c0 3.8-5.4 7.1-5.4 7.1Z"
        fill={onDark ? ON_DARK.heart : 'var(--logo-heart)'}
      />
    </svg>
  );
}

/** The wordmark: the name's second word ("Space") in terracotta, set in Sofia Sans like the site. */
export function LogoWordmark({ name, className = '', onDark = false }: { name: string; className?: string; onDark?: boolean }) {
  const parts = name.match(/^(\S+?)(\p{Lu}\S*)$/u);
  return (
    <span className={`font-logo font-[800] tracking-[-0.01em] [font-size-adjust:none] ${className}`}>
      {parts ? (
        <>
          {parts[1]}
          <span style={{ color: onDark ? ON_DARK.space : 'var(--logo-space)' }}>{parts[2]}</span>
        </>
      ) : (
        name
      )}
    </span>
  );
}
