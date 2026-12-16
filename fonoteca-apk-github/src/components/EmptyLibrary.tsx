import React, { useState } from 'react';
import { BookOpen, FolderOpen, Upload, HardDrive, Disc3 } from 'lucide-react';

interface EmptyLibraryProps {
  onPickFiles: () => void;
  onPickFolder: () => void;
  onOpenTutorial: () => void;
  isDraggingOver: boolean;
}

export const EmptyLibrary: React.FC<EmptyLibraryProps> = ({
  onPickFiles,
  onPickFolder,
  onOpenTutorial,
  isDraggingOver,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-8 lg:py-14 px-1 sm:px-6">
      <div
        className={`grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-stretch rounded-xl border transition-colors p-4 sm:p-8 shadow-sm ${
          isDraggingOver
            ? 'border-rose-500 bg-rose-500/5 dark:bg-rose-500/10'
            : 'border-[#1C140D]/18 dark:border-white/10 bg-[#cfb491] dark:bg-[#191614]'
        }`}
      >
        <div className="md:col-span-7 flex flex-col justify-between gap-5 sm:gap-6">
          <div className="space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B635B] dark:text-[#A39A8E]">
              <HardDrive className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>Almacenamiento 100% local en tu navegador</span>
              <span aria-hidden="true">·</span>
              <span>Sin nube ni cuentas</span>
            </div>

            <h2 className="font-display text-xl sm:text-3xl font-semibold tracking-[0.015em] leading-snug text-[#1C1917] dark:text-[#F5F1EA] text-balance">
              Tu música guardada en tu dispositivo, lista cuando tú quieras
            </h2>

            <p className="text-sm sm:text-base text-[#6B635B] dark:text-[#A39A8E] leading-relaxed max-w-xl">
              Importa canciones sueltas o una carpeta completa desde tu teléfono u ordenador.
              Fonoteca lee las carátulas, artistas y álbumes automáticamente y guarda los
              archivos en la memoria local para que sigan aquí incluso si cierras la pestaña.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onPickFiles}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-lg text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#191614]"
              >
                <Upload className="w-4 h-4" />
                Seleccionar archivos
              </button>

              <button
                type="button"
                onClick={onPickFolder}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-lg text-sm font-medium text-[#1C1917] dark:text-[#F5F1EA] bg-[#1C1917]/5 hover:bg-[#1C1917]/10 dark:bg-white/5 dark:hover:bg-white/10 border border-[#1C1917]/15 dark:border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <FolderOpen className="w-4 h-4" />
                Importar carpeta
              </button>

              <button
                type="button"
                onClick={onOpenTutorial}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-lg text-sm font-medium text-[#1C1917] dark:text-[#cfb491] bg-[#1C140D]/5 hover:bg-[#1C1917]/10 dark:bg-white/5 dark:hover:bg-white/10 border border-[#1C1917]/15 dark:border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <BookOpen className="w-4 h-4" />
                Ver tutorial
              </button>
            </div>

            <div className="pt-2 border-t border-[#1C1917]/10 dark:border-white/10 text-xs text-[#6B635B] dark:text-[#A39A8E] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>También puedes arrastrar y soltar tus archivos aquí</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">MP3 / FLAC / WAV / OGG / M4A / AAC</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-5 flex">
          {!imgFailed ? (
            <div className="relative w-full min-h-[220px] md:h-full rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-900">
              <img
                src="/src/assets/images/library_welcome_turntable_1797203750655.jpg"
                alt="Tocadiscos minimalista y auriculares de estudio sobre mesa de pizarra"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 text-xs text-white/90">
                Reproducción instantánea sin conexión una vez importada
              </div>
            </div>
          ) : (
            <div className="w-full min-h-[220px] md:h-full rounded-lg border border-slate-200 dark:border-white/10 bg-gradient-to-br from-slate-800 to-slate-950 flex flex-col items-center justify-center p-6 text-slate-300 gap-3">
              <Disc3 className="w-12 h-12 opacity-70" />
              <span className="text-xs text-slate-400 text-center">
                Biblioteca de audio local lista para importar
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
