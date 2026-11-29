'use client';

import { useState } from 'react';
import { generateAvatar, generateHandle, type Avatar as AvatarType } from '@safespace/shared';
import { Avatar } from './Avatar';
import { Icon } from './Icon';

/**
 * A sample anonymous identity you can reroll: the same generator the real sign-in uses, so what you
 * see is what you would get. It starts on a fixed example so the server and browser render alike.
 */
export function IdentityShuffle({
  initialHandle,
  initialAvatar,
  sampleLabel,
  anotherLabel,
}: {
  initialHandle: string;
  initialAvatar: AvatarType;
  sampleLabel: string;
  anotherLabel: string;
}) {
  const [identity, setIdentity] = useState({ handle: initialHandle, avatar: initialAvatar, n: 0 });

  const reroll = () => setIdentity((prev) => ({ handle: generateHandle(), avatar: generateAvatar(), n: prev.n + 1 }));

  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4">
      <div className="flex items-center gap-4">
        {/* The key restarts the pop animation for every new identity. */}
        <span key={`a${identity.n}`} className={identity.n ? 'pop' : ''}>
          <Avatar avatar={identity.avatar} size={56} />
        </span>
        <div aria-live="polite">
          <p className="text-sm text-slate">{sampleLabel}</p>
          <p key={`h${identity.n}`} className={`text-lg font-semibold tabular-nums ${identity.n ? 'handle-in' : ''}`}>
            {identity.handle}
          </p>
        </div>
      </div>
      <button type="button" onClick={reroll} className="group btn btn-quiet h-11 px-5">
        <Icon name="refresh" size={18} className="transition-transform duration-500 group-hover:rotate-180" />
        {anotherLabel}
      </button>
    </div>
  );
}
