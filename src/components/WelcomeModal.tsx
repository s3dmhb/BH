import React, { useEffect } from 'react';
import { FamilyStats } from '../types/family';
import {
  X,
  Network,
  Search,
  GitMerge,
  ListTree,
  Users,
  Layers,
  Smartphone,
  ArrowLeft
} from 'lucide-react';

interface WelcomeModalProps {
  isOpen: boolean;
  stats: FamilyStats;
  onClose: () => void;
  onExploreTree: () => void;
  onSearchAndPin: () => void;
  onOpenKinship: () => void;
  onOpenOutline: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  stats,
  onClose,
  onExploreTree,
  onSearchAndPin,
  onOpenKinship,
  onOpenOutline
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/55 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
        className="animate-apple-modal relative w-full max-w-2xl max-h-[93dvh] overflow-y-auto bg-white/95 backdrop-blur-2xl rounded-t-3xl sm:rounded-3xl border border-slate-200/90 shadow-[0_24px_70px_-12px_rgba(15,23,42,0.28)] text-right overflow-hidden"
      >
        {/* Subtle Luminous Heritage Top Bar */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-l from-sky-500 via-teal-500 to-amber-500"
        />

        <div className="p-5 sm:p-7 pb-safe">
          {/* Mobile Drag Indicator */}
          <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق البوابة الترحيبية"
            className="absolute top-4 left-3.5 sm:top-6 sm:left-6 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 transition-colors z-10"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Hero Identity Section */}
          <div className="text-center flex flex-col items-center pt-1 pb-5 border-b border-slate-200/80">
            <div className="mb-3 p-1.5 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-amber-50/70 border border-slate-200/90 shadow-sm">
              <img
                src="./icon.svg"
                alt="شعار مشجرة البوحسون التفاعلية"
                width={52}
                height={52}
                className="w-13 h-13 rounded-xl object-contain"
              />
            </div>

            <h2
              id="welcome-modal-title"
              className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
            >
              مرحباً بكم في مشجرة البوحسون التفاعلية
            </h2>

            <p className="text-xs sm:text-sm font-semibold text-sky-800 mt-1">
              فخذ النواصر · آل جابر · قبيلة آل بوعينين
            </p>

            {/* Concise Live Stats Strip */}
            <div className="mt-3.5 inline-flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 rounded-2xl bg-slate-50 border border-slate-200/90 text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-600" />
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">{stats.total}</strong> فرداً مسجلاً
                </span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">{stats.generationsCount}</strong> أجيال موثّقة
                </span>
              </span>
            </div>
          </div>

          {/* 4 Interactive Quick Start Action Cards */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. Primary Prominent Action: Explore Full Vertical Tree */}
            <button
              type="button"
              onClick={onExploreTree}
              className="group text-right p-4 rounded-2xl bg-gradient-to-l from-sky-600 via-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 text-white shadow-md shadow-sky-600/20 border border-sky-500/40 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Network className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white">
                    استعراض المشجرة الكاملة
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-white/85 group-hover:-translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="text-[11px] text-sky-100 mt-1 leading-relaxed">
                  تصفّح الشجرة العمودية التفاعلية بتكبير وسحب سلس وفتح الأعقاب بضغطة زر
                </p>
              </div>
            </button>

            {/* 2. Search Your Name & Pin Identity */}
            <button
              type="button"
              onClick={onSearchAndPin}
              className="group text-right p-4 rounded-2xl bg-slate-50/90 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center shrink-0">
                <Search className="w-5 h-5 text-emerald-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    ابحث عن اسمك وثبّت هويتك
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:-translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  ابحث باسمك الآن وفعّل خيار «هذا أنا» للوصول الفوري لموقعك وعمود نسبك
                </p>
              </div>
            </button>

            {/* 3. Discover Your Kinship */}
            <button
              type="button"
              onClick={onOpenKinship}
              className="group text-right p-4 rounded-2xl bg-slate-50/90 hover:bg-violet-50/70 border border-slate-200 hover:border-violet-300 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-violet-100 border border-violet-200 flex items-center justify-center shrink-0">
                <GitMerge className="w-5 h-5 text-violet-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    اكتشف صلة قرابتك
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-violet-600 group-hover:-translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  احسب درجة القرابة الدقيقة وأقرب جدّ مشترك يجمعك بأي فرد من العائلة
                </p>
              </div>
            </button>

            {/* 4. Mobile Nested Outline View */}
            <button
              type="button"
              onClick={onOpenOutline}
              className="group text-right p-4 rounded-2xl bg-slate-50/90 hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-300 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-100 border border-indigo-200 flex items-center justify-center shrink-0">
                <ListTree className="w-5 h-5 text-indigo-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    القائمة الشجرية للجوال
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:-translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  عرض هرمي متدرّج ومريح للقراءة بيد واحدة على الهاتف دون تمرير أفقي
                </p>
              </div>
            </button>
          </div>

          {/* Modal Footer */}
          <div className="mt-6 pt-4 border-t border-slate-200/80 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={onExploreTree}
              className="w-full sm:w-auto min-h-[46px] min-w-[230px] px-6 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.99]"
            >
              الدخول مباشرة إلى الشجرة
            </button>

            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 text-center leading-relaxed">
              <Smartphone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>يمكنك إضافة الموقع للشاشة الرئيسية لهاتفك ليعمل كتطبيق مستقل</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
