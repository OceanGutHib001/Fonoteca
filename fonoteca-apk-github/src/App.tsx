import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { FolderPicker } from './lib/nativeFolder';
import { Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  ImportStatus,
  Track,
  VinylPressingConfig,
  VinylSideId,
} from './types/music';
import {
  clearAllLibrary,
  deleteTrackRecord,
  getAllTracks,
  getAudioBlob,
  saveTrackWithBlob,
  updateTrackRecord,
} from './lib/db';
import {
  extractTrackMetadata,
  FileWithPath,
  isSupportedAudioFile,
} from './lib/metadata';
import { AlbumNode, buildAlbumTree } from './lib/albumTree';
import { splitAlbumSides } from './lib/vinylSides';
import {
  getVinylLookupCacheKey,
  loadVinylLookupCache,
  RealVinylLookupResult,
  researchAlbumVinylLayout,
} from './lib/vinylLookup';
import { DEFAULT_EQ_GAINS, EQ_BANDS } from './lib/equalizer';
import {
  DEFAULT_PRESSING,
  getAlbumLpPressing,
  getLpNumberForSide,
  getLpPressingKey,
  loadAlbumDustMap,
  loadAlbumPressingsMap,
  saveAlbumDustMap,
  saveAlbumPressingsMap,
} from './lib/albumPrefs';
import {
  createVinylDustEngine,
  makeVinylDistortionCurve,
  playCarbonBrushSweepSound,
  playDiscAirWhooshSound,
  playDiscFlipClickSound,
  playDiscShatterSound,
  playDiscSleeveSound,
  playFreshDiscSeatSound,
  playPlatterDiscCrackSound,
  playSleeveBreezeSound,
  playTonearmCueSound,
  playTrashDropSound,
  playTurntableButtonClickSound,
  preloadDiscBreakSound,
  preloadDiscSleeveSound,
  startVinylScrubNoise,
  VinylDustEngine,
} from './lib/vinylNoise';
import { createPitchShifterNode } from './lib/pitchShifter';
import { EmptyLibrary } from './components/EmptyLibrary';
import { StartupFlow } from './components/StartupFlow';
import { ScrubSkipMode, VinylTurntable } from './components/VinylTurntable';
import { ConfirmClearModal } from './components/Modals';
import { VinylCustomizerModal } from './components/VinylCustomizerModal';
import { DustCleaningGameModal } from './components/DustCleaningGameModal';
import { TutorialModal } from './components/TutorialModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

function clampPlaybackSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1;
  return Math.min(2.35, Math.max(0.5, Number(speed.toFixed(2))));
}

function applySpeedToAudioElement(
  audio: HTMLAudioElement | null,
  speed: number
): void {
  if (!audio) return;
  audio.preservesPitch = true;
  (
    audio as HTMLAudioElement & { webkitPreservesPitch?: boolean }
  ).webkitPreservesPitch = true;
  audio.playbackRate = clampPlaybackSpeed(speed);
}

function getVinylTracks(node: AlbumNode): Track[] {
  if (node.tracks.length > 0) return node.tracks;
  const collected: Track[] = [];
  for (const child of node.children) {
    collected.push(...getVinylTracks(child));
  }
  return collected;
}

function getFolderInfoFromRelativePath(relativePath?: string): {
  folderSegments: string[];
  folderPath?: string;
} {
  if (!relativePath) return { folderSegments: [], folderPath: undefined };
  const normalized = relativePath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length <= 1) return { folderSegments: [], folderPath: undefined };
  const folderSegments = parts.slice(0, -1);
  return {
    folderSegments,
    folderPath: folderSegments.join('/'),
  };
}

async function collectFilesFromDataTransfer(
  dataTransfer: DataTransfer
): Promise<FileWithPath[]> {
  const items = dataTransfer.items;
  if (!items || items.length === 0) {
    return Array.from(dataTransfer.files || []).map((file) => ({ file }));
  }

  const readEntry = async (entry: FileSystemEntry): Promise<FileWithPath[]> => {
    if (entry.isFile) {
      return new Promise((resolve) => {
        (entry as FileSystemFileEntry).file(
          (file) =>
            resolve([
              {
                file,
                relativePath: entry.fullPath || file.webkitRelativePath,
              },
            ]),
          () => resolve([])
        );
      });
    }
    if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      const entries: FileSystemEntry[] = [];
      const readBatch = (): Promise<void> =>
        new Promise((resolve) => {
          reader.readEntries(
            (batch) => {
              if (batch.length === 0) {
                resolve();
              } else {
                entries.push(...batch);
                readBatch().then(resolve);
              }
            },
            () => resolve()
          );
        });
      await readBatch();
      entries.sort((a, b) =>
        a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
      );
      const nested = await Promise.all(entries.map(readEntry));
      return nested.flat();
    }
    return [];
  };

  const entries = Array.from(items)
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));

  if (entries.length > 0) {
    entries.sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );
    const nested = await Promise.all(entries.map(readEntry));
    return nested.flat();
  }

  return Array.from(dataTransfer.files || []).map((file) => ({ file }));
}

