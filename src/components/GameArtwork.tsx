import { useState } from 'react';
import type { TaxonomyTag } from '../types.ts';

interface GameArtworkProps {
  title: string;
  coverImage?: string | null;
  genres?: TaxonomyTag[];
  releaseYear?: number;
  className?: string;
}

const PALETTES = [
  'from-[#141728] via-[#1B1E36] to-[#0D0F18]',
  'from-[#181426] via-[#251B3D] to-[#0D0E16]',
  'from-[#111927] via-[#17263D] to-[#0B0F17]',
  'from-[#191622] via-[#252036] to-[#0D0D14]',
];

export function GameArtwork({
  title,
  coverImage,
  genres = [],
  releaseYear,
  className = '',
}: GameArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const hash = title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const gradient = PALETTES[hash % PALETTES.length];
  const primaryGenre = genres[0]?.name || 'Video Game';

  if (coverImage && !imgFailed) {
    return (
      <img
        src={coverImage}
        alt={`${title} cover artwork`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  // Intentional architectural SVG/CSS typographic cover for secondary catalogue titles
  return (
    <div
      className={`relative w-full h-full bg-gradient-to-br ${gradient} flex flex-col justify-between p-4 select-none overflow-hidden ${className}`}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
        viewBox="0 0 300 400"
        fill="none"
      >
        <circle cx="240" cy="70" r="95" stroke="url(#artGrad)" strokeWidth="1" />
        <circle cx="240" cy="70" r="60" stroke="url(#artGrad)" strokeWidth="0.75" />
        <path d="M0 310 L300 220" stroke="url(#artGrad)" strokeWidth="0.75" />
        <defs>
          <linearGradient id="artGrad" x1="0" y1="0" x2="300" y2="400">
            <stop stopColor="#818CF8" />
            <stop offset="1" stopColor="#3B82F6" stopOpacity="0.2" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-indigo-300/80 tabular-nums">
        <span className="truncate">{primaryGenre}</span>
        {releaseYear ? <span>{releaseYear}</span> : null}
      </div>

      <div className="relative z-10 mt-auto">
        <div className="w-8 h-px bg-indigo-400/50 mb-2.5" />
        <p className="font-display text-lg font-semibold leading-tight text-white/95 line-clamp-3">
          {title}
        </p>
      </div>
    </div>
  );
}
