import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Disc3,
  FolderOpen,
  Palette,
  Repeat,
  Sliders,
  X,
} from 'lucide-react';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
  onButtonClickSound?: () => void;
}

interface TutorialStep {
  id: string;
  tag: string;
  title: string;
  summary: string;
  tips: string[];
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'import',
    tag: 'Paso 1 · Biblioteca',
    title: 'Carga tu música y explora la estantería',
    summary:
      'Importa una carpeta completa o archivos sueltos desde tu dispositivo. Fonoteca agrupa automáticamente artistas y álbumes en estanterías de madera sin subir nada a la nube.',
    tips: [
      'Usa "Importar carpeta" para conservar el orden de tus discos y pistas.',
      'Elige el diseño de repisas (como 2×6 o 2×4) según cómo prefieras ver tu colección.',
    ],
  },
  {
    id: 'turntable',
    tag: 'Paso 2 · Reproducción',
    title: 'Coloca el vinilo en el plato y baja la aguja',
    summary:
      'El tocadiscos funciona de forma táctil y realista: la música solo suena cuando el disco está sobre el plato y la punta amarilla de la aguja apoya en el surco.',
    tips: [
      'Arrastra el disco desde su funda hacia el plato hasta escuchar el encaje.',
      'Arrastra la punta amarilla de la aguja sobre el vinilo (o tócala) y pulsa Play.',
    ],
  },
  {
    id: 'flip-lp',
    tag: 'Paso 3 · Caras y Multi-LP',
    title: 'Voltea el disco, cambia de LP o guarda el álbum',
    summary:
      'Con la aguja levantada y en pausa puedes manipular el vinilo libremente sobre el plato o abrir el estuche de varios discos.',
    tips: [
      'Desliza el disco hacia arriba o abajo en el plato para voltearlo de lado (A ↔ B).',
      'Deslízalo hacia la funda para guardarlo; en álbumes 2LP o 3LP se abrirá el estuche para elegir otro LP.',
      'Cuando todos los discos estén en su espacio, toca la carátula para guardar el álbum.',
    ],
  },
  {
    id: 'custom-controls',
    tag: 'Paso 4 · Estilo y controles',
    title: 'Personaliza cada LP y ajusta el sonido a tu gusto',
    summary:
      'Cada disco de un álbum puede tener su propio estilo visual, además de controles físicos para automatizar caras o moldear el audio.',
    tips: [
      'Usa la paleta para elegir un diseño distinto en LP 1, LP 2 o LP 3 (Oro, Neón, Marmoleado, etc.).',
      'Activa AUTO para girar caras automáticamente o LOOP para repetir la canción actual.',
      'Pulsa VER LADO si quieres ver la letra de la cara en el centro, o abre el Ecualizador y Velocidad.',
    ],
  },
];

