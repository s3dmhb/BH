import React from 'react';
import { ViewMode, FamilyMember } from '../types/family';
import { HeritageCrest } from './HeritageCrest';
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
  Info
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
  const fontScaleLabel =
    fontScale === 'normal' ? 'عادي' : fontScale === 'large' ? 'كبير' : 'كبير جداً';
  const fontScaleShort =
    fontScale === 'normal' ? 'أ' : fontScale === 'large' ? 'أ+' : 'أ++';

  return (
    <>
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-slate-200/80 px-3 sm:px-6 md:px-8 py-2.5 sm:py-3 transition-all duration-200">
        <div className="max-w-7xl 2xl:max-w-[1700px] mx-auto flex items-center justify-between gap-2 sm:gap-6">
          
          {/* Zone 1: Brand Wordmark & Heritage Crest & Cloud Live Indicator */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <HeritageCrest size={36} className="sm:w-10 sm:h-10 shrink-0 drop-shadow-[0_2px_12px_rgba(2,132,199,0.15)]" />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg md:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
                  شجرة عائلة البوحسون
                </span>
                {/* Live Cloud Sync Indicator */}
                <span
                  title={isCloudConnected ? "مزامنة سحابية حية نشطة (Firebase Firestore)" : "جاري الاتصال بالسحابة..."}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 border border-slate-200 text-slate-700 shadow-xs"
                >
                  <span className={`w-2 h-2 rounded-full ${isCloudConnected ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]' : 'bg-amber-500'}`} />
                  <span className="hidden sm:inline">سحابة حية (Firestore)</span>
                </span>
              </div>
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium whitespace-nowrap hidden xs:inline">
                فخذ النواصر · آل جابر · قبيلة آل بوعينين
              </span>
            </div>
          </div>

          {/* Quick Instant Search Bar */}
          <HeaderQuickSearch
            members={members}
            memberMap={memberMap}
            onSelectMember={onSelectMember}
            focusSignal={searchFocusSignal}
            className="flex-1 max-w-[180px] sm:max-w-[220px] md:max-w-[240px] lg:max-w-xs xl:max-w-sm mx-1 sm:mx-2"
          />

          {/* Zone 2: Navigation Views (Desktop Segmented Apple Bar) */}
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 p-1 bg-slate-100/90 border border-slate-200 rounded-2xl shadow-inner overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => onViewChange('tree')}
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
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
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'outline'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <ListTree className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>القائمة الشجرية</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('kinship')}
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'kinship'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <GitMerge className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              <span>صلة القرابة</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('lineage')}
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'lineage'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <GitFork className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>مسار النسب</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChange('directory')}
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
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
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                currentView === 'stats'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>الإحصائيات</span>
            </button>
          </nav>

          {/* Zone 3: Primary Action & Tools */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* In-App PWA Install Prompt (Auto-hides when installed) */}
            <PWAInstallButton />

            {/* Quiet Welcome / Quick Start Info Button */}
            {onOpenWelcome && (
              <button
                type="button"
                onClick={onOpenWelcome}
                title="البوابة الترحيبية ودليل البدء السريع"
                aria-label="البوابة الترحيبية"
                className="p-2 text-xs font-medium text-slate-600 glass-btn rounded-xl flex items-center justify-center hover:text-sky-700 transition-all active:scale-95"
              >
                <Info className="w-4 h-4 text-sky-600" />
              </button>
            )}

            {/* Accessibility: Font Size Cycle Button (Normal / Large / X-Large) */}
            {onCycleFontScale && (
              <button
                type="button"
                onClick={onCycleFontScale}
                title={`تغيير حجم الخط لكبار السن — الحالي: ${fontScaleLabel}`}
                aria-label={`تغيير حجم الخط — الحالي: ${fontScaleLabel}`}
                className={`p-1.5 sm:px-2.5 sm:py-2 text-xs font-bold glass-btn rounded-xl flex items-center gap-1 transition-all active:scale-95 ${
                  fontScale !== 'normal'
                    ? 'border-sky-400 text-sky-700 bg-sky-50'
                    : 'text-slate-700'
                }`}
              >
                <ALargeSmall className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="text-[11px] font-extrabold leading-none">{fontScaleShort}</span>
              </button>
            )}

            {/* Theme Mode Toggle (Light / Dark) */}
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

            {/* User Contribution Bridge: Request Add / Edit */}
            {onOpenSuggestion && (
              <button
                type="button"
                onClick={onOpenSuggestion}
                title="طلب إضافة أو تعديل بيانات في الشجرة"
                className="p-2 sm:px-2.5 sm:py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl flex items-center gap-1.5 transition-all active:scale-95"
              >
                <MessageSquarePlus className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="hidden 2xl:inline whitespace-nowrap">طلب إضافة / تعديل</span>
              </button>
            )}

            {/* Export as Image Button */}
            {onOpenExportImage && (
              <button
                onClick={onOpenExportImage}
                title="تصدير شجرة العائلة (PNG / SVG / PDF / GEDCOM)"
                className="p-2 sm:px-2.5 sm:py-2 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center gap-1.5 hover:text-slate-900"
              >
                <FileImage className="w-4 h-4 text-sky-600" />
                <span className="hidden 2xl:inline whitespace-nowrap">تصدير</span>
              </button>
            )}

            {/* Print button (desktop) */}
            <button
              onClick={onPrint}
              title="طباعة الشجرة وحفظ تقرير PDF"
              className="hidden sm:flex p-2 sm:px-2.5 sm:py-2 text-xs font-medium text-slate-700 glass-btn rounded-xl items-center gap-1.5 hover:text-slate-900"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              <span className="hidden 2xl:inline whitespace-nowrap">طباعة</span>
            </button>

            {/* Backup / Admin button */}
            <button
              onClick={onOpenAdminPanel}
              title="لوحة الإدارة والنسخ الاحتياطي"
              className="p-2 sm:px-2.5 sm:py-2 text-xs font-medium text-slate-700 glass-btn rounded-xl flex items-center gap-1.5 hover:text-slate-900"
            >
              <Settings2 className="w-4 h-4 text-slate-500" />
              <span className="hidden 2xl:inline whitespace-nowrap">الإدارة</span>
            </button>

            {/* Admin status & actions */}
            {isAdmin ? (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onOpenAddModal}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 rounded-xl shadow-md flex items-center gap-1 transition-all whitespace-nowrap active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden xs:inline">إضافة فرد</span>
                </button>

                <button
                  onClick={onLogout}
                  title={`تسجيل خروج (${currentUser?.email || 'saad'})`}
                  className="px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  {currentUser?.photoURL ? (
                    <img src={currentUser.photoURL} alt="" className="w-4 h-4 rounded-full" />
                  ) : null}
                  <span className="hidden sm:inline">
                    {currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'سعد')}
                  </span>
                  <LogOut className="w-3.5 h-3.5 text-amber-700" />
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenLoginModal}
                className="px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-slate-700 glass-btn hover:text-slate-900 hover:border-sky-400 rounded-xl flex items-center gap-1.5 transition-all whitespace-nowrap"
                title="دخول المشرف لإضافة وتعديل وحذف السجلات"
              >
                <Lock className="w-3.5 h-3.5 text-sky-600" />
                <span className="hidden xs:inline">دخول المشرف</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Floating Apple iOS Bottom Navigation Dock on Mobile (Thumb Reachable — 6 Clean Equal Columns) */}
      <nav
        aria-label="التنقل الرئيسي للجوال"
        className="md:hidden fixed bottom-2 inset-x-2 sm:inset-x-4 z-40 bg-white/95 backdrop-blur-2xl rounded-2xl p-1 shadow-[0_12px_40px_rgba(15,23,42,0.12)] border border-slate-200/90 grid grid-cols-6 gap-0.5 pb-safe"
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
