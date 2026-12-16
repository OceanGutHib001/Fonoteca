import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Palette, X } from 'lucide-react';
import { AlbumNode } from '../lib/albumTree';
import { VinylPressingConfig, VinylStyle } from '../types/music';
import { DEFAULT_PRESSING, VINYL_STYLE_LABELS } from '../lib/albumPrefs';
import { CoverArt } from './CoverArt';

interface VinylCustomizerModalProps {
  open: boolean;
  album: AlbumNode | null;
  lpCount: number;
  initialLpNumber?: 1 | 2 | 3;
  getPressingForLp: (albumId: string, lpNumber: 1 | 2 | 3) => VinylPressingConfig;
  onClose: () => void;
  onUpdatePressing: (
    albumId: string,
    lpNumber: 1 | 2 | 3,
    config: VinylPressingConfig
  ) => void;
  onButtonClickSound: () => void;
}

const STYLE_CHOICES: {
  id: VinylStyle;
  label: string;
  desc: string;
  previewStyle: React.CSSProperties;
}[] = [
  {
    id: 'classic',
    label: VINYL_STYLE_LABELS.classic,
    desc: 'Prensado tradicional negro brillante',
    previewStyle: {
      background:
        'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #202430 3px)',
    },
  },
  {
    id: 'transparent',
    label: VINYL_STYLE_LABELS.transparent,
    desc: 'Vinilo translúcido cristalino',
    previewStyle: {
      background:
        'repeating-radial-gradient(circle at center, rgba(148,163,184,0.35) 0px, rgba(15,23,42,0.5) 2px, rgba(226,232,240,0.35) 3px)',
    },
  },
  {
    id: 'splatter',
    label: VINYL_STYLE_LABELS.splatter,
    desc: 'Salpicado multicolor edición coleccionista',
    previewStyle: {
      backgroundImage: [
        'radial-gradient(circle at 28% 28%, rgba(244,63,94,0.85) 0%, transparent 60%)',
        'radial-gradient(circle at 75% 32%, rgba(251,191,36,0.8) 0%, transparent 58%)',
        'radial-gradient(circle at 70% 76%, rgba(56,189,248,0.82) 0%, transparent 60%)',
        'radial-gradient(circle at 26% 74%, rgba(168,85,247,0.82) 0%, transparent 60%)',
      ].join(', '),
      backgroundColor: '#18181b',
    },
  },
  {
    id: 'picture',
    label: VINYL_STYLE_LABELS.picture,
    desc: 'Carátula impresa en todo el vinilo',
    previewStyle: {
      background:
        'linear-gradient(135deg, #fb7185 0%, #6366f1 55%, #0f172a 100%)',
    },
  },
  {
    id: 'gold',
    label: VINYL_STYLE_LABELS.gold,
    desc: 'Prensado metálico oro satinado',
    previewStyle: {
      background:
        'conic-gradient(from 40deg, #b45309 0deg, #fcd34d 90deg, #d97706 180deg, #fef08a 270deg, #b45309 360deg)',
    },
  },
  {
    id: 'neon',
    label: VINYL_STYLE_LABELS.neon,
    desc: 'Edición luminosa cian neón',
    previewStyle: {
      background:
        'radial-gradient(circle at center, #064e3b 0%, #090d16 58%, #22d3ee 100%)',
    },
  },
];

const LP_SIDE_NAMES: Record<1 | 2 | 3, string> = {
  1: 'Caras A / B',
  2: 'Caras C / D',
  3: 'Caras E / F',
};

