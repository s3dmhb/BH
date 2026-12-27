import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ViewMode, FamilyMember } from './types/family';
import { useFamilyStorage } from './hooks/useFamilyStorage';
import { useAdminAuth } from './hooks/useAdminAuth';
import { Header, MobileBottomNav, FontScaleMode, ThemeMode } from './components/Header';
import { TreeView } from './components/TreeView';
import { OutlineTreeView } from './components/OutlineTreeView';
import { KinshipCalculatorView } from './components/KinshipCalculatorView';
import { LineagePathView } from './components/LineagePathView';
import { DirectoryView } from './components/DirectoryView';
import { StatisticsDashboard } from './components/StatisticsDashboard';
import { MemberDetailModal } from './components/MemberDetailModal';
import { MemberFormModal } from './components/MemberFormModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { PrintReportView } from './components/PrintReportView';
import { ExportTreeImageModal } from './components/ExportTreeImageModal';
import { SuggestionModal } from './components/SuggestionModal';
import { WelcomeModal } from './components/WelcomeModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Pin, MapPin, GitFork, X, CloudOff, RefreshCw } from 'lucide-react';

const STORAGE_PINNED_ID_KEY = 'albuhasson_pinned_member_id';
const STORAGE_FONT_SCALE_KEY = 'albuhasson_font_scale';
const STORAGE_THEME_MODE_KEY = 'albuhasson_theme_mode';
const STORAGE_WELCOME_SEEN_KEY = 'bh_welcome_seen';

function shouldShowWelcomeInitially(): boolean {
  try {
    const hasDeepLinkId = Boolean(new URLSearchParams(window.location.search).get('id'));
    const hasPinnedIdentity = Boolean(localStorage.getItem(STORAGE_PINNED_ID_KEY));
    const hasSeenWelcome = localStorage.getItem(STORAGE_WELCOME_SEEN_KEY) === 'true';
    return !hasDeepLinkId && !hasPinnedIdentity && !hasSeenWelcome;
  } catch {
    return false;
  }
}

function readStoredFontScale(): FontScaleMode {
  try {
    const val = localStorage.getItem(STORAGE_FONT_SCALE_KEY);
    if (val === 'large' || val === 'xlarge' || val === 'normal') return val;
  } catch {
    // Ignore storage restriction
  }
  return 'normal';
}

function readStoredThemeMode(): ThemeMode {
  try {
    const val = localStorage.getItem(STORAGE_THEME_MODE_KEY);
    if (val === 'dark' || val === 'light') return val;
  } catch {
    // Ignore storage restriction
  }
  return 'light';
}

function readStoredPinnedId(): string | null {
  try {
    return localStorage.getItem(STORAGE_PINNED_ID_KEY);
  } catch {
    return null;
  }
}