export default function App() {
  // Theme
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('fonoteca_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('fonoteca_theme', theme);
  }, [theme]);

  // Library Data
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<
    string | null | undefined
  >(undefined);

  // UI Overlays & Startup Flow (only shown once at app launch until an album is picked)
  const [startupStep, setStartupStep] = useState<
    'welcome' | 'pick-artist' | 'pick-album' | 'player'
  >('welcome');
  const [selectedStartupArtist, setSelectedStartupArtist] = useState<
    string | null
  >(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [importStatus, setImportStatus] = useState<ImportStatus>({
    active: false,
    total: 0,
    processed: 0,
    added: 0,
    skipped: 0,
    currentFile: '',
  });

  // Playback & Equalizer State
  const [queue, setQueue] = useState<Track[]>([]);
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [scrubMode, setScrubMode] = useState<ScrubSkipMode>('none');
  const [currentSide, setCurrentSide] = useState<VinylSideId>('A');
  const [isSideAEnded, setIsSideAEnded] = useState(false);
  const [isAlbumEnded, setIsAlbumEnded] = useState(false);
  const [autoChanger, setAutoChanger] = useState(false);
  const [autoTurnSignal, setAutoTurnSignal] = useState(0);
  const [repeatTrack, setRepeatTrack] = useState(false);
  const [repeatLoopSignal, setRepeatLoopSignal] = useState(0);
  const [lpMenuOpenSignal, setLpMenuOpenSignal] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => {
    const savedSpeed = Number(localStorage.getItem('fonoteca_speed'));
    if (Number.isFinite(savedSpeed) && savedSpeed >= 0.5 && savedSpeed <= 2.35) {
      return Number(savedSpeed.toFixed(2));
    }
    const legacyRpm = Number(localStorage.getItem('fonoteca_rpm'));
    if (legacyRpm === 45) return 1.35;
    if (legacyRpm === 78) return 2.34;
    return 1;
  });
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [customizerAlbumId, setCustomizerAlbumId] = useState<string | null>(null);
  const [customizerInitialLp, setCustomizerInitialLp] = useState<1 | 2 | 3>(1);
  const [isDistortingDust, setIsDistortingDust] = useState(false);
  const [dustLiftSignal, setDustLiftSignal] = useState(0);
  const [cleaningGameOpen, setCleaningGameOpen] = useState(false);
  const [dustMap, setDustMap] = useState<Record<string, number>>(() =>
    loadAlbumDustMap()
  );
  const [pressingsMap, setPressingsMap] = useState<
    Record<string, VinylPressingConfig>
  >(() => loadAlbumPressingsMap());
  const [vinylLookupMap, setVinylLookupMap] = useState<
    Record<string, RealVinylLookupResult>
  >(() => loadVinylLookupCache());
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(() => {
    const saved = Number(localStorage.getItem('fonoteca_volume'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.85;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [eqGains, setEqGains] = useState<
    [number, number, number, number, number]
  >(() => {
    try {
      const saved = localStorage.getItem('fonoteca_eq_gains');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 5) {
          return parsed as [number, number, number, number, number];
        }
      }
    } catch {
      // ignore
    }
    return [...DEFAULT_EQ_GAINS];
  });
  const [pitchSemitones, setPitchSemitones] = useState<number>(() => {
    const saved = Number(localStorage.getItem('fonoteca_pitch'));
    if (Number.isFinite(saved) && saved >= -12 && saved <= 12) {
      return Number(saved.toFixed(1));
    }
    return 0;
  });
  const [spectrumBars, setSpectrumBars] = useState<number[]>([
    0.15, 0.25, 0.2, 0.3, 0.18, 0.22, 0.28, 0.16,
  ]);

  // Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const shaperRef = useRef<WaveShaperNode | null>(null);
  const distortionFilterRef = useRef<BiquadFilterNode | null>(null);
  const cleanBusGainRef = useRef<GainNode | null>(null);
  const dirtyBusGainRef = useRef<GainNode | null>(null);
  const masterFadeGainRef = useRef<GainNode | null>(null);
  const pitchControllerRef = useRef<{
    setSemitones: (val: number) => void;
  } | null>(null);
  const dustEngineRef = useRef<VinylDustEngine | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const sourceConnectedRef = useRef(false);
  const dragCounterRef = useRef(0);
  const ffTimerRef = useRef<number | null>(null);
  const ffStepIntervalRef = useRef<number | null>(null);
  const repeatCueTimerRef = useRef<number | null>(null);
  const dustDistortIntervalRef = useRef<number | null>(null);
  const dustDistortRemainingMsRef = useRef(0);
  const dustFadeOutTimerRef = useRef<number | null>(null);
  const dustGameDelayTimerRef = useRef<number | null>(null);
  const isFadingOutDustRef = useRef(false);
  const autoTimersRef = useRef<number[]>([]);
  const stopFfNoiseRef = useRef<(() => void) | null>(null);
  const scrubTransitioningRef = useRef(false);
  const pendingAutoOpenLpMenuAlbumRef = useRef<string | null>(null);
  const tracksRef = useRef<Track[]>(tracks);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  const isDistortingDustRef = useRef(isDistortingDust);
  useEffect(() => {
    isDistortingDustRef.current = isDistortingDust;
  }, [isDistortingDust]);
  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  const playbackSpeedRef = useRef(playbackSpeed);
  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);
  const pitchSemitonesRef = useRef(pitchSemitones);
  useEffect(() => {
    pitchSemitonesRef.current = pitchSemitones;
  }, [pitchSemitones]);

  // Ordered Album Tree
  const { flatOrderedAlbums, nodeById } = useMemo(
    () => buildAlbumTree(tracks, 'folder'),
    [tracks]
  );

  const effectiveAlbumId =
    selectedAlbumId === null
      ? undefined
      : selectedAlbumId && nodeById.has(selectedAlbumId)
        ? selectedAlbumId
        : selectedAlbumId === undefined
          ? flatOrderedAlbums[0]?.id
          : undefined;

  const selectedAlbum = effectiveAlbumId
    ? nodeById.get(effectiveAlbumId)
    : undefined;

  const selectedVinylTracks = useMemo(
    () => (selectedAlbum ? getVinylTracks(selectedAlbum) : []),
    [selectedAlbum]
  );

  const selectedVinylLookup = useMemo(() => {
    if (!selectedAlbum) return null;
    const key = getVinylLookupCacheKey(selectedAlbum.artist, selectedAlbum.name);
    return vinylLookupMap[key] ?? null;
  }, [selectedAlbum, vinylLookupMap]);

  const selectedSides = useMemo(
    () =>
      selectedAlbum
        ? splitAlbumSides(
            selectedAlbum.name,
            selectedVinylTracks,
            selectedVinylLookup
          )
        : {
            sideA: [],
            sideB: [],
            sideC: [],
            sideD: [],
            sideE: [],
            sideF: [],
            hasTwoSides: false,
            isDoubleLP: false,
            lpCount: 1,
            availableSides: ['A'] as VinylSideId[],
            sidesMap: { A: [], B: [], C: [], D: [], E: [], F: [] },
          },
    [selectedAlbum, selectedVinylLookup, selectedVinylTracks]
  );

  const handleVinylLookupResolved = useCallback(
    (
      targetAlbum: AlbumNode,
      targetTracks: Track[],
      res: RealVinylLookupResult
    ) => {
      setVinylLookupMap((prev) => {
        const next: Record<string, RealVinylLookupResult> = {
          ...prev,
          [res.key]: res,
        };
        if (res.resolvedArtist) {
          const resolvedKey = getVinylLookupCacheKey(
            res.resolvedArtist,
            targetAlbum.name
          );
          next[resolvedKey] = { ...res, key: resolvedKey };
        }
        return next;
      });

      if (res.status === 'found' && res.resolvedArtist) {
        const discoveredArtist = res.resolvedArtist;
        const unknownTracks = targetTracks.filter(
          (t) => !t.artist || t.artist === 'Artista desconocido'
        );
        if (unknownTracks.length > 0) {
          const unknownIds = new Set(unknownTracks.map((t) => t.id));
          setTracks((prev) =>
            prev.map((t) =>
              unknownIds.has(t.id) ? { ...t, artist: discoveredArtist } : t
            )
          );
          for (const t of unknownTracks) {
            updateTrackRecord({ ...t, artist: discoveredArtist }).catch(() => {});
          }
        }
      }
      if (pendingAutoOpenLpMenuAlbumRef.current === targetAlbum.id) {
        pendingAutoOpenLpMenuAlbumRef.current = null;
        if (!isPlayingRef.current) {
          const resolvedSides = splitAlbumSides(
            targetAlbum.name,
            targetTracks,
            res
          );
          if (resolvedSides.lpCount >= 2) {
            setLpMenuOpenSignal((prev) => prev + 1);
          }
        }
      }
    },
    []
  );

  // Automatically research who the album is by & its real vinyl LP sides (1LP vs 2LP, A/B/C/D)
  useEffect(() => {
    if (!selectedAlbum || selectedVinylTracks.length <= 5) return;
    let cancelled = false;
    const targetAlbum = selectedAlbum;
    const targetTracks = selectedVinylTracks;

    researchAlbumVinylLayout(
      targetAlbum.artist,
      targetAlbum.name,
      targetTracks
    ).then((res) => {
      if (cancelled || !res) return;
      handleVinylLookupResolved(targetAlbum, targetTracks, res);
    });

    return () => {
      cancelled = true;
    };
  }, [handleVinylLookupResolved, selectedAlbum, selectedVinylTracks]);

  // Ensure currentSide always points to a valid non-empty side on the selected release
  useEffect(() => {
    if (
      !isPlaying &&
      selectedSides.availableSides.length > 0 &&
      !selectedSides.availableSides.includes(currentSide)
    ) {
      setCurrentSide(selectedSides.availableSides[0]);
    }
  }, [currentSide, isPlaying, selectedSides.availableSides]);

  const activeSideTracks =
    selectedSides.sidesMap[currentSide]?.length > 0
      ? selectedSides.sidesMap[currentSide]
      : selectedSides.sidesMap[selectedSides.availableSides[0]] ??
        selectedSides.sideA;

  const selectedLpPressings = useMemo<Record<1 | 2 | 3, VinylPressingConfig>>(() => {
    if (!selectedAlbum) {
      return { 1: DEFAULT_PRESSING, 2: DEFAULT_PRESSING, 3: DEFAULT_PRESSING };
    }
    return {
      1: getAlbumLpPressing(pressingsMap, selectedAlbum.id, 1),
      2: getAlbumLpPressing(pressingsMap, selectedAlbum.id, 2),
      3: getAlbumLpPressing(pressingsMap, selectedAlbum.id, 3),
    };
  }, [pressingsMap, selectedAlbum]);

  const activeSidePressing =
    selectedLpPressings[getLpNumberForSide(currentSide)] ?? DEFAULT_PRESSING;

  // Keep active playback queue synchronized when tracks are added, updated, or removed
  useEffect(() => {
    if (!activeAlbumId || !selectedAlbum || selectedAlbum.id !== activeAlbumId) {
      return;
    }
    if (activeSideTracks.length > 0) {
      setQueue(activeSideTracks);
      if (currentTrackId) {
        const idx = activeSideTracks.findIndex((t) => t.id === currentTrackId);
        if (idx >= 0 && idx < activeSideTracks.length - 1) {
          setIsSideAEnded(false);
          setIsAlbumEnded(false);
        }
      }
    }
  }, [activeAlbumId, activeSideTracks, currentTrackId, selectedAlbum]);

  // Load persisted library from IndexedDB
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const loadedTracks = await getAllTracks();
        if (!active) return;
        setTracks(loadedTracks);
      } catch {
        if (active) {
          setNotice({
            type: 'error',
            message: 'No se pudo acceder al almacenamiento local del navegador.',
          });
        }
      } finally {
        if (active) setLoadingLibrary(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Persist volume & EQ preferences
  useEffect(() => {
    localStorage.setItem('fonoteca_volume', String(volume));
  }, [volume]);

  useEffect(() => {
    localStorage.setItem('fonoteca_eq_gains', JSON.stringify(eqGains));
    const ctx = audioCtxRef.current;
    if (ctx && eqFiltersRef.current.length === 5) {
      eqFiltersRef.current.forEach((filter, idx) => {
        filter.gain.setTargetAtTime(eqGains[idx], ctx.currentTime, 0.02);
      });
    }
  }, [eqGains]);

  useEffect(() => {
    localStorage.setItem('fonoteca_speed', String(playbackSpeed));
    if (scrubMode === 'none') {
      applySpeedToAudioElement(audioRef.current, playbackSpeed);
    }
  }, [playbackSpeed, scrubMode]);

  useEffect(() => {
    localStorage.setItem('fonoteca_pitch', String(pitchSemitones));
    pitchControllerRef.current?.setSemitones(pitchSemitones);
  }, [pitchSemitones]);

  // Smooth transition from GOOD -> BAD audio (~2s crossfade) when dirty-disc distortion begins
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isDistortingDust) {
      if (masterFadeGainRef.current) {
        masterFadeGainRef.current.gain.cancelScheduledValues(now);
        masterFadeGainRef.current.gain.setTargetAtTime(1, now, 0.05);
      }
      if (cleanBusGainRef.current && dirtyBusGainRef.current) {
        cleanBusGainRef.current.gain.cancelScheduledValues(now);
        dirtyBusGainRef.current.gain.cancelScheduledValues(now);
        cleanBusGainRef.current.gain.setValueAtTime(
          cleanBusGainRef.current.gain.value,
          now
        );
        dirtyBusGainRef.current.gain.setValueAtTime(
          dirtyBusGainRef.current.gain.value,
          now
        );
        // 2-second smooth fade from clean sound into distorted lo-fi sound
        cleanBusGainRef.current.gain.linearRampToValueAtTime(0, now + 2.0);
        dirtyBusGainRef.current.gain.linearRampToValueAtTime(1, now + 2.0);
      }
      if (distortionFilterRef.current) {
        distortionFilterRef.current.frequency.cancelScheduledValues(now);
        distortionFilterRef.current.frequency.setTargetAtTime(1950, now, 0.75);
      }
      dustEngineRef.current?.setLevel(1, isPlaying);
    } else if (!isFadingOutDustRef.current) {
      if (cleanBusGainRef.current && dirtyBusGainRef.current) {
        cleanBusGainRef.current.gain.cancelScheduledValues(now);
        dirtyBusGainRef.current.gain.cancelScheduledValues(now);
        cleanBusGainRef.current.gain.setTargetAtTime(1, now, 0.12);
        dirtyBusGainRef.current.gain.setTargetAtTime(0, now, 0.12);
      }
      if (distortionFilterRef.current) {
        distortionFilterRef.current.frequency.cancelScheduledValues(now);
        distortionFilterRef.current.frequency.setTargetAtTime(20000, now, 0.12);
      }
      dustEngineRef.current?.setLevel(0, false);
    }
  }, [isDistortingDust, isPlaying]);

  // Advance the 10s dirty-disc countdown -> smoothly fade out music -> pause -> 1s later open game
  useEffect(() => {
    if (!isDistortingDust) {
      if (dustDistortIntervalRef.current !== null) {
        window.clearInterval(dustDistortIntervalRef.current);
        dustDistortIntervalRef.current = null;
      }
      return;
    }

    if (!isPlaying) return;

    dustDistortIntervalRef.current = window.setInterval(() => {
      dustDistortRemainingMsRef.current = Math.max(
        0,
        dustDistortRemainingMsRef.current - 100
      );
      if (dustDistortRemainingMsRef.current <= 0) {
        if (dustDistortIntervalRef.current !== null) {
          window.clearInterval(dustDistortIntervalRef.current);
          dustDistortIntervalRef.current = null;
        }

        // 1. Fade out the music & crackle smoothly over 850ms and lift needle
        isFadingOutDustRef.current = true;
        const ctx = audioCtxRef.current;
        if (ctx) {
          const now = ctx.currentTime;
          if (masterFadeGainRef.current) {
            masterFadeGainRef.current.gain.cancelScheduledValues(now);
            masterFadeGainRef.current.gain.setValueAtTime(
              masterFadeGainRef.current.gain.value,
              now
            );
            masterFadeGainRef.current.gain.linearRampToValueAtTime(
              0.0001,
              now + 0.85
            );
          }
          playTonearmCueSound(ctx, 'lift');
        }
        dustEngineRef.current?.setLevel(0, false);
        setDustLiftSignal((s) => s + 1);

        // 2. Once fade-out finishes (~900ms), pause audio silently & restore clean bus
        if (dustFadeOutTimerRef.current !== null) {
          window.clearTimeout(dustFadeOutTimerRef.current);
        }
        dustFadeOutTimerRef.current = window.setTimeout(() => {
          dustFadeOutTimerRef.current = null;
          if (audioRef.current) {
            audioRef.current.pause();
          }
          setIsPlaying(false);
          isFadingOutDustRef.current = false;
          setIsDistortingDust(false);

          // 3. Wait 1 full second (1000ms) in silence, then open the cleaning minigame
          if (dustGameDelayTimerRef.current !== null) {
            window.clearTimeout(dustGameDelayTimerRef.current);
          }
          dustGameDelayTimerRef.current = window.setTimeout(() => {
            dustGameDelayTimerRef.current = null;
            if (masterFadeGainRef.current && audioCtxRef.current) {
              masterFadeGainRef.current.gain.setValueAtTime(
                1,
                audioCtxRef.current.currentTime
              );
            }
            setCleaningGameOpen(true);
          }, 1000);
        }, 900);
      }
    }, 100);

    return () => {
      if (dustDistortIntervalRef.current !== null) {
        window.clearInterval(dustDistortIntervalRef.current);
        dustDistortIntervalRef.current = null;
      }
    };
  }, [isDistortingDust, isPlaying]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const clearAutoTimers = useCallback(() => {
    for (const id of autoTimersRef.current) {
      window.clearTimeout(id);
    }
    autoTimersRef.current = [];
  }, []);

  const cancelDustSequence = useCallback(() => {
    if (dustDistortIntervalRef.current !== null) {
      window.clearInterval(dustDistortIntervalRef.current);
      dustDistortIntervalRef.current = null;
    }
    dustDistortRemainingMsRef.current = 0;
    isFadingOutDustRef.current = false;
    if (dustFadeOutTimerRef.current !== null) {
      window.clearTimeout(dustFadeOutTimerRef.current);
      dustFadeOutTimerRef.current = null;
    }
    if (dustGameDelayTimerRef.current !== null) {
      window.clearTimeout(dustGameDelayTimerRef.current);
      dustGameDelayTimerRef.current = null;
    }
    if (masterFadeGainRef.current && audioCtxRef.current) {
      masterFadeGainRef.current.gain.setValueAtTime(
        1,
        audioCtxRef.current.currentTime
      );
    }
    setIsDistortingDust(false);
  }, []);

  const cancelFastForward = useCallback(() => {
    clearAutoTimers();
    if (repeatCueTimerRef.current !== null) {
      window.clearTimeout(repeatCueTimerRef.current);
      repeatCueTimerRef.current = null;
    }
    if (ffTimerRef.current !== null) {
      window.clearTimeout(ffTimerRef.current);
      ffTimerRef.current = null;
    }
    if (ffStepIntervalRef.current !== null) {
      window.clearInterval(ffStepIntervalRef.current);
      ffStepIntervalRef.current = null;
    }
    if (stopFfNoiseRef.current) {
      stopFfNoiseRef.current();
      stopFfNoiseRef.current = null;
    }
    applySpeedToAudioElement(audioRef.current, playbackSpeedRef.current);
    setScrubMode('none');
  }, [clearAutoTimers]);

  const cancelFastForwardRef = useRef(cancelFastForward);
  cancelFastForwardRef.current = cancelFastForward;
  const cancelDustSequenceRef = useRef(cancelDustSequence);
  cancelDustSequenceRef.current = cancelDustSequence;

  // Run cleanup ONLY on actual component unmount (never when changing speed or player controls!)
  useEffect(() => {
    return () => {
      cancelFastForwardRef.current();
      cancelDustSequenceRef.current();
      dustEngineRef.current?.dispose();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || null,
    [tracks, currentTrackId]
  );

  // Continuous progress across the active vinyl side (0..1)
  const sideProgress = useMemo(() => {
    if (queue.length === 0 || !currentTrackId) return 0;
    const trackDurations = queue.map((t) =>
      t.id === currentTrackId
        ? Math.max(t.duration || 0, duration || 0)
        : t.duration || 0
    );
    const total = trackDurations.reduce((s, d) => s + d, 0);
    if (total > 0) {
      let elapsed = 0;
      for (let i = 0; i < queue.length; i++) {
        if (queue[i].id === currentTrackId) {
          const trackDur = trackDurations[i];
          elapsed += trackDur > 0 ? Math.min(currentTime, trackDur) : currentTime;
          break;
        }
        elapsed += trackDurations[i];
      }
      return Math.min(1, Math.max(0, elapsed / total));
    }
    const idx = Math.max(
      0,
      queue.findIndex((t) => t.id === currentTrackId)
    );
    const activeDur = duration > 0 ? duration : 0;
    const trackFrac =
      activeDur > 0 ? Math.min(1, Math.max(0, currentTime / activeDur)) : 0;
    return Math.min(1, Math.max(0, (idx + trackFrac) / queue.length));
  }, [currentTime, currentTrackId, duration, queue]);

  // Setup Web Audio 5-Band EQ + Dirty-Disc Distortion Shaper + Analyser
  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioCtxRef.current) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtxRef.current = new AudioContextClass();
    }

    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    preloadDiscBreakSound(audioCtxRef.current);
    preloadDiscSleeveSound(audioCtxRef.current);

    if (!sourceConnectedRef.current && audioCtxRef.current) {
      try {
        const ctx = audioCtxRef.current;
        const source = ctx.createMediaElementSource(audio);

        const filters = EQ_BANDS.map((band, index) => {
          const filter = ctx.createBiquadFilter();
          filter.type = band.type;
          filter.frequency.value = band.frequency;
          filter.Q.value = 1.15;
          filter.gain.value = eqGains[index] ?? 0;
          return filter;
        });

        const preMixGain = ctx.createGain();
        preMixGain.gain.value = 1;

        const cleanBusGain = ctx.createGain();
        cleanBusGain.gain.value = 1;

        const dirtyBusGain = ctx.createGain();
        dirtyBusGain.gain.value = 0;

        const shaper = ctx.createWaveShaper();
        shaper.oversample = '2x';
        shaper.curve = makeVinylDistortionCurve(95);

        const distFilter = ctx.createBiquadFilter();
        distFilter.type = 'lowpass';
        distFilter.frequency.value = 20000;
        distFilter.Q.value = 0.7;

        const masterFadeGain = ctx.createGain();
        masterFadeGain.gain.value = 1;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.78;

        const dustEngine = createVinylDustEngine(ctx, ctx.destination);

        let node: AudioNode = source;
        for (const filter of filters) {
          node.connect(filter);
          node = filter;
        }
        const lastEqFilter = node;
        lastEqFilter.connect(preMixGain);

        // Parallel clean / dirty distortion buses for smooth crossfade
        preMixGain.connect(cleanBusGain);
        cleanBusGain.connect(masterFadeGain);

        preMixGain.connect(shaper);
        shaper.connect(distFilter);
        distFilter.connect(dirtyBusGain);
        dirtyBusGain.connect(masterFadeGain);

        masterFadeGain.connect(analyser);
        analyser.connect(ctx.destination);

        eqFiltersRef.current = filters;
        shaperRef.current = shaper;
        distortionFilterRef.current = distFilter;
        cleanBusGainRef.current = cleanBusGain;
        dirtyBusGainRef.current = dirtyBusGain;
        masterFadeGainRef.current = masterFadeGain;
        analyserRef.current = analyser;
        dustEngineRef.current = dustEngine;
        sourceConnectedRef.current = true;

        // If dirty-disc sequence was already triggered before first audio load, start 2s good->bad fade immediately
        if (isDistortingDustRef.current) {
          const now = ctx.currentTime;
          cleanBusGain.gain.setValueAtTime(1, now);
          dirtyBusGain.gain.setValueAtTime(0, now);
          cleanBusGain.gain.linearRampToValueAtTime(0, now + 2.0);
          dirtyBusGain.gain.linearRampToValueAtTime(1, now + 2.0);
          distFilter.frequency.setTargetAtTime(1950, now, 0.75);
          dustEngine.setLevel(1, isPlayingRef.current);
        }

        // Attach real-time AudioWorklet Pitch Shifter between EQ and preMixGain
        createPitchShifterNode(ctx, pitchSemitonesRef.current).then((pitch) => {
          if (!pitch) return;
          pitchControllerRef.current = { setSemitones: pitch.setSemitones };
          try {
            lastEqFilter.disconnect(preMixGain);
          } catch {
            // ignore
          }
          lastEqFilter.connect(pitch.input);
          pitch.output.connect(preMixGain);
        });
      } catch {
        // Fallback silently
      }
    }
  }, [eqGains]);

  // Live spectrum animation
  useEffect(() => {
    if (!isPlaying && scrubMode === 'none') {
      setSpectrumBars([0.15, 0.25, 0.2, 0.3, 0.18, 0.22, 0.28, 0.16]);
      return;
    }

    let rafId = 0;
    const data = analyserRef.current
      ? new Uint8Array(analyserRef.current.frequencyBinCount)
      : null;

    const tick = () => {
      if (analyserRef.current && data) {
        analyserRef.current.getByteFrequencyData(data);
        const indices = [1, 2, 4, 6, 8, 11, 14, 18];
        setSpectrumBars(
          indices.map((idx) => Math.max(0.12, (data[idx] || 0) / 255))
        );
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, scrubMode]);

  // Core play/load track function
  const playTrackById = useCallback(
    async (
      track: Track,
      options?: {
        contextTracks?: Track[];
        albumId?: string;
        startTime?: number;
        autoPlay?: boolean;
      }
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (options?.contextTracks && options.contextTracks.length > 0) {
        setQueue(options.contextTracks);
      }
      if (options?.albumId) {
        setActiveAlbumId(options.albumId);
      }

      try {
        const blob = await getAudioBlob(track.id);
        if (!blob) {
          setNotice({
            type: 'error',
            message: `No se encontró el archivo de audio para "${track.title}".`,
          });
          return;
        }

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        ensureAudioGraph();

        audio.src = url;
        applySpeedToAudioElement(audio, playbackSpeedRef.current);
        audio.volume = isMuted ? 0 : volume;
        setCurrentTrackId(track.id);
        setIsSideAEnded(false);
        setIsAlbumEnded(false);

        const targetTime = Math.max(0, options?.startTime ?? 0);
        if (targetTime > 0) {
          const applySeek = () => {
            if (audioRef.current) {
              const dur = Number.isFinite(audioRef.current.duration)
                ? audioRef.current.duration
                : track.duration || targetTime;
              audioRef.current.currentTime = Math.min(dur, targetTime);
              setCurrentTime(audioRef.current.currentTime);
            }
          };
          audio.addEventListener('loadedmetadata', applySeek, { once: true });
        } else {
          setCurrentTime(0);
        }
        setDuration(track.duration || 0);

        const shouldPlay = options?.autoPlay ?? true;
        if (shouldPlay) {
          await audio.play();
          setIsPlaying(true);

          // Accumulate silent wear/dust over heavy album usage -> triggers 10s distortion + cleaning game at 1.0
          const dustAlbId = options?.albumId || activeAlbumId || selectedAlbum?.id;
          if (dustAlbId && !isDistortingDustRef.current) {
            let reachedDirtyThreshold = false;
            setDustMap((prev) => {
              const cur = prev[dustAlbId] ?? 0;
              const nextLvl = Math.min(1, Number((cur + 0.09).toFixed(3)));
              if (nextLvl >= 1 && cur < 1) {
                reachedDirtyThreshold = true;
              }
              const nextMap = { ...prev, [dustAlbId]: nextLvl };
              saveAlbumDustMap(nextMap);
              return nextMap;
            });
            if (reachedDirtyThreshold) {
              window.setTimeout(() => {
                triggerDirtyDiscSequenceRef.current();
              }, 300);
            }
          }

          const updated: Track = {
            ...track,
            playCount: (track.playCount || 0) + 1,
          };
          setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
          updateTrackRecord(updated).catch(() => {});
        } else {
          setIsPlaying(false);
        }
      } catch {
        setIsPlaying(false);
      }
    },
    [activeAlbumId, ensureAudioGraph, isMuted, selectedAlbum?.id, volume]
  );

  // Trigger 10 seconds of audio distortion -> tonearm lifts -> open smooth cleaning minigame
  const triggerDirtyDiscSequence = useCallback(() => {
    if (isDistortingDust || cleaningGameOpen) return;
    ensureAudioGraph();
    cancelDustSequence();

    // Ensure music is actively playing so the user hears the 10-second distortion clearly
    if (audioRef.current && currentTrack) {
      if (audioRef.current.paused) {
        applySpeedToAudioElement(audioRef.current, playbackSpeedRef.current);
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    } else if (selectedAlbum && activeSideTracks.length > 0) {
      playTrackById(activeSideTracks[0], {
        contextTracks: activeSideTracks,
        albumId: selectedAlbum.id,
        startTime: 0,
        autoPlay: true,
      });
    }

    dustDistortRemainingMsRef.current = 10000;
    setIsDistortingDust(true);
  }, [
    activeSideTracks,
    cancelDustSequence,
    cleaningGameOpen,
    currentTrack,
    ensureAudioGraph,
    isDistortingDust,
    playTrackById,
    selectedAlbum,
  ]);

  const triggerDirtyDiscSequenceRef = useRef(triggerDirtyDiscSequence);
  useEffect(() => {
    triggerDirtyDiscSequenceRef.current = triggerDirtyDiscSequence;
  }, [triggerDirtyDiscSequence]);

  // Repeat Track ("Bucle de surco"): lift needle, swing/move back to start of this song, drop needle, replay
  const handleRepeatCurrentTrack = useCallback(() => {
    if (!currentTrack) return;
    ensureAudioGraph();
    if (repeatCueTimerRef.current !== null) {
      window.clearTimeout(repeatCueTimerRef.current);
      repeatCueTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setRepeatLoopSignal((s) => s + 1);
    if (audioCtxRef.current) {
      playTonearmCueSound(audioCtxRef.current, 'lift');
    }

    const trackToReplay = currentTrack;
    repeatCueTimerRef.current = window.setTimeout(() => {
      repeatCueTimerRef.current = null;
      setCurrentTime(0);
      if (audioCtxRef.current) {
        playTonearmCueSound(audioCtxRef.current, 'drop');
      }
      playTrackById(trackToReplay, { startTime: 0, autoPlay: true });
    }, 920);
  }, [currentTrack, ensureAudioGraph, playTrackById]);

  // Handles reaching the end of a vinyl side (A->B->C->D) or entire album
  const handleEndOfCurrentSide = useCallback(
    (lastDuration: number, forceAuto = false) => {
      const useAuto = forceAuto || autoChanger;
      const available = selectedSides.availableSides;
      const curSideIdx = available.indexOf(currentSide);
      const hasNextSide = curSideIdx >= 0 && curSideIdx + 1 < available.length;

      // 1. End of a non-final side (e.g. A->B, B->C [Disc 2], C->D)
      if (hasNextSide) {
        const nextSideId = available[curSideIdx + 1];
        const nextSideTracks = selectedSides.sidesMap[nextSideId] || [];
        if (useAuto && nextSideTracks.length > 0) {
          ensureAudioGraph();
          clearAutoTimers();
          if (audioCtxRef.current) {
            playDiscAirWhooshSound(audioCtxRef.current);
          }
          setIsPlaying(false);
          setIsSideAEnded(false);
          setIsAlbumEnded(false);
          setAutoTurnSignal((n) => n + 1);

          const targetAlbumId = selectedAlbum?.id;

          const tSwap = window.setTimeout(() => {
            setCurrentSide(nextSideId);
          }, 280);
          const tCrack = window.setTimeout(() => {
            if (audioCtxRef.current) {
              playPlatterDiscCrackSound(audioCtxRef.current, 'place');
            }
          }, 560);
          const tPlay = window.setTimeout(() => {
            playTrackById(nextSideTracks[0], {
              contextTracks: nextSideTracks,
              albumId: targetAlbumId,
              startTime: 0,
              autoPlay: true,
            });
          }, 660);
          autoTimersRef.current = [tSwap, tCrack, tPlay];
          return;
        }
        // AUTO OFF: stop at end of current side so user lifts needle & flips/changes disc manually
        setIsPlaying(false);
        setCurrentTime(lastDuration);
        setIsSideAEnded(true);
        return;
      }

      // 2. End of the entire album (last side finished): always stay here until user picks another album
      setIsPlaying(false);
      setCurrentTime(lastDuration);
      setIsAlbumEnded(true);
    },
    [
      autoChanger,
      clearAutoTimers,
      currentSide,
      ensureAudioGraph,
      playTrackById,
      selectedAlbum,
      selectedSides,
    ]
  );

  // Immediate next track (when song naturally finishes)
  const handleNextImmediate = useCallback(() => {
    if (repeatTrack && currentTrack) {
      handleRepeatCurrentTrack();
      return;
    }

    const pool = queue.length > 0 ? queue : activeSideTracks;
    if (pool.length === 0) return;

    const idx = pool.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx + 1;
    if (nextIdx < pool.length) {
      playTrackById(pool[nextIdx], { autoPlay: true });
    } else {
      const lastDur =
        audioRef.current && Number.isFinite(audioRef.current.duration)
          ? audioRef.current.duration
          : currentTrack?.duration || duration;
      handleEndOfCurrentSide(lastDur);
    }
  }, [
    activeSideTracks,
    currentTrack,
    currentTrackId,
    duration,
    handleEndOfCurrentSide,
    handleRepeatCurrentTrack,
    playTrackById,
    queue,
    repeatTrack,
  ]);

  // 3-second fast-forward animation passing through the full remainder of the song
  const handleNextFastForward = useCallback(() => {
    if (scrubMode !== 'none' || isAlbumEnded || isSideAEnded) return;
    const pool = queue.length > 0 ? queue : activeSideTracks;
    if (pool.length === 0) return;

    const idx = pool.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx + 1;
    const nextTrack = nextIdx < pool.length ? pool[nextIdx] : null;

    ensureAudioGraph();
    setScrubMode('next');

    const audio = audioRef.current;
    const songDur =
      audio && Number.isFinite(audio.duration)
        ? audio.duration
        : currentTrack?.duration || duration || 180;
    const startPos = audio ? audio.currentTime : 0;
    const startedAt = performance.now();

    if (audio && currentTrack) {
      audio.preservesPitch = true;
      audio.playbackRate = 1;
      if (audio.paused) {
        audio.play().catch(() => {});
      }
    }

    ffStepIntervalRef.current = window.setInterval(() => {
      const elapsedMs = performance.now() - startedAt;
      const frac = Math.min(0.98, elapsedMs / 3000);
      const targetPos = startPos + Math.max(0, songDur - startPos) * frac;
      if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
        audioRef.current.currentTime = Math.min(
          Math.max(0, audioRef.current.duration - 0.15),
          targetPos
        );
      }
      setCurrentTime(targetPos);
    }, 240);

    if (audioCtxRef.current) {
      stopFfNoiseRef.current = startVinylScrubNoise(
        audioCtxRef.current,
        3.0,
        'forward'
      );
    }

    ffTimerRef.current = window.setTimeout(() => {
      cancelFastForward();
      if (nextTrack) {
        playTrackById(nextTrack, { autoPlay: true });
      } else {
        if (audioRef.current) {
          audioRef.current.pause();
        }
        handleEndOfCurrentSide(songDur);
      }
    }, 3000);
  }, [
    activeSideTracks,
    cancelFastForward,
    currentTrack,
    currentTrackId,
    duration,
    ensureAudioGraph,
    handleEndOfCurrentSide,
    isAlbumEnded,
    isSideAEnded,
    playTrackById,
    queue,
    scrubMode,
  ]);

  // 3-second backward scrub animation (works during playback OR after a side/album finishes to replay the last song)
  const handlePrevScrub = useCallback(() => {
    if (scrubMode !== 'none') return;
    const pool = queue.length > 0 ? queue : activeSideTracks;
    if (pool.length === 0) return;

    const wasEnded = isAlbumEnded || isSideAEnded;
    const idx = pool.findIndex((t) => t.id === currentTrackId);
    const targetIdx = wasEnded
      ? idx >= 0
        ? idx
        : pool.length - 1
      : idx > 0
        ? idx - 1
        : 0;
    const targetTrack = pool[targetIdx];
    if (!targetTrack) return;

    setIsAlbumEnded(false);
    setIsSideAEnded(false);
    ensureAudioGraph();
    setScrubMode('prev');

    const audio = audioRef.current;
    const fallbackDur =
      audio && Number.isFinite(audio.duration)
        ? audio.duration
        : targetTrack.duration || duration || 180;
    const startPos = wasEnded
      ? Math.max(3, fallbackDur - 0.5)
      : audio
        ? audio.currentTime
        : 0;
    const startedAt = performance.now();

    if (audio && currentTrack) {
      audio.preservesPitch = true;
      audio.playbackRate = 1;
      if (wasEnded) {
        audio.currentTime = Math.max(0, startPos);
      }
      if (audio.paused) {
        audio.play().catch(() => {});
      }
    }

    ffStepIntervalRef.current = window.setInterval(() => {
      const elapsedMs = performance.now() - startedAt;
      const frac = Math.min(1, elapsedMs / 3000);
      const targetPos = Math.max(0, startPos * (1 - frac));
      if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
        audioRef.current.currentTime = Math.max(0, targetPos);
      }
      setCurrentTime(targetPos);
    }, 240);

    if (audioCtxRef.current) {
      stopFfNoiseRef.current = startVinylScrubNoise(
        audioCtxRef.current,
        3.0,
        'backward'
      );
    }

    ffTimerRef.current = window.setTimeout(() => {
      cancelFastForward();
      playTrackById(targetTrack, { startTime: 0, autoPlay: true });
    }, 3000);
  }, [
    activeSideTracks,
    cancelFastForward,
    currentTrack,
    currentTrackId,
    duration,
    ensureAudioGraph,
    isAlbumEnded,
    isSideAEnded,
    playTrackById,
    queue,
    scrubMode,
  ]);

  // Rewind ONLY the current disc/side (Side A -> start of Side A, Side B -> start of Side B, etc.)
  const handleRewindAlbumToStart = useCallback(() => {
    if ((!isAlbumEnded && !isSideAEnded) || scrubMode !== 'none') return;
    const currentSidePool = activeSideTracks;
    const firstTrack = currentSidePool[0];
    if (!firstTrack) return;

    ensureAudioGraph();
    if (audioCtxRef.current) {
      playTonearmCueSound(audioCtxRef.current, 'lift');
    }
    setScrubMode('rewindAlbum');

    if (audioRef.current) {
      audioRef.current.pause();
    }

    if (audioCtxRef.current) {
      stopFfNoiseRef.current = startVinylScrubNoise(
        audioCtxRef.current,
        2.6,
        'backward'
      );
    }

    ffTimerRef.current = window.setTimeout(() => {
      cancelFastForward();
      setIsAlbumEnded(false);
      setIsSideAEnded(false);
      setQueue(currentSidePool);
      if (audioCtxRef.current) {
        playTonearmCueSound(audioCtxRef.current, 'drop');
      }
      playTrackById(firstTrack, {
        contextTracks: currentSidePool,
        albumId: selectedAlbum?.id,
        startTime: 0,
        autoPlay: true,
      });
    }, 2850);
  }, [
    activeSideTracks,
    cancelFastForward,
    ensureAudioGraph,
    isAlbumEnded,
    isSideAEnded,
    playTrackById,
    scrubMode,
    selectedAlbum,
  ]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [isMuted, volume]);

  // MediaSession integration (only when disc is actively loaded on platter)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      artwork: currentTrack.coverArt
        ? [{ src: currentTrack.coverArt, sizes: '360x360', type: 'image/jpeg' }]
        : undefined,
    });

    navigator.mediaSession.setActionHandler('play', () => {
      if (
        audioRef.current &&
        activeAlbumId &&
        !isAlbumEnded &&
        !isSideAEnded
      ) {
        ensureAudioGraph();
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      cancelFastForward();
      audioRef.current?.pause();
      setIsPlaying(false);
    });
    navigator.mediaSession.setActionHandler('previoustrack', () =>
      handlePrevScrub()
    );
    navigator.mediaSession.setActionHandler('nexttrack', () =>
      handleNextFastForward()
    );
  }, [
    activeAlbumId,
    cancelFastForward,
    currentTrack,
    ensureAudioGraph,
    handleNextFastForward,
    handlePrevScrub,
    isAlbumEnded,
    isSideAEnded,
  ]);

  // File importing & update pipeline
  const importAudioFiles = useCallback(
    async (
      rawItems: FileWithPath[],
      source: 'files' | 'folder' | 'drop' = 'files'
    ) => {
      const audioItems = rawItems.filter((item) =>
        isSupportedAudioFile(item.file)
      );
      if (audioItems.length === 0) {
        setNotice({
          type: 'error',
          message:
            'No se encontraron archivos de audio compatibles (MP3, FLAC, WAV, OGG, M4A, AAC).',
        });
        return;
      }

      const existingTracks = tracksRef.current;
      const byPath = new Map<string, Track>();
      const byNameSize = new Map<string, Track>();
      const byFolderFile = new Map<string, Track | null>();
      for (const t of existingTracks) {
        const pKey = `${(t.folderPath || '').toLowerCase()}:::${t.fileName.toLowerCase()}`;
        if (!byPath.has(pKey)) byPath.set(pKey, t);
        const nsKey = `${t.fileName.toLowerCase()}:::${t.fileSize}`;
        if (!byNameSize.has(nsKey)) byNameSize.set(nsKey, t);
        const lastSeg =
          t.folderSegments && t.folderSegments.length > 0
            ? t.folderSegments[t.folderSegments.length - 1].toLowerCase()
            : '';
        if (lastSeg) {
          const ffKey = `${lastSeg}:::${t.fileName.toLowerCase()}`;
          byFolderFile.set(ffKey, byFolderFile.has(ffKey) ? null : t);
        }
      }

      setImportStatus({
        active: true,
        total: audioItems.length,
        processed: 0,
        added: 0,
        skipped: 0,
        currentFile: audioItems[0].file.name,
      });

      const baseOrder = Date.now() * 1000;
      const newlyAdded: Track[] = [];
      const updatedMap = new Map<string, Track>();
      const matchedExistingIds = new Set<string>();
      const seenIncomingRootSegments = new Set<string>();
      let allHaveFolder = true;
      let unchangedCount = 0;
      let errorCount = 0;

      for (let i = 0; i < audioItems.length; i++) {
        const { file, relativePath } = audioItems[i];
        const effectiveRelPath =
          relativePath ||
          (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          undefined;
        const { folderSegments, folderPath } =
          getFolderInfoFromRelativePath(effectiveRelPath);

        if (folderSegments.length > 0) {
          seenIncomingRootSegments.add(folderSegments[0]);
        } else {
          allHaveFolder = false;
        }

        setImportStatus((prev) => ({
          ...prev,
          processed: i + 1,
          currentFile: file.name,
        }));

        const pathKey = `${(folderPath || '').toLowerCase()}:::${file.name.toLowerCase()}`;
        const nameSizeKey = `${file.name.toLowerCase()}:::${file.size}`;
        const immediateSeg =
          folderSegments.length > 0
            ? folderSegments[folderSegments.length - 1].toLowerCase()
            : '';
        const folderFileKey = immediateSeg
          ? `${immediateSeg}:::${file.name.toLowerCase()}`
          : '';
        const candidateByPath = byPath.get(pathKey);
        const candidateByNameSize = byNameSize.get(nameSizeKey);
        const candidateByFolderFile = folderFileKey
          ? byFolderFile.get(folderFileKey) ?? undefined
          : undefined;
        const existingMatch =
          candidateByPath && !matchedExistingIds.has(candidateByPath.id)
            ? candidateByPath
            : candidateByNameSize && !matchedExistingIds.has(candidateByNameSize.id)
              ? candidateByNameSize
              : candidateByFolderFile &&
                  !matchedExistingIds.has(candidateByFolderFile.id)
                ? candidateByFolderFile
                : undefined;

        try {
          if (existingMatch) {
            matchedExistingIds.add(existingMatch.id);
            const needsUpdate =
              existingMatch.fileSize !== file.size ||
              existingMatch.fileLastModified !== file.lastModified ||
              (existingMatch.folderPath || '') !== (folderPath || '') ||
              existingMatch.duration <= 0;

            if (!needsUpdate) {
              unchangedCount++;
              continue;
            }

            const fresh = await extractTrackMetadata(file, {
              relativePath: effectiveRelPath,
              importOrder: baseOrder + i,
            });
            const updatedTrack: Track = {
              ...fresh,
              id: existingMatch.id,
              liked: existingMatch.liked,
              playCount: existingMatch.playCount,
              addedAt: existingMatch.addedAt,
            };
            await saveTrackWithBlob(updatedTrack, file);
            updatedMap.set(updatedTrack.id, updatedTrack);
          } else {
            const track = await extractTrackMetadata(file, {
              relativePath: effectiveRelPath,
              importOrder: baseOrder + i,
            });
            await saveTrackWithBlob(track, file);
            matchedExistingIds.add(track.id);
            newlyAdded.push(track);
          }
        } catch {
          errorCount++;
        }
      }

      // If user re-imported a full root folder that already existed, prune files removed/renamed inside that folder
      const removedIds = new Set<string>();
      const canSyncFolder =
        errorCount === 0 &&
        allHaveFolder &&
        seenIncomingRootSegments.size === 1 &&
        (source === 'folder' || source === 'drop');

      if (canSyncFolder) {
        const incomingRoot = Array.from(seenIncomingRootSegments)[0];
        const hadExistingInRoot = existingTracks.some(
          (t) => t.folderSegments?.[0] === incomingRoot
        );
        if (hadExistingInRoot) {
          for (const existing of existingTracks) {
            if (
              existing.folderSegments?.[0] === incomingRoot &&
              !matchedExistingIds.has(existing.id)
            ) {
              try {
                await deleteTrackRecord(existing.id);
                removedIds.add(existing.id);
              } catch {
                // ignore individual delete error
              }
            }
          }
        }
      }

      const hasAnyChanges =
        newlyAdded.length > 0 || updatedMap.size > 0 || removedIds.size > 0;

      if (hasAnyChanges) {
        const hadNoTracksBefore = existingTracks.length === 0;
        setTracks((prev) => {
          const kept = prev
            .filter((t) => !removedIds.has(t.id))
            .map((t) => updatedMap.get(t.id) ?? t);
          return [...kept, ...newlyAdded];
        });
        if (hadNoTracksBefore && newlyAdded.length > 0) {
          setSelectedStartupArtist(null);
          setStartupStep('pick-artist');
        }
      }

      if (currentTrackId && removedIds.has(currentTrackId)) {
        cancelFastForward();
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = '';
        }
        setIsPlaying(false);
        setCurrentTrackId(null);
        setActiveAlbumId(null);
        setCurrentTime(0);
        setDuration(0);
      } else if (currentTrackId && updatedMap.has(currentTrackId)) {
        const updatedCurrent = updatedMap.get(currentTrackId);
        if (updatedCurrent) {
          playTrackById(updatedCurrent, {
            startTime: currentTime,
            autoPlay: isPlaying,
          });
        }
      }

      setImportStatus({
        active: false,
        total: 0,
        processed: 0,
        added: newlyAdded.length,
        skipped: unchangedCount + errorCount,
        currentFile: '',
      });

      const summaryParts: string[] = [];
      if (newlyAdded.length > 0) {
        summaryParts.push(
          `${newlyAdded.length} ${newlyAdded.length === 1 ? 'añadida' : 'añadidas'}`
        );
      }
      if (updatedMap.size > 0) {
        summaryParts.push(
          `${updatedMap.size} ${updatedMap.size === 1 ? 'actualizada' : 'actualizadas'}`
        );
      }
      if (removedIds.size > 0) {
        summaryParts.push(
          `${removedIds.size} ${removedIds.size === 1 ? 'eliminada' : 'eliminadas'}`
        );
      }

      if (summaryParts.length > 0) {
        const errorSuffix =
          errorCount > 0 ? ` (${errorCount} con error de lectura)` : '';
        setNotice({
          type: 'success',
          message: `Biblioteca actualizada: ${summaryParts.join(', ')}${errorSuffix}.`,
        });
      } else if (errorCount > 0) {
        setNotice({
          type: 'error',
          message: `No se pudieron guardar ${errorCount} archivos por un error al leerlos o por espacio insuficiente.`,
        });
      } else if (unchangedCount > 0) {
        setNotice({
          type: 'success',
          message: 'Tu biblioteca ya está al día (sin cambios nuevos).',
        });
      }
    },
    [cancelFastForward, currentTime, currentTrackId, isPlaying, playTrackById]
  );

  // Android: selector de carpetas nativo. Copia los audios por lotes a la
  // caché de la app, los importa y borra la copia temporal.
  const pickFolder = useCallback(async () => {
    if (!Capacitor.isNativePlatform()) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const picked = await FolderPicker.pickFolder();
      const files = [...picked.files].sort((a, b) =>
        a.relativePath.localeCompare(b.relativePath, 'es', {
          numeric: true,
          sensitivity: 'base',
        })
      );
      if (files.length === 0) {
        setNotice({
          type: 'error',
          message: 'No se encontraron archivos de audio en esa carpeta.',
        });
        return;
      }
      const BATCH = 15;
      for (let i = 0; i < files.length; i += BATCH) {
        const items: FileWithPath[] = [];
        const cached: string[] = [];
        for (const f of files.slice(i, i + BATCH)) {
          try {
            const { path } = await FolderPicker.copyToCache({
              uri: f.uri,
              name: f.name,
            });
            cached.push(path);
            const res = await fetch(Capacitor.convertFileSrc(path));
            const blob = await res.blob();
            items.push({
              file: new File([blob], f.name, {
                type: blob.type || '',
                lastModified: f.lastModified,
              }),
              relativePath: f.relativePath,
            });
          } catch {
            // se omite el archivo que no se pudo leer
          }
        }
        if (items.length > 0) {
          await importAudioFiles(items, 'files');
        }
        await Promise.all(
          cached.map((p) => FolderPicker.removeCached({ path: p }).catch(() => {}))
        );
      }
      setNotice({
        type: 'success',
        message: `Importación terminada: ${files.length} archivos de audio encontrados.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/cancel/i.test(msg)) {
        setNotice({
          type: 'error',
          message: 'No se pudo leer la carpeta seleccionada.',
        });
      }
    }
  }, [importAudioFiles]);

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    source: 'files' | 'folder'
  ) => {
    const input = e.currentTarget;
    const files = Array.from(input.files || []);
    try {
      if (files.length > 0) {
        const sorted = [...files].sort((a, b) => {
          const pathA = a.webkitRelativePath || a.name;
          const pathB = b.webkitRelativePath || b.name;
          return pathA.localeCompare(pathB, 'es', {
            numeric: true,
            sensitivity: 'base',
          });
        });
        await importAudioFiles(
          sorted.map((file) => ({
            file,
            relativePath: file.webkitRelativePath || undefined,
          })),
          source
        );
      }
    } finally {
      input.value = '';
    }
  };

  // Drag & Drop handlers (only react to real OS file drops & never stay stuck)
  const dismissDragOverlay = useCallback(() => {
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
  }, []);

  useEffect(() => {
    const resetDrag = () => {
      dragCounterRef.current = 0;
      setIsDraggingOver(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') resetDrag();
    };
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('drop', resetDrag);
    window.addEventListener('blur', resetDrag);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('drop', resetDrag);
      window.removeEventListener('blur', resetDrag);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const hasFileDrag = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleDragEnter = (e: React.DragEvent) => {
    if (!hasFileDrag(e)) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!hasFileDrag(e)) return;
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingOver(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!hasFileDrag(e)) return;
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dismissDragOverlay();
    if (!hasFileDrag(e)) return;
    const items = await collectFilesFromDataTransfer(e.dataTransfer);
    if (items.length > 0) {
      await importAudioFiles(items, 'drop');
    }
  };

  const handleClearLibrary = async () => {
    cancelFastForward();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setIsPlaying(false);
    setCurrentSide('A');
    setIsSideAEnded(false);
    setIsAlbumEnded(false);
    setCurrentTrackId(null);
    setActiveAlbumId(null);
    setSelectedAlbumId(undefined);
    setCurrentTime(0);
    setDuration(0);
    setTracks([]);
    setQueue([]);
    setStartupStep('welcome');
    setSelectedStartupArtist(null);
    setClearModalOpen(false);
    await clearAllLibrary().catch(() => {});
  };

  const handlePlayCurrentSide = useCallback(
    (autoPlay = true) => {
      if (activeSideTracks.length === 0 || !selectedAlbum) return;
      cancelFastForward();
      setIsSideAEnded(false);
      setIsAlbumEnded(false);
      playTrackById(activeSideTracks[0], {
        contextTracks: activeSideTracks,
        albumId: selectedAlbum.id,
        autoPlay,
      });
    },
    [activeSideTracks, cancelFastForward, playTrackById, selectedAlbum]
  );

  const handleFlipSide = useCallback(() => {
    ensureAudioGraph();
    if (audioCtxRef.current) {
      playDiscFlipClickSound(audioCtxRef.current);
    }
    if (selectedSides.availableSides.length <= 1) return;
    cancelFastForward();

    // Toggle between A<->B on LP 1, C<->D on LP 2, or E<->F on LP 3
    const lpPairs: [VinylSideId, VinylSideId][] = [
      ['A', 'B'],
      ['C', 'D'],
      ['E', 'F'],
    ];
    let nextSide: VinylSideId | null = null;
    for (const [s1, s2] of lpPairs) {
      if (currentSide === s1 && selectedSides.sidesMap[s2].length > 0) {
        nextSide = s2;
        break;
      }
      if (currentSide === s2 && selectedSides.sidesMap[s1].length > 0) {
        nextSide = s1;
        break;
      }
    }

    if (!nextSide) return;
    const nextSideTracks = selectedSides.sidesMap[nextSide];
    if (!nextSideTracks || nextSideTracks.length === 0) return;
    setCurrentSide(nextSide);
    setIsSideAEnded(false);
    setIsAlbumEnded(false);
    setQueue(nextSideTracks);
    playTrackById(nextSideTracks[0], {
      contextTracks: nextSideTracks,
      albumId: selectedAlbum?.id,
      startTime: 0,
      autoPlay: false,
    });
  }, [
    cancelFastForward,
    currentSide,
    ensureAudioGraph,
    playTrackById,
    selectedAlbum,
    selectedSides,
  ]);

  const handleSelectLPSide = useCallback(
    (side: VinylSideId) => {
      if (isPlaying) return;
      const targetTracks = selectedSides.sidesMap[side];
      if (!targetTracks || targetTracks.length === 0) return;
      cancelFastForward();
      setCurrentSide(side);
      setIsSideAEnded(false);
      setIsAlbumEnded(false);
      setQueue(targetTracks);
    },
    [cancelFastForward, isPlaying, selectedSides.sidesMap]
  );

  const handleSwitchDisc = useCallback(() => {
    if (!selectedSides.isDoubleLP) return;
    const lpPairs: [VinylSideId, VinylSideId][] = [
      ['A', 'B'],
      ['C', 'D'],
      ['E', 'F'],
    ];
    const activeLPs = lpPairs
      .map((pair) => pair.filter((s) => selectedSides.sidesMap[s].length > 0))
      .filter((sides) => sides.length > 0);
    if (activeLPs.length < 2) return;

    ensureAudioGraph();
    if (audioCtxRef.current) {
      playPlatterDiscCrackSound(audioCtxRef.current, 'place');
    }
    cancelFastForward();

    const curLpIdx = activeLPs.findIndex((sides) => sides.includes(currentSide));
    const nextLpIdx = curLpIdx >= 0 ? (curLpIdx + 1) % activeLPs.length : 0;
    const nextSide = activeLPs[nextLpIdx][0];
    const nextSideTracks = selectedSides.sidesMap[nextSide];
    if (!nextSideTracks || nextSideTracks.length === 0) return;

    setCurrentSide(nextSide);
    setIsSideAEnded(false);
    setIsAlbumEnded(false);
    setQueue(nextSideTracks);
    playTrackById(nextSideTracks[0], {
      contextTracks: nextSideTracks,
      albumId: selectedAlbum?.id,
      startTime: 0,
      autoPlay: false,
    });
  }, [
    cancelFastForward,
    currentSide,
    ensureAudioGraph,
    playTrackById,
    selectedAlbum,
    selectedSides,
  ]);

  const handleChangeEqBand = useCallback((index: number, value: number) => {
    setEqGains((prev) => {
      const next = [...prev] as [number, number, number, number, number];
      next[index] = value;
      return next;
    });
  }, []);

  const handlePauseAudio = useCallback(() => {
    cancelFastForward();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, [cancelFastForward]);

  const handleResumeAudio = useCallback(async () => {
    if (
      !audioRef.current ||
      !currentTrack ||
      isAlbumEnded ||
      isSideAEnded
    ) {
      return;
    }
    ensureAudioGraph();
    try {
      applySpeedToAudioElement(audioRef.current, playbackSpeedRef.current);
      await audioRef.current.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [currentTrack, ensureAudioGraph, isAlbumEnded, isSideAEnded]);

  // Continuous scrubbing across song boundaries on the active vinyl side
  const handleScrubDelta = useCallback(
    (deltaSeconds: number) => {
      const audio = audioRef.current;
      if (!audio || !currentTrack || scrubTransitioningRef.current) return;

      if ((isAlbumEnded || isSideAEnded) && deltaSeconds < 0) {
        setIsAlbumEnded(false);
        setIsSideAEnded(false);
      }

      const maxDur = Number.isFinite(audio.duration)
        ? audio.duration
        : currentTrack.duration || duration;
      if (!maxDur || maxDur <= 0) return;

      const rawNext = audio.currentTime + deltaSeconds;
      const idx = queue.findIndex((t) => t.id === currentTrack.id);

      if (rawNext >= maxDur) {
        if (idx >= 0 && idx + 1 < queue.length) {
          scrubTransitioningRef.current = true;
          const overflow = Math.max(0.1, rawNext - maxDur);
          playTrackById(queue[idx + 1], {
            startTime: overflow,
            autoPlay: isPlaying,
          }).finally(() => {
            scrubTransitioningRef.current = false;
          });
        } else {
          audio.currentTime = Math.max(0, maxDur - 0.1);
          setCurrentTime(audio.currentTime);
        }
        return;
      }

      if (rawNext < 0) {
        if (idx > 0) {
          scrubTransitioningRef.current = true;
          const prevTrack = queue[idx - 1];
          const prevDur = prevTrack.duration || 180;
          const targetStart = Math.max(0, prevDur + rawNext - 0.5);
          playTrackById(prevTrack, {
            startTime: targetStart,
            autoPlay: isPlaying,
          }).finally(() => {
            scrubTransitioningRef.current = false;
          });
        } else {
          audio.currentTime = 0;
          setCurrentTime(0);
        }
        return;
      }

      audio.currentTime = rawNext;
      setCurrentTime(rawNext);
    },
    [currentTrack, duration, isAlbumEnded, isPlaying, isSideAEnded, playTrackById, queue]
  );

  // Seek across active vinyl side timeline when dropping yellow needle manually on a groove
  const handleSeekSideFraction = useCallback(
    (fraction: number) => {
      if (activeSideTracks.length === 0) return;
      const totalDur = activeSideTracks.reduce(
        (s, t) => s + (t.duration || 0),
        0
      );
      if (totalDur <= 0) return;

      setIsSideAEnded(false);
      setIsAlbumEnded(false);

      let remaining = fraction * totalDur;
      for (const t of activeSideTracks) {
        const td = t.duration || 0;
        if (remaining <= td || t === activeSideTracks[activeSideTracks.length - 1]) {
          playTrackById(t, {
            contextTracks: activeSideTracks,
            albumId: selectedAlbum?.id,
            startTime: Math.min(td, Math.max(0, remaining)),
            autoPlay: isPlaying,
          });
          return;
        }
        remaining -= td;
      }
    },
    [activeSideTracks, isPlaying, playTrackById, selectedAlbum]
  );

  const handleUnloadDisc = useCallback(() => {
    cancelFastForward();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setIsPlaying(false);
    setIsSideAEnded(false);
    setIsAlbumEnded(false);
    setCurrentTrackId(null);
    setActiveAlbumId(null);
    setCurrentTime(0);
    setDuration(0);
    setQueue([]);
  }, [cancelFastForward]);

  const handleBreakDisc = useCallback(() => {
    ensureAudioGraph();
    playDiscShatterSound(audioCtxRef.current ?? undefined);
    handleUnloadDisc();
  }, [ensureAudioGraph, handleUnloadDisc]);

  const handleTrashDropSound = useCallback(() => {
    ensureAudioGraph();
    if (audioCtxRef.current) {
      playTrashDropSound(audioCtxRef.current);
    }
  }, [ensureAudioGraph]);

  const handleReplaceBrokenDisc = useCallback(() => {
    ensureAudioGraph();
    if (audioCtxRef.current) {
      playFreshDiscSeatSound(audioCtxRef.current);
    }
    setCurrentSide('A');
    setIsSideAEnded(false);
    setIsAlbumEnded(false);
  }, [ensureAudioGraph]);

  const handleDiscSleeveSound = useCallback(() => {
    ensureAudioGraph();
    playDiscSleeveSound(audioCtxRef.current ?? undefined);
  }, [ensureAudioGraph]);

  const handleDismissAlbum = useCallback((expectedAlbumId?: string) => {
    setSelectedAlbumId((prev) => {
      if (expectedAlbumId && prev !== expectedAlbumId) return prev;
      return null;
    });
  }, []);

  const handlePlatterCrackSound = useCallback(
    (action: 'place' | 'remove') => {
      ensureAudioGraph();
      if (audioCtxRef.current) {
        playPlatterDiscCrackSound(audioCtxRef.current, action);
      }
    },
    [ensureAudioGraph]
  );

  const handleSleeveBreezeSound = useCallback(() => {
    ensureAudioGraph();
    if (audioCtxRef.current) {
      playSleeveBreezeSound(audioCtxRef.current);
    }
  }, [ensureAudioGraph]);

  const handleButtonClickSound = useCallback(() => {
    ensureAudioGraph();
    if (audioCtxRef.current) {
      playTurntableButtonClickSound(audioCtxRef.current);
    }
  }, [ensureAudioGraph]);

  const handleBrushSweepSound = useCallback(() => {
    ensureAudioGraph();
    if (audioCtxRef.current) {
      playCarbonBrushSweepSound(audioCtxRef.current);
    }
  }, [ensureAudioGraph]);

  const handleFinishDustGame = useCallback(() => {
    const targetId = activeAlbumId || selectedAlbum?.id;
    if (targetId) {
      setDustMap((prev) => {
        const nextMap = { ...prev, [targetId]: 0 };
        saveAlbumDustMap(nextMap);
        return nextMap;
      });
    }
    setCleaningGameOpen(false);
    setNotice({
      type: 'success',
      message: '¡Vinilo limpio! Baja la aguja para seguir escuchando.',
    });
  }, [activeAlbumId, selectedAlbum?.id]);

  const handleUpdatePressing = useCallback(
    (albumId: string, lpNumber: 1 | 2 | 3, config: VinylPressingConfig) => {
      const key = getLpPressingKey(albumId, lpNumber);
      setPressingsMap((prev) => {
        const next = { ...prev, [key]: config };
        saveAlbumPressingsMap(next);
        return next;
      });
    },
    []
  );

  const getPressingForAlbumLp = useCallback(
    (albumId: string, lpNumber: 1 | 2 | 3) =>
      getAlbumLpPressing(pressingsMap, albumId, lpNumber),
    [pressingsMap]
  );

  const customizerAlbum = customizerAlbumId
    ? nodeById.get(customizerAlbumId) || selectedAlbum || null
    : null;

  const customizerLpCount = useMemo(() => {
    if (!customizerAlbum) return 1;
    if (selectedAlbum && customizerAlbum.id === selectedAlbum.id) {
      return selectedSides.lpCount;
    }
    const albTracks = getVinylTracks(customizerAlbum);
    const lookupKey = getVinylLookupCacheKey(
      customizerAlbum.artist,
      customizerAlbum.name
    );
    return splitAlbumSides(
      customizerAlbum.name,
      albTracks,
      vinylLookupMap[lookupKey] ?? null
    ).lpCount;
  }, [customizerAlbum, selectedAlbum, selectedSides.lpCount, vinylLookupMap]);

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="relative min-h-[100dvh] w-full overflow-x-clip flex flex-col bg-[#cfb491] dark:bg-[#11100E] text-[#1C140D] dark:text-[#F5F1EA] transition-colors"
    >
      {/* Subtle sunlit plaster & matte wall listening-room backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse at 50% 0%, rgba(200,157,102,0.16), transparent 62%), repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.015) 0px, rgba(0,0,0,0.02) 1px, transparent 2px)',
          backgroundSize: '100% 100%, 4px 4px',
        }}
      />

      {/* Hidden native audio & file inputs */}
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          if (scrubMode !== 'none') return;
          handleNextImmediate();
        }}
        onPause={() => {
          if (scrubMode === 'none') {
            setIsPlaying(false);
          }
        }}
        onPlay={() => setIsPlaying(true)}
      />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.webm,.aiff"
        onChange={(e) => handleFileInputChange(e, 'files')}
        className="hidden"
      />

      <input
        ref={(el) => {
          if (el) {
            el.setAttribute('webkitdirectory', '');
            el.setAttribute('directory', '');
          }
          folderInputRef.current = el;
        }}
        type="file"
        multiple
        onChange={(e) => handleFileInputChange(e, 'folder')}
        className="hidden"
      />

      {/* Drag & Drop Overlay (dismissible via button, backdrop click, or Escape) */}
      {isDraggingOver && tracks.length > 0 && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) dismissDragOverlay();
          }}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          role="dialog"
          aria-modal="true"
          aria-label="Soltar carpetas de álbumes"
          className="fixed inset-0 z-50 bg-[#11100E]/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 pointer-events-auto"
        >
          <div className="relative max-w-md w-full rounded-xl border-2 border-dashed border-rose-500 bg-[#1B1815] p-6 sm:p-8 text-center space-y-3 shadow-2xl">
            <button
              type="button"
              onClick={dismissDragOverlay}
              aria-label="Salir de soltar carpetas"
              className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-white/15 bg-black/40 text-xs font-medium text-[#D6CFC5] hover:text-white hover:border-white/35 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
            <Upload className="w-8 h-8 mx-auto text-rose-500" />
            <p className="font-display text-lg font-semibold text-[#F5F1EA]">
              Suelta tus carpetas de álbumes aquí
            </p>
            <p className="text-xs text-[#A39A8E]">
              Se añadirán respetando el orden de tus carpetas y pistas
            </p>
          </div>
        </div>
      )}

      {/* Import Progress Banner */}
      {importStatus.active && (
        <div className="relative z-10 px-4 sm:px-6 lg:px-8 py-2.5 border-b border-[#1C1917]/10 dark:border-white/10 bg-rose-500/8">
          <div className="max-w-7xl mx-auto space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#1C1917] dark:text-[#F5F1EA] truncate">
                Importando: {importStatus.currentFile}
              </span>
              <span className="font-mono tabular-nums text-[#6B635B] dark:text-[#A39A8E] shrink-0">
                {importStatus.processed} / {importStatus.total}
              </span>
            </div>
            <div className="w-full h-1 bg-[#1C1917]/10 dark:bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-[width] duration-150"
                style={{
                  width: `${Math.round(
                    (importStatus.processed / Math.max(1, importStatus.total)) *
                      100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Notice Banner */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className={`relative z-10 px-4 sm:px-6 lg:px-8 py-2.5 border-b border-[#1C1917]/10 dark:border-white/10 text-xs ${
              notice.type === 'error'
                ? 'bg-rose-500/10 text-rose-800 dark:text-rose-300'
                : 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-300'
            }`}
          >
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {notice.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{notice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Cerrar aviso"
                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content: Empty Import Screen OR Pure Standalone Turntable */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-3 md:px-4 lg:px-8 py-4 sm:py-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-7xl mx-auto">
          {loadingLibrary ? (
            <div className="max-w-xl mx-auto h-72 rounded-2xl bg-[#1C1917]/10 dark:bg-white/[0.04] animate-pulse" />
          ) : tracks.length === 0 || flatOrderedAlbums.length === 0 ? (
            <EmptyLibrary
              onPickFiles={() => {
                dismissDragOverlay();
                fileInputRef.current?.click();
              }}
              onPickFolder={() => {
                dismissDragOverlay();
                pickFolder();
              }}
              onOpenTutorial={() => setTutorialOpen(true)}
              isDraggingOver={isDraggingOver}
            />
          ) : startupStep !== 'player' ? (
            <AnimatePresence mode="wait">
              <StartupFlow
                step={startupStep}
                albums={flatOrderedAlbums}
                totalTracks={tracks.length}
                selectedArtist={selectedStartupArtist}
                onStart={() => setStartupStep('pick-artist')}
                onBackToWelcome={() => setStartupStep('welcome')}
                onSelectArtist={(artistName) => {
                  setSelectedStartupArtist(artistName);
                  setStartupStep('pick-album');
                }}
                onBackToArtists={() => setStartupStep('pick-artist')}
                onSelectAlbum={(albumId) => {
                  setCurrentSide('A');
                  setIsSideAEnded(false);
                  setIsAlbumEnded(false);
                  setSelectedAlbumId(albumId);
                  setStartupStep('player');
                }}
                onPickFolder={() => {
                  dismissDragOverlay();
                  pickFolder();
                }}
                onPickFiles={() => {
                  dismissDragOverlay();
                  fileInputRef.current?.click();
                }}
                onOpenTutorial={() => setTutorialOpen(true)}
              />
            </AnimatePresence>
          ) : (
            <VinylTurntable
              album={selectedAlbum ?? null}
              allAlbums={flatOrderedAlbums}
              activeAlbumId={activeAlbumId}
              activeSideTracks={activeSideTracks}
              currentSide={currentSide}
              hasTwoSides={selectedSides.hasTwoSides}
              isDoubleLP={selectedSides.isDoubleLP}
              lpCount={selectedSides.lpCount}
              availableSides={selectedSides.availableSides}
              sidesMap={selectedSides.sidesMap}
              lpMenuOpenSignal={lpMenuOpenSignal}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              scrubMode={scrubMode}
              isSideAEnded={isSideAEnded}
              isAlbumEnded={isAlbumEnded}
              autoChanger={autoChanger}
              autoTurnSignal={autoTurnSignal}
              repeatTrack={repeatTrack}
              repeatLoopSignal={repeatLoopSignal}
              dustLiftSignal={dustLiftSignal}
              isDistortingDust={isDistortingDust}
              playbackSpeed={playbackSpeed}
              lpPressings={selectedLpPressings}
              sideProgress={sideProgress}
              volume={volume}
              isMuted={isMuted}
              eqGains={eqGains}
              pitchSemitones={pitchSemitones}
              spectrumBars={spectrumBars}
              theme={theme}
              onToggleTheme={() =>
                setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
              }
              onPickFiles={() => {
                dismissDragOverlay();
                fileInputRef.current?.click();
              }}
              onPickFolder={() => {
                dismissDragOverlay();
                pickFolder();
              }}
              onRequestClearLibrary={() => setClearModalOpen(true)}
              onPlayCurrentSide={handlePlayCurrentSide}
              onPauseAudio={handlePauseAudio}
              onResumeAudio={handleResumeAudio}
              onPrevScrub={handlePrevScrub}
              onNextFastForward={handleNextFastForward}
              onRewindAlbumToStart={handleRewindAlbumToStart}
              onFlipSide={handleFlipSide}
              onSwitchDisc={handleSwitchDisc}
              onSelectLPSide={handleSelectLPSide}
              onToggleAutoChanger={() => {
                setAutoChanger((prev) => {
                  const next = !prev;
                  if (next && isSideAEnded) {
                    window.setTimeout(() => {
                      handleEndOfCurrentSide(duration, true);
                    }, 0);
                  }
                  return next;
                });
              }}
              onToggleRepeatTrack={() => setRepeatTrack((prev) => !prev)}
              onChangeSpeed={(val) => setPlaybackSpeed(clampPlaybackSpeed(val))}
              onChangePitch={(val) =>
                setPitchSemitones(Math.min(12, Math.max(-12, Number(val.toFixed(1)))))
              }
              onOpenCustomizer={(lpNumber = 1) => {
                if (selectedAlbum) {
                  setCustomizerInitialLp(lpNumber);
                  setCustomizerAlbumId(selectedAlbum.id);
                }
              }}
              onOpenTutorial={() => setTutorialOpen(true)}
              onScrubDelta={handleScrubDelta}
              onSeekSideFraction={handleSeekSideFraction}
              onVolumeChange={(val) => {
                setVolume(val);
                if (val > 0 && isMuted) setIsMuted(false);
              }}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              onChangeEqBand={handleChangeEqBand}
              onApplyEqPreset={(gains) => setEqGains(gains)}
              onSelectAlbumFromDrawer={(albumId) => {
                setCurrentSide('A');
                setIsSideAEnded(false);
                setIsAlbumEnded(false);
                setSelectedAlbumId(albumId);
                const targetNode = nodeById.get(albumId);
                if (targetNode) {
                  const targetTracks = getVinylTracks(targetNode);
                  const lookupKey = getVinylLookupCacheKey(
                    targetNode.artist,
                    targetNode.name
                  );
                  const targetSides = splitAlbumSides(
                    targetNode.name,
                    targetTracks,
                    vinylLookupMap[lookupKey] ?? null
                  );
                  if (targetSides.lpCount >= 2) {
                    pendingAutoOpenLpMenuAlbumRef.current = null;
                    setLpMenuOpenSignal((prev) => prev + 1);
                  } else {
                    pendingAutoOpenLpMenuAlbumRef.current = albumId;
                  }
                }
              }}
              onUnloadDisc={handleUnloadDisc}
              onBreakDisc={handleBreakDisc}
              onTrashDropSound={handleTrashDropSound}
              onReplaceBrokenDisc={handleReplaceBrokenDisc}
              onDiscSleeveSound={handleDiscSleeveSound}
              onDismissAlbum={handleDismissAlbum}
              onPlatterCrackSound={handlePlatterCrackSound}
              onSleeveBreezeSound={handleSleeveBreezeSound}
              onButtonClickSound={handleButtonClickSound}
            />
          )}
        </div>
      </main>

      {/* Vinyl Pressing Color Customizer (6 editions independently per LP) */}
      <VinylCustomizerModal
        open={Boolean(customizerAlbum)}
        album={customizerAlbum}
        lpCount={customizerLpCount}
        initialLpNumber={customizerInitialLp}
        getPressingForLp={getPressingForAlbumLp}
        onClose={() => setCustomizerAlbumId(null)}
        onUpdatePressing={handleUpdatePressing}
        onButtonClickSound={handleButtonClickSound}
      />

      {/* Dirty Vinyl Cleaning Minigame (triggered after 10s distortion & arm lift) */}
      <DustCleaningGameModal
        open={cleaningGameOpen}
        album={selectedAlbum ?? null}
        pressing={activeSidePressing}
        onBrushSweepSound={handleBrushSweepSound}
        onCleanComplete={handleFinishDustGame}
      />

      <ConfirmClearModal
        open={clearModalOpen}
        tracksCount={tracks.length}
        onCancel={() => setClearModalOpen(false)}
        onConfirm={handleClearLibrary}
      />

      <TutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onButtonClickSound={handleButtonClickSound}
      />

      <div className="hidden md:block fixed top-3 right-3 z-40">
        <PWAInstallButton compact />
      </div>
      <OfflineIndicator />
    </div>
  );
}
