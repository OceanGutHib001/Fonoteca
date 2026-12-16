import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Minus,
  Plus,
} from 'lucide-react';

export interface ShelfLayoutConfig {
  cols: number; // 1..6 discs horizontally per shelf
  rows: number | 'all'; // 1..6 shelves per page or 'all' vertical scroll
}

export const SHELF_LAYOUT_STORAGE_KEY = 'fonoteca_shelf_layout_v2';

export const DEFAULT_SHELF_LAYOUT: ShelfLayoutConfig = {
  cols: 2,
  rows: 6,
};

const QUICK_LAYOUT_PRESETS: Array<{
  label: string;
  cols: number;
  rows: number | 'all';
}> = [
  { label: '1×1', cols: 1, rows: 1 },
  { label: '1×3', cols: 1, rows: 3 },
  { label: '2×3', cols: 2, rows: 3 },
  { label: '2×6', cols: 2, rows: 6 },
  { label: '3×4', cols: 3, rows: 4 },
  { label: '6×4', cols: 6, rows: 4 },
];

export function loadSavedShelfLayout(): ShelfLayoutConfig {
  try {
    const raw = window.localStorage.getItem(SHELF_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_SHELF_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<ShelfLayoutConfig>;
    const cols =
      typeof parsed.cols === 'number' && parsed.cols >= 1 && parsed.cols <= 6
        ? Math.round(parsed.cols)
        : DEFAULT_SHELF_LAYOUT.cols;
    const rows =
      parsed.rows === 'all'
        ? 'all'
        : typeof parsed.rows === 'number' && parsed.rows >= 1 && parsed.rows <= 6
          ? Math.round(parsed.rows)
          : DEFAULT_SHELF_LAYOUT.rows;
    return { cols, rows };
  } catch {
    return DEFAULT_SHELF_LAYOUT;
  }
}

export function saveShelfLayout(config: ShelfLayoutConfig): void {
  try {
    window.localStorage.setItem(
      SHELF_LAYOUT_STORAGE_KEY,
      JSON.stringify(config)
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function useShelfLayout(): [
  ShelfLayoutConfig,
  (next: ShelfLayoutConfig) => void,
] {
  const [layout, setLayoutState] = useState<ShelfLayoutConfig>(() =>
    loadSavedShelfLayout()
  );

  const setLayout = (next: ShelfLayoutConfig) => {
    const clampedCols = Math.min(6, Math.max(1, Math.round(next.cols)));
    const clampedRows =
      next.rows === 'all'
        ? 'all'
        : Math.min(6, Math.max(1, Math.round(next.rows)));
    const sanitized: ShelfLayoutConfig = {
      cols: clampedCols,
      rows: clampedRows,
    };
    setLayoutState(sanitized);
    saveShelfLayout(sanitized);
  };

  return [layout, setLayout];
}

interface ShelfLayoutSelectorProps {
  layout: ShelfLayoutConfig;
  onChange: (next: ShelfLayoutConfig) => void;
  onSound?: () => void;
}

export const ShelfLayoutSelector: React.FC<ShelfLayoutSelectorProps> = ({
  layout,
  onChange,
  onSound,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [open]);

  const currentLabel =
    layout.rows === 'all'
      ? `${layout.cols}×∞`
      : `${layout.cols}×${layout.rows}`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          onSound?.();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-label={`Elegir disposición de repisas (${currentLabel})`}
        title="Elegir columnas y filas de las repisas"
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          open
            ? 'border-amber-500/80 bg-amber-500/12 text-amber-700 dark:text-amber-300'
            : 'border-[#1C1917]/15 dark:border-white/15 text-[#1C1917] dark:text-[#F5F1EA] hover:border-[#1C1917]/35 dark:hover:border-white/30'
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
        <span className="tabular-nums">{currentLabel}</span>
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] sm:hidden z-40"
          />
          <div className="fixed left-1/2 -translate-x-1/2 top-16 w-[min(20rem,calc(100vw-1.5rem))] sm:translate-x-0 sm:left-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-72 rounded-xl border border-[#3E2A1C]/40 dark:border-white/15 bg-[#cfb491] dark:bg-[#191614] text-[#1C140D] dark:text-[#F5F1EA] shadow-2xl p-4 space-y-4 z-50">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold">
                Diseño de repisas
              </span>
              <span className="text-[11px] font-mono text-[#523F2D] dark:text-[#A39A8E] tabular-nums">
                {currentLabel}
              </span>
            </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-[#6B635B] dark:text-[#A39A8E]">
              Formatos rápidos
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {QUICK_LAYOUT_PRESETS.map((preset) => {
                const active =
                  layout.cols === preset.cols && layout.rows === preset.rows;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onSound?.();
                      onChange({ cols: preset.cols, rows: preset.rows });
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-[#1C1917]/12 dark:border-white/12 hover:border-rose-500/50 text-[#1C1917] dark:text-[#F5F1EA]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#1C1917]/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#6B635B] dark:text-[#A39A8E]">
                Discos por repisa
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={layout.cols <= 1}
                  onClick={() => {
                    onSound?.();
                    onChange({ ...layout, cols: Math.max(1, layout.cols - 1) });
                  }}
                  aria-label="Menos discos por repisa"
                  className="w-9 h-9 sm:w-7 sm:h-7 rounded-md border border-[#1C1917]/15 dark:border-white/15 flex items-center justify-center hover:border-rose-500/60 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-xs font-mono font-semibold tabular-nums">
                  {layout.cols}
                </span>
                <button
                  type="button"
                  disabled={layout.cols >= 6}
                  onClick={() => {
                    onSound?.();
                    onChange({ ...layout, cols: Math.min(6, layout.cols + 1) });
                  }}
                  aria-label="Más discos por repisa"
                  className="w-9 h-9 sm:w-7 sm:h-7 rounded-md border border-[#1C1917]/15 dark:border-white/15 flex items-center justify-center hover:border-rose-500/60 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#6B635B] dark:text-[#A39A8E]">
                Repisas verticales
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={layout.rows !== 'all' && layout.rows <= 1}
                  onClick={() => {
                    onSound?.();
                    const prevNum = layout.rows === 'all' ? 6 : layout.rows;
                    onChange({
                      ...layout,
                      rows: Math.max(1, prevNum - 1),
                    });
                  }}
                  aria-label="Menos repisas verticales"
                  className="w-9 h-9 sm:w-7 sm:h-7 rounded-md border border-[#1C1917]/15 dark:border-white/15 flex items-center justify-center hover:border-rose-500/60 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-xs font-mono font-semibold tabular-nums">
                  {layout.rows === 'all' ? '∞' : layout.rows}
                </span>
                <button
                  type="button"
                  disabled={layout.rows === 'all'}
                  onClick={() => {
                    onSound?.();
                    if (layout.rows === 'all') return;
                    const nextNum = layout.rows + 1;
                    onChange({
                      ...layout,
                      rows: nextNum > 6 ? 'all' : nextNum,
                    });
                  }}
                  aria-label="Más repisas verticales"
                  className="w-9 h-9 sm:w-7 sm:h-7 rounded-md border border-[#1C1917]/15 dark:border-white/15 flex items-center justify-center hover:border-rose-500/60 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSound?.();
                onChange({
                  ...layout,
                  rows: layout.rows === 'all' ? 4 : 'all',
                });
              }}
              className={`w-full py-2 sm:py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                layout.rows === 'all'
                  ? 'border-rose-500 bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : 'border-[#1C1917]/12 dark:border-white/12 text-[#6B635B] dark:text-[#A39A8E] hover:text-[#1C1917] dark:hover:text-[#F5F1EA]'
              }`}
            >
              {layout.rows === 'all'
                ? 'Mostrando toda la pared vertical'
                : 'Ver todas las repisas verticales'}
            </button>
          </div>
        </div>
        </>
      )}
    </div>
  );
};

interface PineWallShelfGridProps<T> {
  items: T[];
  layout: ShelfLayoutConfig;
  getKey: (item: T) => string;
  renderSleeve: (item: T, index: number) => React.ReactNode;
  renderCaption?: (item: T, index: number) => React.ReactNode;
  onSound?: () => void;
  onPageChange?: () => void;
}

export function PineWallShelfGrid<T>({
  items,
  layout,
  getKey,
  renderSleeve,
  renderCaption,
  onSound,
  onPageChange,
}: PineWallShelfGridProps<T>) {
  const [page, setPage] = useState(0);

  const pageSize =
    layout.rows === 'all' ? items.length || 1 : layout.cols * layout.rows;
  const totalPages =
    layout.rows === 'all' ? 1 : Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);

  useEffect(() => {
    setPage(0);
  }, [items.length, layout.cols, layout.rows]);

  const visibleItems =
    layout.rows === 'all'
      ? items
      : items.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const shelfRows: T[][] = [];
  for (let i = 0; i < visibleItems.length; i += layout.cols) {
    shelfRows.push(visibleItems.slice(i, i + layout.cols));
  }

  const widthClass =
    layout.cols === 1
      ? 'max-w-sm mx-auto'
      : layout.cols === 2
        ? 'max-w-xl mx-auto'
        : layout.cols === 3
          ? 'max-w-3xl mx-auto'
          : layout.cols === 4
            ? 'max-w-5xl mx-auto'
            : 'max-w-6xl mx-auto';

  return (
    <div className={`${widthClass} w-full space-y-9 sm:space-y-14`}>
      {/* Tactile Hi-Fi Dark Walnut Carpentry & Brushed Plaque CSS */}
      <style>{`
        .hifi-row-spotlight {
          background: radial-gradient(
            ellipse 80% 90% at 50% 48%,
            rgba(232, 182, 118, 0.22) 0%,
            rgba(182, 126, 68, 0.08) 52%,
            transparent 78%
          );
        }
        .dark .hifi-row-spotlight {
          background: radial-gradient(
            ellipse 82% 92% at 50% 48%,
            rgba(224, 170, 102, 0.14) 0%,
            rgba(148, 96, 46, 0.06) 52%,
            transparent 80%
          );
        }
        .walnut-dado-channel {
          background: linear-gradient(180deg, #160E09 0%, #0D0704 65%, #1D120B 100%);
          box-shadow:
            inset 0 5px 10px rgba(0, 0, 0, 0.92),
            inset 0 -2px 4px rgba(255, 200, 150, 0.08);
        }
        .walnut-top-bevel {
          background: linear-gradient(180deg, #6E4B32 0%, #563924 55%, #412918 100%);
          box-shadow:
            inset 0 1px 0 rgba(255, 224, 186, 0.36),
            inset 0 2px 3px rgba(255, 205, 150, 0.14),
            inset 0 -1px 0 rgba(0, 0, 0, 0.55);
        }
        .walnut-front-face {
          background-color: #2E1C11;
          background-image:
            linear-gradient(
              180deg,
              rgba(255, 205, 158, 0.13) 0%,
              rgba(46, 28, 17, 0.08) 28%,
              rgba(15, 8, 4, 0.58) 100%
            ),
            repeating-linear-gradient(
              90deg,
              rgba(18, 9, 4, 0.26) 0px,
              rgba(92, 58, 34, 0.16) 14px,
              rgba(24, 13, 6, 0.28) 29px,
              rgba(76, 46, 26, 0.14) 47px,
              rgba(14, 7, 3, 0.3) 64px
            ),
            radial-gradient(ellipse 140% 60% at 30% 45%, rgba(126, 82, 48, 0.26), transparent 65%),
            radial-gradient(ellipse 110% 70% at 75% 65%, rgba(22, 11, 5, 0.42), transparent 60%);
          box-shadow:
            inset 0 1px 1px rgba(255, 214, 172, 0.16),
            inset 0 -3px 5px rgba(0, 0, 0, 0.82),
            0 2px 3px rgba(0, 0, 0, 0.72),
            0 10px 18px -2px rgba(0, 0, 0, 0.56),
            0 24px 38px -6px rgba(0, 0, 0, 0.46);
        }
        .vinyl-sleeve-perspective {
          perspective: 900px;
        }
        .vinyl-sleeve-lean {
          transform-origin: bottom center;
          transform: rotateX(3.5deg) translateZ(0);
          transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .group:hover .vinyl-sleeve-lean {
          transform: rotateX(0deg) translateY(-6px) translateZ(10px);
        }
        .hifi-metal-plaque {
          background-image:
            repeating-linear-gradient(
              0deg,
              rgba(255, 255, 255, 0.03) 0px,
              rgba(255, 255, 255, 0.03) 1px,
              rgba(0, 0, 0, 0.03) 2px
            ),
            linear-gradient(180deg, #DBC3A3 0%, #CFB491 52%, #BD9D74 100%);
          border: 1px solid rgba(92, 68, 44, 0.42);
          box-shadow:
            inset 0 1px 0 rgba(255, 236, 208, 0.55),
            inset 0 -1px 0 rgba(70, 52, 32, 0.3),
            0 3px 8px -2px rgba(28, 22, 16, 0.25);
        }
        .dark .hifi-metal-plaque {
          background-image:
            repeating-linear-gradient(
              0deg,
              rgba(255, 255, 255, 0.025) 0px,
              rgba(255, 255, 255, 0.025) 1px,
              rgba(0, 0, 0, 0.06) 2px
            ),
            linear-gradient(180deg, #272320 0%, #1C1916 54%, #141210 100%);
          border: 1px solid rgba(188, 152, 108, 0.22);
          box-shadow:
            inset 0 1px 0 rgba(255, 232, 200, 0.14),
            inset 0 -1px 0 rgba(0, 0, 0, 0.7),
            0 4px 10px -2px rgba(0, 0, 0, 0.65);
        }
      `}</style>

      {shelfRows.map((rowItems, rowIndex) => (
        <motion.div
          key={`shelf-row-${safePage}-${rowIndex}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.28,
            delay: Math.min(rowIndex * 0.05, 0.24),
            ease: [0.16, 1, 0.3, 1],
          }}
          className="relative"
        >
          {/* Warm Gallery Spotlight Glow behind each vinyl shelf row */}
          <div
            aria-hidden="true"
            className="hifi-row-spotlight pointer-events-none absolute -inset-x-6 -top-8 bottom-8 rounded-full blur-xl"
          />

          <div className="relative px-1.5 sm:px-6">
            {/* Vinyl Jackets resting in the walnut shelf groove with subtle 3D lean */}
            <div
              className={`relative z-10 grid items-end ${
                layout.cols >= 3
                  ? 'gap-x-2 sm:gap-x-6 px-1.5 sm:px-4'
                  : 'gap-x-3.5 sm:gap-x-6 px-2 sm:px-4'
              }`}
              style={{
                gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
              }}
            >
              {rowItems.map((item, colIdx) => {
                const absoluteIdx =
                  (layout.rows === 'all' ? 0 : safePage * pageSize) +
                  rowIndex * layout.cols +
                  colIdx;
                return (
                  <div
                    key={getKey(item)}
                    className="vinyl-sleeve-perspective relative z-10 flex flex-col items-stretch"
                  >
                    <div className="relative">
                      {renderSleeve(item, absoluteIdx)}

                      {/* Deep contact shadow right at sleeve base seated inside the walnut slot */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-5 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Plane 1: Rear Dark Dado Groove Channel where the vinyl sleeves rest */}
            <div
              aria-hidden="true"
              className="walnut-dado-channel pointer-events-none relative z-[5] -mt-3 h-3 mx-0.5 rounded-t-[2px]"
            />

            {/* Plane 2 & 3: Front Overlapping Dark Walnut Lip (hides bottom 5px of covers in z-20) */}
            <div
              aria-hidden="true"
              className="pointer-events-none relative z-20 -mt-[5px] rounded-[2px] overflow-visible"
            >
              {/* Plane 3: Ceiling-Lit Upper Walnut Bevel Edge */}
              <div className="walnut-top-bevel h-[4px] w-full rounded-t-[2px]" />

              {/* Plane 2: Satin-Varnished Dark Walnut Front Face + Multi-Stop Wall Shadow */}
              <div className="walnut-front-face h-3.5 sm:h-4 w-full rounded-b-[2px]" />
            </div>

            {/* Brushed Metal Collection Nameplate Labels Beneath Each Shelf Position */}
            {renderCaption && (
              <div
                className={`relative z-10 grid pt-3.5 sm:pt-4 ${
                  layout.cols >= 3
                    ? 'gap-x-2 sm:gap-x-6 px-1.5 sm:px-4'
                    : 'gap-x-3.5 sm:gap-x-6 px-2 sm:px-4'
                }`}
                style={{
                  gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
                }}
              >
                {rowItems.map((item, colIdx) => {
                  const absoluteIdx =
                    (layout.rows === 'all' ? 0 : safePage * pageSize) +
                    rowIndex * layout.cols +
                    colIdx;
                  return (
                    <div key={`${getKey(item)}-cap`} className="min-w-0">
                      <div
                        className={`hifi-metal-plaque relative rounded-[3px] overflow-hidden ${
                          layout.cols >= 3
                            ? 'px-2 py-2 sm:px-2.5 sm:py-2'
                            : 'px-2.5 py-2 sm:px-3 sm:py-2'
                        }`}
                      >
                        {/* Subtle recessed metallic rivet corners */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1 left-1 w-1 h-1 rounded-full bg-black/25 dark:bg-white/20"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1 right-1 w-1 h-1 rounded-full bg-black/25 dark:bg-white/20"
                        />
                        {renderCaption(item, absoluteIdx)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      ))}

      {/* Vertical Wall Pagination when rows are fixed (e.g., 1x1 or 2x3) */}
      {totalPages > 1 && (
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => {
              onSound?.();
              setPage((p) => Math.max(0, p - 1));
              onPageChange?.();
            }}
            aria-label="Página anterior de repisas"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1C1917]/20 dark:border-white/15 text-xs font-medium hover:border-rose-500/60 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>

          <span className="text-xs font-mono tabular-nums text-[#523F2D] dark:text-[#A39A8E]">
            {safePage + 1} / {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => {
              onSound?.();
              setPage((p) => Math.min(totalPages - 1, p + 1));
              onPageChange?.();
            }}
            aria-label="Siguiente página de repisas"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1C1917]/20 dark:border-white/15 text-xs font-medium hover:border-rose-500/60 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Siguiente</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
