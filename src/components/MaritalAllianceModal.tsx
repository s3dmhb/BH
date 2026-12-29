import React, { useEffect } from 'react';
import { FamilyMember } from '../types/family';
import { MaritalAllianceEntry } from '../utils/maritalAlliances';
import { X, HeartHandshake, ChevronLeft } from 'lucide-react';

interface MaritalAllianceModalProps {
  alliance: MaritalAllianceEntry | null;
  onClose: () => void;
  onSelectMember?: (member: FamilyMember) => void;
}

function formatMarriageCount(count: number): string {
  if (count === 1) return 'مصاهرة واحدة';
  if (count === 2) return 'مصاهرتان';
  if (count <= 10) return `${count} مصاهرات`;
  return `${count} مصاهرة`;
}

export const MaritalAllianceModal: React.FC<MaritalAllianceModalProps> = ({
  alliance,
  onClose,
  onSelectMember
}) => {
  useEffect(() => {
    if (!alliance) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [alliance, onClose]);

  if (!alliance) return null;

  const isTribe = alliance.isBuainainTribe;

  const handleOpenMember = (member: FamilyMember) => {
    if (!onSelectMember) return;
    onClose();
    onSelectMember(member);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/55 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alliance-modal-title"
        className="animate-apple-modal relative w-full max-w-2xl max-h-[88dvh] sm:max-h-[84dvh] flex flex-col bg-white dark:bg-[#111c2e] rounded-t-3xl sm:rounded-3xl border border-[#E6DFD1] dark:border-slate-700/80 shadow-2xl overflow-hidden text-right"
      >
        {/* Top Brand Identity Hairline */}
        <div
          aria-hidden="true"
          className={`h-[3px] w-full shrink-0 ${
            isTribe
              ? 'bg-gradient-to-l from-[#2D4739] via-[#2D4739]/80 to-[#C5A467]'
              : 'bg-gradient-to-l from-[#7D3C4E] via-[#7D3C4E]/80 to-[#C5A467]'
          }`}
        />

        {/* Mobile Drag Indicator */}
        <div className="pt-2.5 pb-1 sm:hidden shrink-0">
          <div className="w-11 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto" />
        </div>

        {/* Sticky Sheet / Modal Header */}
        <div className="relative px-4 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-slate-200/85 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="absolute top-2.5 left-3.5 sm:top-4 sm:left-4 min-w-[44px] min-h-[44px] rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white active:scale-95 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="pl-12 flex items-start gap-3">
            <span
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 border ${
                isTribe
                  ? 'bg-[#2D4739]/[0.08] border-[#2D4739]/20 text-[#2D4739] dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-[#7D3C4E]/[0.08] border-[#7D3C4E]/20 text-[#7D3C4E] dark:bg-rose-500/15 dark:text-rose-300'
              }`}
            >
              <HeartHandshake className="w-5 h-5" />
            </span>

            <div className="min-w-0">
              <h2
                id="alliance-modal-title"
                className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 leading-snug break-words"
              >
                {alliance.family}
              </h2>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold">
                <span
                  className={
                    isTribe
                      ? 'text-[#2D4739] dark:text-emerald-300'
                      : 'text-[#7D3C4E] dark:text-rose-300'
                  }
                >
                  {isTribe ? 'قبيلة آل بوعينين' : 'أسرة كريمة'}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                  إجمالي المصاهرات: {formatMarriageCount(alliance.count)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Alliance Connection List */}
        <div className="flex-1 min-h-0 overflow-y-auto app-scroll-area px-4 sm:px-6 py-4 pb-safe space-y-3 bg-[#FAF9F5]/65 dark:bg-[#0b1220]/40">
          {alliance.matches.map((match) => {
            const gen = match.member.generation || 1;
            const isFormerMarriage =
              match.status === 'divorced' || match.status === 'widowed';
            const formerStatusLabel =
              match.status === 'divorced'
                ? 'زيجة سابقة · طلاق'
                : match.status === 'widowed'
                ? 'زيجة سابقة · وفاة'
                : null;
            const deceasedLabel = !match.member.is_living
              ? match.member.gender === 'female'
                ? 'رحمها الله'
                : 'رحمه الله'
              : null;

            return (
              <div
                key={match.id}
                className="rounded-2xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/80 px-3.5 sm:px-4 py-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] transition-colors"
              >
                {/* Visual Two-Party Bond Row: [Albuhasson Member] ── ♡ ── [Allied Family Spouse] */}
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
                  {/* Party 1: Albuhasson Member (Clickable to open full record) */}
                  <div className="min-w-0 text-right">
                    {onSelectMember ? (
                      <button
                        type="button"
                        onClick={() => handleOpenMember(match.member)}
                        className="group/member inline-flex flex-col items-start text-right max-w-full focus-visible:outline-2 focus-visible:outline-offset-2 rounded-lg"
                        title={`فتح سجل ${match.member.full_name}`}
                      >
                        <span className="text-[13.5px] sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 group-hover/member:text-[#2D4739] dark:group-hover/member:text-emerald-300 group-hover/member:underline underline-offset-4 leading-snug break-words transition-colors">
                          {match.member.full_name}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[13.5px] sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-snug break-words">
                        {match.member.full_name}
                      </span>
                    )}
                  </div>

                  {/* Center Visual Bond Connector */}
                  <div
                    aria-hidden="true"
                    className="flex items-center justify-center gap-1 shrink-0"
                  >
                    <span className="hidden sm:block w-3 h-px bg-[#DFD7C8] dark:bg-slate-700" />
                    <span
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center border shrink-0 ${
                        isTribe
                          ? 'bg-[#2D4739]/[0.07] border-[#2D4739]/20 text-[#2D4739] dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-[#7D3C4E]/[0.07] border-[#7D3C4E]/20 text-[#7D3C4E] dark:bg-rose-500/15 dark:text-rose-300'
                      }`}
                    >
                      <HeartHandshake className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                    <span className="hidden sm:block w-3 h-px bg-[#DFD7C8] dark:bg-slate-700" />
                  </div>

                  {/* Party 2: Spouse from the Allied Family */}
                  <div className="min-w-0 text-right sm:text-left">
                    {match.linkedSpouseMember && onSelectMember ? (
                      <button
                        type="button"
                        onClick={() => handleOpenMember(match.linkedSpouseMember!)}
                        className="text-[13.5px] sm:text-sm font-bold text-slate-800 dark:text-slate-200 hover:text-[#7D3C4E] dark:hover:text-rose-300 hover:underline underline-offset-4 leading-snug break-words transition-colors text-right sm:text-left"
                        title={`فتح سجل ${match.spouseName}`}
                      >
                        {match.spouseName}
                      </button>
                    ) : (
                      <span className="block text-[13.5px] sm:text-sm font-bold text-slate-800 dark:text-slate-200 leading-snug break-words">
                        {match.spouseName}
                      </span>
                    )}
                  </div>
                </div>

                {/* Quiet Metadata & Profile Shortcut Strip */}
                <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span className="text-[#9A7434] dark:text-amber-300 font-bold">
                      الجيل {gen} • G{gen}
                    </span>

                    {deceasedLabel && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {deceasedLabel}
                        </span>
                      </>
                    )}

                    {isFormerMarriage && formerStatusLabel && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-[#7D3C4E] dark:text-rose-300 font-bold">
                          {formerStatusLabel}
                        </span>
                      </>
                    )}

                    {match.notes && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {match.notes}
                        </span>
                      </>
                    )}
                  </div>

                  {onSelectMember && (
                    <button
                      type="button"
                      onClick={() => handleOpenMember(match.member)}
                      className={`inline-flex items-center gap-0.5 font-bold transition-colors whitespace-nowrap shrink-0 ${
                        isTribe
                          ? 'text-[#2D4739] hover:text-[#1F3328] dark:text-emerald-300'
                          : 'text-[#7D3C4E] hover:text-[#5F2B3A] dark:text-rose-300'
                      }`}
                    >
                      <span>عرض السجل</span>
                      <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
