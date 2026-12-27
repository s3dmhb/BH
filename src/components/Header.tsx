import React, { useState, useRef, useEffect } from 'react';
import { ViewMode, FamilyMember } from '../types/family';
import { HeaderQuickSearch } from './HeaderQuickSearch';
import { PWAInstallButton } from './PWAInstallButton';
import { User } from 'firebase/auth';
import {
  Network,
  GitFork,
  Users,
  BarChart3,
  Plus,
  Settings2,
  Lock,
  LogOut,
  FileImage,
  ListTree,
  GitMerge,
  Sun,
  Moon,
  ALargeSmall,
  MessageSquarePlus,
  Info,
  MoreVertical,
  X
} from 'lucide-react';

export type FontScaleMode = 'normal' | 'large' | 'xlarge';
export type ThemeMode = 'light' | 'dark';

interface HeaderProps {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onOpenAddModal: () => void;
  onOpenAdminPanel: () => void;
  onOpenExportImage?: () => void;
  onOpenSuggestion?: () => void;
  onOpenWelcome?: () => void;
  searchFocusSignal?: number;
  fontScale?: FontScaleMode;
  onCycleFontScale?: () => void;
  themeMode?: ThemeMode;
  onToggleThemeMode?: () => void;
  isAdmin: boolean;
  currentUser?: User | null;
  isCloudConnected?: boolean;
  cloudSyncStatus?: 'connecting' | 'connected' | 'offline' | 'error';
  onOpenLoginModal: () => void;
  onLogout: () => void;
  members: FamilyMember[];
  memberMap?: Map<string, FamilyMember>;
  onSelectMember: (member: FamilyMember) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onViewChange,
  onOpenAddModal,
  onOpenAdminPanel,
  onOpenExportImage,
  onOpenSuggestion,
  onOpenWelcome,
  searchFocusSignal = 0,
  fontScale = 'normal',
  onCycleFontScale,
  themeMode = 'light',
  onToggleThemeMode,
  isAdmin,
  currentUser,
  onOpenLoginModal,
  onLogout,
  members,
  memberMap,
  onSelectMember
}) => {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const fontScaleLabel =
    fontScale === 'normal' ? 'عادي' : fontScale === 'large' ? 'كبير' : 'كبير جداً';
  const fontScaleShort =
    fontScale === 'normal' ? 'أ' : fontScale === 'large' ? 'أ+' : 'أ++';

  // Close More dropdown on outside click / touch or Escape key
  useEffect(() => {
    if (!isMoreMenuOpen) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMoreMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreMenuOpen]);

  const runMenuAction = (action?: () => void) => {
    setIsMoreMenuOpen(false);
    action?.();
  };

  return (
    <header className="relative shrink-0 z-50 w-full border-b border-slate-200/85 shadow-[0_2px_12px_rgba(15,23,42,0.04)] px-3 sm:px-5 lg:px-6 pt-safe pb-2 sm:py-2.5 transition-colors duration-200">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 glass-panel border-0 shadow-none pointer-events-none"
      />
      <div className="max-w-7xl 2xl:max-w-[1700px] mx-auto flex items-center justify-between gap-2 md:gap-3 min-h-[44px]">
        {/* Zone 1: Clean Brand Wordmark & Crest */}
        <div className="flex items-center gap-2.5 min-w-0 shrink">
          <img
            src="./icon.svg"
            alt="شعار مشجرة البوحسون التفاعلية"
            width={36}
            height={36}
            decoding="async"
            className="w-9 h-9 rounded-xl object-contain shrink-0 shadow-xs"
          />
          <div className="flex flex-col min-w-0">
            <span className="text-[15px] sm:text-base lg:text-[17px] font-extrabold tracking-tight text-slate-900 truncate leading-snug">
              مشجرة البوحسون التفاعلية
            </span>
            <span className="text-[11px] text-slate-500 font-medium truncate hidden sm:block leading-tight">
              فخذ النواصر · آل جابر · قبيلة آل بوعينين
            </span>
          </div>
        </div>

        {/* Zone 2: Navigation Views (Desktop Segmented Native Bar — md+) */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200 rounded-2xl shrink-0"
        >
          <button
            type="button"
            aria-current={currentView === 'tree' ? 'page' : undefined}
            onClick={() => onViewChange('tree')}
            className={`relative min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'tree'
                ? 'bg-white text-sky-900 shadow-xs border border-sky-200/90 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
            }`}
          >
            <Network className="w-4 h-4 text-sky-600 shrink-0" />
            <span>الشجرة</span>
          </button>

          <button
            type="button"
            aria-current={currentView === 'outline' ? 'page' : undefined}
            onClick={() => onViewChange('outline')}
            className={`relative min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'outline'
                ? 'bg-white text-indigo-900 shadow-xs border border-indigo-200/90 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
            }`}
          >
            <ListTree className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="hidden xl:inline">القائمة الشجرية</span>
            <span className="xl:hidden">القائمة</span>
          </button>

          <button
            type="button"
            aria-current={currentView === 'kinship' ? 'page' : undefined}
            onClick={() => onViewChange('kinship')}
            className={`relative min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'kinship'
                ? 'bg-white text-violet-900 shadow-xs border border-violet-200/90 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
            }`}
          >
            <GitMerge className="w-4 h-4 text-violet-600 shrink-0" />
            <span className="hidden xl:inline">صلة القرابة</span>
            <span className="xl:hidden">القرابة</span>
          </button>

          <button
            type="button"
            aria-current={currentView === 'lineage' ? 'page' : undefined}
            onClick={() => onViewChange('lineage')}
            className={`relative min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'lineage'
                ? 'bg-white text-amber-900 shadow-xs border border-amber-300/90 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
            }`}
          >
            <GitFork className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="hidden xl:inline">مسار النسب</span>
            <span className="xl:hidden">النسب</span>
          </button>

          <button
            type="button"
            aria-current={currentView === 'directory' ? 'page' : undefined}
            onClick={() => onViewChange('directory')}
            className={`relative min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'directory'
                ? 'bg-white text-teal-900 shadow-xs border border-teal-200/90 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
            }`}
          >
            <Users className="w-4 h-4 text-teal-600 shrink-0" />
            <span>الدليل</span>
          </button>

          <button
            type="button"
            aria-current={currentView === 'stats' ? 'page' : undefined}
            onClick={() => onViewChange('stats')}
            className={`relative min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'stats'
                ? 'bg-white text-rose-900 shadow-xs border border-rose-200/90 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="hidden xl:inline">الإحصائيات</span>
            <span className="xl:hidden">إحصاء</span>
          </button>
        </nav>

        {/* Zone 3: Quick Search + Balanced Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Quick Instant Search (44x44 trigger on < lg, inline input on lg+) */}
          <HeaderQuickSearch
            members={members}
            memberMap={memberMap}
            onSelectMember={onSelectMember}
            focusSignal={searchFocusSignal}
            className="lg:w-44 xl:w-48 2xl:w-56 shrink-0"
          />

          {/* Full Desktop Action Bar (xl+ — clean, balanced, without redundant print button) */}
          <div className="hidden xl:flex items-center gap-1.5">
            <PWAInstallButton variant="toolbar" />

            {onOpenWelcome && (
              <button
                type="button"
                onClick={onOpenWelcome}
                title="البوابة الترحيبية ودليل الاستخدام"
                aria-label="البوابة الترحيبية"
                className="h-10 w-10 text-xs font-medium text-slate-600 glass-btn rounded-xl flex items-center justify-center hover:text-sky-700 transition-all active:scale-95"
              >
                <Info className="w-4 h-4 text-sky-600" />
              </button>
            )}

            {onCycleFontScale && (
              <button
                type="button"
                onClick={onCycleFontScale}
                title={`تغيير حجم الخط لكبار السن — الحالي: ${fontScaleLabel}`}
                aria-label={`تغيير حجم الخط — الحالي: ${fontScaleLabel}`}
                className={`h-10 px-3 text-xs font-bold glass-btn rounded-xl flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap ${
                  fontScale !== 'normal'
                    ? 'border-sky-400 text-sky-700 bg-sky-50'
                    : 'text-slate-700'
                }`}
              >
                <ALargeSmall className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="text-xs font-extrabold leading-none">{fontScaleShort}</span>
              </button>
            )}

            {onToggleThemeMode && (
              <button
                type="button"
                onClick={onToggleThemeMode}
                title={themeMode === 'dark' ? 'التبديل إلى الوضع النهاري الفاتح' : 'التبديل إلى الوضع الليلي المريح'}
                aria-label={themeMode === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                className="h-10 w-10 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center justify-center transition-all active:scale-95"
              >
                {themeMode === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-600" />
                )}
              </button>
            )}

            {onOpenSuggestion && (
              <button
                type="button"
                onClick={onOpenSuggestion}
                title="طلب إضافة أو تعديل بيانات في الشجرة"
                className="h-10 px-3 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
              >
                <MessageSquarePlus className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="hidden 2xl:inline">طلب تعديل</span>
              </button>
            )}

            {onOpenExportImage && (
              <button
                type="button"
                onClick={onOpenExportImage}
                title="تصدير وطباعة المشجرة (A3 / كتيّب A4)"
                className="h-10 px-3 text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
              >
                <FileImage className="w-4 h-4 text-sky-600 shrink-0" />
                <span>تصدير</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAdminPanel}
              title="لوحة الإدارة والنسخ الاحتياطي"
              aria-label="لوحة الإدارة"
              className="h-10 px-3 text-xs font-semibold text-slate-700 glass-btn rounded-xl flex items-center gap-1.5 hover:text-slate-900 active:scale-95 whitespace-nowrap"
            >
              <Settings2 className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="hidden 2xl:inline">الإدارة</span>
            </button>

            {isAdmin ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="h-10 px-3.5 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl shadow-xs flex items-center gap-1.5 transition-all whitespace-nowrap active:scale-95"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>إضافة فرد</span>
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  title={`تسجيل خروج (${currentUser?.email || 'saad'})`}
                  className="h-10 px-3 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl flex items-center gap-1.5 transition-all whitespace-nowrap active:scale-95"
                >
                  {currentUser?.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded-full object-cover"
                    />
                  ) : null}
                  <span>
                    {currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'سعد')}
                  </span>
                  <LogOut className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenLoginModal}
                className="h-10 px-3.5 text-xs font-bold text-slate-700 glass-btn hover:text-slate-900 hover:border-sky-400 rounded-xl flex items-center gap-1.5 transition-all whitespace-nowrap active:scale-95"
                title="دخول المشرف لإضافة وتعديل وحذف السجلات"
              >
                <Lock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span>دخول المشرف</span>
              </button>
            )}
          </div>

          {/* Tablet Quick Controls (md to xl) */}
          <div className="hidden md:flex xl:hidden items-center gap-1.5">
            {onCycleFontScale && (
              <button
                type="button"
                onClick={onCycleFontScale}
                title={`تغيير حجم الخط — الحالي: ${fontScaleLabel}`}
                aria-label={`تغيير حجم الخط — الحالي: ${fontScaleLabel}`}
                className={`h-10 min-w-[44px] px-2.5 text-xs font-bold glass-btn rounded-xl flex items-center justify-center gap-1 transition-all active:scale-95 ${
                  fontScale !== 'normal'
                    ? 'border-sky-400 text-sky-700 bg-sky-50'
                    : 'text-slate-700'
                }`}
              >
                <ALargeSmall className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="text-[11px] font-extrabold leading-none">{fontScaleShort}</span>
              </button>
            )}

            {onToggleThemeMode && (
              <button
                type="button"
                onClick={onToggleThemeMode}
                title={themeMode === 'dark' ? 'التبديل إلى الوضع النهاري الفاتح' : 'التبديل إلى الوضع الليلي المريح'}
                aria-label={themeMode === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                className="h-10 w-10 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center justify-center transition-all active:scale-95"
              >
                {themeMode === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-600" />
                )}
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAddModal}
                title="إضافة فرد جديد"
                className="h-10 px-3 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl shadow-xs flex items-center gap-1.5 transition-all whitespace-nowrap active:scale-95"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">إضافة</span>
              </button>
            )}
          </div>

          {/* Unified "المزيد" Dropdown Trigger (Mobile < md & Tablet md–xl; strict >= 44x44 hitbox) */}
          <div ref={moreMenuRef} className="relative xl:hidden">
            <button
              type="button"
              onClick={() => setIsMoreMenuOpen((prev) => !prev)}
              aria-expanded={isMoreMenuOpen}
              aria-haspopup="menu"
              aria-label="المزيد من الخيارات"
              title="المزيد من الخيارات والأدوات"
              className={`min-h-[44px] min-w-[44px] md:h-10 md:w-auto md:px-3 rounded-xl glass-btn flex items-center justify-center gap-1.5 text-xs font-bold transition-all active:scale-95 ${
                isMoreMenuOpen
                  ? 'border-sky-400 bg-sky-50 text-sky-700 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {isMoreMenuOpen ? (
                <X className="w-5 h-5 md:w-4 md:h-4 text-sky-600 shrink-0" />
              ) : (
                <MoreVertical className="w-5 h-5 md:w-4 md:h-4 text-slate-700 shrink-0" />
              )}
              <span className="hidden lg:inline whitespace-nowrap">المزيد</span>
            </button>

            {/* Mobile-Safe RTL Dropdown Menu (Clamped inside viewport, zero horizontal overflow, >= 46px rows) */}
            {isMoreMenuOpen && (
              <div
                role="menu"
                aria-label="قائمة الخيارات والأدوات"
                className="absolute top-full left-0 mt-2 z-50 w-[min(calc(100vw-24px),308px)] max-h-[calc(100dvh-96px)] overflow-y-auto app-scroll-area rounded-2xl glass-panel bg-white/98 border border-slate-200 shadow-2xl p-2.5 text-right animate-in fade-in slide-in-from-top-1 duration-150"
              >
                {/* Menu Header */}
                <div className="flex items-center justify-between px-2.5 py-2 mb-1.5 border-b border-slate-200">
                  <span className="text-xs font-extrabold text-slate-800">
                    القائمة والأدوات
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMoreMenuOpen(false)}
                    aria-label="إغلاق القائمة"
                    className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Display & Reading Preferences */}
                <div className="space-y-1.5">
                  {onCycleFontScale && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onCycleFontScale}
                      className="w-full min-h-[46px] flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 bg-slate-50/70 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors active:scale-[0.99]"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                          <ALargeSmall className="w-4 h-4 text-sky-600" />
                        </span>
                        <span className="truncate">حجم الخط ({fontScaleShort})</span>
                      </span>
                      <span className="text-xs font-bold text-sky-700 shrink-0">
                        {fontScaleLabel}
                      </span>
                    </button>
                  )}

                  {onToggleThemeMode && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onToggleThemeMode}
                      className="w-full min-h-[46px] flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 bg-slate-50/70 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors active:scale-[0.99]"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-indigo-50 border border-slate-200 flex items-center justify-center shrink-0">
                          {themeMode === 'dark' ? (
                            <Sun className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Moon className="w-4 h-4 text-indigo-600" />
                          )}
                        </span>
                        <span className="truncate">
                          {themeMode === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-slate-500 shrink-0">
                        {themeMode === 'dark' ? 'ليلي' : 'نهاري'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="my-2 border-t border-slate-200" />

                {/* Export, Contribution, Welcome Guide & PWA (Print consolidated inside Export modal) */}
                <div className="space-y-1.5">
                  {onOpenExportImage && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenExportImage)}
                      className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-bold text-sky-900 bg-sky-50/80 hover:bg-sky-100/80 border border-sky-200/80 transition-colors active:scale-[0.99]"
                    >
                      <span className="w-8 h-8 rounded-lg bg-white border border-sky-200 flex items-center justify-center shrink-0">
                        <FileImage className="w-4 h-4 text-sky-600" />
                      </span>
                      <span className="truncate">تصدير وطباعة المشجرة</span>
                    </button>
                  )}

                  {onOpenSuggestion && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenSuggestion)}
                      className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors active:scale-[0.99]"
                    >
                      <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                        <MessageSquarePlus className="w-4 h-4 text-emerald-600" />
                      </span>
                      <span className="truncate">طلب إضافة / تعديل بيانات</span>
                    </button>
                  )}

                  {onOpenWelcome && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenWelcome)}
                      className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors active:scale-[0.99]"
                    >
                      <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                        <Info className="w-4 h-4 text-sky-600" />
                      </span>
                      <span className="truncate">البوابة الترحيبية ودليل الاستخدام</span>
                    </button>
                  )}

                  <PWAInstallButton variant="menu-item" />
                </div>

                <div className="my-2 border-t border-slate-200" />

                {/* Admin Panel & Login / Logout */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenAdminPanel)}
                    className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors active:scale-[0.99]"
                  >
                    <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      <Settings2 className="w-4 h-4 text-slate-600" />
                    </span>
                    <span className="truncate">لوحة الإدارة والنسخ الاحتياطي</span>
                  </button>

                  {isAdmin ? (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onOpenAddModal)}
                        className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-bold text-white bg-sky-700 hover:bg-sky-800 shadow-xs transition-all active:scale-[0.99]"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span className="truncate">إضافة فرد جديد للشجرة</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onLogout)}
                        className="w-full min-h-[46px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors active:scale-[0.99]"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <LogOut className="w-4 h-4 text-amber-700 shrink-0" />
                          <span className="truncate">
                            تسجيل الخروج ({currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'سعد')})
                          </span>
                        </span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenLoginModal)}
                      className="w-full min-h-[46px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors active:scale-[0.99]"
                    >
                      <Lock className="w-4 h-4 text-sky-600 shrink-0" />
                      <span className="truncate">تسجيل دخول المشرف</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

