import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Sliders,
  RotateCcw,
  Disc3,
  X,
  ArrowLeft,
  Lock,
  Upload,
  FolderOpen,
  Sun,
  Moon,
  Trash2,
  Repeat,
  Palette,
  BookOpen,
} from 'lucide-react';
import {
  Track,
  VinylPressingConfig,
  VinylSideId,
} from '../types/music';
import { AlbumNode } from '../lib/albumTree';
import { CoverArt } from './CoverArt';
import { EQ_BANDS, EQ_PRESETS } from '../lib/equalizer';
import { DEFAULT_PRESSING } from '../lib/albumPrefs';
import {
  PineWallShelfGrid,
  ShelfLayoutSelector,
  useShelfLayout,
} from './PineWallShelves';

export type ScrubSkipMode = 'none' | 'next' | 'prev' | 'rewindAlbum';

const ARM_REST_ANGLE = -2;
const ARM_GROOVE_START_ANGLE = 17.2; // Outer rim edge of the vinyl disc
const ARM_GROOVE_END_ANGLE = 39.5; // Inner runout groove beside center label
const ARM_GROOVE_SPAN = ARM_GROOVE_END_ANGLE - ARM_GROOVE_START_ANGLE;
const ARM_ENGAGED_THRESHOLD = 12;

interface ArtistGroup {
  name: string;
  coverArt?: string;
  albums: AlbumNode[];
}

interface VinylTurntableProps {
  album: AlbumNode | null;
  allAlbums: AlbumNode[];
  activeAlbumId: string | null;
  activeSideTracks: Track[];
  currentSide: VinylSideId;
  hasTwoSides: boolean;
  isDoubleLP: boolean;
  lpCount: number;
  availableSides: VinylSideId[];
  sidesMap: Record<VinylSideId, Track[]>;
  lpMenuOpenSignal: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  scrubMode: ScrubSkipMode;
  isSideAEnded: boolean;
  isAlbumEnded: boolean;
  autoChanger: boolean;
  autoTurnSignal: number;
  repeatTrack: boolean;
  repeatLoopSignal: number;
  dustLiftSignal: number;
  isDistortingDust: boolean;
  playbackSpeed: number;
  lpPressings: Record<1 | 2 | 3, VinylPressingConfig>;
  sideProgress: number; // 0..1 across current vinyl side
  volume: number;
  isMuted: boolean;
  eqGains: [number, number, number, number, number];
  pitchSemitones: number;
  spectrumBars: number[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onPickFiles: () => void;
  onPickFolder: () => void;
  onRequestClearLibrary: () => void;
  onPlayCurrentSide: (autoPlay?: boolean) => void;
  onPauseAudio: () => void;
  onResumeAudio: () => void;
  onPrevScrub: () => void;
  onNextFastForward: () => void;
  onRewindAlbumToStart: () => void;
  onFlipSide: () => void;
  onSwitchDisc: () => void;
  onSelectLPSide: (side: VinylSideId) => void;
  onToggleAutoChanger: () => void;
  onToggleRepeatTrack: () => void;
  onChangeSpeed: (val: number) => void;
  onChangePitch: (val: number) => void;
  onOpenCustomizer: (lpNumber?: 1 | 2 | 3) => void;
  onOpenTutorial: () => void;
  onScrubDelta: (deltaSeconds: number) => void;
  onSeekSideFraction: (fraction: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onChangeEqBand: (index: number, value: number) => void;
  onApplyEqPreset: (gains: [number, number, number, number, number]) => void;
  onSelectAlbumFromDrawer: (albumId: string) => void;
  onUnloadDisc: () => void;
  onBreakDisc: () => void;
  onTrashDropSound: () => void;
  onReplaceBrokenDisc: () => void;
  onDiscSleeveSound: () => void;
  onDismissAlbum: (expectedAlbumId?: string) => void;
  onPlatterCrackSound: (action: 'place' | 'remove') => void;
  onSleeveBreezeSound: () => void;
  onButtonClickSound: () => void;
}

const VinylDiscSurface: React.FC<{
  coverArt?: string;
  albumName: string;
  side: VinylSideId;
  showSideLabel?: boolean;
  pressing?: VinylPressingConfig;
}> = ({
  coverArt,
  albumName,
  side,
  showSideLabel = false,
  pressing = DEFAULT_PRESSING,
}) => {
  const style = pressing.style;

  const baseBackground =
    style === 'transparent'
      ? 'repeating-radial-gradient(circle at center, rgba(148,163,184,0.22) 0px, rgba(15,23,42,0.38) 2px, rgba(226,232,240,0.18) 3px, rgba(15,23,42,0.34) 4px)'
      : style === 'splatter'
        ? '#12141a'
        : style === 'gold'
          ? 'repeating-radial-gradient(circle at center, #78350f 0px, #b45309 2px, #fcd34d 3px, #92400e 4px)'
          : style === 'neon'
            ? 'repeating-radial-gradient(circle at center, #05080f 0px, #0a1424 2px, rgba(34,211,238,0.28) 3px, #06101c 4px)'
            : 'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #171a22 3px, #0e1015 4px)';

  return (
    <div
      className={`w-full h-full rounded-full relative shadow-2xl border select-none overflow-hidden ${
        style === 'transparent'
          ? 'border-slate-300/35 backdrop-blur-[1px]'
          : style === 'gold'
            ? 'border-amber-300/50'
            : style === 'neon'
              ? 'border-cyan-400/75 shadow-[0_0_24px_rgba(34,211,238,0.32)]'
              : 'border-black/90'
      }`}
      style={{
        background: baseBackground,
      }}
    >
      {/* Picture Disc Artwork Layer */}
      {style === 'picture' && coverArt && (
        <>
          <img
            src={coverArt}
            alt={albumName}
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
          />
          <div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              background:
                'repeating-radial-gradient(circle at center, rgba(0,0,0,0.28) 0px, transparent 2px, rgba(255,255,255,0.08) 3px, rgba(0,0,0,0.2) 4px)',
            }}
          />
        </>
      )}

      {/* Splatter / Marble Pigments — smooth faded multicolor blend with zero seams */}
      {style === 'splatter' && (
        <>
          <div
            className="absolute inset-0 rounded-full pointer-events-none opacity-95"
            style={{
              backgroundImage: [
                'radial-gradient(circle at 26% 28%, rgba(244,63,94,0.52) 0%, transparent 56%)',
                'radial-gradient(circle at 76% 30%, rgba(251,191,36,0.48) 0%, transparent 54%)',
                'radial-gradient(circle at 72% 76%, rgba(56,189,248,0.5) 0%, transparent 56%)',
                'radial-gradient(circle at 26% 74%, rgba(168,85,247,0.5) 0%, transparent 56%)',
                'conic-gradient(from 0deg, rgba(244,63,94,0.32) 0deg, rgba(251,191,36,0.3) 72deg, rgba(56,189,248,0.32) 144deg, rgba(168,85,247,0.32) 216deg, rgba(244,114,182,0.3) 288deg, rgba(244,63,94,0.32) 360deg)',
              ].join(', '),
            }}
          />
          <div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              background:
                'repeating-radial-gradient(circle at center, rgba(10,12,16,0.36) 0px, transparent 2px, rgba(255,255,255,0.06) 3px, rgba(10,12,16,0.28) 4px)',
            }}
          />
        </>
      )}

      {/* Satin Metallic Gold Shimmer — seamless 360deg wrap (0deg == 360deg) */}
      {style === 'gold' && (
        <div
          className="absolute inset-0 rounded-full pointer-events-none opacity-75"
          style={{
            background:
              'conic-gradient(from 40deg, rgba(254,240,138,0.38) 0deg, rgba(180,83,9,0.18) 90deg, rgba(251,191,36,0.42) 180deg, rgba(180,83,9,0.18) 270deg, rgba(254,240,138,0.38) 360deg)',
          }}
        />
      )}

      {/* Electric Neon Glow Ring */}
      {style === 'neon' && (
        <div
          className="absolute inset-0 rounded-full pointer-events-none opacity-85"
          style={{
            background:
              'radial-gradient(circle at center, transparent 42%, rgba(16,185,129,0.22) 72%, rgba(34,211,238,0.55) 96%, rgba(165,243,252,0.85) 100%)',
          }}
        />
      )}

      {/* Specular vinyl reflection */}
      <div
        className="absolute inset-0 rounded-full pointer-events-none opacity-45"
        style={{
          background:
            'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.24) 28deg, transparent 68deg, transparent 180deg, rgba(255,255,255,0.2) 212deg, transparent 254deg, transparent 360deg)',
        }}
      />

      {/* Inner run-out ring */}
      <div className="absolute inset-[27%] rounded-full border border-white/15 pointer-events-none" />

      {/* Center Label */}
      <div className="absolute inset-[31%] rounded-full overflow-hidden border-2 border-neutral-800 bg-slate-900 flex items-center justify-center shadow-inner pointer-events-none">
        {coverArt ? (
          <img
            src={coverArt}
            alt={albumName}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-2 text-center bg-gradient-to-br from-rose-700 to-rose-950">
            <span className="text-[8px] sm:text-[9px] font-display font-bold text-white/90 leading-tight line-clamp-2">
              {albumName}
            </span>
          </div>
        )}

        {showSideLabel && (
          <span className="absolute bottom-1.5 px-1.5 py-0.5 rounded-xs bg-black/80 border border-white/25 text-[9px] font-mono font-bold text-white tracking-wider shadow-md">
            {side}
          </span>
        )}

        <div className="absolute w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-neutral-200 border border-black/60 shadow-xs" />
      </div>
    </div>
  );
};

interface HardwareFaderProps {
  label: string;
  readout?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
  accentColor?: string;
  compact?: boolean;
}

