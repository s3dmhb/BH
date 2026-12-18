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
  Printer,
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
  onPrint: () => void;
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
  onPrint,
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
  isCloudConnected = true,
  cloudSyncStatus = 'connected',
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

  const syncTitle =
    cloudSyncStatus === 'error'
      ? 'تعذر الاتصال بالسحابة — يتم عرض النسخة المحلية'
      : isCloudConnected
      ? 'مزامنة سحابية حية نشطة (Firebase Firestore)'
      : 'جاري الاتصال بالسحابة...';

  return (
    <>
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-slate-200/80 px-3 sm:px-5 lg:px-6 py-2 sm:py-2.5 transition-all duration-200">
        <div className="max-w-7xl 2xl:max-w-[1700px] mx-auto flex items-center justify-between gap-2 md:gap-3">
          {/* Zone 1: Brand Wordmark, Favicon Logo & Cloud Sync Status */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
            <img
              src="./icon.svg"
              alt="شعار مشجرة البوحسون التفاعلية"
              width={36}
              height={36}
              decoding="async"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-contain shrink-0 shadow-xs"
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="text-[13.5px] sm:text-base lg:text-lg font-extrabold tracking-tight text-slate-900 truncate">
                  مشجرة البوحسون التفاعلية
                </span>

                {/* Clean Sync Status Dot on mobile/tablet; Full badge on 2XL */}
                <span
                  title={syncTitle}
                  aria-label={syncTitle}
                  className="inline-flex items-center gap-1.5 px-1.5 2xl:px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 border border-slate-200 text-slate-700 shadow-xs shrink-0"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      cloudSyncStatus === 'error'
                        ? 'bg-rose-500'
                        : isCloudConnected
                        ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]'
                        : 'bg-amber-500'
                    }`}
                  />
                  <span className="hidden 2xl:inline whitespace-nowrap">
                    {cloudSyncStatus === 'error' ? 'وضع محلي' : 'سحابة حية'}
                  </span>
                </span>
              </div>
              <span className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate hidden sm:block">
                فخذ النواصر · آل جابر · قبيلة آل بوعينين
              </span>
            </div>
          </div>

          {/* Zone 2: Navigation Views (Desktop Segmented Apple Bar — md+) */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-0.5 p-1 bg-slate-100/90 border border-slate-200 rounded-2xl shadow-inner shrink-0"
          >
            <button
              type="button"
              onClick={() => onViewChange('tree')}
              className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'tree'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>الشجرة</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('outline')}
              className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'outline'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <ListTree className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="hidden xl:inline">القائمة الشجرية</span>
              <span className="xl:hidden">القائمة</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('kinship')}
              className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'kinship'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <GitMerge className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              <span className="hidden xl:inline">صلة القرابة</span>
              <span className="xl:hidden">القرابة</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('lineage')}
              className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'lineage'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <GitFork className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="hidden xl:inline">مسار النسب</span>
              <span className="xl:hidden">النسب</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('directory')}
              className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'directory'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>الدليل</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('stats')}
              className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'stats'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span className="hidden xl:inline">الإحصائيات</span>
              <span className="xl:hidden">إحصاء</span>
            </button>
          </nav>

          {/* Zone 3: Quick Search + Responsive Tool Controls & Unified More Dropdown */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Quick Instant Search (Compact magnifying glass on < lg, inline input on lg+) */}
            <HeaderQuickSearch
              members={members}
              memberMap={memberMap}
              onSelectMember={onSelectMember}
              focusSignal={searchFocusSignal}
              className="lg:w-44 xl:w-48 2xl:w-60 shrink-0"
            />

            {/* Full Desktop Action Bar (xl+ — all tool groups visible inline with zero clipping) */}
            <div className="hidden xl:flex items-center gap-1.5">
              <PWAInstallButton variant="toolbar" />

              {onOpenWelcome && (
                <button
                  type="button"
                  onClick={onOpenWelcome}
                  title="البوابة الترحيبية ودليل الاستخدام"
                  aria-label="البوابة الترحيبية"
                  className="p-2 text-xs font-medium text-slate-600 glass-btn rounded-xl flex items-center justify-center hover:text-sky-700 transition-all active:scale-95"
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
                  className={`px-2.5 py-2 text-xs font-bold glass-btn rounded-xl flex items-center gap-1 transition-all active:scale-95 ${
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
                  className="p-2 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center justify-center transition-all active:scale-95"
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
                  className="p-2 2xl:px-2.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <MessageSquarePlus className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="hidden 2xl:inline whitespace-nowrap">طلب تعديل</span>
                </button>
              )}

              {onOpenExportImage && (
                <button
                  type="button"
                  onClick={onOpenExportImage}
                  title="تصدير شجرة العائلة (PNG / SVG / PDF / GEDCOM)"
                  className="p-2 2xl:px-2.5 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center gap-1.5 hover:text-slate-900"
                >
                  <FileImage className="w-4 h-4 text-sky-600" />
                  <span className="hidden 2xl:inline whitespace-nowrap">تصدير</span>
                </button>
              )}

              <button
                type="button"
                onClick={onPrint}
                title="طباعة الشجرة وحفظ تقرير PDF"
                className="p-2 2xl:px-2.5 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center gap-1.5 hover:text-slate-900"
              >
                <Printer className="w-4 h-4 text-slate-500" />
                <span className="hidden 2xl:inline whitespace-nowrap">طباعة</span>
              </button>

              <button
                type="button"
                onClick={onOpenAdminPanel}
                title="لوحة الإدارة والنسخ الاحتياطي"
                className="p-2 2xl:px-2.5 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center gap-1.5 hover:text-slate-900"
              >
                <Settings2 className="w-4 h-4 text-slate-500" />
                <span className="hidden 2xl:inline whitespace-nowrap">الإدارة</span>
              </button>

              {isAdmin ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 rounded-xl shadow-md flex items-center gap-1 transition-all whitespace-nowrap active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة فرد</span>
                  </button>

                  <button
                    type="button"
                    onClick={onLogout}
                    title={`تسجيل خروج (${currentUser?.email || 'saad'})`}
                    className="px-2.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl flex items-center gap-1 transition-colors whitespace-nowrap"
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
                    <LogOut className="w-3.5 h-3.5 text-amber-700" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLoginModal}
                  className="px-3 py-2 text-xs font-medium text-slate-700 glass-btn hover:text-slate-900 hover:border-sky-400 rounded-xl flex items-center gap-1.5 transition-all whitespace-nowrap"
                  title="دخول المشرف لإضافة وتعديل وحذف السجلات"
                >
                  <Lock className="w-3.5 h-3.5 text-sky-600" />
                  <span>دخول المشرف</span>
                </button>
              )}
            </div>

            {/* Tablet Quick Controls (md to xl — primary display toggles inline, secondary tools inside More dropdown) */}
            <div className="hidden md:flex xl:hidden items-center gap-1">
              {onCycleFontScale && (
                <button
                  type="button"
                  onClick={onCycleFontScale}
                  title={`تغيير حجم الخط — الحالي: ${fontScaleLabel}`}
                  aria-label={`تغيير حجم الخط — الحالي: ${fontScaleLabel}`}
                  className={`h-9 px-2 text-xs font-bold glass-btn rounded-xl flex items-center gap-1 transition-all active:scale-95 ${
                    fontScale !== 'normal'
                      ? 'border-sky-400 text-sky-700 bg-sky-50'
                      : 'text-slate-700'
                  }`}
                >
                  <ALargeSmall className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="text-[10px] font-extrabold leading-none">{fontScaleShort}</span>
                </button>
              )}

              {onToggleThemeMode && (
                <button
                  type="button"
                  onClick={onToggleThemeMode}
                  title={themeMode === 'dark' ? 'التبديل إلى الوضع النهاري الفاتح' : 'التبديل إلى الوضع الليلي المريح'}
                  aria-label={themeMode === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                  className="h-9 w-9 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center justify-center transition-all active:scale-95"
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
                  className="h-9 px-2.5 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 rounded-xl shadow-sm flex items-center gap-1 transition-all whitespace-nowrap active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden lg:inline">إضافة</span>
                </button>
              )}
            </div>

            {/* Unified "المزيد" Dropdown Trigger (Mobile < md and Tablet md–xl; hidden on xl+) */}
            <div ref={moreMenuRef} className="relative xl:hidden">
              <button
                type="button"
                onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                aria-expanded={isMoreMenuOpen}
                aria-haspopup="menu"
                aria-label="المزيد من الخيارات"
                title="المزيد من الخيارات والأدوات"
                className={`h-11 w-11 md:h-9 md:w-auto md:px-2.5 rounded-xl glass-btn flex items-center justify-center gap-1 text-xs font-bold transition-all active:scale-95 ${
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

              {/* Glassmorphism RTL Dropdown Menu (Strictly clamped inside 360px & 390px viewports) */}
              {isMoreMenuOpen && (
                <div
                  role="menu"
                  aria-label="قائمة الخيارات والأدوات"
                  className="absolute top-full left-0 mt-2 z-50 w-[min(calc(100vw-24px),288px)] max-h-[calc(100dvh-84px)] overflow-y-auto rounded-2xl glass-panel bg-white/95 border border-slate-200 shadow-2xl p-2 text-right animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  {/* Menu Header */}
                  <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-slate-200">
                    <span className="text-[11px] font-extrabold text-slate-800">
                      القائمة والأدوات
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-500">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isCloudConnected ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span>{isCloudConnected ? 'سحابة حية' : 'وضع محلي'}</span>
                    </span>
                  </div>

                  {/* 1 & 2: Display & Reading Preferences */}
                  <div className="space-y-1">
                    {onCycleFontScale && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={onCycleFontScale}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50/60 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                            <ALargeSmall className="w-4 h-4 text-sky-600" />
                          </span>
                          <span className="truncate">تكبير / تصغير الخط (أ+ / أ-)</span>
                        </span>
                        <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 shrink-0">
                          {fontScaleLabel}
                        </span>
                      </button>
                    )}

                    {onToggleThemeMode && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={onToggleThemeMode}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50/60 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-slate-200 flex items-center justify-center shrink-0">
                            {themeMode === 'dark' ? (
                              <Sun className="w-4 h-4 text-amber-500" />
                            ) : (
                              <Moon className="w-4 h-4 text-indigo-600" />
                            )}
                          </span>
                          <span className="truncate">
                            {themeMode === 'dark' ? 'الوضع النهاري الفاتح' : 'الوضع الليلي المريح'}
                          </span>
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                          {themeMode === 'dark' ? 'ليلي' : 'نهاري'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="my-1.5 border-t border-slate-200" />

                  {/* 3, 4, 5, 6: Contribution, Export, Print, Welcome Guide & PWA */}
                  <div className="space-y-1">
                    {onOpenSuggestion && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onOpenSuggestion)}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors"
                      >
                        <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                          <MessageSquarePlus className="w-4 h-4 text-emerald-600" />
                        </span>
                        <span className="truncate">طلب إضافة / تعديل بيانات</span>
                      </button>
                    )}

                    {onOpenExportImage && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onOpenExportImage)}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                      >
                        <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                          <FileImage className="w-4 h-4 text-sky-600" />
                        </span>
                        <span className="truncate">تصدير المشجرة كصورة / PDF</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onPrint)}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                    >
                      <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        <Printer className="w-4 h-4 text-slate-600" />
                      </span>
                      <span className="truncate">طباعة المشجرة</span>
                    </button>

                    {onOpenWelcome && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onOpenWelcome)}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                      >
                        <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                          <Info className="w-4 h-4 text-sky-600" />
                        </span>
                        <span className="truncate">البوابة الترحيبية ودليل الاستخدام</span>
                      </button>
                    )}

                    <PWAInstallButton variant="menu-item" />
                  </div>

                  <div className="my-1.5 border-t border-slate-200" />

                  {/* 7: Admin Panel & Login / Logout */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenAdminPanel)}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                    >
                      <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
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
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-l from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 shadow-xs transition-all"
                        >
                          <Plus className="w-4 h-4 shrink-0" />
                          <span className="truncate">إضافة فرد جديد للشجرة</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => runMenuAction(onLogout)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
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
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors"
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

      {/* Floating Apple iOS Bottom Navigation Dock on Mobile (Thumb Reachable — 6 Clean Equal Columns) */}
      <nav
        aria-label="التنقل الرئيسي للجوال"
        className="md:hidden fixed bottom-2 inset-x-2 sm:inset-x-4 z-40 bg-white/95 backdrop-blur-2xl rounded-2xl p-1 shadow-[0_12px_40px_rgba(15,23,42,0.14)] border border-slate-200/90 grid grid-cols-6 gap-0.5 pb-safe"
      >
        <button
          type="button"
          onClick={() => onViewChange('tree')}
          className={`min-h-[48px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all ${
            currentView === 'tree'
              ? 'bg-sky-600 text-white font-bold shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Network className={`w-4 h-4 mb-0.5 shrink-0 ${currentView === 'tree' ? 'text-white' : 'text-sky-600'}`} />
          <span className="text-[9.5px] leading-tight whitespace-nowrap truncate max-w-full">الشجرة</span>
        </button>

        <button
          type="button"
          onClick={() => onViewChange('outline')}
          className={`min-h-[48px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all ${
            currentView === 'outline'
              ? 'bg-indigo-600 text-white font-bold shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <ListTree className={`w-4 h-4 mb-0.5 shrink-0 ${currentView === 'outline' ? 'text-white' : 'text-indigo-600'}`} />
          <span className="text-[9.5px] leading-tight whitespace-nowrap truncate max-w-full">القائمة</span>
        </button>

        <button
          type="button"
          onClick={() => onViewChange('kinship')}
          className={`min-h-[48px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all ${
            currentView === 'kinship'
              ? 'bg-violet-600 text-white font-bold shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <GitMerge className={`w-4 h-4 mb-0.5 shrink-0 ${currentView === 'kinship' ? 'text-white' : 'text-violet-600'}`} />
          <span className="text-[9.5px] leading-tight whitespace-nowrap truncate max-w-full">القرابة</span>
        </button>

        <button
          type="button"
          onClick={() => onViewChange('lineage')}
          className={`min-h-[48px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all ${
            currentView === 'lineage'
              ? 'bg-amber-600 text-white font-bold shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <GitFork className={`w-4 h-4 mb-0.5 shrink-0 ${currentView === 'lineage' ? 'text-white' : 'text-amber-600'}`} />
          <span className="text-[9.5px] leading-tight whitespace-nowrap truncate max-w-full">النسب</span>
        </button>

        <button
          type="button"
          onClick={() => onViewChange('directory')}
          className={`min-h-[48px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all ${
            currentView === 'directory'
              ? 'bg-teal-600 text-white font-bold shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Users className={`w-4 h-4 mb-0.5 shrink-0 ${currentView === 'directory' ? 'text-white' : 'text-teal-600'}`} />
          <span className="text-[9.5px] leading-tight whitespace-nowrap truncate max-w-full">الدليل</span>
        </button>

        <button
          type="button"
          onClick={() => onViewChange('stats')}
          className={`min-h-[48px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all ${
            currentView === 'stats'
              ? 'bg-rose-600 text-white font-bold shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <BarChart3 className={`w-4 h-4 mb-0.5 shrink-0 ${currentView === 'stats' ? 'text-white' : 'text-rose-600'}`} />
          <span className="text-[9.5px] leading-tight whitespace-nowrap truncate max-w-full">إحصاء</span>
        </button>
      </nav>
    </>
  );
};