interface MobileBottomNavProps {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
}

const MOBILE_NAV_ITEMS: Array<{
  id: ViewMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
  idleIconClass: string;
}> = [
  {
    id: 'tree',
    label: 'الشجرة',
    Icon: Network,
    activeClass: 'bg-sky-600 text-white shadow-sm shadow-sky-600/20',
    idleIconClass: 'text-sky-600',
  },
  {
    id: 'outline',
    label: 'القائمة',
    Icon: ListTree,
    activeClass: 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20',
    idleIconClass: 'text-indigo-600',
  },
  {
    id: 'kinship',
    label: 'القرابة',
    Icon: GitMerge,
    activeClass: 'bg-violet-600 text-white shadow-sm shadow-violet-600/20',
    idleIconClass: 'text-violet-600',
  },
  {
    id: 'lineage',
    label: 'النسب',
    Icon: GitFork,
    activeClass: 'bg-amber-600 text-white shadow-sm shadow-amber-600/20',
    idleIconClass: 'text-amber-600',
  },
  {
    id: 'directory',
    label: 'الدليل',
    Icon: Users,
    activeClass: 'bg-teal-600 text-white shadow-sm shadow-teal-600/20',
    idleIconClass: 'text-teal-600',
  },
  {
    id: 'stats',
    label: 'إحصاء',
    Icon: BarChart3,
    activeClass: 'bg-rose-600 text-white shadow-sm shadow-rose-600/20',
    idleIconClass: 'text-rose-600',
  },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onViewChange,
}) => {
  return (
    <nav
      aria-label="التنقل الرئيسي للجوال"
      className="md:hidden shrink-0 relative z-40 w-full glass-panel border-0 border-t border-slate-200/90 px-1.5 pt-1.5 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.05)]"
    >
      <div className="grid grid-cols-6 gap-1 max-w-lg mx-auto">
        {MOBILE_NAV_ITEMS.map(({ id, label, Icon, activeClass, idleIconClass }) => {
          const isActive = currentView === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onViewChange(id)}
              className={`relative min-h-[52px] flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl transition-all duration-150 active:scale-95 select-none ${
                isActive
                  ? `${activeClass} font-bold`
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-semibold'
              }`}
            >
              <Icon
                className={`w-[20px] h-[20px] mb-1 shrink-0 transition-transform duration-150 ${
                  isActive ? 'text-white scale-105' : idleIconClass
                }`}
              />
              <span className="text-[11px] leading-none whitespace-nowrap truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
