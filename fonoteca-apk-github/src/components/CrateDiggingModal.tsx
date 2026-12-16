import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Palette } from 'lucide-react';
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  X,
  Lock,
} from 'lucide-react';
import { AlbumNode } from '../lib/albumTree';
import { CoverArt } from './CoverArt';
import { Track, VinylPressingConfig } from '../types/music';
import {
  DEFAULT_PRESSING,
  getAlbumLpPressing,
  VINYL_STYLE_LABELS,
} from '../lib/albumPrefs';
import { splitAlbumSides } from '../lib/vinylSides';
import {
  getVinylLookupCacheKey,
  RealVinylLookupResult,
  researchAlbumVinylLayout,
} from '../lib/vinylLookup';

interface CrateDiggingModalProps {
  open: boolean;
  albums: AlbumNode[];
  currentAlbumId: string | null;
  discOnPlatter: boolean;
  pressingsMap: Record<string, VinylPressingConfig>;
  vinylLookupMap: Record<string, RealVinylLookupResult>;
  onVinylLookupResolved: (
    album: AlbumNode,
    tracks: Track[],
    result: RealVinylLookupResult
  ) => void;
  onClose: () => void;
  onSelectAlbum: (albumId: string) => void;
  onOpenCustomizer: (albumId: string) => void;
}

function getAllAlbumTracks(node: AlbumNode) {
  if (node.tracks.length > 0) return node.tracks;
  const all = [...node.tracks];
  for (const child of node.children) {
    all.push(...child.tracks);
  }
  return all;
}

