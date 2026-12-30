import React, { useMemo, useState } from 'react';
import { FamilyMember, FamilyStats, ViewMode } from '../types/family';
import { computeMaritalAlliances } from '../utils/maritalAlliances';
import { OFFICIAL_CALLIGRAPHY_SRC, OFFICIAL_CALLIGRAPHY_ALT } from '../constants/brand';
import {
  Trees,
  Users,
  Images,
  BarChart3,
  Clock,
  ChevronLeft,
  MessageCircle
} from 'lucide-react';

/**
 * رابط التواصل المباشر مع إدارة المشجرة (واتساب).
 * الرقم الدولي المعتمد: 00966564261212
 */
export const ADMIN_CONTACT_WHATSAPP_URL =
  'https://wa.me/966564261212?text=' +
  encodeURIComponent(
    'السلام عليكم ورحمة الله وبركاته،\nأود مشاركة وثيقة / صورة أو ملاحظة للتحديث في مشجرة البوحسون.'
  );

interface HomeViewProps {
  members: FamilyMember[];
  stats: FamilyStats;
  onNavigate: (view: ViewMode) => void;
}

/**
 * Clean inline WhatsApp emblem for the contact card button.
 */
const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
  </svg>
);

export const HomeView: React.FC<HomeViewProps> = React.memo(({
  members,
  stats,
  onNavigate,
}) => {
  const [calligraphyFailed, setCalligraphyFailed] = useState(false);

  // Dynamic marital alliance count using the exact approved statistics engine
  const maritalAlliancesCount = useMemo(
    () => computeMaritalAlliances(members).totalFamilies,
    [members]
  );

  return (
    <section
      dir="rtl"
      aria-label="الصفحة الرئيسية لمشجرة البوحسون"
      className="w-full min-h-full bg-[#FAF9F5] dark:bg-[#0b1220] px-4 sm:px-6 lg:px-8 pt-4 sm:pt-7 lg:pt-9 pb-10 sm:pb-12 flex flex-col justify-between transition-colors duration-200"
    >
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-4 sm:gap-6">
        {/* -------------------------------------------------------- */}
        {/* 1. Hero Identity: Thuluth Calligraphy + Divider + Hadith */}
        {/* -------------------------------------------------------- */}
        <div className="relative rounded-3xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/70 px-4 sm:px-8 lg:px-12 pt-2.5 pb-5 sm:pt-4 sm:pb-7 shadow-[0_8px_30px_-14px_rgba(45,71,57,0.10)] text-center overflow-hidden">
          {/* Subtle top heritage hairline */}
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-l from-[#2D4739] via-[#C5A467] to-[#7D3C4E]"
          />

          {/* Centered Official Thuluth Calligraphy Artwork ("مشجرة البوحسون النواصر") — Zero Cropping */}
          <div className="flex flex-col items-center justify-center">
            {!calligraphyFailed ? (
              <div className="mx-auto flex items-center justify-center py-0.5">
                <img
                  src={OFFICIAL_CALLIGRAPHY_SRC}
                  alt={OFFICIAL_CALLIGRAPHY_ALT}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() => setCalligraphyFailed(true)}
                  className="h-[172px] sm:h-[214px] md:h-[236px] w-auto max-w-[85%] object-contain select-none pointer-events-none mix-blend-multiply dark:invert dark:mix-blend-screen"
                />
              </div>
            ) : (
              <h1 className="py-5 text-3xl sm:text-4xl font-extrabold text-[#2D4739] dark:text-slate-100 tracking-tight">
                مشجرة البوحسون النواصر
              </h1>
            )}
            <h1 className="sr-only">مشجرة البوحسون النواصر</h1>

            {/* Subtle Ornamental Heritage Divider */}
            <div
              aria-hidden="true"
              className="mt-1 mb-3.5 sm:mb-4 flex items-center justify-center gap-2.5 w-full max-w-[240px]"
            >
              <span className="h-px flex-1 bg-gradient-to-l from-[#C5A467]/75 to-transparent" />
              <span className="w-2 h-2 rotate-45 border border-[#C5A467] bg-[#2D4739]/15 dark:bg-[#C5A467]/25 shrink-0" />
              <span className="h-px flex-1 bg-gradient-to-r from-[#C5A467]/75 to-transparent" />
            </div>
          </div>

          {/* Prophetic Hadith Framed Ribbon */}
          <blockquote className="mx-auto max-w-2xl rounded-2xl bg-[#FAF7F0] dark:bg-[#162235] border border-[#DFD2B8] dark:border-amber-500/25 px-3.5 sm:px-6 py-2.5 sm:py-3.5">
            <p className="text-[13.5px] sm:text-[15.5px] font-bold text-[#2D4739] dark:text-amber-100 leading-relaxed text-balance">
              «عن النبي ﷺ قال: تَعَلَّمُوا مِنْ أَنْسَابِكُمْ مَا تَصِلُونَ بِهِ أَرْحَامَكُمْ»
            </p>
          </blockquote>

          {/* Concise Two-Line Intro Message */}
          <p className="mt-3 sm:mt-4 mx-auto max-w-xl text-[13px] sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed font-medium text-balance">
            منصة رقمية لحفظ وتوثيق نسب ذرية محمد بن ناصر البوحسون.
            <br />
            أداة مخصصة في تتبع النسب، وعرض الإرث التاريخي للأسرة.
          </p>
        </div>

        {/* -------------------------------------------------------- */}
        {/* 2. Quick Live Metrics (3 Columns Responsive on Mobile)   */}
        {/* -------------------------------------------------------- */}
        <div
          aria-label="أرقام المشجرة السريعة"
          className="grid grid-cols-3 gap-2.5 sm:gap-4"
        >
          {/* Stat 1: Family Members Count */}
          <button
            type="button"
            onClick={() => onNavigate('directory')}
            className="group rounded-2xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/70 hover:border-[#2D4739]/45 px-2.5 sm:px-5 py-3 sm:py-4 text-center shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] transition-all duration-150 active:scale-[0.98]"
          >
            <div className="text-xl sm:text-3xl font-extrabold text-[#2D4739] dark:text-emerald-300 tabular-nums leading-tight">
              {stats.total}
            </div>
            <div className="mt-1 text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
              أفراد العائلة
            </div>
          </button>

          {/* Stat 2: Consecutive Generations Count */}
          <button
            type="button"
            onClick={() => onNavigate('tree')}
            className="group rounded-2xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/70 hover:border-[#C5A467]/70 px-2.5 sm:px-5 py-3 sm:py-4 text-center shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] transition-all duration-150 active:scale-[0.98]"
          >
            <div className="text-xl sm:text-3xl font-extrabold text-[#9A7434] dark:text-amber-300 tabular-nums leading-tight">
              {stats.generationsCount}
            </div>
            <div className="mt-1 text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
              أجيال متعاقبة
            </div>
          </button>

          {/* Stat 3: Marital Alliance Families Count */}
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="group rounded-2xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/70 hover:border-[#7D3C4E]/45 px-2.5 sm:px-5 py-3 sm:py-4 text-center shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] transition-all duration-150 active:scale-[0.98]"
          >
            <div className="text-xl sm:text-3xl font-extrabold text-[#7D3C4E] dark:text-rose-300 tabular-nums leading-tight">
              {maritalAlliancesCount}
            </div>
            <div className="mt-1 text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
              أسر المصاهرة
            </div>
          </button>
        </div>

        {/* -------------------------------------------------------- */}
        {/* 3. Quick Access Navigation Buttons (>= 48px Touch Area)  */}
        {/* -------------------------------------------------------- */}
        <div
          aria-label="الوصول السريع للأقسام"
          className="flex flex-col gap-2.5 sm:gap-3"
        >
          {/* Primary Full-Width CTA: Browse Family Tree */}
          <button
            type="button"
            onClick={() => onNavigate('tree')}
            className="group w-full min-h-[54px] sm:min-h-[58px] px-5 py-3 rounded-2xl bg-[#2D4739] hover:bg-[#23392D] text-white shadow-[0_10px_24px_-10px_rgba(45,71,57,0.55)] flex items-center justify-between gap-3 transition-all duration-150 active:scale-[0.99]"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0">
                <Trees className="w-5 h-5 text-white" />
              </span>
              <span className="text-[15px] sm:text-base font-extrabold tracking-tight truncate">
                تصفح شجرة النسب
              </span>
            </span>
            <ChevronLeft className="w-5 h-5 text-white/85 group-hover:-translate-x-0.5 transition-transform shrink-0" />
          </button>

          {/* Secondary Two-Column Row: Directory & Gallery */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('directory')}
              className="group min-h-[52px] sm:min-h-[56px] px-3 sm:px-5 py-3 rounded-2xl bg-white dark:bg-[#111c2e] hover:bg-[#FAF8F3] dark:hover:bg-[#16253b] border border-[#E2DACB] dark:border-slate-700/80 hover:border-[#2D4739]/40 text-slate-800 dark:text-slate-100 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center justify-center sm:justify-between gap-2 transition-all duration-150 active:scale-[0.98]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#2D4739]/[0.08] dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 text-[#2D4739] dark:text-emerald-300" />
                </span>
                <span className="text-[12.5px] sm:text-sm font-bold truncate">
                  دليل الأفراد والبحث
                </span>
              </span>
              <ChevronLeft className="hidden sm:block w-4 h-4 text-slate-400 group-hover:text-[#2D4739] group-hover:-translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('gallery')}
              className="group min-h-[52px] sm:min-h-[56px] px-3 sm:px-5 py-3 rounded-2xl bg-white dark:bg-[#111c2e] hover:bg-[#FAF8F3] dark:hover:bg-[#16253b] border border-[#E2DACB] dark:border-slate-700/80 hover:border-[#7D3C4E]/40 text-slate-800 dark:text-slate-100 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center justify-center sm:justify-between gap-2 transition-all duration-150 active:scale-[0.98]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#7D3C4E]/[0.09] dark:bg-rose-500/15 flex items-center justify-center shrink-0">
                  <Images className="w-4 h-4 text-[#7D3C4E] dark:text-rose-300" />
                </span>
                <span className="text-[12.5px] sm:text-sm font-bold truncate">
                  معرض الوثائق والصور
                </span>
              </span>
              <ChevronLeft className="hidden sm:block w-4 h-4 text-slate-400 group-hover:text-[#7D3C4E] group-hover:-translate-x-0.5 transition-all shrink-0" />
            </button>
          </div>

          {/* Secondary Two-Column Row: Timeline & Statistics */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('timeline')}
              className="group min-h-[52px] sm:min-h-[56px] px-3 sm:px-5 py-3 rounded-2xl bg-white dark:bg-[#111c2e] hover:bg-[#FAF8F3] dark:hover:bg-[#16253b] border border-[#E2DACB] dark:border-slate-700/80 hover:border-[#2D4739]/45 text-slate-800 dark:text-slate-100 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center justify-center sm:justify-between gap-2 transition-all duration-150 active:scale-[0.98]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#2D4739]/[0.08] dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-[#2D4739] dark:text-emerald-300" />
                </span>
                <span className="text-[12.5px] sm:text-sm font-bold truncate">
                  الخط الزمني للأجيال
                </span>
              </span>
              <ChevronLeft className="hidden sm:block w-4 h-4 text-slate-400 group-hover:text-[#2D4739] group-hover:-translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('stats')}
              className="group min-h-[52px] sm:min-h-[56px] px-3 sm:px-5 py-3 rounded-2xl bg-white dark:bg-[#111c2e] hover:bg-[#FAF8F3] dark:hover:bg-[#16253b] border border-[#E2DACB] dark:border-slate-700/80 hover:border-[#7D3C4E]/45 text-slate-800 dark:text-slate-100 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center justify-center sm:justify-between gap-2 transition-all duration-150 active:scale-[0.98]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#7D3C4E]/[0.09] dark:bg-rose-500/15 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4 text-[#7D3C4E] dark:text-rose-300" />
                </span>
                <span className="text-[12.5px] sm:text-sm font-bold truncate">
                  إحصائيات ومصاهرات
                </span>
              </span>
              <ChevronLeft className="hidden sm:block w-4 h-4 text-slate-400 group-hover:text-[#7D3C4E] group-hover:-translate-x-0.5 transition-all shrink-0" />
            </button>
          </div>
        </div>

        {/* -------------------------------------------------------- */}
        {/* 4. Contribution & Contact Card (Bottom Section)          */}
        {/* -------------------------------------------------------- */}
        <div className="rounded-2xl bg-[#F6F1E6] dark:bg-[#151f31] border border-[#E3D6BC] dark:border-amber-500/20 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#2D4739]/10 dark:bg-emerald-500/15 border border-[#2D4739]/15 dark:border-emerald-400/20 flex items-center justify-center shrink-0 mt-0.5">
              <MessageCircle className="w-5 h-5 text-[#2D4739] dark:text-emerald-300" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[13.5px] sm:text-[15px] font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
                هل لديك وثيقة، صورة، أو ملاحظة للتحديث؟
              </h2>
              <p className="mt-0.5 text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                تواصل مع إدارة المشجرة للتعديل والإضافة
              </p>
            </div>
          </div>

          <a
            href={ADMIN_CONTACT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="تواصل مع إدارة المشجرة عبر واتساب"
            className="min-h-[48px] px-4 sm:px-5 py-2.5 rounded-xl bg-[#2D4739] hover:bg-[#23392D] text-white text-[13px] sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <WhatsAppIcon className="w-[18px] h-[18px] shrink-0" />
            <span>تواصل عبر واتساب</span>
          </a>
        </div>
      </div>
    </section>
  );
});

HomeView.displayName = 'HomeView';