export default function App() {
  const {
    members,
    memberMap,
    stats,
    isCloudConnected,
    cloudSyncStatus,
    isSeeding,
    seedDatabaseToCloud,
    addMember,
    updateMember,
    updateMemberAvatar,
    deleteMember,
    importJSON,
    resetToDefault,
    exportTypeScriptCode,
    getPaternalLineage,
    getChildren
  } = useFamilyStorage();

  const { isAdmin, currentUser, login, loginWithGoogle, logout } = useAdminAuth();

  const [currentView, setCurrentView] = useState<ViewMode>('tree');
  const [lineageTargetMember, setLineageTargetMember] = useState<FamilyMember | null>(null);
  const [treeFocusRequest, setTreeFocusRequest] = useState<{ member: FamilyMember; nonce: number } | null>(null);
  const [subtreeRootId, setSubtreeRootId] = useState<string | null>(null);

  // Personalization & Accessibility States
  const [pinnedMemberId, setPinnedMemberId] = useState<string | null>(() => readStoredPinnedId());
  const [fontScale, setFontScale] = useState<FontScaleMode>(() => readStoredFontScale());
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readStoredThemeMode());

  // Modals state
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isExportImageModalOpen, setIsExportImageModalOpen] = useState(false);
  const [isSuggestionModalOpen, setIsSuggestionModalOpen] = useState(false);
  const [suggestionTargetMember, setSuggestionTargetMember] = useState<FamilyMember | null>(null);
  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState<boolean>(() => shouldShowWelcomeInitially());
  const [searchFocusSignal, setSearchFocusSignal] = useState<number>(0);
  const [dismissedSyncError, setDismissedSyncError] = useState(false);

  const deepLinkHandledRef = useRef<string | null>(null);
  const mainScrollRef = useRef<HTMLElement>(null);

  // Immediately reset middle content scroll position on every tab switch
  useEffect(() => {
    const scrollEl = mainScrollRef.current;
    if (scrollEl) {
      scrollEl.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      scrollEl.scrollTop = 0;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [currentView]);

  // Unified tab switch handler: re-tapping the active tab smoothly scrolls back to top (native app feel)
  const handleViewChange = (nextView: ViewMode) => {
    if (nextView === currentView) {
      mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setCurrentView(nextView);
  };

  // Sync Accessibility Font Scale to <html> and localStorage
  useEffect(() => {
    document.documentElement.dataset.fontScale = fontScale;
    try {
      localStorage.setItem(STORAGE_FONT_SCALE_KEY, fontScale);
    } catch {
      // Ignore storage restriction
    }
  }, [fontScale]);

  // Sync Dark / Light Theme to <html> and localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    try {
      localStorage.setItem(STORAGE_THEME_MODE_KEY, themeMode);
    } catch {
      // Ignore storage restriction
    }
  }, [themeMode]);

  // Deep Linking (?id=MEMBER_ID): Auto-open MemberDetailModal & center in TreeView
  useEffect(() => {
    if (memberMap.size === 0) return;
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    if (!idParam || deepLinkHandledRef.current === idParam) return;

    const matched = memberMap.get(idParam);
    if (matched) {
      deepLinkHandledRef.current = idParam;
      setCurrentView('tree');
      setTreeFocusRequest({ member: matched, nonce: Date.now() });
      setSelectedMember(matched);
    }
  }, [memberMap]);

  const pinnedMember = useMemo(
    () => (pinnedMemberId ? memberMap.get(pinnedMemberId) || null : null),
    [pinnedMemberId, memberMap]
  );

  const subtreeRootMember = useMemo(
    () => (subtreeRootId ? memberMap.get(subtreeRootId) || null : null),
    [subtreeRootId, memberMap]
  );

  // Keep open MemberDetailModal synced with live cloud updates (e.g. avatar changes)
  const activeSelectedMember = useMemo(
    () => (selectedMember ? memberMap.get(selectedMember.id) || selectedMember : null),
    [selectedMember, memberMap]
  );

  // Check whether targetId belongs to the currently focused subtree
  const isMemberInsideSubtree = (targetId: string, rootId: string): boolean => {
    let curr = memberMap.get(targetId);
    const visited = new Set<string>();
    while (curr && !visited.has(curr.id)) {
      if (curr.id === rootId) return true;
      visited.add(curr.id);
      curr = curr.father_id ? memberMap.get(curr.father_id) : undefined;
    }
    return false;
  };

  const handleFocusSubtree = (member: FamilyMember) => {
    setSelectedMember(null);
    setSubtreeRootId(member.id);
    setCurrentView('tree');
  };

  const handleClearSubtreeFocus = () => {
    setSubtreeRootId(null);
  };

  const handleTogglePinMember = (member: FamilyMember) => {
    if (pinnedMemberId === member.id) {
      setPinnedMemberId(null);
      try {
        localStorage.removeItem(STORAGE_PINNED_ID_KEY);
      } catch {
        // Ignore
      }
    } else {
      setPinnedMemberId(member.id);
      try {
        localStorage.setItem(STORAGE_PINNED_ID_KEY, member.id);
      } catch {
        // Ignore
      }
    }
  };

  const handleUnpinMember = () => {
    setPinnedMemberId(null);
    try {
      localStorage.removeItem(STORAGE_PINNED_ID_KEY);
    } catch {
      // Ignore
    }
  };

  const handleLocatePinnedInTree = () => {
    if (!pinnedMember) return;
    if (subtreeRootId && !isMemberInsideSubtree(pinnedMember.id, subtreeRootId)) {
      setSubtreeRootId(null);
    }
    setSelectedMember(null);
    setCurrentView('tree');
    setTreeFocusRequest({ member: pinnedMember, nonce: Date.now() });
  };

  const handleCycleFontScale = () => {
    setFontScale((prev) => (prev === 'normal' ? 'large' : prev === 'large' ? 'xlarge' : 'normal'));
  };

  const handleToggleThemeMode = () => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleOpenSuggestion = (member: FamilyMember | null = null) => {
    setSuggestionTargetMember(member);
    setSelectedMember(null);
    setIsSuggestionModalOpen(true);
  };

  // Mark welcome portal as seen so future visits enter the tree directly
  const markWelcomeSeenAndClose = () => {
    setIsWelcomeModalOpen(false);
    try {
      localStorage.setItem(STORAGE_WELCOME_SEEN_KEY, 'true');
    } catch {
      // Ignore storage restriction
    }
  };

  const handleWelcomeExploreTree = () => {
    markWelcomeSeenAndClose();
    setCurrentView('tree');
  };

  const handleWelcomeSearchAndPin = () => {
    markWelcomeSeenAndClose();
    setSearchFocusSignal((n) => n + 1);
  };

  const handleWelcomeOpenKinship = () => {
    markWelcomeSeenAndClose();
    setCurrentView('kinship');
  };

  const handleWelcomeOpenOutline = () => {
    markWelcomeSeenAndClose();
    setCurrentView('outline');
  };

  // Quick switch to Lineage view with specific member selected
  const handleViewLineage = (member: FamilyMember) => {
    setLineageTargetMember(member);
    setCurrentView('lineage');
    setSelectedMember(null);
  };

  // Header quick search selection:
  // While on 'tree' view -> auto-expand ancestors, pan/center & highlight lineage path directly on canvas.
  // On other views -> open full member detail modal (or switch lineage target if in lineage view).
  const handleHeaderSearchSelect = (member: FamilyMember) => {
    if (currentView === 'tree') {
      if (subtreeRootId && !isMemberInsideSubtree(member.id, subtreeRootId)) {
        setSubtreeRootId(null);
      }
      setSelectedMember(null);
      setTreeFocusRequest({ member, nonce: Date.now() });
    } else if (currentView === 'lineage') {
      setLineageTargetMember(member);
    } else {
      setSelectedMember(member);
    }
  };

  const handleOpenAddModal = () => {
    if (!isAdmin) {
      setIsLoginModalOpen(true);
      return;
    }
    setEditingMember(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (member: FamilyMember) => {
    if (!isAdmin) {
      setIsLoginModalOpen(true);
      return;
    }
    setEditingMember(member);
    setIsFormModalOpen(true);
  };

  const handleFormSubmit = (data: Omit<FamilyMember, 'id'>, customId?: string) => {
    if (!isAdmin) {
      setIsLoginModalOpen(true);
      return;
    }
    if (editingMember) {
      updateMember(editingMember.id, data);
    } else {
      addMember(data, customId);
    }
    setIsFormModalOpen(false);
    setEditingMember(null);
  };

  const handleCloseMemberDetail = () => {
    setSelectedMember(null);
    // Clean ?id= query param on close so refresh doesn't unexpectedly reopen
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('id')) {
        url.searchParams.delete('id');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore restricted history contexts
    }
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#f8fafc] text-slate-900 flex flex-col font-sans selection:bg-sky-500/20 selection:text-sky-900 relative transition-colors duration-200 print:h-auto print:overflow-visible">
      
      {/* Lightweight Ambient Soft Luminous Backdrop (Zero expensive filter-blur repaint overhead on mobile) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none -z-10"
        style={{
          backgroundImage:
            'radial-gradient(circle at 82% 10%, rgba(56, 189, 248, 0.06), transparent 42%), radial-gradient(circle at 18% 88%, rgba(99, 102, 241, 0.05), transparent 45%), radial-gradient(circle at 30% 35%, rgba(251, 113, 133, 0.035), transparent 38%), radial-gradient(circle at 68% 55%, rgba(251, 191, 36, 0.04), transparent 40%)',
        }}
      />

      {/* Screen Interactive Native App Shell (Hidden during print) */}
      <div className="no-print flex flex-col flex-1 min-h-0 h-full overflow-hidden">
        {/* Permanently Fixed Top Navigation Header */}
        <Header
          currentView={currentView}
          onViewChange={handleViewChange}
          onOpenAddModal={handleOpenAddModal}
          onOpenAdminPanel={() => setIsAdminPanelOpen(true)}
          onOpenExportImage={() => setIsExportImageModalOpen(true)}
          onOpenSuggestion={() => handleOpenSuggestion(null)}
          onOpenWelcome={() => setIsWelcomeModalOpen(true)}
          searchFocusSignal={searchFocusSignal}
          fontScale={fontScale}
          onCycleFontScale={handleCycleFontScale}
          themeMode={themeMode}
          onToggleThemeMode={handleToggleThemeMode}
          isAdmin={isAdmin}
          currentUser={currentUser}
          isCloudConnected={isCloudConnected}
          cloudSyncStatus={cloudSyncStatus}
          onOpenLoginModal={() => setIsLoginModalOpen(true)}
          onLogout={logout}
          members={members}
          memberMap={memberMap}
          onSelectMember={handleHeaderSearchSelect}
        />

        {/* Graceful Cloud Sync Fallback Notice */}
        {cloudSyncStatus === 'error' && !dismissedSyncError && (
          <div className="shrink-0 z-30 w-full bg-amber-50 border-b border-amber-200 px-3 sm:px-6 md:px-8 py-2">
            <div className="max-w-7xl 2xl:max-w-[1700px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-950 font-semibold min-w-0">
                <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  تعذّر الاتصال بالسحابة حالياً — يتم عرض النسخة المحفوظة على جهازك بسلاسة.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all"
                >
                  <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span>إعادة المحاولة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedSyncError(true)}
                  aria-label="إخفاء التنبيه"
                  className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 flex items-center justify-center active:scale-95 transition-all"
                >
                  <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pinned Identity Compact Welcome Strip */}
        {pinnedMember && (
          <div className="shrink-0 z-30 w-full glass-panel-subtle border-0 border-b border-sky-200/80 px-3 sm:px-6 md:px-8 py-2 transition-all">
            <div className="max-w-7xl 2xl:max-w-[1700px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Pin className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    أهلاً بك، {pinnedMember.full_name}
                  </span>
                  <span className="text-xs font-semibold text-sky-700 tabular-nums shrink-0">
                    · الجيل {pinnedMember.generation || 1}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleLocatePinnedInTree}
                  className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>موقعي في الشجرة</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleViewLineage(pinnedMember)}
                  className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <GitFork className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600 shrink-0" />
                  <span>عمود نسبي</span>
                </button>

                <button
                  type="button"
                  onClick={handleUnpinMember}
                  title="إلغاء تثبيت الهوية"
                  aria-label="إلغاء تثبيت الهوية"
                  className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-0 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
                >
                  <X className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="hidden sm:inline">إلغاء التثبيت</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scroll-Isolated Center Viewport (Strict Native App Content Region) */}
        <main
          ref={mainScrollRef}
          className={
            currentView === 'tree'
              ? 'flex-1 min-h-0 overflow-hidden flex flex-col relative'
              : 'flex-1 min-h-0 overflow-y-auto overflow-x-hidden app-scroll-area relative'
          }
        >
          <div
            key={currentView}
            className={
              currentView === 'tree'
                ? 'animate-apple-view flex-1 min-h-0 h-full flex flex-col overflow-hidden'
                : 'animate-apple-view min-h-full w-full flex flex-col'
            }
          >
            {currentView === 'tree' && (
              <TreeView
                members={members}
                onSelectMember={(m) => setSelectedMember(m)}
                onOpenExportImage={() => setIsExportImageModalOpen(true)}
                focusMemberRequest={treeFocusRequest}
                subtreeRootMember={subtreeRootMember}
                onClearSubtreeFocus={handleClearSubtreeFocus}
              />
            )}

            {currentView === 'outline' && (
              <OutlineTreeView
                members={members}
                memberMap={memberMap}
                onSelectMember={(m) => setSelectedMember(m)}
                onViewLineage={handleViewLineage}
              />
            )}

            {currentView === 'kinship' && (
              <KinshipCalculatorView
                members={members}
                memberMap={memberMap}
                onSelectMember={(m) => setSelectedMember(m)}
                onViewLineage={handleViewLineage}
                pinnedMember={pinnedMember}
              />
            )}

            {currentView === 'lineage' && (
              <LineagePathView
                members={members}
                memberMap={memberMap}
                getPaternalLineage={getPaternalLineage}
                onSelectMember={(m) => setSelectedMember(m)}
                targetMember={lineageTargetMember}
              />
            )}

            {currentView === 'directory' && (
              <DirectoryView
                members={members}
                memberMap={memberMap}
                onSelectMember={(m) => setSelectedMember(m)}
                onViewLineage={handleViewLineage}
                onDelete={deleteMember}
                isAdmin={isAdmin}
              />
            )}

            {currentView === 'stats' && (
              <StatisticsDashboard
                stats={stats}
                members={members}
              />
            )}
          </div>
        </main>

        {/* Permanently Docked Mobile Bottom Navigation Bar (< md) */}
        <MobileBottomNav
          currentView={currentView}
          onViewChange={handleViewChange}
        />

        {/* Compact Anchored Desktop Footer (md+) */}
        <footer className="hidden md:block shrink-0 z-30 w-full border-t border-slate-200/80 py-2.5 px-6 lg:px-8 text-xs text-slate-500 glass-panel border-x-0 border-b-0">
          <div className="max-w-7xl 2xl:max-w-[1700px] mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-slate-800 whitespace-nowrap">
                مشجرة البوحسون التفاعلية
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="truncate text-slate-500">فخذ النواصر · آل جابر · قبيلة آل بوعينين</span>
            </div>

            <div className="text-slate-500 flex items-center gap-3 text-xs shrink-0">
              <span>smhb.sa/BH</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => setIsAdminPanelOpen(true)}
                className="text-sky-700 hover:text-sky-900 hover:underline font-semibold transition-colors whitespace-nowrap"
              >
                لوحة الإدارة والنسخ
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Print Document View (Only active when printing) */}
      <PrintReportView
        members={members}
        stats={stats}
        memberMap={memberMap}
      />

      {/* Member Details Modal */}
      {activeSelectedMember && (
        <MemberDetailModal
          member={activeSelectedMember}
          onClose={handleCloseMemberDetail}
          onEdit={handleOpenEditModal}
          onDelete={deleteMember}
          onViewLineage={handleViewLineage}
          onFocusSubtree={handleFocusSubtree}
          father={activeSelectedMember.father_id ? memberMap.get(activeSelectedMember.father_id) || null : null}
          childrenList={getChildren(activeSelectedMember.id)}
          lineageChain={getPaternalLineage(activeSelectedMember.id)}
          isAdmin={isAdmin}
          onRequireLogin={() => setIsLoginModalOpen(true)}
          isPinned={pinnedMemberId === activeSelectedMember.id}
          onTogglePin={handleTogglePinMember}
          onRequestSuggestion={(m) => handleOpenSuggestion(m)}
        />
      )}

      {/* User Contribution / Suggestion Request Modal */}
      {isSuggestionModalOpen && (
        <SuggestionModal
          isOpen={isSuggestionModalOpen}
          onClose={() => {
            setIsSuggestionModalOpen(false);
            setSuggestionTargetMember(null);
          }}
          targetMember={suggestionTargetMember}
        />
      )}

      {/* Add / Edit Member CRUD Modal */}
      {isFormModalOpen && (
        <MemberFormModal
          isOpen={isFormModalOpen}
          onClose={() => {
            setIsFormModalOpen(false);
            setEditingMember(null);
          }}
          onSubmit={handleFormSubmit}
          onDelete={deleteMember}
          onAvatarUpdate={updateMemberAvatar}
          isAdmin={isAdmin}
          initialData={editingMember}
          members={members}
        />
      )}

      {/* Admin, Backup, and GitHub Pages Panel */}
      {isAdminPanelOpen && (
        <AdminPanelModal
          isOpen={isAdminPanelOpen}
          onClose={() => setIsAdminPanelOpen(false)}
          members={members}
          onImportJSON={importJSON}
          onResetToDefault={resetToDefault}
          onExportTypeScriptCode={exportTypeScriptCode}
          onSeedDatabaseToCloud={seedDatabaseToCloud}
          isCloudConnected={isCloudConnected}
          isSeeding={isSeeding}
          currentUser={currentUser}
          isAdmin={isAdmin}
          onRequireLogin={() => setIsLoginModalOpen(true)}
          onLogout={logout}
          onUpdateMemberAvatar={updateMemberAvatar}
        />
      )}

      {/* Admin Login Modal (Google Auth / saad) */}
      {isLoginModalOpen && (
        <AdminLoginModal
          isOpen={isLoginModalOpen}
          onClose={() => setIsLoginModalOpen(false)}
          onLogin={login}
          onLoginWithGoogle={loginWithGoogle}
        />
      )}

      {/* Export as High-Resolution Image Modal */}
      {isExportImageModalOpen && (
        <ExportTreeImageModal
          isOpen={isExportImageModalOpen}
          onClose={() => setIsExportImageModalOpen(false)}
          members={members}
        />
      )}

      {/* Smart First-Visit Welcome Modal */}
      <WelcomeModal
        isOpen={isWelcomeModalOpen}
        stats={stats}
        onClose={markWelcomeSeenAndClose}
        onExploreTree={handleWelcomeExploreTree}
        onSearchAndPin={handleWelcomeSearchAndPin}
        onOpenKinship={handleWelcomeOpenKinship}
        onOpenOutline={handleWelcomeOpenOutline}
      />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