export const CrateDiggingModal: React.FC<CrateDiggingModalProps> = ({
  open,
  albums,
  currentAlbumId,
  discOnPlatter,
  pressingsMap,
  vinylLookupMap,
  onVinylLookupResolved,
  onClose,
  onSelectAlbum,
  onOpenCustomizer,
}) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const found = currentAlbumId
      ? albums.findIndex((a) => a.id === currentAlbumId)
      : 0;
    setIndex(found >= 0 ? found : 0);
  }, [open, currentAlbumId, albums]);

  useEffect(() => {
    if (!open || albums.length === 0) return;
    const safe = Math.min(Math.max(0, index), albums.length - 1);
    const target = albums[safe];
    const targetTracks = getAllAlbumTracks(target);
    if (targetTracks.length <= 5) return;

    let cancelled = false;
    researchAlbumVinylLayout(target.artist, target.name, targetTracks).then(
      (res) => {
        if (!cancelled && res) {
          onVinylLookupResolved(target, targetTracks, res);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [open, index, albums, onVinylLookupResolved]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIndex((i) => Math.min(albums.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, albums.length, onClose]);

  if (!open || albums.length === 0) return null;

  const safeIdx = Math.min(Math.max(0, index), albums.length - 1);
  const focusedAlbum = albums[safeIdx];
  const pressing = getAlbumLpPressing(pressingsMap, focusedAlbum.id, 1);
  const albumTracks = getAllAlbumTracks(focusedAlbum);
  const lookupKey = getVinylLookupCacheKey(focusedAlbum.artist, focusedAlbum.name);
  const sides = splitAlbumSides(
    focusedAlbum.name,
    albumTracks,
    vinylLookupMap[lookupKey] ?? null
  );
  const lpPressingSummary =
    sides.lpCount >= 2
      ? Array.from({ length: Math.min(3, sides.lpCount) }, (_, idx) => {
          const lpNum = (idx + 1) as 1 | 2 | 3;
          const p = getAlbumLpPressing(pressingsMap, focusedAlbum.id, lpNum);
          return `LP ${lpNum}: ${VINYL_STYLE_LABELS[p.style]}`;
        }).join(' · ')
      : `Edición: ${VINYL_STYLE_LABELS[(pressing ?? DEFAULT_PRESSING).style]}`;
  const isBlocked = discOnPlatter && focusedAlbum.id !== currentAlbumId;

  // Show up to 5 stacked records behind/around the focused album
  const visibleSlice = albums
    .map((alb, i) => ({ alb, i, offset: i - safeIdx }))
    .filter((entry) => entry.offset >= -2 && entry.offset <= 4)
    .sort((a, b) => Math.abs(b.offset) - Math.abs(a.offset));

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > 12 || Math.abs(e.deltaX) > 12) {
          const dir = e.deltaY + e.deltaX > 0 ? 1 : -1;
          setIndex((i) => Math.min(albums.length - 1, Math.max(0, i + dir)));
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        role="dialog"
        aria-modal="true"
        aria-label="Caja de discos"
        className="w-full max-w-4xl rounded-2xl border border-[#34261B] bg-[#14110F] text-slate-100 shadow-[0_32px_90px_-15px_rgba(0,0,0,0.85)] overflow-hidden"
      >
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-[#181412]">
          <div className="space-y-0.5">
            <h3 className="font-display text-lg font-semibold tracking-[0.015em] leading-snug text-amber-50">
              Caja de discos
            </h3>
            <p className="text-xs text-stone-400 tabular-nums">
              {safeIdx + 1} de {albums.length} · Usa las flechas o la rueda del ratón para hojear
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar caja de discos"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>

        {/* Wooden Crate Stage */}
        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Left: Wooden Crate with stacked records */}
          <div className="md:col-span-7 flex flex-col items-center">
            <div
              className="relative w-full max-w-md h-72 sm:h-80 flex items-center justify-center"
              style={{ perspective: '1000px' }}
            >
              {/* Wooden crate back wall */}
              <div
                aria-hidden="true"
                className="absolute inset-x-4 bottom-2 h-40 rounded-lg border border-[#5B3E26]/60 shadow-inner"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, #3D2818 0px, #3D2818 46px, #2A1B10 47px, #4A311E 50px)',
                }}
              />

              {/* Stacked vinyl sleeves */}
              <AnimatePresence initial={false}>
                {visibleSlice.map(({ alb, i, offset }) => {
                  const isFront = offset === 0;
                  const translateY = offset * -14 + (isFront ? -18 : 0);
                  const translateZ = -Math.abs(offset) * 34;
                  const rotateX = isFront ? -4 : offset > 0 ? -16 : 12;
                  const scale = isFront ? 1 : Math.max(0.82, 1 - Math.abs(offset) * 0.05);
                  const opacity = isFront ? 1 : Math.max(0.45, 1 - Math.abs(offset) * 0.16);

                  return (
                    <motion.button
                      key={alb.id}
                      type="button"
                      onClick={() => setIndex(i)}
                      animate={{
                        y: translateY,
                        x: offset * 6,
                        scale,
                        opacity,
                        rotateX,
                      }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      style={{
                        zIndex: 20 - Math.abs(offset) + (offset < 0 ? -4 : 0),
                        transformStyle: 'preserve-3d',
                        boxShadow: isFront
                          ? '0 22px 40px -10px rgba(0,0,0,0.85)'
                          : '0 8px 18px -6px rgba(0,0,0,0.65)',
                        transform: `translateZ(${translateZ}px)`,
                      }}
                      className={`absolute w-48 h-48 sm:w-56 sm:h-56 rounded-md overflow-hidden border transition-colors cursor-pointer ${
                        isFront
                          ? 'border-amber-200/40 ring-2 ring-rose-500/40'
                          : 'border-white/10 brightness-75 hover:brightness-95'
                      }`}
                    >
                      <CoverArt
                        src={alb.coverArt}
                        alt={alb.name}
                        seed={alb.name}
                        size="lg"
                        className="!rounded-none !border-0"
                      />
                    </motion.button>
                  );
                })}
              </AnimatePresence>

              {/* Wooden crate front slats */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 bottom-0 h-20 rounded-b-xl border-t-2 border-[#7A5435]/70 shadow-2xl z-30 flex flex-col justify-between p-2"
                style={{
                  background:
                    'linear-gradient(180deg, #523723 0%, #3A2516 55%, #291A0F 100%)',
                }}
              >
                <div className="h-2 rounded-xs bg-black/25 border-b border-white/10" />
                <div className="flex items-center justify-between px-3 text-[10px] font-mono tracking-widest text-amber-200/50">
                  <span>FONOTECA</span>
                  <span>VINILOS</span>
                </div>
                <div className="h-2 rounded-xs bg-black/25 border-b border-white/10" />
              </div>
            </div>

            {/* Crate Flip Controls */}
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={safeIdx === 0}
                aria-label="Disco anterior"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#231B16] border border-white/10 text-xs font-medium text-stone-200 hover:bg-[#2F241D] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() =>
                  setIndex((i) => Math.min(albums.length - 1, i + 1))
                }
                disabled={safeIdx >= albums.length - 1}
                aria-label="Siguiente disco"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#231B16] border border-white/10 text-xs font-medium text-stone-200 hover:bg-[#2F241D] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right: Selected Record Details */}
          <div className="md:col-span-5 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="text-xs text-rose-400 font-medium">
                {focusedAlbum.artist}
              </div>
              <h4 className="font-display text-2xl font-semibold tracking-[0.015em] leading-snug text-white text-balance">
                {focusedAlbum.name}
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400 tabular-nums">
                <span>{focusedAlbum.year || 'LP'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {sides.lpCount >= 3
                    ? '3LP (Caras A–F)'
                    : sides.isDoubleLP
                      ? '2LP (Caras A–D)'
                      : sides.hasTwoSides
                        ? 'LP (Caras A/B)'
                        : 'Single'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{albumTracks.length} pistas</span>
              </div>
              <div className="text-xs text-stone-400">
                {lpPressingSummary}
              </div>
            </div>

            {isBlocked && (
              <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Guarda el disco actual en su funda antes de cambiar.</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isBlocked}
                onClick={() => {
                  onSelectAlbum(focusedAlbum.id);
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Disc3 className="w-4 h-4" />
                Poner este álbum en el tocadiscos
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCustomizer(focusedAlbum.id);
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#231B16] hover:bg-[#2E241D] border border-white/10 text-stone-200 text-sm font-medium transition-colors cursor-pointer"
              >
                <Palette className="w-4 h-4" />
                Personalizar color del vinilo
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
