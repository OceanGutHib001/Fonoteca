import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';

interface ConfirmClearModalProps {
  open: boolean;
  tracksCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmClearModal: React.FC<ConfirmClearModalProps> = ({
  open,
  tracksCount,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#242A36] p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            ¿Vaciar biblioteca local?
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Salir"
            className="p-2 sm:p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Se eliminarán los {tracksCount} archivos guardados en este navegador. Los
          archivos originales en tu dispositivo no se borrarán.
        </p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 sm:py-2 text-sm font-medium rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2.5 sm:py-2 text-sm font-medium rounded-lg text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
          >
            Vaciar biblioteca
          </button>
        </div>
      </motion.div>
    </div>
  );
};