const HardwareFader: React.FC<HardwareFaderProps> = ({
  label,
  readout,
  min,
  max,
  step,
  value,
  onChange,
  accentColor = '#38bdf8',
  compact = false,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  const updateFromClientY = useCallback(
    (clientY: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const rawRatio = 1 - (clientY - rect.top) / rect.height;
      const clamped = Math.min(1, Math.max(0, rawRatio));
      const rawVal = min + clamped * (max - min);
      const stepped = Math.round(rawVal / step) * step;
      const fixed = Number(stepped.toFixed(2));
      onChange(Math.min(max, Math.max(min, fixed)));
    },
    [max, min, onChange, step]
  );

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      {readout !== undefined && (
        <span className="text-[10px] font-mono tabular-nums text-slate-300">
          {readout}
        </span>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) {
            updateFromClientY(e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (draggingRef.current && e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          draggingRef.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(max, Number((value + step).toFixed(2))));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(min, Number((value - step).toFixed(2))));
          }
        }}
        className={`relative ${
          compact ? 'h-20 lg:h-32 w-11 sm:w-9' : 'h-28 sm:h-32 w-11 sm:w-9'
        } flex items-center justify-center cursor-ns-resize touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-md`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-y-2 inset-x-1 flex flex-col justify-between pointer-events-none"
        >
          {[0, 1, 2, 3, 4].map((t) => (
            <div key={t} className="flex justify-between">
              <span className="w-1.5 h-px bg-white/15" />
              <span className="w-1.5 h-px bg-white/15" />
            </div>
          ))}
        </div>

        <div
          className={`relative w-1.5 ${
            compact ? 'h-[72px] lg:h-28' : 'h-24 sm:h-28'
          } rounded-full bg-[#090B0F] border border-white/10 overflow-hidden`}
        >
          <div
            className="absolute bottom-0 inset-x-0 rounded-full"
            style={{
              height: `${pct}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>

        <div
          className="absolute left-1/2 -translate-x-1/2 w-6 h-3.5 rounded-[3px] bg-gradient-to-b from-slate-400 via-slate-600 to-slate-700 border border-slate-400/70 shadow-md flex items-center justify-center pointer-events-none"
          style={{
            bottom: `calc(${pct}% * 0.82 + 4px)`,
          }}
        >
          <span className="w-4 h-px bg-white/90" />
        </div>
      </div>

      <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
        {label}
      </span>
    </div>
  );
};

export const VinylTurntable: React.FC<VinylTurntableProps> = ({
  album,
  allAlbums,
  activeAlbumId,
  activeSideTracks,
  currentSide,
  hasTwoSides,
  isDoubleLP: _isDoubleLP,
  lpCount,
  sidesMap,
  lpMenuOpenSignal,
  currentTrack,
  isPlaying,
  scrubMode,
  isSideAEnded,
  isAlbumEnded,
  autoChanger,
  autoTurnSignal,
  repeatTrack,
  repeatLoopSignal,
  dustLiftSignal,
  isDistortingDust,
  playbackSpeed,
  lpPressings,
  sideProgress,
  volume,
  isMuted,
  eqGains,
  pitchSemitones,
  spectrumBars,
  theme,
  onToggleTheme,
  onPickFiles,
  onPickFolder,
  onRequestClearLibrary,
  onPlayCurrentSide,
  onPauseAudio,
  onResumeAudio,
  onPrevScrub,
  onNextFastForward,
  onRewindAlbumToStart,
  onFlipSide,
  onSwitchDisc: _onSwitchDisc,
  onSelectLPSide,
  onToggleAutoChanger,
  onToggleRepeatTrack,
  onChangeSpeed,
  onChangePitch,
  onOpenCustomizer,
  onOpenTutorial,
  onScrubDelta,
  onSeekSideFraction,
  onVolumeChange,
  onToggleMute,
  onChangeEqBand,
  onApplyEqPreset,
  onSelectAlbumFromDrawer,
  onUnloadDisc,
  onBreakDisc,
  onTrashDropSound,
  onReplaceBrokenDisc,
  onDiscSleeveSound,
  onDismissAlbum,
  onPlatterCrackSound,
  onSleeveBreezeSound,
  onButtonClickSound,
}) => {
  const isSideLoadedInAudio = Boolean(
    currentTrack && activeSideTracks.some((t) => t.id === currentTrack.id)
  );
  const isScrubbingSkip = scrubMode !== 'none';
  const sideEndedLocked = isAlbumEnded || isSideAEnded;

  const [discOnPlatter, setDiscOnPlatter] = useState<boolean>(
    isSideLoadedInAudio
  );
  const [armAngle, setArmAngle] = useState<number>(
    isSideLoadedInAudio && (isPlaying || sideEndedLocked)
      ? ARM_GROOVE_START_ANGLE + sideProgress * ARM_GROOVE_SPAN
      : ARM_REST_ANGLE
  );
  const [armTrackingLinear, setArmTrackingLinear] = useState(false);
  const [isFlippingAnim, setIsFlippingAnim] = useState<false | 'up' | 'down'>(
    false
  );
  const [flipPreviewDeg, setFlipPreviewDeg] = useState(0);
  const [isDiscBroken, setIsDiscBroken] = useState(false);
  const [brokenHalves, setBrokenHalves] = useState<{
    left: boolean;
    right: boolean;
  }>({ left: true, right: true });
  const [brokenDrag, setBrokenDrag] = useState<{
    half: 'left' | 'right';
    dx: number;
    dy: number;
    overTrash: boolean;
  } | null>(null);
  const [isRisingNewDisc, setIsRisingNewDisc] = useState(false);
  const [spinStressRatio, setSpinStressRatio] = useState(0);
  const [crackOffsetDeg, setCrackOffsetDeg] = useState(0);
  const [brokenArtAngleDeg, setBrokenArtAngleDeg] = useState(0);
  const [brokenCrackOffsetDeg, setBrokenCrackOffsetDeg] = useState(0);
  const [albumDrawerOpen, setAlbumDrawerOpen] = useState(false);
  const [drawerArtist, setDrawerArtist] = useState<string | null>(null);
  const [drawerLockWarning, setDrawerLockWarning] = useState(false);
  const galleryScrollRef = useRef<HTMLDivElement | null>(null);
  const savedArtistScrollRef = useRef(0);
  const [shelfLayout, setShelfLayout] = useShelfLayout();
  const [eqDrawerOpen, setEqDrawerOpen] = useState(false);
  const [isStowingInSleeve, setIsStowingInSleeve] = useState(false);
  const [isAutoTurning, setIsAutoTurning] = useState(false);
  const [isLoopingGroove, setIsLoopingGroove] = useState(false);
  const [isArmCueLifted, setIsArmCueLifted] = useState(false);
  const [showSideLabel, setShowSideLabel] = useState(false);
  const [showSleeveBreeze, setShowSleeveBreeze] = useState(false);
  const [lpMenuOpen, setLpMenuOpen] = useState(false);
  const [lpMenuLockWarning, setLpMenuLockWarning] = useState(false);

  const [sleeveDiscDrag, setSleeveDiscDrag] = useState<{
    active: boolean;
    dx: number;
    dy: number;
    overPlatter: boolean;
  }>({ active: false, dx: 0, dy: 0, overPlatter: false });

  const [caseDiscDrag, setCaseDiscDrag] = useState<{
    lpNumber: 1 | 2 | 3;
    primarySide: VinylSideId;
    dx: number;
    dy: number;
    overPlatter: boolean;
  } | null>(null);

  const [platterLiftDrag, setPlatterLiftDrag] = useState<{
    active: boolean;
    dx: number;
    dy: number;
    overSleeve: boolean;
  }>({ active: false, dx: 0, dy: 0, overSleeve: false });

  const platterZoneRef = useRef<HTMLDivElement | null>(null);
  const sleeveZoneRef = useRef<HTMLDivElement | null>(null);
  const trashZoneRef = useRef<HTMLDivElement | null>(null);
  const platterDiscRef = useRef<HTMLDivElement | null>(null);
  const tonearmPivotRef = useRef<HTMLDivElement | null>(null);

  const sleeveDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const sleeveSoundPlayedRef = useRef(false);
  const caseDragStartRef = useRef<{
    lpNumber: 1 | 2 | 3;
    primarySide: VinylSideId;
    x: number;
    y: number;
  } | null>(null);
  const caseSoundPlayedRef = useRef(false);
  const stowTimerRef = useRef<number | null>(null);
  const lpMenuAutoCloseTimerRef = useRef<number | null>(null);
  const slotSeatSoundTimerRef = useRef<number | null>(null);
  const autoTurnAnimTimerRef = useRef<number | null>(null);
  const loopGrooveTimersRef = useRef<number[]>([]);
  const rewindCueTimersRef = useRef<number[]>([]);
  const breezeTimerRef = useRef<number | null>(null);
  const breezeSoundTimerRef = useRef<number | null>(null);
  const prevAutoSignalRef = useRef(autoTurnSignal);
  const prevRepeatSignalRef = useRef(repeatLoopSignal);
  const prevDustLiftSignalRef = useRef(dustLiftSignal);
  const prevLpMenuOpenSignalRef = useRef(lpMenuOpenSignal);
  const lpMenuOpenRef = useRef(lpMenuOpen);
  lpMenuOpenRef.current = lpMenuOpen;
  const autoOpenedCaseForLiftRef = useRef(false);
  const brokenDragStartRef = useRef<{
    half: 'left' | 'right';
    x: number;
    y: number;
  } | null>(null);
  const platterPointerModeRef = useRef<
    'none' | 'pending' | 'spin' | 'flip' | 'lift'
  >('none');
  const platterStartPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPointerAngleRef = useRef(0);
  const rotationDegRef = useRef(0);
  const isScratchingRef = useRef(false);
  const spinStressMsRef = useRef(0);
  const spinActiveUntilRef = useRef(0);
  const lastStressUiRatioRef = useRef(0);
  const crackOffsetDegRef = useRef(0);
  const crackLockedRef = useRef(false);
  const flipTimerRef = useRef<number | null>(null);

  const tonearmDragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0 });

  const armEngaged = armAngle >= ARM_ENGAGED_THRESHOLD;
  const canLiftDiscOffPlatter =
    discOnPlatter && !isDiscBroken && !isPlaying && !isScrubbingSkip && !armEngaged;
  const showMultiLpCase =
    Boolean(album) && lpCount >= 2 && lpMenuOpen && !isDiscBroken;
  const showSleeve =
    Boolean(album) &&
    !showMultiLpCase &&
    ((!discOnPlatter && !isDiscBroken) || platterLiftDrag.active);

  // Group all albums strictly by Artist for the Disc-Changer menu
  const artistGroups = useMemo<ArtistGroup[]>(() => {
    const map = new Map<string, ArtistGroup>();
    for (const alb of allAlbums) {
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
  }, [allAlbums]);

  const selectedArtistGroup = useMemo(
    () =>
      drawerArtist
        ? artistGroups.find((g) => g.name === drawerArtist) || null
        : null,
    [artistGroups, drawerArtist]
  );

  const lpOptions = useMemo(() => {
    const pairs: Array<{
      lpNumber: 1 | 2 | 3;
      sides: [VinylSideId, VinylSideId];
    }> = [
      { lpNumber: 1, sides: ['A', 'B'] },
      { lpNumber: 2, sides: ['C', 'D'] },
      { lpNumber: 3, sides: ['E', 'F'] },
    ];
    return pairs
      .map((pair) => {
        const s1 = sidesMap[pair.sides[0]] || [];
        const s2 = sidesMap[pair.sides[1]] || [];
        const combined = [...s1, ...s2];
        if (combined.length === 0) return null;
        const sidesLabel = [
          s1.length > 0 ? pair.sides[0] : null,
          s2.length > 0 ? pair.sides[1] : null,
        ]
          .filter(Boolean)
          .join(' / ');
        return {
          lpNumber: pair.lpNumber,
          label: `LP ${pair.lpNumber}`,
          sidesLabel,
          primarySide: s1.length > 0 ? pair.sides[0] : pair.sides[1],
          tracks: combined,
          firstTitle: combined[0]?.title || '',
          lastTitle: combined[combined.length - 1]?.title || '',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [sidesMap]);

  const activeLpNumber: 1 | 2 | 3 =
    currentSide === 'E' || currentSide === 'F'
      ? 3
      : currentSide === 'C' || currentSide === 'D'
        ? 2
        : 1;
  const activePressing = lpPressings[activeLpNumber] ?? DEFAULT_PRESSING;

  // Start angle on the current vinyl side where the active song begins
  const currentTrackStartAngle = useMemo(() => {
    if (activeSideTracks.length === 0 || !currentTrack) {
      return ARM_GROOVE_START_ANGLE;
    }
    const total = activeSideTracks.reduce((s, t) => s + (t.duration || 0), 0);
    if (total <= 0) {
      const idx = Math.max(
        0,
        activeSideTracks.findIndex((t) => t.id === currentTrack.id)
      );
      return (
        ARM_GROOVE_START_ANGLE +
        (idx / Math.max(1, activeSideTracks.length)) * ARM_GROOVE_SPAN
      );
    }
    let before = 0;
    for (const t of activeSideTracks) {
      if (t.id === currentTrack.id) break;
      before += t.duration || 0;
    }
    return (
      ARM_GROOVE_START_ANGLE +
      Math.min(0.95, Math.max(0, before / total)) * ARM_GROOVE_SPAN
    );
  }, [activeSideTracks, currentTrack]);
  const currentTrackStartAngleRef = useRef(currentTrackStartAngle);
  currentTrackStartAngleRef.current = currentTrackStartAngle;
  const armAngleRef = useRef(armAngle);
  armAngleRef.current = armAngle;

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (stowTimerRef.current !== null) {
        window.clearTimeout(stowTimerRef.current);
      }
      if (lpMenuAutoCloseTimerRef.current !== null) {
        window.clearTimeout(lpMenuAutoCloseTimerRef.current);
      }
      if (slotSeatSoundTimerRef.current !== null) {
        window.clearTimeout(slotSeatSoundTimerRef.current);
      }
      if (autoTurnAnimTimerRef.current !== null) {
        window.clearTimeout(autoTurnAnimTimerRef.current);
      }
      if (breezeTimerRef.current !== null) {
        window.clearTimeout(breezeTimerRef.current);
      }
      if (breezeSoundTimerRef.current !== null) {
        window.clearTimeout(breezeSoundTimerRef.current);
      }
      for (const id of loopGrooveTimersRef.current) {
        window.clearTimeout(id);
      }
      for (const id of rewindCueTimersRef.current) {
        window.clearTimeout(id);
      }
    };
  }, []);

  // Trigger 3D air-flip/turn animation when AUTO changer transitions Side A -> B -> C -> D or Album -> Next Album
  useEffect(() => {
    if (autoTurnSignal === prevAutoSignalRef.current) return;
    prevAutoSignalRef.current = autoTurnSignal;
    if (!discOnPlatter) return;
    setIsAutoTurning(true);
    setArmAngle(-2);
    if (autoTurnAnimTimerRef.current !== null) {
      window.clearTimeout(autoTurnAnimTimerRef.current);
    }
    autoTurnAnimTimerRef.current = window.setTimeout(() => {
      autoTurnAnimTimerRef.current = null;
      setIsAutoTurning(false);
    }, 640);
  }, [autoTurnSignal, discOnPlatter]);

  // Trigger physical cue-lift -> move back -> drop onto song start when LOOP repeats current track
  useEffect(() => {
    if (repeatLoopSignal === prevRepeatSignalRef.current) return;
    prevRepeatSignalRef.current = repeatLoopSignal;
    if (!discOnPlatter) return;

    for (const id of loopGrooveTimersRef.current) {
      window.clearTimeout(id);
    }
    loopGrooveTimersRef.current = [];

    const startAngle = currentTrackStartAngleRef.current;
    const delta = Math.abs(armAngleRef.current - startAngle);

    setIsLoopingGroove(true);
    setIsArmCueLifted(true);

    if (delta < 2.5) {
      // Short song or Track 1 edge: lift, swing visibly outward, then move to start groove and drop
      const tSwingOut = window.setTimeout(() => {
        setArmAngle(Math.max(12, startAngle - 6));
      }, 170);
      const tMoveBack = window.setTimeout(() => {
        setArmAngle(startAngle);
      }, 450);
      const tDrop = window.setTimeout(() => {
        setIsArmCueLifted(false);
      }, 740);
      const tDone = window.setTimeout(() => {
        setIsLoopingGroove(false);
      }, 930);
      loopGrooveTimersRef.current = [tSwingOut, tMoveBack, tDrop, tDone];
    } else {
      const tMoveBack = window.setTimeout(() => {
        setArmAngle(startAngle);
      }, 180);
      const tDrop = window.setTimeout(() => {
        setIsArmCueLifted(false);
      }, 720);
      const tDone = window.setTimeout(() => {
        setIsLoopingGroove(false);
      }, 930);
      loopGrooveTimersRef.current = [tMoveBack, tDrop, tDone];
    }
  }, [repeatLoopSignal, discOnPlatter]);

  // Animate needle lift + smooth sweep back to start (20deg) + drop when repeating current disc/side
  useEffect(() => {
    for (const id of rewindCueTimersRef.current) {
      window.clearTimeout(id);
    }
    rewindCueTimersRef.current = [];

    if (scrubMode !== 'rewindAlbum') {
      return;
    }

    setIsArmCueLifted(true);
    const tSweep = window.setTimeout(() => {
      setArmTrackingLinear(false);
      setArmAngle(ARM_GROOVE_START_ANGLE);
    }, 320);
    const tDrop = window.setTimeout(() => {
      setIsArmCueLifted(false);
    }, 2480);
    rewindCueTimersRef.current = [tSweep, tDrop];

    return () => {
      for (const id of rewindCueTimersRef.current) {
        window.clearTimeout(id);
      }
      rewindCueTimersRef.current = [];
      setIsArmCueLifted(false);
    };
  }, [scrubMode]);

  // Seat disc & drop tonearm if 10s dust distortion starts (including via Admin test button)
  useEffect(() => {
    if (!isDistortingDust) return;
    if (!discOnPlatter && album) {
      setDiscOnPlatter(true);
    }
    setArmAngle((prev) =>
      prev < ARM_ENGAGED_THRESHOLD
        ? ARM_GROOVE_START_ANGLE + sideProgress * ARM_GROOVE_SPAN
        : prev
    );
  }, [isDistortingDust, discOnPlatter, album, sideProgress]);

  // Physically lift the tonearm when 10s dust distortion finishes right before opening cleaning minigame
  useEffect(() => {
    if (dustLiftSignal === prevDustLiftSignalRef.current) return;
    prevDustLiftSignalRef.current = dustLiftSignal;
    setArmTrackingLinear(false);
    setArmAngle(ARM_REST_ANGLE);
  }, [dustLiftSignal]);

  // Sync disc & needle when switching album (e.g. via AUTO changer or drawer when platter was empty)
  useEffect(() => {
    if (stowTimerRef.current !== null) {
      window.clearTimeout(stowTimerRef.current);
      stowTimerRef.current = null;
    }
    if (lpMenuAutoCloseTimerRef.current !== null) {
      window.clearTimeout(lpMenuAutoCloseTimerRef.current);
      lpMenuAutoCloseTimerRef.current = null;
    }
    if (slotSeatSoundTimerRef.current !== null) {
      window.clearTimeout(slotSeatSoundTimerRef.current);
      slotSeatSoundTimerRef.current = null;
    }
    setIsStowingInSleeve(false);
    setFlipPreviewDeg(0);
    setIsDiscBroken(false);
    setBrokenHalves({ left: true, right: true });
    setBrokenDrag(null);
    setIsRisingNewDisc(false);
    spinStressMsRef.current = 0;
    spinActiveUntilRef.current = 0;
    lastStressUiRatioRef.current = 0;
    crackLockedRef.current = false;
    crackOffsetDegRef.current = 0;
    setCrackOffsetDeg(0);
    setSpinStressRatio(0);
    caseDragStartRef.current = null;
    setCaseDiscDrag(null);
    setSleeveDiscDrag({ active: false, dx: 0, dy: 0, overPlatter: false });
    setPlatterLiftDrag({ active: false, dx: 0, dy: 0, overSleeve: false });
    const hasLoadedThisAlbum = Boolean(
      album && (activeAlbumId === album.id || isSideLoadedInAudio)
    );
    setArmTrackingLinear(false);
    if (hasLoadedThisAlbum) {
      setDiscOnPlatter(true);
      setArmAngle(
        isPlaying || sideEndedLocked
          ? ARM_GROOVE_START_ANGLE + sideProgress * ARM_GROOVE_SPAN
          : ARM_REST_ANGLE
      );
    } else {
      setDiscOnPlatter(false);
      setArmAngle(ARM_REST_ANGLE);
    }
  }, [album?.id]);

  // Gradually advance tonearm inward across the vinyl grooves as current side plays
  useEffect(() => {
    if (
      !discOnPlatter ||
      tonearmDragRef.current.active ||
      isLoopingGroove ||
      scrubMode === 'rewindAlbum'
    ) {
      return;
    }

    if (isFlippingAnim || isAutoTurning) {
      setArmTrackingLinear(false);
      setArmAngle(ARM_REST_ANGLE);
      return;
    }

    if (sideEndedLocked) {
      setArmTrackingLinear(false);
      setArmAngle(ARM_GROOVE_END_ANGLE);
      return;
    }

    if (isPlaying || isScrubbingSkip) {
      const targetAngle =
        ARM_GROOVE_START_ANGLE + sideProgress * ARM_GROOVE_SPAN;
      const isSmallContinuousStep =
        armAngleRef.current >= ARM_ENGAGED_THRESHOLD &&
        Math.abs(targetAngle - armAngleRef.current) < 2.2;
      setArmTrackingLinear(isSmallContinuousStep);
      setArmAngle(targetAngle);
    }
  }, [
    discOnPlatter,
    isAutoTurning,
    isFlippingAnim,
    isLoopingGroove,
    isPlaying,
    isScrubbingSkip,
    scrubMode,
    sideEndedLocked,
    sideProgress,
  ]);

  // Continuous 60fps platter spin + 10-second manual spin-to-break stress tracker
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      // Track 10 seconds of manual disc spinning stress -> snaps & breaks disc
      if (
        discOnPlatter &&
        !isDiscBroken &&
        !isFlippingAnim &&
        !platterLiftDrag.active
      ) {
        if (
          isScratchingRef.current &&
          platterPointerModeRef.current === 'spin' &&
          now <= spinActiveUntilRef.current
        ) {
          spinStressMsRef.current = Math.min(
            10000,
            spinStressMsRef.current + dt * 1000
          );
          if (spinStressMsRef.current >= 4500 && !crackLockedRef.current) {
            crackLockedRef.current = true;
            const offset =
              lastPointerAngleRef.current - rotationDegRef.current + 60;
            crackOffsetDegRef.current = offset;
            setCrackOffsetDeg(offset);
          }
          if (spinStressMsRef.current >= 10000) {
            spinStressMsRef.current = 0;
            spinActiveUntilRef.current = 0;
            lastStressUiRatioRef.current = 0;
            crackLockedRef.current = false;
            setSpinStressRatio(0);
            platterPointerModeRef.current = 'none';
            isScratchingRef.current = false;
            setBrokenArtAngleDeg(rotationDegRef.current);
            setBrokenCrackOffsetDeg(crackOffsetDegRef.current);
            setIsDiscBroken(true);
            setBrokenHalves({ left: true, right: true });
            setBrokenDrag(null);
            setArmAngle(-2);
            onBreakDisc();
          }
        } else if (spinStressMsRef.current > 0) {
          spinStressMsRef.current = Math.max(
            0,
            spinStressMsRef.current - dt * 1500
          );
          if (spinStressMsRef.current < 3000) {
            crackLockedRef.current = false;
          }
        }

        const nextRatio = spinStressMsRef.current / 10000;
        if (Math.abs(nextRatio - lastStressUiRatioRef.current) > 0.04) {
          lastStressUiRatioRef.current = nextRatio;
          setSpinStressRatio(nextRatio);
        }
      }

      if (
        discOnPlatter &&
        !isDiscBroken &&
        !isScratchingRef.current &&
        !platterLiftDrag.active &&
        !isFlippingAnim &&
        !isAutoTurning
      ) {
        if (scrubMode === 'next' && armEngaged) {
          rotationDegRef.current = (rotationDegRef.current + dt * 1080) % 360000;
          if (platterDiscRef.current) {
            platterDiscRef.current.style.transform = `rotate(${rotationDegRef.current}deg)`;
          }
        } else if (
          (scrubMode === 'prev' || scrubMode === 'rewindAlbum') &&
          armEngaged
        ) {
          rotationDegRef.current = (rotationDegRef.current - dt * 1080) % 360000;
          if (platterDiscRef.current) {
            platterDiscRef.current.style.transform = `rotate(${rotationDegRef.current}deg)`;
          }
        } else if (isPlaying && armEngaged && !sideEndedLocked) {
          rotationDegRef.current =
            (rotationDegRef.current + dt * 200 * playbackSpeed) % 360000;
          if (platterDiscRef.current) {
            platterDiscRef.current.style.transform = `rotate(${rotationDegRef.current}deg)`;
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    armEngaged,
    discOnPlatter,
    isAutoTurning,
    isDiscBroken,
    isFlippingAnim,
    isPlaying,
    onBreakDisc,
    playbackSpeed,
    platterLiftDrag.active,
    scrubMode,
    sideEndedLocked,
  ]);

  useEffect(() => {
    if (platterDiscRef.current) {
      platterDiscRef.current.style.transform = `rotate(${rotationDegRef.current}deg)`;
    }
  }, [discOnPlatter]);

  useEffect(() => {
    if (!drawerLockWarning) return;
    const t = window.setTimeout(() => setDrawerLockWarning(false), 2600);
    return () => window.clearTimeout(t);
  }, [drawerLockWarning]);

  useEffect(() => {
    if (!lpMenuLockWarning) return;
    const t = window.setTimeout(() => setLpMenuLockWarning(false), 2600);
    return () => window.clearTimeout(t);
  }, [lpMenuLockWarning]);

  useEffect(() => {
    if (!albumDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawerArtist) {
          setDrawerArtist(null);
          setDrawerLockWarning(false);
        } else {
          setAlbumDrawerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [albumDrawerOpen, drawerArtist]);

  useEffect(() => {
    if (!albumDrawerOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const container = galleryScrollRef.current;
      if (!container) return;
      container.scrollTop = drawerArtist ? 0 : savedArtistScrollRef.current;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [albumDrawerOpen, drawerArtist]);

  useEffect(() => {
    if (lpMenuOpenSignal === prevLpMenuOpenSignalRef.current) return;
    prevLpMenuOpenSignalRef.current = lpMenuOpenSignal;
    if (lpCount >= 2) {
      setLpMenuOpen(true);
      setLpMenuLockWarning(false);
      setEqDrawerOpen(false);
    }
  }, [lpMenuOpenSignal, lpCount]);

  useEffect(() => {
    if (!album || lpCount < 2) {
      setLpMenuOpen(false);
      setLpMenuLockWarning(false);
    }
  }, [album, lpCount]);

  useEffect(() => {
    if (!discOnPlatter) {
      setLpMenuLockWarning(false);
    }
  }, [discOnPlatter]);

  // --- SLEEVE DISC MANUAL DRAG ---
  const isPointNearRect = (
    clientX: number,
    clientY: number,
    rect: DOMRect | undefined,
    padding = 36
  ) => {
    if (!rect) return false;
    return (
      clientX >= rect.left - padding &&
      clientX <= rect.right + padding &&
      clientY >= rect.top - padding &&
      clientY <= rect.bottom + padding
    );
  };

  const handleSleeveDiscPointerDown = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (discOnPlatter || isStowingInSleeve) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    sleeveDragStartRef.current = { x: e.clientX, y: e.clientY };
    sleeveSoundPlayedRef.current = false;
    setSleeveDiscDrag({ active: true, dx: 0, dy: 0, overPlatter: false });
  };

  const handleSleeveDiscPointerMove = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!sleeveDragStartRef.current) return;
    const dx = e.clientX - sleeveDragStartRef.current.x;
    const dy = e.clientY - sleeveDragStartRef.current.y;
    if (!sleeveSoundPlayedRef.current && Math.hypot(dx, dy) >= 12) {
      sleeveSoundPlayedRef.current = true;
      onDiscSleeveSound();
    }
    const platterRect = platterZoneRef.current?.getBoundingClientRect();
    const overPlatter = isPointNearRect(e.clientX, e.clientY, platterRect, 24);
    setSleeveDiscDrag({ active: true, dx, dy, overPlatter });
  };

  const handleSleeveDiscPointerUp = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!sleeveDragStartRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const platterRect = platterZoneRef.current?.getBoundingClientRect();
    const overPlatter = isPointNearRect(e.clientX, e.clientY, platterRect, 24);
    sleeveDragStartRef.current = null;
    setSleeveDiscDrag({ active: false, dx: 0, dy: 0, overPlatter: false });
    if (overPlatter) {
      if (!sleeveSoundPlayedRef.current) {
        sleeveSoundPlayedRef.current = true;
        onDiscSleeveSound();
      }
      onPlatterCrackSound('place');
      setDiscOnPlatter(true);
      setLpMenuOpen(false);
      setLpMenuLockWarning(false);

      if (breezeTimerRef.current !== null) {
        window.clearTimeout(breezeTimerRef.current);
      }
      if (breezeSoundTimerRef.current !== null) {
        window.clearTimeout(breezeSoundTimerRef.current);
      }
      setShowSleeveBreeze(true);
      breezeSoundTimerRef.current = window.setTimeout(() => {
        breezeSoundTimerRef.current = null;
        onSleeveBreezeSound();
      }, 65);
      breezeTimerRef.current = window.setTimeout(() => {
        breezeTimerRef.current = null;
        setShowSleeveBreeze(false);
      }, 520);
    }
  };

  // --- MULTI-LP GATEFOLD CASE DISC DRAG ---
  const triggerCaseBreezeAway = useCallback(() => {
    if (breezeTimerRef.current !== null) {
      window.clearTimeout(breezeTimerRef.current);
    }
    if (breezeSoundTimerRef.current !== null) {
      window.clearTimeout(breezeSoundTimerRef.current);
    }
    setShowSleeveBreeze(true);
    breezeSoundTimerRef.current = window.setTimeout(() => {
      breezeSoundTimerRef.current = null;
      onSleeveBreezeSound();
    }, 55);
    breezeTimerRef.current = window.setTimeout(() => {
      breezeTimerRef.current = null;
      setShowSleeveBreeze(false);
    }, 520);
  }, [onSleeveBreezeSound]);

  const handleCaseDiscPointerDown = (
    lpNumber: 1 | 2 | 3,
    primarySide: VinylSideId,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (isStowingInSleeve) return;
    if (discOnPlatter) {
      onButtonClickSound();
      setLpMenuLockWarning(true);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    caseDragStartRef.current = {
      lpNumber,
      primarySide,
      x: e.clientX,
      y: e.clientY,
    };
    caseSoundPlayedRef.current = false;
    setCaseDiscDrag({
      lpNumber,
      primarySide,
      dx: 0,
      dy: 0,
      overPlatter: false,
    });
  };

  const handleCaseDiscPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = caseDragStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!caseSoundPlayedRef.current && Math.hypot(dx, dy) >= 12) {
      caseSoundPlayedRef.current = true;
      onDiscSleeveSound();
    }
    const platterRect = platterZoneRef.current?.getBoundingClientRect();
    const overPlatter = isPointNearRect(e.clientX, e.clientY, platterRect, 24);
    setCaseDiscDrag({
      lpNumber: start.lpNumber,
      primarySide: start.primarySide,
      dx,
      dy,
      overPlatter,
    });
  };

  const handleCaseDiscPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = caseDragStartRef.current;
    if (!start) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const platterRect = platterZoneRef.current?.getBoundingClientRect();
    const overPlatter = isPointNearRect(e.clientX, e.clientY, platterRect, 24);
    caseDragStartRef.current = null;
    setCaseDiscDrag(null);

    if (overPlatter) {
      onSelectLPSide(start.primarySide);
      if (!caseSoundPlayedRef.current) {
        caseSoundPlayedRef.current = true;
        onDiscSleeveSound();
      }
      onPlatterCrackSound('place');
      setDiscOnPlatter(true);
      setLpMenuLockWarning(false);

      if (lpMenuAutoCloseTimerRef.current !== null) {
        window.clearTimeout(lpMenuAutoCloseTimerRef.current);
      }
      lpMenuAutoCloseTimerRef.current = window.setTimeout(() => {
        lpMenuAutoCloseTimerRef.current = null;
        triggerCaseBreezeAway();
        setLpMenuOpen(false);
      }, 1000);
    } else if (Math.hypot(dx, dy) < 8) {
      onButtonClickSound();
      onSelectLPSide(start.primarySide);
    }
  };

  const handleCloseAlbumFromCaseCover = () => {
    if (!album) return;
    if (discOnPlatter) {
      onButtonClickSound();
      setLpMenuLockWarning(true);
      return;
    }
    if (lpMenuAutoCloseTimerRef.current !== null) {
      window.clearTimeout(lpMenuAutoCloseTimerRef.current);
      lpMenuAutoCloseTimerRef.current = null;
    }
    onButtonClickSound();
    onDiscSleeveSound();
    onPlatterCrackSound('remove');
    triggerCaseBreezeAway();
    setLpMenuOpen(false);
    setLpMenuLockWarning(false);
    onDismissAlbum(album.id);
  };

  // --- PLATTER POINTER (UP/DOWN = FLIP DISC SIDE WITH LOCK SOUND, LEFT/RIGHT = REMOVE DISC, NEEDLE ON = SCRUB) ---
  const getPlatterAngle = useCallback(
    (clientX: number, clientY: number) => {
      const rect = platterZoneRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
    },
    []
  );

  const triggerManualVerticalFlip = useCallback(
    (dir: 'up' | 'down') => {
      setFlipPreviewDeg(0);
      setIsFlippingAnim(dir);
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
      window.setTimeout(() => {
        onFlipSide();
      }, 240);
      flipTimerRef.current = window.setTimeout(() => {
        setIsFlippingAnim(false);
        flipTimerRef.current = null;
      }, 620);
    },
    [onFlipSide]
  );

  const handlePlatterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!discOnPlatter || isDiscBroken || isScrubbingSkip || isFlippingAnim) {
      return;
    }
    if (lpMenuAutoCloseTimerRef.current !== null) {
      window.clearTimeout(lpMenuAutoCloseTimerRef.current);
      lpMenuAutoCloseTimerRef.current = null;
    }
    autoOpenedCaseForLiftRef.current = false;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    platterStartPosRef.current = { x: e.clientX, y: e.clientY };
    lastPointerAngleRef.current = getPlatterAngle(e.clientX, e.clientY);
    setFlipPreviewDeg(0);
    isScratchingRef.current = true;
    platterPointerModeRef.current = canLiftDiscOffPlatter ? 'pending' : 'spin';
  };

  const handlePlatterPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!discOnPlatter || isDiscBroken || platterPointerModeRef.current === 'none') {
      return;
    }

    const dx = e.clientX - platterStartPosRef.current.x;
    const dy = e.clientY - platterStartPosRef.current.y;

    // When paused & NO needle on disc:
    // - Horizontal drag (left or right) removes the disc to the sleeve / multi-LP case
    // - Vertical drag (up or down) flips the disc side (Side A <-> Side B) with mechanical lock sound
    if (platterPointerModeRef.current === 'pending') {
      if (Math.hypot(dx, dy) < 16) return;
      if (Math.abs(dx) >= Math.abs(dy) * 1.1) {
        platterPointerModeRef.current = 'lift';
        onPlatterCrackSound('remove');
        if (lpCount >= 2 && !lpMenuOpenRef.current) {
          autoOpenedCaseForLiftRef.current = true;
          onDiscSleeveSound();
          setLpMenuLockWarning(false);
          setLpMenuOpen(true);
        }
      } else {
        platterPointerModeRef.current = 'flip';
      }
    }

    if (platterPointerModeRef.current === 'lift') {
      const sleeveRect = sleeveZoneRef.current?.getBoundingClientRect();
      const overSleeve = isPointNearRect(e.clientX, e.clientY, sleeveRect, 45);
      setPlatterLiftDrag({ active: true, dx, dy, overSleeve });
      return;
    }

    if (platterPointerModeRef.current === 'flip') {
      const tilt = Math.max(-42, Math.min(42, -dy * 0.65));
      setFlipPreviewDeg(tilt);
      if (Math.abs(dy) >= 56) {
        const dir: 'up' | 'down' = dy < 0 ? 'up' : 'down';
        platterPointerModeRef.current = 'none';
        isScratchingRef.current = false;
        triggerManualVerticalFlip(dir);
      }
      return;
    }

    // Needle is on disc: manual circular rotation scrubs through the music & builds spin stress
    const angle = getPlatterAngle(e.clientX, e.clientY);
    let delta = angle - lastPointerAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastPointerAngleRef.current = angle;

    if (Math.abs(delta) > 0.6) {
      spinActiveUntilRef.current = performance.now() + 380;
    }

    rotationDegRef.current += delta;
    if (platterDiscRef.current) {
      platterDiscRef.current.style.transform = `rotate(${rotationDegRef.current}deg)`;
    }

    if (armEngaged && isSideLoadedInAudio) {
      if (!sideEndedLocked || delta < -0.35) {
        const secondsDelta = (delta / 360) * 10;
        if (Math.abs(secondsDelta) > 0.005) {
          onScrubDelta(secondsDelta);
        }
      }
    }
  };

  const handlePlatterPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (platterPointerModeRef.current === 'none') return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const dx = e.clientX - platterStartPosRef.current.x;
    const dy = e.clientY - platterStartPosRef.current.y;

    if (platterPointerModeRef.current === 'lift') {
      const sleeveRect = sleeveZoneRef.current?.getBoundingClientRect();
      const overSleeve = isPointNearRect(e.clientX, e.clientY, sleeveRect, 45);
      const minLiftSwipe = window.innerWidth < 640 ? 72 : 100;
      if (overSleeve || Math.abs(dx) >= minLiftSwipe) {
        const stowingAlbumId = album?.id;
        const keepCaseForMultiLp = lpCount >= 2;
        autoOpenedCaseForLiftRef.current = false;
        if (lpMenuAutoCloseTimerRef.current !== null) {
          window.clearTimeout(lpMenuAutoCloseTimerRef.current);
          lpMenuAutoCloseTimerRef.current = null;
        }
        onDiscSleeveSound();
        onUnloadDisc();
        setDiscOnPlatter(false);
        setLpMenuLockWarning(false);

        if (keepCaseForMultiLp) {
          // Return disc visibly into its circular space inside the multi-LP case with crack sound
          setLpMenuOpen(true);
          setIsStowingInSleeve(false);
          if (slotSeatSoundTimerRef.current !== null) {
            window.clearTimeout(slotSeatSoundTimerRef.current);
          }
          slotSeatSoundTimerRef.current = window.setTimeout(() => {
            slotSeatSoundTimerRef.current = null;
            onPlatterCrackSound('place');
          }, 120);
        } else {
          setIsStowingInSleeve(true);
          if (stowTimerRef.current !== null) {
            window.clearTimeout(stowTimerRef.current);
          }
          stowTimerRef.current = window.setTimeout(() => {
            stowTimerRef.current = null;
            setIsStowingInSleeve(false);
            onDismissAlbum(stowingAlbumId);
          }, 1000);
        }
      } else if (autoOpenedCaseForLiftRef.current) {
        autoOpenedCaseForLiftRef.current = false;
        setLpMenuOpen(false);
      }
      setPlatterLiftDrag({ active: false, dx: 0, dy: 0, overSleeve: false });
    } else if (platterPointerModeRef.current === 'flip') {
      if (Math.abs(dy) >= 34) {
        triggerManualVerticalFlip(dy < 0 ? 'up' : 'down');
      } else {
        setFlipPreviewDeg(0);
      }
    }

    platterPointerModeRef.current = 'none';
    isScratchingRef.current = false;
  };

  // --- BROKEN DISC HALVES DRAG & DROP INTO TRASH BIN ---
  const handleBrokenHalfPointerDown = (
    half: 'left' | 'right',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!isDiscBroken) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    brokenDragStartRef.current = { half, x: e.clientX, y: e.clientY };
    setBrokenDrag({ half, dx: 0, dy: 0, overTrash: false });
  };

  const handleBrokenHalfPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = brokenDragStartRef.current;
    if (!active) return;
    const dx = e.clientX - active.x;
    const dy = e.clientY - active.y;
    const trashRect = trashZoneRef.current?.getBoundingClientRect();
    const overTrash = isPointNearRect(e.clientX, e.clientY, trashRect, 48);
    setBrokenDrag({ half: active.half, dx, dy, overTrash });
  };

  const handleBrokenHalfPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = brokenDragStartRef.current;
    if (!active) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const trashRect = trashZoneRef.current?.getBoundingClientRect();
    const overTrash = isPointNearRect(e.clientX, e.clientY, trashRect, 48);
    brokenDragStartRef.current = null;
    setBrokenDrag(null);

    if (overTrash) {
      onTrashDropSound();
      const nextHalves = { ...brokenHalves, [active.half]: false };
      setBrokenHalves(nextHalves);

      // Once BOTH broken halves are thrown into the trash bin, a new intact disc rises from below!
      if (!nextHalves.left && !nextHalves.right) {
        setIsDiscBroken(false);
        setDiscOnPlatter(true);
        setIsRisingNewDisc(true);
        rotationDegRef.current = 0;
        setArmAngle(-2);
        onReplaceBrokenDisc();
        window.setTimeout(() => {
          setIsRisingNewDisc(false);
        }, 700);
      }
    }
  };

  // --- MANUAL TONEARM DRAGGING (ONLY FROM YELLOW CARTRIDGE TIP) ---
  const computeTonearmAngleFromPointer = (clientX: number, clientY: number) => {
    const pivotRect = tonearmPivotRef.current?.getBoundingClientRect();
    if (!pivotRect) return -2;
    const px = pivotRect.left + pivotRect.width / 2;
    const py = pivotRect.top + pivotRect.height / 2;
    const rad = Math.atan2(px - clientX, clientY - py);
    const deg = (rad * 180) / Math.PI;
    return Math.min(41, Math.max(-5, deg));
  };

  const handleYellowTipPointerDown = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (isDiscBroken || isScrubbingSkip || isFlippingAnim) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    tonearmDragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
    };
  };

  const handleYellowTipPointerMove = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!tonearmDragRef.current.active) return;
    const dist = Math.hypot(
      e.clientX - tonearmDragRef.current.startX,
      e.clientY - tonearmDragRef.current.startY
    );
    if (dist > 5) {
      tonearmDragRef.current.moved = true;
      setArmTrackingLinear(false);
      const newAngle = computeTonearmAngleFromPointer(e.clientX, e.clientY);
      setArmAngle(newAngle);
      if (newAngle < ARM_ENGAGED_THRESHOLD && isPlaying) {
        onPauseAudio();
      }
    }
  };

  const handleYellowTipPointerUp = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!tonearmDragRef.current.active) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const wasMoved = tonearmDragRef.current.moved;
    tonearmDragRef.current.active = false;
    setArmTrackingLinear(false);

    if (!wasMoved) {
      if (armEngaged) {
        setArmAngle(ARM_REST_ANGLE);
        if (isPlaying) onPauseAudio();
      } else {
        setArmAngle(
          sideEndedLocked
            ? ARM_GROOVE_END_ANGLE
            : ARM_GROOVE_START_ANGLE + sideProgress * ARM_GROOVE_SPAN
        );
      }
    } else {
      const finalAngle = computeTonearmAngleFromPointer(e.clientX, e.clientY);
      if (finalAngle < ARM_ENGAGED_THRESHOLD) {
        setArmAngle(ARM_REST_ANGLE);
        if (isPlaying) onPauseAudio();
      } else {
        const clampedGroove = Math.min(
          ARM_GROOVE_END_ANGLE,
          Math.max(ARM_GROOVE_START_ANGLE, finalAngle)
        );
        setArmAngle(clampedGroove);
        if (
          discOnPlatter &&
          isSideLoadedInAudio &&
          (!sideEndedLocked || clampedGroove < ARM_GROOVE_END_ANGLE - 0.8)
        ) {
          const frac =
            (clampedGroove - ARM_GROOVE_START_ANGLE) / ARM_GROOVE_SPAN;
          onSeekSideFraction(Math.min(0.98, Math.max(0, frac)));
        }
      }
    }
  };

  // --- PHYSICAL HARDWARE BUTTON HANDLERS (NO DISC OR NO NEEDLE ON DISC = PLAY DOES NOTHING) ---
  const handleSquarePlayClick = () => {
    if (
      !discOnPlatter ||
      !armEngaged ||
      isDiscBroken ||
      activeSideTracks.length === 0 ||
      sideEndedLocked ||
      isScrubbingSkip
    ) {
      return;
    }
    onButtonClickSound();
    if (isSideLoadedInAudio) {
      onResumeAudio();
    } else {
      onPlayCurrentSide(true);
    }
  };

  const handleSquarePauseClick = () => {
    if (!discOnPlatter || isDiscBroken || sideEndedLocked) return;
    onButtonClickSound();
    if (isPlaying || isScrubbingSkip) {
      onPauseAudio();
    }
  };

  const handleSquarePrevClick = () => {
    if (
      !discOnPlatter ||
      !armEngaged ||
      isDiscBroken ||
      !isSideLoadedInAudio ||
      isScrubbingSkip
    ) {
      return;
    }
    onButtonClickSound();
    onPrevScrub();
  };

  const handleSquareNextClick = () => {
    if (
      !discOnPlatter ||
      !armEngaged ||
      isDiscBroken ||
      activeSideTracks.length === 0 ||
      sideEndedLocked ||
      isScrubbingSkip
    ) {
      return;
    }
    onButtonClickSound();
    if (!isSideLoadedInAudio) {
      onPlayCurrentSide(true);
      return;
    }
    onNextFastForward();
  };

  const handleReturnAlbumClick = () => {
    if (!discOnPlatter || isDiscBroken || !sideEndedLocked || isScrubbingSkip) {
      return;
    }
    onButtonClickSound();
    if (!armEngaged) {
      setArmAngle(40);
    }
    onRewindAlbumToStart();
  };

  const activePresetId = EQ_PRESETS.find((preset) =>
    preset.gains.every((g, i) => Math.abs(g - eqGains[i]) < 0.01)
  )?.id;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex flex-col items-center gap-5 sm:gap-6 w-full"
    >
      {/* Main Stage: Vertical Stack on Phones -> Horizontal Rail + Sleeve + Turntable Plinth on Tablet & PC */}
      <div className="relative flex flex-col md:flex-row items-center justify-center gap-5 md:gap-2.5 lg:gap-12 xl:gap-16 w-full">
        {/* Hardware Control Rail (top horizontal bar on phones, left vertical rail on tablet & desktop) */}
        <div className="flex md:flex-col items-center gap-2.5 md:gap-2.5 lg:gap-3 shrink-0 flex-wrap justify-center">
            {/* Disc Logo Button: Opens the Disc-Changer Menu (Artists -> Albums) */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              animate={
                !album && !albumDrawerOpen
                  ? { scale: [1, 1.06, 1] }
                  : { scale: 1 }
              }
              transition={
                !album && !albumDrawerOpen
                  ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.2 }
              }
              onClick={() => {
                onButtonClickSound();
                savedArtistScrollRef.current = 0;
                setAlbumDrawerOpen((prev) => !prev);
                setDrawerArtist(null);
                setDrawerLockWarning(false);
                setEqDrawerOpen(false);
              }}
              aria-label="Cambia discos (Artistas)"
              title="Artistas y álbumes"
              className={`relative w-12 h-12 md:w-11 md:h-11 lg:w-16 lg:h-16 rounded-full border-2 shadow-lg flex items-center justify-center cursor-pointer transition-colors ${
                albumDrawerOpen
                  ? 'border-rose-500 ring-4 ring-rose-500/20'
                  : !album
                    ? 'border-rose-500/90 ring-4 ring-rose-500/25'
                    : 'border-[#3A2E25] hover:border-rose-500/70'
              }`}
              style={{
                background:
                  'repeating-radial-gradient(circle at center, #11100E 0px, #11100E 2px, #24201C 3px, #151311 4px)',
              }}
            >
              <span className="w-5 h-5 rounded-full bg-rose-600 border border-black/50 flex items-center justify-center">
                <Disc3 className="w-3 h-3 text-white" />
              </span>
            </motion.button>

            {/* Equalizer Button (Purple) */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                onButtonClickSound();
                setEqDrawerOpen((prev) => !prev);
                setAlbumDrawerOpen(false);
              }}
              aria-label="Ecualizador"
              title="Ecualizador"
              className={`w-11 h-11 md:w-10 md:h-10 lg:w-12 lg:h-12 rounded-full border shadow-lg flex items-center justify-center cursor-pointer transition-colors ${
                eqDrawerOpen
                  ? 'bg-[#1D1916] border-purple-500 text-purple-400 ring-4 ring-purple-500/20'
                  : 'bg-[#171412] border-[#342A23] text-[#D6CFC5] hover:text-white hover:border-purple-400/70'
              }`}
            >
              <Sliders className="w-4 h-4 lg:w-5 lg:h-5" />
            </motion.button>

            {/* Vinyl Color / Style Customizer Button (6 editions per LP) */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              disabled={!album}
              onClick={() => {
                if (!album) return;
                onButtonClickSound();
                onOpenCustomizer(activeLpNumber);
              }}
              aria-label="Personalizar color del vinilo"
              title="Personalizar color del vinilo"
              className="w-11 h-11 md:w-10 md:h-10 lg:w-12 lg:h-12 rounded-full border border-[#342A23] bg-[#171412] hover:border-rose-400/70 text-[#D6CFC5] hover:text-rose-300 shadow-lg flex items-center justify-center cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Palette className="w-4 h-4 lg:w-5 lg:h-5" />
            </motion.button>
          </div>

        {/* Multi-LP Case (Cover on Top + Circular Disc Trays Below) OR Single-Disc Sleeve */}
        <AnimatePresence mode="popLayout">
          {showMultiLpCase && album && (
            <motion.div
              ref={sleeveZoneRef}
              key={`multi-lp-case-${album.id}`}
              initial={{ opacity: 0, x: -36, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -48, scale: 0.92 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className={`relative max-w-[calc(100vw-1.5rem)] rounded-xl border-2 bg-gradient-to-b from-[#1D1916] via-[#151311] to-[#0E0D0C] p-3 md:p-2.5 lg:p-4 shadow-[0_24px_55px_-12px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.12)] shrink-0 select-none flex flex-col items-center gap-3 md:gap-2.5 lg:gap-3.5 transition-colors ${
                platterLiftDrag.overSleeve
                  ? 'border-rose-400 ring-4 ring-rose-500/30'
                  : 'border-white/40'
              }`}
            >
              {/* Exit button to tuck away Multi-LP Case */}
              <button
                type="button"
                onClick={() => {
                  onButtonClickSound();
                  setLpMenuOpen(false);
                  setLpMenuLockWarning(false);
                }}
                aria-label="Cerrar estuche de LPs"
                title="Cerrar estuche"
                className="absolute top-1.5 right-1.5 p-2 sm:p-1.5 rounded-md text-[#A39A8E] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>

              {/* Top: Album Cover (Press when ALL discs are inside to close/dismiss album) */}
              <button
                type="button"
                onClick={handleCloseAlbumFromCaseCover}
                aria-label={
                  discOnPlatter
                    ? 'Primero guarda el disco en su espacio para quitar el álbum'
                    : 'Guardar álbum (todos los discos están en su lugar)'
                }
                title={
                  discOnPlatter
                    ? 'Primero devuelve el disco del plato a su espacio'
                    : 'Tocar carátula para guardar este álbum'
                }
                className={`group relative w-24 h-24 md:w-20 md:h-20 lg:w-28 lg:h-28 rounded-md overflow-hidden shadow-2xl border transition-all ${
                  discOnPlatter
                    ? 'border-white/15 cursor-not-allowed opacity-90'
                    : 'border-white/30 hover:border-rose-400 hover:scale-[1.03] active:scale-[0.98] cursor-pointer ring-0 hover:ring-2 hover:ring-rose-500/35'
                }`}
              >
                <CoverArt
                  src={album.coverArt}
                  alt={album.name}
                  seed={album.name}
                  size="lg"
                  className="!rounded-none !border-0"
                />
                <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/45 to-transparent pointer-events-none" />
                {!discOnPlatter && (
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end justify-center pb-1.5 opacity-0 group-hover:opacity-100 pointer-events-none">
                    <span className="px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white tracking-wide">
                      Guardar álbum
                    </span>
                  </div>
                )}
              </button>

              {/* Lock warning if user tries to close album or pick another LP while one is still on platter */}
              {lpMenuLockWarning && discOnPlatter && (
                <div className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-400/40 text-[10px] font-medium text-rose-200 flex items-center gap-1.5 max-w-[230px] text-center">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Deja el disco en su espacio vacío primero</span>
                </div>
              )}

              {/* Bottom: Circular Disc Spaces (LP 1, LP 2, LP 3) */}
              <div
                className={`grid gap-2.5 md:gap-2 lg:gap-4 ${
                  lpOptions.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {lpOptions.map((opt) => {
                  const isEmptySlot = discOnPlatter && opt.lpNumber === activeLpNumber;
                  const isDraggingThis = caseDiscDrag?.lpNumber === opt.lpNumber;
                  const slotPressing = lpPressings[opt.lpNumber] ?? DEFAULT_PRESSING;
                  const slotSizeClass =
                    lpOptions.length >= 3
                      ? 'w-[76px] h-[76px] md:w-[62px] md:h-[62px] lg:w-24 lg:h-24'
                      : 'w-24 h-24 md:w-20 md:h-20 lg:w-28 lg:h-28';

                  return (
                    <div
                      key={opt.lpNumber}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <div
                        className={`relative ${slotSizeClass} rounded-full flex items-center justify-center transition-all ${
                          isEmptySlot && platterLiftDrag.overSleeve
                            ? 'bg-rose-500/15 border-2 border-dashed border-rose-400 ring-4 ring-rose-500/25'
                            : isEmptySlot
                              ? 'bg-[#07080B] border border-white/15 shadow-[inset_0_6px_14px_rgba(0,0,0,0.95)]'
                              : 'bg-[#090B0F] border border-white/10 shadow-[inset_0_4px_10px_rgba(0,0,0,0.85)]'
                        }`}
                      >
                        {/* Recessed tray groove ring & center spindle */}
                        <div className="absolute inset-2.5 rounded-full border border-white/5 pointer-events-none" />
                        <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-b from-slate-300 to-slate-600 border border-black/70 shadow-xs pointer-events-none" />

                        {!isEmptySlot && (
                          <motion.div
                            onPointerDown={(e) =>
                              handleCaseDiscPointerDown(
                                opt.lpNumber,
                                opt.primarySide,
                                e
                              )
                            }
                            onPointerMove={handleCaseDiscPointerMove}
                            onPointerUp={handleCaseDiscPointerUp}
                            onPointerCancel={handleCaseDiscPointerUp}
                            animate={{
                              x: isDraggingThis ? caseDiscDrag.dx : 0,
                              y: isDraggingThis ? caseDiscDrag.dy : 0,
                              scale: isDraggingThis ? 1.08 : 1,
                            }}
                            transition={
                              isDraggingThis
                                ? { duration: 0 }
                                : { duration: 0.24, ease: [0.16, 1, 0.3, 1] }
                            }
                            style={{
                              zIndex: isDraggingThis ? 50 : 10,
                            }}
                            title={
                              discOnPlatter
                                ? 'Guarda primero el disco que está en el plato'
                                : `Arrastra ${opt.label} (Caras ${opt.sidesLabel}) al plato`
                            }
                            className={`absolute inset-0.5 rounded-full touch-none ${
                              discOnPlatter
                                ? 'cursor-not-allowed'
                                : isDraggingThis
                                  ? 'cursor-grabbing drop-shadow-[0_18px_24px_rgba(0,0,0,0.85)]'
                                  : 'cursor-grab hover:scale-[1.03] transition-transform'
                            }`}
                          >
                            <VinylDiscSurface
                              coverArt={album.coverArt}
                              albumName={album.name}
                              side={opt.primarySide}
                              showSideLabel={showSideLabel}
                              pressing={slotPressing}
                            />
                          </motion.div>
                        )}
                      </div>

                      <span
                        className={`text-[11px] font-mono font-bold tracking-wider uppercase ${
                          isEmptySlot ? 'text-rose-400' : 'text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {showSleeve && album && (
            <motion.div
              ref={sleeveZoneRef}
              key={`sleeve-slot-${album.id}`}
              initial={{ opacity: 0, x: -48, scale: 0.93 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -72, scale: 0.9 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-[212px] h-40 md:w-[196px] md:h-40 lg:w-[272px] lg:h-52 shrink-0 select-none ${
                platterLiftDrag.overSleeve
                  ? 'ring-4 ring-rose-500/40 rounded-lg'
                  : ''
              }`}
            >
              {!discOnPlatter && (
                <>
                  {/* Secondary LPs stacked visibly inside multi-LP sleeve (contained inside sleeveZoneRef bounds) */}
                  {lpOptions.length >= 2 &&
                    !isStowingInSleeve &&
                    lpOptions
                      .filter((opt) => opt.lpNumber !== activeLpNumber)
                      .map((opt, idx) => {
                        const rightOffsetClass =
                          idx === 0
                            ? 'right-5 lg:right-6'
                            : 'right-8 lg:right-9';
                        const verticalShift = idx === 0 ? -5 : 5;
                        const secondaryPressing =
                          lpPressings[opt.lpNumber] ?? DEFAULT_PRESSING;
                        return (
                          <button
                            key={opt.lpNumber}
                            type="button"
                            onClick={() => {
                              onButtonClickSound();
                              onSelectLPSide(opt.primarySide);
                            }}
                            aria-label={`Elegir ${opt.label} de la funda`}
                            title={`${opt.label} (Caras ${opt.sidesLabel}) — clic para sacar adelante`}
                            style={{
                              zIndex: 2 - idx,
                              transform: `translateY(${verticalShift}px) scale(0.96)`,
                            }}
                            className={`absolute top-2 bottom-2 ${rightOffsetClass} w-[144px] lg:w-[184px] rounded-full cursor-pointer group focus-visible:outline-none`}
                          >
                            <div className="w-full h-full transition-all">
                              <VinylDiscSurface
                                coverArt={album.coverArt}
                                albumName={album.name}
                                side={opt.primarySide}
                                showSideLabel={showSideLabel}
                                pressing={secondaryPressing}
                              />
                            </div>
                            <span className="absolute right-0.5 top-1/2 -translate-y-1/2 px-1 py-0.5 rounded bg-black/85 border border-white/20 text-[8px] font-mono font-bold text-slate-200 group-hover:text-white shadow-md pointer-events-none">
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}

                  {/* Active Front LP (contained cleanly within sleeveZoneRef bounds so it never collides with turntable) */}
                  <motion.div
                    onPointerDown={handleSleeveDiscPointerDown}
                    onPointerMove={handleSleeveDiscPointerMove}
                    onPointerUp={handleSleeveDiscPointerUp}
                    onPointerCancel={handleSleeveDiscPointerUp}
                    initial={
                      isStowingInSleeve ? { x: 44, y: 0, scale: 1 } : false
                    }
                    animate={{
                      x: isStowingInSleeve ? -38 : sleeveDiscDrag.dx,
                      y: isStowingInSleeve ? 0 : sleeveDiscDrag.dy,
                      scale: isStowingInSleeve
                        ? 0.95
                        : sleeveDiscDrag.active
                          ? 1.04
                          : 1,
                    }}
                    transition={
                      sleeveDiscDrag.active
                        ? { duration: 0 }
                        : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
                    }
                    style={{
                      zIndex: sleeveDiscDrag.active ? 40 : 5,
                    }}
                    className={`absolute top-2 bottom-2 ${
                      lpOptions.length >= 2
                        ? 'right-1 lg:right-1.5'
                        : 'right-2 lg:right-3'
                    } w-[144px] lg:w-[184px] touch-none ${
                      isStowingInSleeve
                        ? 'pointer-events-none cursor-default'
                        : sleeveDiscDrag.active
                          ? 'cursor-grabbing'
                          : 'cursor-grab'
                    }`}
                  >
                    <VinylDiscSurface
                      coverArt={album.coverArt}
                      albumName={album.name}
                      side={currentSide}
                      showSideLabel={showSideLabel}
                      pressing={activePressing}
                    />
                    {lpOptions.length >= 2 &&
                      !sleeveDiscDrag.active &&
                      !isStowingInSleeve && (
                        <span className="absolute right-1 bottom-2 px-1.5 py-0.5 rounded bg-rose-600/95 border border-white/25 text-[8px] font-mono font-bold text-white shadow-md pointer-events-none">
                          LP {activeLpNumber}
                        </span>
                      )}
                  </motion.div>
                </>
              )}

              <div className="relative z-10 w-40 h-40 lg:w-52 lg:h-52 rounded-md overflow-hidden shadow-2xl border border-white/10 bg-slate-900 pointer-events-none">
                <CoverArt
                  src={album.coverArt}
                  alt={album.name}
                  seed={album.name}
                  size="lg"
                  className="!rounded-none !border-0"
                />
                <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/45 to-transparent" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Gentle Breeze Wisps ("vientesito") when sleeve glides away after placing disc */}
        <AnimatePresence>
          {showSleeveBreeze && (
            <motion.div
              initial={{ opacity: 0, x: 18, scale: 0.9 }}
              animate={{ opacity: [0, 0.9, 0], x: -58, scale: 1.05 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
              aria-hidden="true"
              className="pointer-events-none absolute left-14 sm:left-24 top-1/2 -translate-y-1/2 z-30"
            >
              <svg width="96" height="64" viewBox="0 0 96 64" fill="none">
                <path
                  d="M84 18 C58 14, 34 22, 12 16 C4 14, 4 6, 14 7"
                  stroke="rgba(226,232,240,0.65)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M90 32 C62 34, 36 28, 6 33"
                  stroke="rgba(248,250,252,0.78)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M80 46 C54 44, 34 52, 16 48 C8 46, 10 39, 18 40"
                  stroke="rgba(226,232,240,0.55)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sony PS-LX310BT Matte-Black Turntable Plinth */}
        <div className="relative w-full max-w-[348px] sm:w-auto sm:max-w-none rounded-xl bg-gradient-to-b from-[#25211E] via-[#191614] to-[#110F0E] border border-[#5B412B]/40 shadow-[0_28px_60px_-14px_rgba(0,0,0,0.78),0_2px_0_rgba(122,84,53,0.35)] p-3.5 md:p-3 lg:p-6 select-none">
          <div className="relative flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-2 lg:gap-3">
            {/* Platter + Tonearm Assembly */}
            <div className="relative flex items-start justify-center gap-1.5 lg:gap-2 shrink-0">
            {/* LEFT: Platter Zone */}
            <div
              ref={platterZoneRef}
              onPointerDown={handlePlatterPointerDown}
              onPointerMove={handlePlatterPointerMove}
              onPointerUp={handlePlatterPointerUp}
              onPointerCancel={handlePlatterPointerUp}
              style={{ perspective: '900px' }}
              className={`relative w-[216px] h-[216px] lg:w-72 lg:h-72 rounded-full bg-[#0C0D11] border-2 shadow-inner flex items-center justify-center shrink-0 touch-none transition-colors ${
                sleeveDiscDrag.overPlatter
                  ? 'border-rose-500 ring-4 ring-rose-500/25'
                  : isDistortingDust
                    ? 'border-amber-400/75 ring-4 ring-amber-500/20'
                    : 'border-white/10'
              } ${
                discOnPlatter
                  ? platterLiftDrag.active
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-default'
              }`}
            >
              <div className="absolute inset-4 rounded-full border border-white/5 pointer-events-none" />
              <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-b from-slate-100 to-slate-400 border border-black/60 shadow-sm pointer-events-none" />

              {discOnPlatter && !isDiscBroken && album && (
                <motion.div
                  key={isRisingNewDisc ? 'rising-fresh-disc' : 'steady-disc'}
                  initial={
                    isRisingNewDisc
                      ? { y: 240, opacity: 0, scale: 0.82 }
                      : false
                  }
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{
                    duration: 0.65,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{ zIndex: platterLiftDrag.active || isAutoTurning ? 40 : 10 }}
                  className="absolute inset-1.5 pointer-events-none"
                >
                  <motion.div
                    animate={
                      isAutoTurning
                        ? {
                            y: [0, -24, -18, 0],
                            scale: [1, 1.09, 1.06, 1],
                            rotateX: [0, 180, 360],
                          }
                        : { y: 0, scale: 1, rotateX: 0 }
                    }
                    transition={
                      isAutoTurning
                        ? {
                            duration: 0.62,
                            times: [0, 0.35, 0.75, 1],
                            ease: [0.22, 1, 0.36, 1],
                          }
                        : { duration: 0.16 }
                    }
                    style={{ transformStyle: 'preserve-3d' }}
                    className="w-full h-full"
                  >
                    <div
                      style={{
                        transform: platterLiftDrag.active
                          ? `translate3d(${platterLiftDrag.dx}px, ${platterLiftDrag.dy}px, 0) scale(0.92)`
                          : isFlippingAnim
                            ? `rotateX(${isFlippingAnim === 'up' ? 180 : -180}deg) scale(1.04)`
                            : flipPreviewDeg !== 0
                              ? `rotateX(${flipPreviewDeg}deg) scale(1.02)`
                              : 'translate3d(0, 0, 0) scale(1)',
                        transition:
                          platterLiftDrag.active || flipPreviewDeg !== 0
                            ? 'none'
                            : isFlippingAnim
                              ? 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1)'
                              : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                      className="w-full h-full"
                    >
                      <div
                        ref={platterDiscRef}
                        className="w-full h-full relative rounded-full overflow-hidden"
                      >
                      <VinylDiscSurface
                        coverArt={album.coverArt}
                        albumName={album.name}
                        side={currentSide}
                        showSideLabel={showSideLabel}
                        pressing={activePressing}
                      />
                      {spinStressRatio > 0.5 && (
                        <div
                          style={{
                            transform: `rotate(${crackOffsetDeg}deg)`,
                            opacity: Math.min(0.95, (spinStressRatio - 0.5) * 2),
                          }}
                          className="absolute inset-0 rounded-full overflow-hidden pointer-events-none"
                        >
                          <svg
                            viewBox="0 0 100 100"
                            aria-hidden="true"
                            className="w-full h-full"
                          >
                            <defs>
                              <clipPath id="vinyl-crack-circle">
                                <circle cx="50" cy="50" r="49" />
                              </clipPath>
                            </defs>
                            <polyline
                              clipPath="url(#vinyl-crack-circle)"
                              points="78,0 64,22 70,34 52,48 56,56 36,72 42,82 22,100"
                              fill="none"
                              stroke="rgba(255,255,255,0.72)"
                              strokeWidth="0.95"
                            />
                          </svg>
                        </div>
                      )}
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              )}

              {/* Broken Disc Halves — break at the exact disc angle & crack position */}
              {isDiscBroken && album && (() => {
                const crackTotalDeg = brokenArtAngleDeg + brokenCrackOffsetDeg;
                const rad = (crackTotalDeg * Math.PI) / 180;
                const leftSepX = -7 * Math.cos(rad) - -4 * Math.sin(rad);
                const leftSepY = -7 * Math.sin(rad) + -4 * Math.cos(rad);
                const rightSepX = 7 * Math.cos(rad) - 4 * Math.sin(rad);
                const rightSepY = 7 * Math.sin(rad) + 4 * Math.cos(rad);

                return (
                  <>
                    {brokenHalves.left && (
                      <div
                        style={{
                          transform:
                            brokenDrag?.half === 'left'
                              ? `translate3d(${brokenDrag.dx}px, ${brokenDrag.dy}px, 0) scale(1.04)`
                              : `translate3d(${leftSepX}px, ${leftSepY}px, 0)`,
                          transition:
                            brokenDrag?.half === 'left'
                              ? 'none'
                              : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)',
                          zIndex: brokenDrag?.half === 'left' ? 50 : 20,
                        }}
                        className="absolute inset-1.5 pointer-events-none drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
                      >
                        <div
                          onPointerDown={(e) =>
                            handleBrokenHalfPointerDown('left', e)
                          }
                          onPointerMove={handleBrokenHalfPointerMove}
                          onPointerUp={handleBrokenHalfPointerUp}
                          onPointerCancel={handleBrokenHalfPointerUp}
                          style={{
                            clipPath:
                              'polygon(0% 0%, 78% 0%, 64% 22%, 70% 34%, 52% 48%, 56% 56%, 36% 72%, 42% 82%, 22% 100%, 0% 100%)',
                            transform: `rotate(${
                              crackTotalDeg +
                              (brokenDrag?.half === 'left' ? -6 : -3.5)
                            }deg)`,
                          }}
                          className={`w-full h-full rounded-full overflow-hidden pointer-events-auto touch-none ${
                            brokenDrag?.half === 'left'
                              ? 'cursor-grabbing'
                              : 'cursor-grab'
                          }`}
                        >
                          <div
                            style={{
                              transform: `rotate(${-brokenCrackOffsetDeg}deg)`,
                            }}
                            className="w-full h-full pointer-events-none"
                          >
                            <VinylDiscSurface
                              coverArt={album.coverArt}
                              albumName={album.name}
                              side={currentSide}
                              showSideLabel={showSideLabel}
                              pressing={activePressing}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {brokenHalves.right && (
                      <div
                        style={{
                          transform:
                            brokenDrag?.half === 'right'
                              ? `translate3d(${brokenDrag.dx}px, ${brokenDrag.dy}px, 0) scale(1.04)`
                              : `translate3d(${rightSepX}px, ${rightSepY}px, 0)`,
                          transition:
                            brokenDrag?.half === 'right'
                              ? 'none'
                              : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)',
                          zIndex: brokenDrag?.half === 'right' ? 50 : 20,
                        }}
                        className="absolute inset-1.5 pointer-events-none drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
                      >
                        <div
                          onPointerDown={(e) =>
                            handleBrokenHalfPointerDown('right', e)
                          }
                          onPointerMove={handleBrokenHalfPointerMove}
                          onPointerUp={handleBrokenHalfPointerUp}
                          onPointerCancel={handleBrokenHalfPointerUp}
                          style={{
                            clipPath:
                              'polygon(78% 0%, 100% 0%, 100% 100%, 22% 100%, 42% 82%, 36% 72%, 56% 56%, 52% 48%, 70% 34%, 64% 22%)',
                            transform: `rotate(${
                              crackTotalDeg +
                              (brokenDrag?.half === 'right' ? 6 : 4)
                            }deg)`,
                          }}
                          className={`w-full h-full rounded-full overflow-hidden pointer-events-auto touch-none ${
                            brokenDrag?.half === 'right'
                              ? 'cursor-grabbing'
                              : 'cursor-grab'
                          }`}
                        >
                          <div
                            style={{
                              transform: `rotate(${-brokenCrackOffsetDeg}deg)`,
                            }}
                            className="w-full h-full pointer-events-none"
                          >
                            <VinylDiscSurface
                              coverArt={album.coverArt}
                              albumName={album.name}
                              side={currentSide}
                              showSideLabel={showSideLabel}
                              pressing={activePressing}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* MIDDLE-RIGHT: Tonearm — ONLY Grabbable by the Yellow Cartridge Tip */}
            <div className="relative w-10 lg:w-12 h-[216px] lg:h-72 shrink-0 z-30 pointer-events-none">
              <div className="relative w-full h-[176px] lg:h-56 pointer-events-none">
                <div
                  ref={tonearmPivotRef}
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-gradient-to-b from-[#2B2F38] to-[#15171C] border border-white/15 shadow-lg flex items-center justify-center pointer-events-none"
                >
                  <div className="w-4 h-4 lg:w-5 lg:h-5 rounded-full bg-[#0E1014] border border-white/10" />
                </div>

                {/* Mechanical Cue Lifter Bar beside pivot */}
                <div
                  aria-hidden="true"
                  className={`absolute top-12 lg:top-14 left-1/2 translate-x-2 w-2.5 h-2 rounded-xs border transition-all duration-200 pointer-events-none ${
                    isArmCueLifted
                      ? 'bg-amber-400 border-amber-200 -translate-y-1 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                      : 'bg-slate-700 border-white/10'
                  }`}
                />

                {/* Cast Shadow on vinyl below — separates clearly when needle lifts off the platter */}
                <div
                  aria-hidden="true"
                  className="absolute top-4 lg:top-5 left-1/2 -translate-x-1/2 origin-top pointer-events-none"
                  style={{
                    transform: `rotate(${armAngle}deg) ${
                      isArmCueLifted
                        ? 'translate3d(10px, 14px, 0) scale(0.95)'
                        : 'translate3d(2px, 3px, 0) scale(1)'
                    }`,
                    opacity: isArmCueLifted ? 0.65 : 0,
                    transition: tonearmDragRef.current.active
                      ? 'none'
                      : scrubMode === 'rewindAlbum'
                        ? 'transform 1950ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease'
                        : isLoopingGroove
                          ? 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease'
                          : 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease',
                  }}
                >
                  <div className="w-3.5 h-4 lg:w-4 lg:h-5 -mt-3.5 lg:-mt-4 mx-auto rounded-xs bg-black/70 blur-[2px]" />
                  <div className="w-1.5 h-[136px] lg:h-[182px] mx-auto bg-black/75 rounded-full blur-[2px]" />
                  <div className="w-4 h-5 lg:h-6 mx-auto -mt-0.5 rounded-xs bg-black/80 rotate-12 blur-[2px]" />
                </div>

                {/* Actual Floating / Seated Tonearm */}
                <div
                  className="absolute top-4 lg:top-5 left-1/2 -translate-x-1/2 origin-top pointer-events-none"
                  style={{
                    transform: `rotate(${armAngle}deg)`,
                    transition: tonearmDragRef.current.active
                      ? 'none'
                      : scrubMode === 'rewindAlbum'
                        ? 'transform 1950ms cubic-bezier(0.22, 1, 0.36, 1)'
                        : scrubMode === 'next' || scrubMode === 'prev'
                          ? 'transform 3000ms linear'
                          : isLoopingGroove
                            ? 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)'
                            : armTrackingLinear
                              ? 'transform 280ms linear'
                              : 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <div
                    style={{
                      transform: isArmCueLifted
                        ? 'translate3d(-7px, -9px, 0) scale(1.13)'
                        : 'translate3d(0, 0, 0) scale(1)',
                      transition:
                        'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                    className="origin-top"
                  >
                    <div className="w-3.5 h-4 lg:w-4 lg:h-5 -mt-3.5 lg:-mt-4 mx-auto rounded-xs bg-gradient-to-b from-[#2E323B] to-[#191C22] border border-white/15 pointer-events-none" />
                    <div className="w-1.5 h-[136px] lg:h-[182px] mx-auto bg-gradient-to-r from-[#3C424E] to-[#171A21] border-x border-white/15 rounded-full shadow-lg pointer-events-none" />

                    {/* Headshell + Yellow Stylus Square: ONLY GRABBABLE PART */}
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Punta amarilla de la aguja"
                      aria-valuemin={-5}
                      aria-valuemax={41}
                      aria-valuenow={Math.round(armAngle)}
                      onPointerDown={handleYellowTipPointerDown}
                      onPointerMove={handleYellowTipPointerMove}
                      onPointerUp={handleYellowTipPointerUp}
                      onPointerCancel={handleYellowTipPointerUp}
                      className="pointer-events-auto p-3 -m-3 cursor-grab active:cursor-grabbing touch-none focus-visible:outline-none"
                    >
                      <div
                        className={`w-4 h-5 lg:h-6 mx-auto -mt-0.5 rounded-xs bg-[#181A20] border rotate-12 shadow-md flex flex-col items-center justify-end pb-0.5 transition-all ${
                          isArmCueLifted
                            ? 'border-amber-300 ring-2 ring-amber-300/60 shadow-[0_0_14px_rgba(251,191,36,0.55)]'
                            : 'border-white/25 hover:border-yellow-400/80'
                        }`}
                      >
                        <span className="w-3 h-2.5 rounded-[1px] bg-yellow-400 border border-yellow-600/70 shadow-xs" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            </div>

            {/* RIGHT COLUMN (BOTTOM DECK ON PHONES): Hardware Switches + Speed/Volume Faders + 5 Transport Buttons */}
              <div className="flex flex-col justify-between items-center sm:items-end w-full sm:w-auto sm:h-[216px] lg:h-72 shrink-0 gap-3 sm:gap-0 pt-2 sm:pt-0 border-t border-white/10 sm:border-t-0">
                <div className="flex items-start justify-center sm:justify-start gap-2.5 sm:gap-1.5 lg:gap-2 w-full sm:w-auto">
                  {/* Left sub-column: AUTO, LOOP, VER LADO (and Square+Circle LP selector when 2+ LP) */}
                  <div
                    className={
                      lpCount >= 2
                        ? 'grid grid-cols-2 gap-1.5 pt-1'
                        : 'grid grid-cols-2 sm:flex sm:flex-col gap-1.5 pt-1'
                    }
                  >
                    {/* AUTO Disc-Changer Switch */}
                    <button
                      type="button"
                      onClick={() => {
                        onButtonClickSound();
                        onToggleAutoChanger();
                      }}
                      aria-label={
                        autoChanger
                          ? 'Desactivar cambio automático de disco'
                          : 'Activar cambio automático de disco'
                      }
                      title="Cambio automático entre caras del álbum actual"
                      className={`relative w-11 h-11 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:translate-y-px ${
                        autoChanger
                          ? 'border-emerald-500/50 text-emerald-300'
                          : 'border-white/15 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full transition-colors ${
                          autoChanger
                            ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                            : 'bg-slate-600'
                        }`}
                      />
                      <span className="text-[8px] font-mono font-semibold tracking-wider">
                        AUTO
                      </span>
                    </button>

                    {/* REPEAT Track Groove-Loop Lever Button */}
                    <button
                      type="button"
                      onClick={() => {
                        onButtonClickSound();
                        onToggleRepeatTrack();
                      }}
                      aria-label={
                        repeatTrack
                          ? 'Desactivar repetición de pista'
                          : 'Activar repetición de pista (bucle de surco)'
                      }
                      title="Modo repetición de pista (levanta y devuelve el brazo)"
                      className={`relative w-11 h-11 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:translate-y-px ${
                        repeatTrack
                          ? 'border-amber-400/60 text-amber-300'
                          : 'border-white/15 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      <span className="text-[7px] font-mono font-semibold tracking-wider">
                        LOOP
                      </span>
                    </button>

                    {/* VER LADO Toggle Button (displays A/B/C/D on vinyl center label only when ON) */}
                    <button
                      type="button"
                      onClick={() => {
                        onButtonClickSound();
                        setShowSideLabel((prev) => !prev);
                      }}
                      aria-label={
                        showSideLabel
                          ? 'Ocultar letra de lado en el disco'
                          : 'Ver letra de lado en el disco'
                      }
                      title="Mostrar u ocultar la letra del lado en el centro del disco"
                      className={`relative w-11 h-11 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:translate-y-px ${
                        showSideLabel
                          ? 'border-sky-400/60 text-sky-300'
                          : 'border-white/15 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full transition-colors ${
                          showSideLabel
                            ? 'bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.9)]'
                            : 'bg-slate-600'
                        }`}
                      />
                      <span className="text-[6.5px] leading-[1.05] font-mono font-semibold text-center">
                        VER
                        <br />
                        LADO
                      </span>
                    </button>

                    {/* Multi-LP Selector Button (Square sleeve + Circle disc, labeled "LP"): ONLY for albums with 2 or more LPs */}
                    {lpCount >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (lpMenuAutoCloseTimerRef.current !== null) {
                            window.clearTimeout(lpMenuAutoCloseTimerRef.current);
                            lpMenuAutoCloseTimerRef.current = null;
                          }
                          onButtonClickSound();
                          onDiscSleeveSound();
                          setLpMenuLockWarning(false);
                          setLpMenuOpen((prev) => !prev);
                        }}
                        aria-label="Abrir estuche de LPs"
                        title="Abrir estuche de discos LP"
                        className={`relative w-11 h-11 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:translate-y-px transition-colors ${
                          lpMenuOpen
                            ? 'border-rose-400 text-white ring-2 ring-rose-500/30'
                            : 'border-rose-500/50 text-rose-300 hover:text-white'
                        }`}
                      >
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          aria-hidden="true"
                          className="w-3.5 h-3.5"
                        >
                          <rect
                            x="2.5"
                            y="2.5"
                            width="15"
                            height="15"
                            rx="2"
                            stroke="currentColor"
                            strokeWidth="1.6"
                          />
                          <circle
                            cx="10"
                            cy="10"
                            r="4.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <circle cx="10" cy="10" r="1.2" fill="currentColor" />
                        </svg>
                        <span className="text-[7.5px] font-mono font-bold tracking-wider">
                          LP
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Speed Pitch Fader & Volume Fader Side by Side */}
                  <div className="flex items-start gap-2 lg:gap-2.5 pt-0.5 px-2 lg:px-2.5 py-1.5 rounded-lg bg-[#14171D]/90 border border-white/5 shadow-inner">
                    <div className="flex flex-col items-center gap-1">
                      <HardwareFader
                        label="Velocidad"
                        readout={`${playbackSpeed.toFixed(2)}x`}
                        min={0.5}
                        max={2.35}
                        step={0.05}
                        value={playbackSpeed}
                        onChange={onChangeSpeed}
                        accentColor="#fbbf24"
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onButtonClickSound();
                          onChangeSpeed(1);
                        }}
                        aria-label="Restablecer velocidad normal"
                        title="Velocidad normal (1.00x)"
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold cursor-pointer transition-colors ${
                          Math.abs(playbackSpeed - 1) > 0.01
                            ? 'text-amber-300 hover:text-white'
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        1.0x
                      </button>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <HardwareFader
                        label="Volumen"
                        readout={`${Math.round((isMuted ? 0 : volume) * 100)}%`}
                        min={0}
                        max={1}
                        step={0.01}
                        value={isMuted ? 0 : volume}
                        onChange={onVolumeChange}
                        accentColor="#38bdf8"
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onButtonClickSound();
                          onToggleMute();
                        }}
                        aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                        className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                      >
                        {isMuted || volume === 0 ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

              {/* 5 Square Hardware Push Buttons */}
              <div className="flex items-center justify-center gap-2 sm:gap-1 lg:gap-1.5 pt-1 lg:pt-2">
                <button
                  type="button"
                  onClick={handleSquarePrevClick}
                  disabled={!discOnPlatter || !armEngaged || isDiscBroken || isScrubbingSkip}
                  aria-label="Canción anterior"
                  className={`relative w-11 h-11 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-white/15 border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center transition-opacity ${
                    !discOnPlatter || !armEngaged || isDiscBroken || isScrubbingSkip
                      ? 'text-slate-500 opacity-50 cursor-not-allowed'
                      : 'text-slate-300 hover:text-white active:translate-y-px cursor-pointer'
                  }`}
                >
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full transition-colors ${
                      scrubMode === 'prev' ? 'bg-rose-500' : 'bg-slate-600'
                    }`}
                  />
                  <SkipBack className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={handleSquarePlayClick}
                  disabled={
                    !discOnPlatter ||
                    !armEngaged ||
                    isDiscBroken ||
                    sideEndedLocked ||
                    isScrubbingSkip
                  }
                  aria-label="Play"
                  className={`relative w-12 h-11 sm:w-9 sm:h-8 lg:w-10 lg:h-9 rounded-[4px] bg-gradient-to-b from-[#2E333D] to-[#1A1D24] border border-white/15 border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-center transition-opacity ${
                    !discOnPlatter ||
                    !armEngaged ||
                    isDiscBroken ||
                    sideEndedLocked ||
                    isScrubbingSkip
                      ? 'text-slate-500 opacity-50 cursor-not-allowed'
                      : 'text-slate-100 hover:text-white active:translate-y-px cursor-pointer'
                  }`}
                >
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full transition-colors ${
                      discOnPlatter && isPlaying && !sideEndedLocked
                        ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                        : 'bg-slate-600'
                    }`}
                  />
                  <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current ml-0.5" />
                </button>

                <button
                  type="button"
                  onClick={handleSquarePauseClick}
                  disabled={!discOnPlatter || isDiscBroken || sideEndedLocked}
                  aria-label="Pausa"
                  className={`relative w-11 h-11 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-white/15 border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center transition-opacity ${
                    !discOnPlatter || isDiscBroken || sideEndedLocked
                      ? 'text-slate-500 opacity-50 cursor-not-allowed'
                      : 'text-slate-300 hover:text-white active:translate-y-px cursor-pointer'
                  }`}
                >
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full transition-colors ${
                      discOnPlatter && !isDiscBroken && !isPlaying && !sideEndedLocked
                        ? 'bg-amber-400'
                        : 'bg-slate-600'
                    }`}
                  />
                  <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={handleSquareNextClick}
                  disabled={
                    !discOnPlatter ||
                    !armEngaged ||
                    isDiscBroken ||
                    sideEndedLocked ||
                    isScrubbingSkip
                  }
                  aria-label="Siguiente canción"
                  className={`relative w-11 h-11 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-white/15 border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center transition-opacity ${
                    !discOnPlatter ||
                    !armEngaged ||
                    isDiscBroken ||
                    sideEndedLocked ||
                    isScrubbingSkip
                      ? 'text-slate-500 opacity-50 cursor-not-allowed'
                      : 'text-slate-300 hover:text-white active:translate-y-px cursor-pointer'
                  }`}
                >
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full transition-colors ${
                      scrubMode === 'next' ? 'bg-rose-500' : 'bg-slate-600'
                    }`}
                  />
                  <SkipForward className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={handleReturnAlbumClick}
                  disabled={
                    !discOnPlatter ||
                    isDiscBroken ||
                    !sideEndedLocked ||
                    isScrubbingSkip
                  }
                  aria-label="Repetir disco actual desde el inicio"
                  title="Repetir este disco desde el inicio"
                  className={`relative w-11 h-11 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-[4px] bg-gradient-to-b from-[#2A2E37] to-[#191C22] border border-b-black/80 shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center transition-all ${
                    discOnPlatter && !isDiscBroken && sideEndedLocked && !isScrubbingSkip
                      ? 'border-amber-400/70 text-amber-300 hover:text-white ring-2 ring-amber-400/25 active:translate-y-px cursor-pointer'
                      : 'border-white/15 text-slate-500 opacity-35 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full transition-colors ${
                      scrubMode === 'rewindAlbum'
                        ? 'bg-rose-500'
                        : discOnPlatter && !isDiscBroken && sideEndedLocked
                          ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]'
                          : 'bg-slate-700'
                    }`}
                  />
                  <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trash Bin: Appears ONLY when grabbing a broken disc half */}
      <AnimatePresence>
        {isDiscBroken && brokenDrag !== null && (
          <motion.div
            ref={trashZoneRef}
            initial={{ opacity: 0, y: 24, scale: 0.85 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: brokenDrag.overTrash ? 1.12 : 1,
            }}
            exit={{ opacity: 0, y: 24, scale: 0.85 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Basurero"
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-40 w-24 h-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 shadow-2xl backdrop-blur-md pointer-events-none transition-colors ${
              brokenDrag.overTrash
                ? 'bg-rose-600/25 border-rose-400 text-rose-200 ring-4 ring-rose-500/30'
                : 'bg-[#151821]/95 border-white/20 text-slate-300'
            }`}
          >
            <Trash2
              className={`w-8 h-8 transition-transform ${
                brokenDrag.overTrash ? '-rotate-12 scale-110 text-rose-400' : ''
              }`}
            />
            <span className="text-[10px] font-mono uppercase tracking-wider">
              Basurero
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Stage Vinyl Wall-Shelf Library ("Cambia discos"): Artists first, then Albums on Floating Wall Shelves */}
      <AnimatePresence>
        {albumDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Biblioteca de discos"
            className="fixed inset-0 z-50 flex flex-col overflow-x-hidden bg-[#cfb491] dark:bg-[#12100E] text-[#1C140D] dark:text-[#F5F1EA]"
          >
            {/* Matte plaster wall texture + subtle warm room ambient wash */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-100"
              style={{
                backgroundImage:
                  'radial-gradient(ellipse at 50% 0%, rgba(214, 165, 104, 0.16), transparent 60%), repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.015) 0px, rgba(0,0,0,0.025) 1px, transparent 2px)',
                backgroundSize: '100% 100%, 4px 4px',
              }}
            />

            {/* Top Editorial Gallery Bar (z-30 so layout popover stays strictly above all vinyl shelves) */}
            <header className="relative z-30 border-b border-[#1C140D]/15 dark:border-white/10">
              <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-4">
                <div className="min-w-0 flex items-center justify-between md:justify-start gap-2.5 sm:gap-4">
                  <div className="min-w-0 flex items-center gap-2.5 sm:gap-3.5">
                    {selectedArtistGroup ? (
                      <button
                        type="button"
                        onClick={() => {
                          onButtonClickSound();
                          setDrawerArtist(null);
                          setDrawerLockWarning(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-[#1C1917]/15 dark:border-white/15 text-xs font-medium text-[#1C1917] dark:text-[#F5F1EA] hover:border-rose-500/60 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Artistas</span>
                      </button>
                    ) : null}

                    <div className="min-w-0">
                      <h2 className="font-display text-xl sm:text-3xl font-semibold tracking-[0.015em] leading-snug truncate">
                        {selectedArtistGroup
                          ? selectedArtistGroup.name
                          : 'Biblioteca'}
                      </h2>
                      <p className="text-xs text-[#6B635B] dark:text-[#A39A8E] tracking-[0.02em] tabular-nums mt-0.5">
                        {selectedArtistGroup ? (
                          <>
                            {selectedArtistGroup.albums.length}{' '}
                            {selectedArtistGroup.albums.length === 1
                              ? 'álbum en estantería'
                              : 'álbumes en estantería'}
                          </>
                        ) : (
                          <>
                            {artistGroups.length}{' '}
                            {artistGroups.length === 1 ? 'artista' : 'artistas'}
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            {allAlbums.length}{' '}
                            {allAlbums.length === 1 ? 'álbum' : 'álbumes'}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Mobile Exit button pinned top-right so it can never be pushed off-screen */}
                  <button
                    type="button"
                    onClick={() => {
                      onButtonClickSound();
                      setAlbumDrawerOpen(false);
                    }}
                    aria-label="Cerrar biblioteca"
                    title="Cerrar biblioteca"
                    className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#1C1917]/20 dark:border-white/20 bg-[#1C140D]/5 dark:bg-white/5 text-[#1C1917] dark:text-white shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Gallery toolbar (wraps cleanly inside phone width; stays single-row on tablet & PC) */}
                <div className="w-full md:w-auto flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <ShelfLayoutSelector
                    layout={shelfLayout}
                    onChange={setShelfLayout}
                    onSound={onButtonClickSound}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setAlbumDrawerOpen(false);
                      onPickFolder();
                    }}
                    title="Importar carpeta"
                    className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 rounded-lg bg-[#1C140D] dark:bg-[#cfb491] text-[#cfb491] dark:text-[#1A130D] hover:opacity-90 text-xs font-medium transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Carpeta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlbumDrawerOpen(false);
                      onPickFiles();
                    }}
                    title="Seleccionar archivos"
                    className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 rounded-lg border border-[#1C1917]/15 dark:border-white/15 hover:border-[#1C1917]/35 dark:hover:border-white/30 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Archivos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onButtonClickSound();
                      setAlbumDrawerOpen(false);
                      onOpenTutorial();
                    }}
                    aria-label="Ver tutorial"
                    title="Ver tutorial"
                    className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 rounded-lg border border-[#1C1917]/15 dark:border-white/15 text-[#6B635B] dark:text-[#A39A8E] hover:text-[#1C1917] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onButtonClickSound();
                      onToggleTheme();
                    }}
                    aria-label={
                      theme === 'dark'
                        ? 'Cambiar a tema claro'
                        : 'Cambiar a tema oscuro'
                    }
                    title={theme === 'dark' ? 'Modo día' : 'Modo noche'}
                    className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 rounded-lg border border-[#1C1917]/15 dark:border-white/15 text-[#6B635B] dark:text-[#A39A8E] hover:text-[#1C1917] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4" />
                    ) : (
                      <Moon className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlbumDrawerOpen(false);
                      onRequestClearLibrary();
                    }}
                    aria-label="Vaciar biblioteca"
                    title="Vaciar biblioteca"
                    className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 rounded-lg border border-[#1C1917]/15 dark:border-white/15 text-[#6B635B] dark:text-[#A39A8E] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onButtonClickSound();
                      setAlbumDrawerOpen(false);
                    }}
                    aria-label="Cerrar biblioteca"
                    title="Cerrar biblioteca"
                    className="hidden md:flex items-center justify-center p-2 rounded-lg border border-[#1C1917]/15 dark:border-white/15 text-[#6B635B] dark:text-[#A39A8E] hover:text-[#1C1917] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </header>

            {/* Physical Lock Notice when a disc is still sitting on the platter */}
            {discOnPlatter && (
              <div
                className={`relative z-10 border-b border-[#1C1917]/10 dark:border-white/10 transition-colors ${
                  drawerLockWarning
                    ? 'bg-rose-600/15 text-rose-700 dark:text-rose-200'
                    : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                }`}
              >
                <div className="max-w-6xl mx-auto px-3.5 sm:px-8 py-2 flex items-center gap-2 text-xs font-medium">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Guarda el disco actual en su funda antes de cambiar de álbum.
                  </span>
                </div>
              </div>
            )}

            {/* Wall-Shelf Gallery Body */}
            <div
              ref={galleryScrollRef}
              className="relative z-10 flex-1 overflow-y-auto"
            >
              <div className="max-w-6xl mx-auto px-2 sm:px-8 py-6 sm:py-10 pb-[max(2rem,env(safe-area-inset-bottom))]">
                {!selectedArtistGroup ? (
                  /* STEP 1: ARTISTS DISPLAYED ON DARK WALNUT WALL SHELVES */
                  <PineWallShelfGrid
                    items={artistGroups}
                    layout={shelfLayout}
                    getKey={(artist) => artist.name}
                    onSound={onButtonClickSound}
                    onPageChange={() => {
                      if (galleryScrollRef.current) {
                        galleryScrollRef.current.scrollTop = 0;
                      }
                    }}
                    renderSleeve={(artist) => (
                      <button
                        type="button"
                        onClick={() => {
                          onButtonClickSound();
                          savedArtistScrollRef.current =
                            galleryScrollRef.current?.scrollTop ?? 0;
                          setDrawerArtist(artist.name);
                        }}
                        aria-label={`Ver álbumes de ${artist.name}`}
                        className="group relative w-full text-left focus-visible:outline-none cursor-pointer block"
                      >
                        <div
                          aria-hidden="true"
                          className="absolute top-1.5 bottom-2 right-1 w-[88%] rounded-full border border-black/80 transition-transform duration-300 ease-out group-hover:translate-x-2.5 group-hover:-translate-y-1"
                          style={{
                            background:
                              'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #1d212b 3px, #0f1117 4px)',
                          }}
                        />
                        <div className="vinyl-sleeve-lean relative z-10 aspect-square w-full rounded-[2px] overflow-hidden border border-black/30 dark:border-white/15 ring-1 ring-black/40 bg-[#1B1815] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),-6px_10px_22px_rgba(0,0,0,0.52)]">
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
                          onButtonClickSound();
                          savedArtistScrollRef.current =
                            galleryScrollRef.current?.scrollTop ?? 0;
                          setDrawerArtist(artist.name);
                        }}
                        className="w-full text-center cursor-pointer group focus-visible:outline-none"
                      >
                        <div className="font-display text-xs sm:text-sm font-semibold tracking-[0.015em] leading-snug truncate text-[#1C140D] dark:text-[#EDE4D8] group-hover:text-rose-600 dark:group-hover:text-amber-300 transition-colors">
                          {artist.name}
                        </div>
                        <div className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#523F2D] dark:text-[#9C9184] tabular-nums mt-1">
                          {artist.albums.length}{' '}
                          {artist.albums.length === 1 ? 'álbum' : 'álbumes'}
                        </div>
                      </button>
                    )}
                  />
                ) : (
                  /* STEP 2: SELECTED ARTIST'S ALBUMS DISPLAYED ON DARK WALNUT WALL SHELVES */
                  <PineWallShelfGrid
                    items={selectedArtistGroup.albums}
                    layout={shelfLayout}
                    getKey={(item) => item.id}
                    onSound={onButtonClickSound}
                    onPageChange={() => {
                      if (galleryScrollRef.current) {
                        galleryScrollRef.current.scrollTop = 0;
                      }
                    }}
                    renderSleeve={(item) => {
                      const isCurrent = Boolean(album && item.id === album.id);
                      const isBlocked = discOnPlatter && !isCurrent;
                      const handlePickAlbum = () => {
                        if (isCurrent) {
                          onButtonClickSound();
                          setAlbumDrawerOpen(false);
                          return;
                        }
                        if (discOnPlatter) {
                          setDrawerLockWarning(true);
                          return;
                        }
                        if (stowTimerRef.current !== null) {
                          window.clearTimeout(stowTimerRef.current);
                          stowTimerRef.current = null;
                        }
                        onButtonClickSound();
                        onDiscSleeveSound();
                        setIsStowingInSleeve(false);
                        setAlbumDrawerOpen(false);
                        setDrawerArtist(null);
                        onSelectAlbumFromDrawer(item.id);
                      };

                      return (
                        <button
                          type="button"
                          onClick={handlePickAlbum}
                          aria-label={`Seleccionar álbum ${item.name}`}
                          className={`group relative w-full text-left focus-visible:outline-none block ${
                            isBlocked
                              ? 'opacity-55 cursor-not-allowed'
                              : 'cursor-pointer'
                          }`}
                        >
                          {!isBlocked && (
                            <div
                              aria-hidden="true"
                              className="absolute top-1.5 bottom-2 right-1 w-[88%] rounded-full border border-black/80 transition-transform duration-300 ease-out group-hover:translate-x-2.5 group-hover:-translate-y-1"
                              style={{
                                background:
                                  'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #1d212b 3px, #0f1117 4px)',
                              }}
                            />
                          )}
                          <div
                            className={`vinyl-sleeve-lean relative z-10 aspect-square w-full rounded-[2px] overflow-hidden border ring-1 ring-black/45 bg-[#1B1815] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),-6px_10px_22px_rgba(0,0,0,0.52)] ${
                              isCurrent
                                ? 'border-rose-500 ring-2 ring-rose-500/70'
                                : 'border-black/30 dark:border-white/15'
                            }`}
                          >
                            <CoverArt
                              src={item.coverArt}
                              alt={item.name}
                              seed={item.name}
                              size="lg"
                              className="!rounded-none !border-0"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-white/10 pointer-events-none" />
                            {isBlocked && (
                              <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <Lock className="w-5 h-5 text-white/90" />
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    }}
                    renderCaption={(item) => {
                      const isCurrent = Boolean(album && item.id === album.id);
                      const isBlocked = discOnPlatter && !isCurrent;
                      return (
                        <div className="text-center min-w-0">
                          <div
                            className={`font-display text-xs sm:text-sm font-semibold tracking-[0.015em] leading-snug truncate transition-colors ${
                              isCurrent
                                ? 'text-rose-600 dark:text-rose-400'
                                : !isBlocked
                                  ? 'text-[#1C1917] dark:text-[#EDE4D8]'
                                  : 'text-[#6B635B] dark:text-[#9C9184]'
                            }`}
                          >
                            {item.name}
                          </div>
                          <div className="text-[10px] font-mono uppercase tracking-[0.08em] tabular-nums text-[#6B635B] dark:text-[#9C9184] mt-1 truncate">
                            {item.year || 'Vinilo'}
                            {isCurrent ? ' · En el plato' : ''}
                          </div>
                        </div>
                      );
                    }}
                  />
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>



      {/* Equalizer Popover Console */}
      <AnimatePresence>
        {eqDrawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl rounded-xl border border-[#34261B] bg-[#161311]/95 backdrop-blur-md p-3.5 sm:p-5 shadow-2xl space-y-4 z-40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 text-xs font-display font-semibold text-slate-100">
                  <Sliders className="w-3.5 h-3.5 text-purple-400" />
                  <span>Ecualizador</span>
                </div>

                <div aria-hidden="true" className="flex items-end gap-0.5 h-4 px-2">
                  {spectrumBars.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-xs bg-purple-400 transition-[height] duration-75"
                      style={{
                        height: `${Math.max(3, Math.round(lvl * 16))}px`,
                        opacity: isSideLoadedInAudio && isPlaying ? 0.95 : 0.2,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onApplyEqPreset([0, 0, 0, 0, 0]);
                    onChangePitch(0);
                  }}
                  className="inline-flex items-center gap-1 py-1 px-1.5 text-[11px] text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restablecer
                </button>
                <button
                  type="button"
                  onClick={() => setEqDrawerOpen(false)}
                  aria-label="Cerrar ecualizador"
                  className="p-1.5 rounded text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {EQ_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyEqPreset(preset.gains)}
                    className={`px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-purple-600 text-white'
                        : 'bg-[#1C212C] text-slate-300 hover:bg-[#252C3B]'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-2 gap-y-4 sm:gap-3 pt-1 items-end">
              {EQ_BANDS.map((band, index) => {
                const gain = eqGains[index];
                return (
                  <HardwareFader
                    key={band.frequency}
                    label={band.label}
                    readout={`${gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)} dB`}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={gain}
                    onChange={(val) => onChangeEqBand(index, val)}
                    accentColor="#a855f7"
                  />
                );
              })}

              <div className="flex justify-center sm:block sm:pl-2 sm:border-l sm:border-white/10">
                <HardwareFader
                  label="Pitch"
                  readout={`${pitchSemitones > 0 ? `+${pitchSemitones.toFixed(1)}` : pitchSemitones.toFixed(1)} st`}
                  min={-12}
                  max={12}
                  step={0.5}
                  value={pitchSemitones}
                  onChange={onChangePitch}
                  accentColor="#fb7185"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
