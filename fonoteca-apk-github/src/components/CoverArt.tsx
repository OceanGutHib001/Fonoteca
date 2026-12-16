import React, { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt: string;
  seed?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const PALETTES = [
  'from-slate-800 to-slate-900 text-slate-300',
  'from-zinc-800 to-neutral-900 text-zinc-300',
  'from-stone-800 to-stone-900 text-stone-300',
  'from-rose-950 to-slate-900 text-rose-200',
  'from-sky-950 to-slate-900 text-sky-200',
  'from-amber-950 to-stone-900 text-amber-200',
];

function getPaletteIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % PALETTES.length;
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  seed = 'Fonoteca',
  size = 'sm',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const sizeClasses = {
    xs: 'w-9 h-9 rounded-md',
    sm: 'w-10 h-10 rounded-md',
    md: 'w-12 h-12 rounded-lg',
    lg: 'w-full aspect-square rounded-lg',
  }[size];

  const iconSizes = {
    xs: 'w-4 h-4',
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-10 h-10',
  }[size];

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClasses} object-cover shrink-0 bg-slate-200 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 ${className}`}
      />
    );
  }

  const palette = PALETTES[getPaletteIndex(seed)];

  return (
    <div
      aria-label={alt}
      className={`${sizeClasses} shrink-0 bg-gradient-to-br ${palette} border border-slate-200/70 dark:border-white/10 flex items-center justify-center select-none ${className}`}
    >
      <Disc3 className={`${iconSizes} opacity-75`} strokeWidth={1.6} />
    </div>
  );
};
