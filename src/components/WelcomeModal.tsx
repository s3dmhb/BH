import React, { useEffect } from 'react';
import { FamilyStats } from '../types/family';
import { OFFICIAL_CALLIGRAPHY_SRC, OFFICIAL_CALLIGRAPHY_ALT } from '../constants/brand';
import {
  X,
  Network,
  Search,
  Images,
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
  onOpenGallery: () => void;
  onOpenDirectory: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  stats,
  onClose,
  onExploreTree,
  onSearchAndPin,
  onOpenGallery,
  onOpenDirectory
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
        className="animate-apple-modal relative w-full max-w-2xl max-h-[93dvh] overflow-y-auto overflow-x-hidden app-scroll-area bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200/90 shadow-[0_24px_70px_-12px_rgba(15,23,42,0.28)] text-right"
      >
        {/* Subtle Heritage Accent Bar */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-l from-[#2D4739] via-[#4a6b59] to-[#7D3C4E]"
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
            <div className="mb-3 px-3 py-2 rounded-2xl bg-[#FAF9F5] dark:bg-slate-800/80 border border-[#E6DFD1] dark:border-slate-700 shadow-xs flex items-center justify-center">
              <img
                src={OFFICIAL_CALLIGRAPHY_SRC}
                alt={OFFICIAL_CALLIGRAPHY_ALT}
                referrerPolicy="no-referrer"
                decoding="async"
                className="h-20 w-auto object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
              />
            </div>

            <h2
              id="welcome-modal-title"
              className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
            >
              مرحباً بكم في مشجرة البوحسون
            </h2>

            <p className="text-xs sm:text-sm font-semibold text-[#2D4739] mt-1">
              فخذ النواصر · آل جابر · قبيلة آل بوعينين
            </p>

            {/* Concise Live Stats Strip (unboxed clean metadata) */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2D4739]" />
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">{stats.total}</strong> فرداً مسجلاً
                </span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#7D3C4E]" />
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">{stats.generationsCount}</strong> أجيال موثّقة
                </span>
              </span>
            </div>
          </div>

          {/* 4 Interactive Quick Start Action Cards */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. Primary Action: Explore Full Vertical Tree */}
            <button
              type="button"
              onClick={onExploreTree}
              className="group text-right p-4 rounded-2xl bg-[#2D4739] hover:bg-[#23382d] text-white shadow-sm border border-[#2D4739] transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Network className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white">
                    استعراض المشجرة الكاملة
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-white/85 group-hover:-translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="text-xs text-white/80 mt-1 leading-relaxed">
                  تصفّح الشجرة العمودية التفاعلية بتكبير وسحب سلس وفتح الأعقاب بضغطة زر
                </p>
              </div>
            </button>

            {/* 2. Documents & Photos Gallery */}
            <button
              type="button"
              onClick={onOpenGallery}
              className="group text-right p-4 rounded-2xl bg-slate-50/90 hover:bg-[#7D3C4E]/[0.06] border border-slate-200 hover:border-[#7D3C4E]/35 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-[#7D3C4E]/10 border border-[#7D3C4E]/20 flex items-center justify-center shrink-0">
                <Images className="w-5 h-5 text-[#7D3C4E]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    معرض الوثائق والصور
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-[#7D3C4E] group-hover:-translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  تصفّح الوثائق التاريخية والصور التراثية للعائلة مع إمكانية التكبير وقراءة التفاصيل
                </p>
              </div>
            </button>

            {/* 3. Search Your Name & Pin Identity */}
            <button
              type="button"
              onClick={onSearchAndPin}
              className="group text-right p-4 rounded-2xl bg-slate-50/90 hover:bg-[#2D4739]/[0.05] border border-slate-200 hover:border-[#2D4739]/30 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-[#2D4739]/10 border border-[#2D4739]/20 flex items-center justify-center shrink-0">
                <Search className="w-5 h-5 text-[#2D4739]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    ابحث عن اسمك وثبّت هويتك
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-[#2D4739] group-hover:-translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  ابحث باسمك الآن وفعّل خيار «هذا أنا» للوصول الفوري لموقعك في المشجرة
                </p>
              </div>
            </button>

            {/* 4. Family Directory */}
            <button
              type="button"
              onClick={onOpenDirectory}
              className="group text-right p-4 rounded-2xl bg-slate-50/90 hover:bg-slate-100/80 border border-slate-200 hover:border-slate-300 transition-all hover:-translate-y-0.5 active:scale-[0.99] flex items-start gap-3 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-200/70 border border-slate-300/70 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-slate-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    دليل أفراد العائلة
                  </h3>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-slate-700 group-hover:-translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  ابحث وصفِّ جميع أفراد العائلة حسب الفروع والأجيال بسهولة على الجوال
                </p>
              </div>
            </button>
          </div>

          {/* Modal Footer */}
          <div className="mt-6 pt-4 border-t border-slate-200/80 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={onExploreTree}
              className="w-full sm:w-auto min-h-[46px] min-w-[230px] px-6 py-2.5 rounded-2xl bg-[#2D4739] hover:bg-[#23382d] text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.99]"
            >
              الدخول مباشرة إلى الشجرة
            </button>

            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 text-center leading-relaxed">
              <Smartphone className="w-3.5 h-3.5 text-[#2D4739] shrink-0" />
              <span>يمكنك إضافة الموقع للشاشة الرئيسية لهاتفك ليعمل كتطبيق مستقل</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
