import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import { AlbumNode } from '../lib/albumTree';
import { VinylPressingConfig } from '../types/music';
import { DEFAULT_PRESSING } from '../lib/albumPrefs';

interface DustCleaningGameModalProps {
  open: boolean;
  album: AlbumNode | null;
  pressing: VinylPressingConfig;
  onBrushSweepSound: () => void;
  onCleanComplete: () => void;
}

const CANVAS_SIZE = 340;
const CENTER = CANVAS_SIZE / 2;
const INNER_LABEL_RADIUS = 56;
const OUTER_DISC_RADIUS = 166;

export const DustCleaningGameModal: React.FC<DustCleaningGameModalProps> = ({
  open,
  album,
  pressing,
  onBrushSweepSound,
  onCleanComplete,
}) => {
  const [cleanPct, setCleanPct] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const brushRef = useRef<HTMLDivElement | null>(null);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastSoundAtRef = useRef(0);
  const strokeCounterRef = useRef(0);
  const completedRef = useRef(false);

  // Draw realistic dust smudges & specks onto the canvas inside the vinyl ring
  const seedDustLayer = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    ctx.save();
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, OUTER_DISC_RADIUS, 0, Math.PI * 2);
    ctx.arc(CENTER, CENTER, INNER_LABEL_RADIUS, 0, Math.PI * 2, true);
    ctx.clip();

    // Soft smoky dust haze across grooves
    ctx.fillStyle = 'rgba(215, 222, 232, 0.36)';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Cloudy dust patches
    for (let i = 0; i < 42; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r =
        INNER_LABEL_RADIUS +
        10 +
        Math.random() * (OUTER_DISC_RADIUS - INNER_LABEL_RADIUS - 20);
      const x = CENTER + Math.cos(angle) * r;
      const y = CENTER + Math.sin(angle) * r;
      const radius = 14 + Math.random() * 24;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, radius);
      grad.addColorStop(0, 'rgba(236, 240, 247, 0.68)');
      grad.addColorStop(1, 'rgba(220, 226, 235, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp visible dust specks & lint fibers
    for (let i = 0; i < 240; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r =
        INNER_LABEL_RADIUS +
        4 +
        Math.random() * (OUTER_DISC_RADIUS - INNER_LABEL_RADIUS - 8);
      const x = CENTER + Math.cos(angle) * r;
      const y = CENTER + Math.sin(angle) * r;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(248, 250, 252, 0.85)' : 'rgba(203, 213, 225, 0.72)';
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + Math.random() * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    setCleanPct(0);
    setIsCompleted(false);
    completedRef.current = false;
    lastPosRef.current = null;
    strokeCounterRef.current = 0;
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => seedDustLayer());
    return () => cancelAnimationFrame(raf);
  }, [open, seedDustLayer]);

  // Measure remaining opaque dust pixels across sampled grid inside the disc ring
  const measureCleanProgress = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || completedRef.current) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const img = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;
    let totalSamples = 0;
    let cleanSamples = 0;
    const step = 6;

    for (let y = 0; y < CANVAS_SIZE; y += step) {
      for (let x = 0; x < CANVAS_SIZE; x += step) {
        const dist = Math.hypot(x - CENTER, y - CENTER);
        if (dist >= INNER_LABEL_RADIUS + 4 && dist <= OUTER_DISC_RADIUS - 4) {
          totalSamples++;
          const alpha = img[(y * CANVAS_SIZE + x) * 4 + 3];
          if (alpha < 28) {
            cleanSamples++;
          }
        }
      }
    }

    if (totalSamples === 0) return;
    const pct = Math.min(100, Math.round((cleanSamples / totalSamples) * 100));
    setCleanPct(pct);

    if (pct >= 94) {
      completedRef.current = true;
      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      setCleanPct(100);
      setIsCompleted(true);
    }
  }, []);

  // Direct 60fps pointer tracking with zero React re-renders per pixel
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const rect = stage.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;

    // Position the carbon brush directly on DOM node so it chases every movement without lag
    if (brushRef.current) {
      brushRef.current.style.opacity = '1';
      brushRef.current.style.transform = `translate3d(${relX}px, ${relY}px, 0) translate(-50%, -50%) rotate(-24deg)`;
    }

    if (completedRef.current) return;

    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;
    const cx = relX * scaleX;
    const cy = relY * scaleY;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const prev = lastPosRef.current ?? { x: cx, y: cy };
    const dist = Math.hypot(cx - prev.x, cy - prev.y);

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 54;
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Soft radial feather at tip
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,1)';
    ctx.fill();
    ctx.restore();

    lastPosRef.current = { x: cx, y: cy };

    if (dist >= 10) {
      const now = performance.now();
      if (now - lastSoundAtRef.current >= 120) {
        lastSoundAtRef.current = now;
        onBrushSweepSound();
      }
      strokeCounterRef.current += 1;
      if (strokeCounterRef.current % 5 === 0) {
        measureCleanProgress();
      }
    }
  };

  if (!open || !album) return null;

  const style = (pressing ?? DEFAULT_PRESSING).style;
  const discBg =
    style === 'gold'
      ? 'conic-gradient(from 40deg, #b45309 0deg, #fcd34d 90deg, #d97706 180deg, #fef08a 270deg, #b45309 360deg)'
      : style === 'neon'
        ? 'radial-gradient(circle at center, #064e3b 0%, #090d16 58%, #22d3ee 100%)'
        : style === 'splatter'
          ? 'radial-gradient(circle at 26% 28%, rgba(244,63,94,0.75) 0%, transparent 56%), radial-gradient(circle at 76% 30%, rgba(251,191,36,0.72) 0%, transparent 54%), radial-gradient(circle at 72% 76%, rgba(56,189,248,0.75) 0%, transparent 56%), radial-gradient(circle at 26% 74%, rgba(168,85,247,0.75) 0%, transparent 56%), #14161c'
          : style === 'transparent'
            ? 'repeating-radial-gradient(circle at center, rgba(148,163,184,0.35) 0px, rgba(15,23,42,0.55) 2px, rgba(226,232,240,0.28) 3px)'
            : 'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #191d27 3px)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        role="dialog"
        aria-modal="true"
        aria-label="Limpieza del vinilo"
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-amber-500/30 bg-[#12151D] text-slate-100 shadow-[0_32px_90px_-15px_rgba(0,0,0,0.9)] p-4 sm:p-6 space-y-4 sm:space-y-5"
      >
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Mantenimiento del vinilo</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-white">
            {isCompleted
              ? '¡Disco limpio y listo!'
              : 'El disco acumuló polvo por el uso'}
          </h3>
          <p className="text-xs text-slate-400">
            {isCompleted
              ? 'El audio cristalino ha sido restaurado.'
              : 'Mueve el cepillo por todo el vinilo para limpiarlo.'}
          </p>
        </div>

        {/* Cleaning Progress Bar (ONLY shown here inside the game) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-400">Limpieza del surco</span>
            <span className={isCompleted ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
              {cleanPct}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/50 border border-white/10 overflow-hidden">
            <div
              className={`h-full transition-[width] duration-100 ${
                isCompleted ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${cleanPct}%` }}
            />
          </div>
        </div>

        {/* Interactive Smooth Dust Canvas Disc */}
        <div className="flex justify-center">
          <div
            ref={stageRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handlePointerMove(e);
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              lastPosRef.current = null;
            }}
            onPointerEnter={handlePointerMove}
            onPointerLeave={() => {
              lastPosRef.current = null;
              if (brushRef.current) {
                brushRef.current.style.opacity = '0';
              }
            }}
            className="relative w-[min(17.5rem,calc(100vw-3.5rem))] aspect-square sm:w-[340px] sm:h-[340px] rounded-full select-none touch-none cursor-none overflow-hidden shadow-2xl border-2 border-white/10"
            style={{ background: discBg }}
          >
            {style === 'picture' && album.coverArt && (
              <img
                src={album.coverArt}
                alt={album.name}
                referrerPolicy="no-referrer"
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
              />
            )}

            {/* Grooves Overlay */}
            <div
              className="absolute inset-0 rounded-full pointer-events-none"
              style={{
                background:
                  'repeating-radial-gradient(circle at center, transparent 0px, rgba(0,0,0,0.28) 2px, transparent 4px)',
              }}
            />

            {/* Center Label */}
            <div className="absolute inset-[33%] rounded-full overflow-hidden border-2 border-neutral-800 bg-slate-900 flex items-center justify-center pointer-events-none z-10">
              {album.coverArt ? (
                <img
                  src={album.coverArt}
                  alt={album.name}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[10px] font-display font-bold text-white/85 px-2 text-center line-clamp-2">
                  {album.name}
                </span>
              )}
              <div className="absolute w-3 h-3 rounded-full bg-neutral-200 border border-black/60" />
            </div>

            {/* Interactive Dust Canvas */}
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
            />

            {/* Zero-lag Carbon Fiber Brush following pointer */}
            <div
              ref={brushRef}
              aria-hidden="true"
              style={{ opacity: 0, left: 0, top: 0 }}
              className="pointer-events-none absolute z-30 w-28 h-8 rounded-sm bg-gradient-to-b from-slate-200 via-slate-400 to-slate-500 border border-black/50 shadow-2xl flex flex-col justify-end overflow-hidden will-change-transform"
            >
              <div className="h-3 w-full bg-gradient-to-r from-neutral-950 via-neutral-700 to-neutral-950 border-t border-black/40" />
            </div>
          </div>
        </div>

        {/* Finish Action */}
        <button
          type="button"
          disabled={!isCompleted}
          onClick={onCleanComplete}
          className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all ${
            isCompleted
              ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 cursor-pointer shadow-lg'
              : 'bg-white/5 text-slate-500 cursor-not-allowed'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {isCompleted
              ? 'Volver al tocadiscos'
              : 'Limpia todo el polvo para continuar'}
          </span>
        </button>
      </motion.div>
    </div>
  );
};
