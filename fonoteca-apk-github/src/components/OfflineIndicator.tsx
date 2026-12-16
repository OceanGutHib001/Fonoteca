import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/95 px-3 py-1.5 text-xs font-medium text-slate-950 shadow-lg backdrop-blur-xs">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Sin conexión — Modo local activo</span>
    </div>
  );
};
