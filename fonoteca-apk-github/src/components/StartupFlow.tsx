import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Disc3,
  FolderOpen,
  Upload,
  Users,
} from 'lucide-react';
import { AlbumNode } from '../lib/albumTree';
import { CoverArt } from './CoverArt';
import { PWAInstallButton } from './PWAInstallButton';
import {
  PineWallShelfGrid,
  ShelfLayoutSelector,
  useShelfLayout,
} from './PineWallShelves';

interface ArtistGroup {
  name: string;
  coverArt?: string;
  albums: AlbumNode[];
}

interface StartupFlowProps {
  step: 'welcome' | 'pick-artist' | 'pick-album';
  albums: AlbumNode[];
  totalTracks: number;
  selectedArtist: string | null;
  onStart: () => void;
  onBackToWelcome: () => void;
  onSelectArtist: (artistName: string) => void;
  onBackToArtists: () => void;
  onSelectAlbum: (albumId: string) => void;
  onPickFolder: () => void;
  onPickFiles: () => void;
  onOpenTutorial: () => void;
}

export const StartupFlow: React.FC<StartupFlowProps> = ({
  step,
  albums,
  totalTracks,
  selectedArtist,
  onStart,
  onBackToWelcome,
  onSelectArtist,
  onBackToArtists,
  onSelectAlbum,
  onPickFolder,
  onPickFiles,
  onOpenTutorial,
}) => {
  const [shelfLayout, setShelfLayout] = useShelfLayout();
  const savedArtistWindowScrollRef = useRef(0);

  useEffect(() => {
    if (step === 'pick-album') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (step === 'pick-artist') {
      window.scrollTo({
        top: savedArtistWindowScrollRef.current,
        behavior: 'auto',
      });
    } else {
      savedArtistWindowScrollRef.current = 0;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [step, selectedArtist]);

  const artistGroups = useMemo<ArtistGroup[]>(() => {
    const map = new Map<string, ArtistGroup>();
    for (const alb of albums) {
      const artistName = alb.artist || 'Artista desconocido';
      const existing = map.get(artistName);
      if (!existing) {
        map.set(artistName, {
          name: artistName,
          coverArt: alb.coverArt,
          albums: [alb],
        });
      } else {
        existing.albums.push(alb);
        if (!existing.coverArt && alb.coverArt) {
          existing.coverArt = alb.coverArt;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'es')
    );
  }, [albums]);

  const activeArtistGroup = useMemo(() => {
    if (!selectedArtist) return artistGroups[0] || null;
    return (
      artistGroups.find((g) => g.name === selectedArtist) ||
      artistGroups[0] ||
      null
    );
  }, [artistGroups, selectedArtist]);

  if (step === 'welcome') {
    return (
      <motion.div
        key="startup-welcome"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-2xl mx-auto w-full px-1 sm:px-4"
      >
        <div className="relative rounded-2xl border border-[#1C140D]/18 dark:border-white/10 bg-[#cfb491] dark:bg-[#191614] shadow-[0_32px_80px_-24px_rgba(28,25,23,0.28)] dark:shadow-[0_32px_80px_-20px_rgba(0,0,0,0.75)] p-5 sm:p-12 text-center overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-amber-500/12 dark:bg-rose-500/10 blur-3xl"
          />

          <div className="relative z-10 flex flex-col items-center gap-5 sm:gap-6">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
              className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-white/15 shadow-2xl flex items-center justify-center"
              style={{
                background:
                  'repeating-radial-gradient(circle at center, #0c0b0a 0px, #0c0b0a 2px, #211d1a 3px, #12100e 4px)',
              }}
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full opacity-40"
                style={{
                  background:
                    'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.28) 25deg, transparent 60deg, transparent 200deg, rgba(255,255,255,0.18) 225deg, transparent 260deg)',
                }}
              />
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-rose-600 border-2 border-black/60 flex items-center justify-center shadow-inner">
                <span className="w-2.5 h-2.5 rounded-full bg-neutral-200 border border-black/60" />
              </div>
            </motion.div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-rose-600 dark:text-rose-400 font-semibold">
                Sala de escucha
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-[0.015em] leading-snug text-[#1C1917] dark:text-[#F5F1EA] text-balance">
                Bienvenido a Fonoteca
              </h1>
              <p className="text-xs sm:text-sm text-[#6B635B] dark:text-[#A39A8E] tabular-nums">
                {artistGroups.length}{' '}
                {artistGroups.length === 1 ? 'artista' : 'artistas'} ·{' '}
                {albums.length} {albums.length === 1 ? 'álbum' : 'álbumes'} ·{' '}
                {totalTracks} {totalTracks === 1 ? 'canción' : 'canciones'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row w-full sm:w-auto items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onStart}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-display font-semibold text-base shadow-lg shadow-rose-500/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <span>Explorar estantería</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onOpenTutorial}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-[#1C140D]/20 dark:border-white/15 bg-[#1C140D]/8 dark:bg-white/5 hover:bg-[#1C140D]/15 dark:hover:bg-white/10 text-[#1C140D] dark:text-[#F5F1EA] font-display font-semibold text-base transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cfb491]"
              >
                <BookOpen className="w-4 h-4" />
                <span>Tutorial</span>
              </motion.button>
            </div>

            <div className="pt-4 border-t border-[#1C1917]/10 dark:border-white/10 w-full flex flex-wrap items-center justify-center gap-3 text-xs">
              <button
                type="button"
                onClick={onPickFolder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[#6B635B] dark:text-[#A39A8E] hover:text-[#1C1917] dark:hover:text-[#F5F1EA] hover:bg-[#1C1917]/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Importar carpeta</span>
              </button>
              <button
                type="button"
                onClick={onPickFiles}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[#6B635B] dark:text-[#A39A8E] hover:text-[#1C1917] dark:hover:text-[#F5F1EA] hover:bg-[#1C1917]/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Añadir canciones</span>
              </button>
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  if (step === 'pick-artist') {
    return (
      <motion.div
        key="startup-pick-artist"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -14 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-6xl mx-auto w-full space-y-6 sm:space-y-10 px-1 sm:px-4"
      >
        <div className="relative z-30 flex flex-wrap items-end justify-between gap-3 sm:gap-4 border-b border-[#1C140D]/15 dark:border-white/10 pb-4 sm:pb-5">
          <div className="space-y-1.5 min-w-0">
            <button
              type="button"
              onClick={onBackToWelcome}
              className="inline-flex items-center gap-1.5 py-1 text-xs text-[#523F2D] dark:text-[#A39A8E] hover:text-[#1C140D] dark:hover:text-[#F5F1EA] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver</span>
            </button>
            <h2 className="font-display text-xl sm:text-3xl font-semibold tracking-[0.015em] leading-snug text-[#1C140D] dark:text-[#F5F1EA] truncate">
              Artistas en tu estantería
            </h2>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="text-xs font-mono text-[#523F2D] dark:text-[#A39A8E] tabular-nums flex items-center gap-2">
              <Users className="w-4 h-4 text-rose-600 dark:text-rose-500" />
              <span>
                {artistGroups.length}{' '}
                {artistGroups.length === 1
                  ? 'artista disponible'
                  : 'artistas disponibles'}
              </span>
            </div>

            <ShelfLayoutSelector
              layout={shelfLayout}
              onChange={setShelfLayout}
            />
          </div>
        </div>

        <PineWallShelfGrid
          items={artistGroups}
          layout={shelfLayout}
          getKey={(artist) => artist.name}
          onPageChange={() => window.scrollTo({ top: 0, behavior: 'auto' })}
          renderSleeve={(artist) => (
            <button
              type="button"
              onClick={() => {
                savedArtistWindowScrollRef.current = window.scrollY;
                onSelectArtist(artist.name);
              }}
              aria-label={`Ver álbumes de ${artist.name}`}
              className="group relative w-full text-left cursor-pointer focus-visible:outline-none block"
            >
              <div
                aria-hidden="true"
                className="absolute top-1.5 bottom-2 right-1 w-[88%] rounded-full border border-black/80 transition-transform duration-300 ease-out group-hover:translate-x-2.5 group-hover:-translate-y-1"
                style={{
                  background:
                    'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #1d212b 3px, #0f1117 4px)',
                }}
              />
              <div className="vinyl-sleeve-lean relative z-10 aspect-square w-full rounded-[2px] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.22),-6px_10px_22px_rgba(0,0,0,0.52)] border border-black/30 dark:border-white/15 ring-1 ring-black/40 bg-[#1B1815]">
                <CoverArt
                  src={artist.coverArt}
                  alt={artist.name}
                  seed={artist.name}
                  size="lg"
                  className="!rounded-none !border-0"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-white/10 pointer-events-none" />
              </div>
            </button>
          )}
          renderCaption={(artist) => (
            <button
              type="button"
              onClick={() => {
                savedArtistWindowScrollRef.current = window.scrollY;
                onSelectArtist(artist.name);
              }}
              className="w-full text-center cursor-pointer group focus-visible:outline-none"
            >
              <div className="font-display text-xs sm:text-sm font-semibold tracking-[0.015em] leading-snug text-[#1C140D] dark:text-[#EDE4D8] truncate group-hover:text-rose-600 dark:group-hover:text-amber-300 transition-colors">
                {artist.name}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#523F2D] dark:text-[#9C9184] tabular-nums mt-1">
                {artist.albums.length}{' '}
                {artist.albums.length === 1 ? 'álbum' : 'álbumes'}
              </div>
            </button>
          )}
        />
      </motion.div>
    );
  }

  const artistAlbums = activeArtistGroup ? activeArtistGroup.albums : albums;

  return (
    <motion.div
      key="startup-pick-album"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -14 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-6xl mx-auto w-full space-y-6 sm:space-y-10 px-1 sm:px-4"
    >
      <div className="relative z-30 flex flex-wrap items-end justify-between gap-3 sm:gap-4 border-b border-[#1C140D]/15 dark:border-white/10 pb-4 sm:pb-5">
        <div className="space-y-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackToArtists}
            className="inline-flex items-center gap-1.5 py-1 text-xs text-[#523F2D] dark:text-[#A39A8E] hover:text-[#1C140D] dark:hover:text-[#F5F1EA] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a artistas</span>
          </button>
          <h2 className="font-display text-xl sm:text-3xl font-semibold tracking-[0.015em] leading-snug text-[#1C140D] dark:text-[#F5F1EA] truncate">
            {activeArtistGroup ? activeArtistGroup.name : 'Selecciona el álbum'}
          </h2>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-xs font-mono text-[#523F2D] dark:text-[#A39A8E] tabular-nums flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-rose-600 dark:text-rose-500" />
            <span>
              {artistAlbums.length}{' '}
              {artistAlbums.length === 1
                ? 'álbum disponible'
                : 'álbumes disponibles'}
            </span>
          </div>

          <ShelfLayoutSelector
            layout={shelfLayout}
            onChange={setShelfLayout}
          />
        </div>
      </div>

      <PineWallShelfGrid
        items={artistAlbums}
        layout={shelfLayout}
        getKey={(album) => album.id}
        onPageChange={() => window.scrollTo({ top: 0, behavior: 'auto' })}
        renderSleeve={(album) => (
          <button
            type="button"
            onClick={() => onSelectAlbum(album.id)}
            aria-label={`Seleccionar álbum ${album.name}`}
            className="group relative w-full text-left cursor-pointer focus-visible:outline-none block"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 bottom-2 right-1 w-[88%] rounded-full border border-black/80 transition-transform duration-300 ease-out group-hover:translate-x-2.5 group-hover:-translate-y-1"
              style={{
                background:
                  'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #1e1c1a 3px, #0e1015 4px)',
              }}
            />

            <div className="vinyl-sleeve-lean relative z-10 aspect-square w-full rounded-[2px] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.22),-6px_10px_22px_rgba(0,0,0,0.52)] border border-black/30 dark:border-white/15 ring-1 ring-black/40 bg-[#1B1815]">
              <CoverArt
                src={album.coverArt}
                alt={album.name}
                seed={album.name}
                size="lg"
                className="!rounded-none !border-0"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-white/10 pointer-events-none" />
            </div>
          </button>
        )}
        renderCaption={(album) => (
          <button
            type="button"
            onClick={() => onSelectAlbum(album.id)}
            className="w-full text-center cursor-pointer group focus-visible:outline-none"
          >
            <div className="font-display text-xs sm:text-sm font-semibold tracking-[0.015em] leading-snug text-[#1C1917] dark:text-[#EDE4D8] truncate group-hover:text-rose-600 dark:group-hover:text-amber-300 transition-colors">
              {album.name}
            </div>
            <div className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#6B635B] dark:text-[#9C9184] tabular-nums mt-1 truncate">
              {album.year || 'Vinilo'}
            </div>
          </button>
        )}
      />
    </motion.div>
  );
};
