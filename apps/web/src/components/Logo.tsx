/**
 * The SafeSpace logo (docs/brand/logo-sheet.png: two overlapping speech bubbles, a heart in the
 * front one). Colours come from the theme tokens, so on dark backgrounds it
 * becomes the "on dark" version: a mint front bubble with a dark heart.
 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {/* Back bubble, tail to the lower right */}
      <path
        d="M19.5 3.5h13a5 5 0 0 1 5 5v9a5 5 0 0 1-3.2 4.7l2.7 4.3-6.8-4H19.5a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5Z"
        fill="color-mix(in oklab, var(--lagoon) 42%, transparent)"
      />
      {/* Front bubble, tail to the lower left */}
      <path d="M8 12.5h16a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H12.6l-7.1 5 1.6-5.2A5 5 0 0 1 3 27.5v-10a5 5 0 0 1 5-5Z" fill="var(--lagoon)" />
      <path
        d="M16 28.2s-5.4-3.3-5.4-7.1a2.9 2.9 0 0 1 5.4-1.5 2.9 2.9 0 0 1 5.4 1.5c0 3.8-5.4 7.1-5.4 7.1Z"
        fill="var(--on-lagoon)"
      />
    </svg>
  );
}

/** The wordmark: the name's second word ("Space") in lagoon, set in Nunito like the logo. */
export function LogoWordmark({ name, className = '' }: { name: string; className?: string }) {
  const parts = name.match(/^(\S+?)(\p{Lu}\S*)$/u);
  return (
    <span className={`font-logo font-[800] tracking-[-0.01em] ${className}`}>
      {parts ? (
        <>
          {parts[1]}
          <span className="text-lagoon">{parts[2]}</span>
        </>
      ) : (
        name
      )}
    </span>
  );
}