export const VinylCustomizerModal: React.FC<VinylCustomizerModalProps> = ({
  open,
  album,
  lpCount,
  initialLpNumber = 1,
  getPressingForLp,
  onClose,
  onUpdatePressing,
  onButtonClickSound,
}) => {
  const clampedInitial = Math.min(
    Math.max(1, lpCount),
    Math.max(1, initialLpNumber)
  ) as 1 | 2 | 3;
  const [selectedLp, setSelectedLp] = useState<1 | 2 | 3>(clampedInitial);

  useEffect(() => {
    if (!open) return;
    setSelectedLp(
      Math.min(Math.max(1, lpCount), Math.max(1, initialLpNumber)) as 1 | 2 | 3
    );
  }, [open, album?.id, lpCount, initialLpNumber]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !album) return null;

  const totalLps = Math.min(3, Math.max(1, lpCount));
  const lpList = Array.from({ length: totalLps }, (_, idx) => (idx + 1) as 1 | 2 | 3);
  const currentLp = selectedLp <= totalLps ? selectedLp : 1;
  const activeStyle = (
    getPressingForLp(album.id, currentLp) ?? DEFAULT_PRESSING
  ).style;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onButtonClickSound();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        role="dialog"
        aria-modal="true"
        aria-label={`Personalizar vinilo de ${album.name}`}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl border border-[#34261B] bg-[#161311] text-[#F5F1EA] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#1B1714] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Palette className="w-4 h-4 text-rose-400 shrink-0" />
            <h3 className="font-display text-sm sm:text-base font-semibold truncate">
              Personalizar vinilo
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              onButtonClickSound();
              onClose();
            }}
            aria-label="Cerrar personalización"
            className="inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium text-[#A39A8E] hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto">
          {/* Album Summary */}
          <div className="flex items-center gap-3.5">
            <CoverArt
              src={album.coverArt}
              alt={album.name}
              seed={album.name}
              size="md"
            />
            <div className="min-w-0">
              <div className="text-xs text-rose-400 font-medium truncate">
                {album.artist}
              </div>
              <div className="font-display text-base font-semibold text-white truncate">
                {album.name}
              </div>
              {totalLps >= 2 && (
                <div className="text-[11px] text-[#A39A8E] mt-0.5">
                  Personaliza cada LP por separado
                </div>
              )}
            </div>
          </div>

          {/* Independent LP Selector Tabs (only for 2+ LP albums) */}
          {totalLps >= 2 && (
            <div
              role="tablist"
              aria-label="Seleccionar disco LP"
              className={`grid gap-2 ${
                totalLps === 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {lpList.map((lpNum) => {
                const isTabActive = currentLp === lpNum;
                const lpPressing = getPressingForLp(album.id, lpNum);
                const swatch =
                  STYLE_CHOICES.find((c) => c.id === lpPressing.style)
                    ?.previewStyle ?? STYLE_CHOICES[0].previewStyle;
                return (
                  <button
                    key={lpNum}
                    type="button"
                    role="tab"
                    aria-selected={isTabActive}
                    onClick={() => {
                      onButtonClickSound();
                      setSelectedLp(lpNum);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      isTabActive
                        ? 'border-[#cfb491] bg-[#cfb491]/15 text-[#F5F1EA]'
                        : 'border-white/10 bg-[#201B18] text-[#A39A8E] hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-white/25 shrink-0 flex items-center justify-center"
                      style={swatch}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-neutral-200 border border-black/60" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-bold tracking-wider uppercase truncate">
                        LP {lpNum}
                      </div>
                      <div className="text-[10px] text-[#A39A8E] truncate">
                        {LP_SIDE_NAMES[lpNum]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* 6 Pressing Options for the selected LP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {STYLE_CHOICES.map((opt) => {
              const selected = activeStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onButtonClickSound();
                    onUpdatePressing(album.id, currentLp, { style: opt.id });
                  }}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-rose-500 bg-rose-500/15 text-white'
                      : 'border-white/10 bg-[#201B18] text-[#E6DFD5] hover:border-white/25'
                  }`}
                >
                  <span
                    className="w-9 h-9 rounded-full border border-white/25 shrink-0 flex items-center justify-center shadow-inner"
                    style={opt.previewStyle}
                  >
                    <span className="w-2 h-2 rounded-full bg-neutral-200 border border-black/60" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-400 leading-tight line-clamp-2">
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
