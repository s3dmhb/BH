import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-[72px] md:bottom-12 left-3 sm:left-4 z-50 flex items-center gap-2 rounded-2xl bg-amber-500/95 backdrop-blur-md border border-amber-300/80 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xl animate-in fade-in duration-200"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>الوضع غير المتصل — يتم عرض البيانات المخزّنة محلياً</span>
    </div>
  );
};