const StepIllustration: React.FC<{ stepIndex: number }> = ({ stepIndex }) => {
  if (stepIndex === 0) {
    return (
      <div className="relative h-44 w-full rounded-xl border border-[#3A2B1F] bg-gradient-to-b from-[#1D1611] to-[#120E0B] p-4 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-[11px] font-mono text-[#cfb491]/85">
          <span className="inline-flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-rose-400" />
            Carpeta local
          </span>
          <span>100% sin conexión</span>
        </div>

        <div className="flex items-end justify-center gap-4 pt-2">
          {[
            { bg: 'from-rose-700 to-amber-700', label: 'LP 1' },
            { bg: 'from-amber-700 to-stone-800', label: 'LP 2' },
            { bg: 'from-sky-700 to-indigo-900', label: 'LP 3' },
          ].map((card, i) => (
            <div key={card.label} className="relative flex flex-col items-center">
              <div
                className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-[2px] border border-white/20 bg-gradient-to-br ${card.bg} shadow-lg flex items-end p-1.5`}
                style={{
                  transform: `translateY(${i === 1 ? -4 : 0}px)`,
                }}
              >
                <span className="text-[9px] font-mono font-bold text-white/90">
                  {card.label}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Mini 3D walnut shelf lip */}
        <div
          className="h-3.5 w-full rounded-sm border-t border-[#8B6240]/60 shadow-lg"
          style={{
            background:
              'linear-gradient(180deg, #5A3D28 0%, #3A2517 55%, #24160D 100%)',
          }}
        />
      </div>
    );
  }

  if (stepIndex === 1) {
    return (
      <div className="relative h-44 w-full rounded-xl border border-[#3A2B1F] bg-gradient-to-b from-[#1D1916] to-[#12100E] p-4 flex items-center justify-center gap-6 overflow-hidden">
        {/* Mini Sleeve */}
        <div className="relative w-20 h-20 rounded-md border border-white/20 bg-gradient-to-br from-[#cfb491] to-[#7c5836] shadow-xl flex items-center justify-center shrink-0">
          <Disc3 className="w-8 h-8 text-[#1C140D]/70" />
          <div className="absolute -right-7 top-1/2 -translate-y-1/2 text-rose-400">
            <ArrowRight className="w-5 h-5" />
          </div>
        </div>

        {/* Mini Platter + Tonearm with Yellow Tip */}
        <div className="relative w-28 h-28 rounded-full border-2 border-white/15 bg-[#0C0D11] flex items-center justify-center shadow-2xl shrink-0">
          <div
            className="w-24 h-24 rounded-full border border-black flex items-center justify-center"
            style={{
              background:
                'repeating-radial-gradient(circle at center, #0b0c10 0px, #0b0c10 2px, #1c202a 3px)',
            }}
          >
            <div className="w-8 h-8 rounded-full bg-rose-600 border border-black/60 flex items-center justify-center">
              <span className="w-2 h-2 rounded-full bg-neutral-200" />
            </div>
          </div>

          {/* Tonearm + yellow stylus badge */}
          <div
            className="absolute -top-1 right-1 origin-top flex flex-col items-center"
            style={{ transform: 'rotate(22deg)' }}
          >
            <div className="w-3 h-3 rounded-full bg-[#2B2F38] border border-white/25" />
            <div className="w-1 h-14 bg-slate-400 rounded-full" />
            <div className="w-3 h-3.5 rounded-[2px] bg-[#181A20] border border-white/30 flex items-end justify-center pb-0.5">
              <span className="w-2 h-1.5 rounded-[1px] bg-yellow-400" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (stepIndex === 2) {
    return (
      <div className="relative h-40 sm:h-44 w-full rounded-xl border border-[#3A2B1F] bg-gradient-to-b from-[#1A1613] to-[#110F0D] p-3.5 sm:p-4 flex items-center justify-center gap-3.5 sm:gap-5 overflow-hidden">
        {/* Mini Multi-LP Case */}
        <div className="rounded-lg border border-white/30 bg-[#141210] p-2.5 flex flex-col items-center gap-2 shadow-xl">
          <div className="w-11 h-11 rounded-[3px] bg-gradient-to-br from-rose-600 to-amber-700 border border-white/25" />
          <div className="flex items-center gap-2">
            <div className="flex flex-col items-center gap-0.5">
              <div className="w-9 h-9 rounded-full border border-white/15 bg-[#07080B] flex items-center justify-center">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              </div>
              <span className="text-[8px] font-mono text-rose-400">LP 1</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <div
                className="w-9 h-9 rounded-full border border-amber-300/60 flex items-center justify-center"
                style={{
                  background:
                    'conic-gradient(from 0deg, #b45309 0deg, #fcd34d 180deg, #b45309 360deg)',
                }}
              >
                <span className="w-2 h-2 rounded-full bg-neutral-200 border border-black/60" />
              </div>
              <span className="text-[8px] font-mono text-slate-200">LP 2</span>
            </div>
          </div>
        </div>

        {/* Flip gesture */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          <span className="text-[10px] font-mono text-[#cfb491] uppercase tracking-wider">
            ↑ / ↓ Voltear cara
          </span>
          <div className="px-3 py-1.5 rounded-lg border border-white/15 bg-[#201B18] text-xs font-mono text-white">
            Cara A ↔ Cara B
          </div>
          <span className="text-[10px] font-mono text-[#A39A8E]">
            ← / → Sacar del plato
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-44 w-full rounded-xl border border-[#3A2B1F] bg-gradient-to-b from-[#1B1714] to-[#120F0D] p-4 flex items-center justify-around gap-3 overflow-hidden">
      <div className="flex flex-col items-center gap-1.5">
        <div className="w-14 h-14 rounded-full border border-cyan-400/70 bg-[#08121f] shadow-[0_0_16px_rgba(34,211,238,0.28)] flex items-center justify-center">
          <Palette className="w-5 h-5 text-cyan-300" />
        </div>
        <span className="text-[10px] font-mono text-[#D6CFC5]">Color por LP</span>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <div className="w-14 h-14 rounded-full border border-purple-400/60 bg-[#1B1522] flex items-center justify-center">
          <Sliders className="w-5 h-5 text-purple-300" />
        </div>
        <span className="text-[10px] font-mono text-[#D6CFC5]">EQ y Velocidad</span>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <div className="w-14 h-14 rounded-full border border-emerald-400/60 bg-[#122019] flex items-center justify-center">
          <Repeat className="w-5 h-5 text-emerald-300" />
        </div>
        <span className="text-[10px] font-mono text-[#D6CFC5]">AUTO y LOOP</span>
      </div>
    </div>
  );
};

export const TutorialModal: React.FC<TutorialModalProps> = ({
  open,
  onClose,
  onButtonClickSound,
}) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const step = TUTORIAL_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onButtonClickSound?.();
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
        aria-label="Tutorial de Fonoteca"
        className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl border border-[#34261B] bg-[#161311] text-[#F5F1EA] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#1B1714] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-[#cfb491] shrink-0" />
            <h3 className="font-display text-sm sm:text-base font-semibold truncate">
              Guía rápida de Fonoteca
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              onButtonClickSound?.();
              onClose();
            }}
            aria-label="Salir del tutorial"
            className="inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium text-[#A39A8E] hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>

        {/* Step Content */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto">
          {/* Step Progress Bars */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#cfb491]">
              {step.tag}
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {TUTORIAL_STEPS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onButtonClickSound?.();
                    setStepIndex(idx);
                  }}
                  aria-label={`Ir al paso ${idx + 1}`}
                  className={`h-1.5 rounded-sm transition-all cursor-pointer ${
                    idx === stepIndex
                      ? 'w-6 bg-rose-500'
                      : 'w-2.5 bg-white/15 hover:bg-white/30'
                  }`}
                />
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step.id}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <StepIllustration stepIndex={stepIndex} />

              <div className="space-y-2">
                <h4 className="font-display text-lg sm:text-xl font-semibold text-white leading-snug">
                  {step.title}
                </h4>
                <p className="text-xs sm:text-sm text-[#C8BFB3] leading-relaxed">
                  {step.summary}
                </p>
              </div>

              <ul className="space-y-2 pt-1">
                {step.tips.map((tip) => (
                  <li
                    key={tip}
                    className="flex items-start gap-2.5 text-xs text-[#E6DFD5] bg-[#1F1A17] border border-white/8 rounded-xl px-3.5 py-2.5 leading-relaxed"
                  >
                    <span className="mt-1 w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>

          {/* Footer Navigation */}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => {
                onButtonClickSound?.();
                setStepIndex((i) => Math.max(0, i - 1));
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-lg border border-white/12 text-xs font-medium text-[#D6CFC5] hover:text-white hover:border-white/25 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            <span className="text-[11px] font-mono tabular-nums text-[#A39A8E]">
              {stepIndex + 1} / {TUTORIAL_STEPS.length}
            </span>

            {!isLast ? (
              <button
                type="button"
                onClick={() => {
                  onButtonClickSound?.();
                  setStepIndex((i) =>
                    Math.min(TUTORIAL_STEPS.length - 1, i + 1)
                  );
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onButtonClickSound?.();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-[#cfb491] hover:opacity-90 text-xs font-semibold text-[#1C140D] transition-opacity cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>¡Entendido!</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
