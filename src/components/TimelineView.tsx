import React, { useEffect, useMemo, useState } from 'react';
import {
  FamilyMember,
  HistoricalEventCategory,
  HistoricalTimelineEvent,
  HistoricalTimelineEventInput,
  ViewMode
} from '../types/family';
import { useTimelineEvents } from '../hooks/useTimelineEvents';
import { TimelineEventModal } from './TimelineEventModal';
import {
  buildGenerationsTimeline,
  groupTimelineEventsByYear,
  TimelineFilterType,
  TimelineSortOrder
} from '../utils/timelineBuilder';
import {
  Clock,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Layers,
  Plus,
  Landmark,
  Compass,
  Star,
  MapPin,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2
} from 'lucide-react';

interface TimelineViewProps {
  members: FamilyMember[];
  isAdmin?: boolean;
  onSelectMember: (member: FamilyMember) => void;
  onNavigate?: (view: ViewMode) => void;
}

const CATEGORY_META: Record<
  HistoricalEventCategory,
  {
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  historical: {
    label: 'حدث تاريخي',
    Icon: Landmark
  },
  migration: {
    label: 'هجرة وانتقال',
    Icon: Compass
  },
  milestone: {
    label: 'محطة فارقة',
    Icon: Star
  }
};

export const TimelineView: React.FC<TimelineViewProps> = ({
  members,
  isAdmin = false,
  onSelectMember,
  onNavigate
}) => {
  const [filterType, setFilterType] = useState<TimelineFilterType>('all');
  const [selectedGeneration, setSelectedGeneration] = useState<number | 'all'>('all');
  const [sortOrder, setSortOrder] = useState<TimelineSortOrder>('asc');

  // Admin-only modal & inline delete confirmation states
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<HistoricalTimelineEvent | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Independent Firestore collection `timeline_events` (completely separate from `members`)
  const {
    events: historicalEvents,
    error: historicalError,
    addTimelineEvent,
    updateTimelineEvent,
    deleteTimelineEvent
  } = useTimelineEvents(true);

  // Immediately close admin modals/confirmations if admin logs out
  useEffect(() => {
    if (!isAdmin) {
      setIsEventModalOpen(false);
      setEditingEvent(null);
      setConfirmDeleteId(null);
    }
  }, [isAdmin]);

  // Extract dated births & deaths from `members` (read-only) and merge with `timeline_events`
  const summary = useMemo(
    () => buildGenerationsTimeline(members, historicalEvents),
    [members, historicalEvents]
  );

  // Apply interactive event type & generation filters
  const filteredEvents = useMemo(() => {
    return summary.events.filter((ev) => {
      if (filterType !== 'all' && ev.type !== filterType) return false;
      if (selectedGeneration !== 'all') {
        if (ev.type === 'historical') {
          return filterType === 'historical';
        }
        if (ev.generation !== selectedGeneration) return false;
      }
      return true;
    });
  }, [summary.events, filterType, selectedGeneration]);

  // Group chronologically by year medallion
  const yearGroups = useMemo(
    () => groupTimelineEventsByYear(filteredEvents, sortOrder),
    [filteredEvents, sortOrder]
  );

  const hasActiveFilter = filterType !== 'all' || selectedGeneration !== 'all';

  const handleSelectFilter = (next: TimelineFilterType) => {
    setFilterType(next);
    if (next === 'historical') {
      setSelectedGeneration('all');
    }
  };

  const handleResetFilters = () => {
    setFilterType('all');
    setSelectedGeneration('all');
  };

  const handleOpenAddModal = () => {
    if (!isAdmin) return;
    setEditingEvent(null);
    setActionFeedback(null);
    setIsEventModalOpen(true);
  };

  const handleOpenEditModal = (event: HistoricalTimelineEvent) => {
    if (!isAdmin) return;
    setEditingEvent(event);
    setConfirmDeleteId(null);
    setActionFeedback(null);
    setIsEventModalOpen(true);
  };

  const handleSaveHistoricalEvent = async (
    input: HistoricalTimelineEventInput,
    editingId?: string
  ) => {
    if (!isAdmin) return;
    if (editingId) {
      await updateTimelineEvent(editingId, input);
    } else {
      await addTimelineEvent(input);
    }
  };

  const handleConfirmDelete = async (eventId: string) => {
    if (!isAdmin) return;
    setDeletingId(eventId);
    setActionFeedback(null);
    try {
      await deleteTimelineEvent(eventId);
      setConfirmDeleteId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر حذف الحدث التاريخي.';
      setActionFeedback(msg);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      dir="rtl"
      aria-label="الخط الزمني للأجيال"
      className="w-full min-h-full bg-[#FAF9F5] dark:bg-[#0b1220] px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7 pb-12 transition-colors duration-200"
    >
      <div className="w-full max-w-4xl mx-auto space-y-4 sm:space-y-6">
        {/* -------------------------------------------------------- */}
        {/* 1. Editorial Header Card                                 */}
        {/* -------------------------------------------------------- */}
        <header className="relative rounded-3xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/75 px-4 sm:px-7 py-4 sm:py-6 shadow-[0_6px_24px_-12px_rgba(45,71,57,0.09)] overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-l from-[#2D4739] via-[#C5A467] to-[#7D3C4E]"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[#2D4739]/[0.08] dark:bg-emerald-500/15 border border-[#2D4739]/15 dark:border-emerald-400/20 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-5 h-5 text-[#2D4739] dark:text-emerald-300" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-extrabold text-[#2D4739] dark:text-slate-100 tracking-tight leading-snug">
                  الخط الزمني للأجيال
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium mt-0.5 leading-relaxed">
                  الأحداث التاريخية والمحطات الفارقة مدمجةً زمنياً مع المواليد والوفيات في مشجرة البوحسون
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
              {/* Strictly Admin-Only Button: + Add Historical Event */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#9A7434] hover:bg-[#82612A] text-white text-xs sm:text-[13px] font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>إضافة حدث تاريخي</span>
                </button>
              )}

              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('stats')}
                  className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FAF8F3] dark:bg-slate-800/80 hover:bg-[#F3EFE5] dark:hover:bg-slate-700 border border-[#E2DACB] dark:border-slate-700 text-xs font-bold text-[#2D4739] dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors active:scale-95 whitespace-nowrap"
                >
                  <ChevronRight className="w-4 h-4 shrink-0" />
                  <span>الإحصائيات</span>
                </button>
              )}
            </div>
          </div>

          {/* Quiet Unboxed Inline Summary Metrics */}
          {summary.totalCount > 0 && (
            <div className="mt-3.5 pt-3 border-t border-[#EFECE4] dark:border-slate-800 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#5c6b66] dark:text-slate-300 tabular-nums">
              <span className="text-[#2D4739] dark:text-emerald-300 font-bold">
                {summary.totalCount} حدثاً موثّقاً
              </span>
              {summary.historicalCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="text-[#9A7434] dark:text-amber-300 font-bold">
                    {summary.historicalCount} {summary.historicalCount === 1 ? 'حدث تاريخي' : 'أحداث تاريخية'}
                  </span>
                </>
              )}
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span>{summary.birthsCount} ولادة</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-[#7D3C4E] dark:text-rose-300">{summary.deathsCount} وفاة</span>
              {summary.earliestYearLabel && summary.latestYearLabel && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-[#9A7434] dark:text-amber-300 font-bold">
                    <span>من</span>
                    <span dir="ltr">{summary.earliestYearLabel}</span>
                    <span>إلى</span>
                    <span dir="ltr">{summary.latestYearLabel}</span>
                  </span>
                </>
              )}
            </div>
          )}
        </header>

        {/* Action Feedback / Offline Warning */}
        {(actionFeedback || historicalError) && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/60 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>{actionFeedback || historicalError}</span>
            {actionFeedback && (
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                aria-label="إخفاء الرسالة"
                className="p-1 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/50"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* -------------------------------------------------------- */}
        {/* 2. Quick Filter Controls & Sort Toggle (Mobile-First)    */}
        {/* -------------------------------------------------------- */}
        <div
          aria-label="تصفية وترتيب الخط الزمني"
          className="rounded-2xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/75 p-3 sm:p-4 shadow-xs space-y-2.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-3"
        >
          {/* Event Type Segmented Filter Buttons (All, Historical, Births, Deaths) */}
          <div
            role="tablist"
            aria-label="تصفية حسب نوع الحدث"
            className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:items-center gap-1 p-1 bg-[#F5F2EB] dark:bg-slate-800/90 rounded-xl shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'all'}
              onClick={() => handleSelectFilter('all')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
                filterType === 'all'
                  ? 'bg-[#2D4739] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              الكل ({summary.totalCount})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'historical'}
              onClick={() => handleSelectFilter('historical')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
                filterType === 'historical'
                  ? 'bg-[#9A7434] text-white shadow-xs'
                  : 'text-[#8C672A] dark:text-amber-300 hover:bg-white/70 dark:hover:bg-slate-700/60'
              }`}
            >
              أحداث تاريخية ({summary.historicalCount})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'birth'}
              onClick={() => handleSelectFilter('birth')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
                filterType === 'birth'
                  ? 'bg-[#2D4739] text-white shadow-xs'
                  : 'text-[#2D4739] dark:text-emerald-300 hover:bg-white/70 dark:hover:bg-slate-700/60'
              }`}
            >
              المواليد ({summary.birthsCount})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'death'}
              onClick={() => handleSelectFilter('death')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
                filterType === 'death'
                  ? 'bg-[#7D3C4E] text-white shadow-xs'
                  : 'text-[#7D3C4E] dark:text-rose-300 hover:bg-white/70 dark:hover:bg-slate-700/60'
              }`}
            >
              الوفيات ({summary.deathsCount})
            </button>
          </div>

          {/* Secondary Controls: Generation Select + Reverse Sort Toggle */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            {summary.generations.length > 1 && filterType !== 'historical' && (
              <div className="relative flex items-center">
                <Layers
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[#5c6b66] dark:text-slate-400 absolute right-3 pointer-events-none"
                />
                <select
                  aria-label="تصفية حسب الجيل"
                  value={selectedGeneration === 'all' ? 'all' : String(selectedGeneration)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedGeneration(val === 'all' ? 'all' : Number(val));
                  }}
                  className="w-full min-h-[44px] sm:min-h-[40px] bg-[#FAF9F5] dark:bg-slate-800 border border-[#DFD7C8] dark:border-slate-700 rounded-xl pr-8 pl-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#2D4739] cursor-pointer"
                >
                  <option value="all">كل الأجيال</option>
                  {summary.generations.map((gen) => (
                    <option key={gen} value={gen}>
                      الجيل {gen} (G{gen})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              aria-label={sortOrder === 'asc' ? 'تغيير الترتيب إلى الأحدث أولاً' : 'تغيير الترتيب إلى الأقدم أولاً'}
              className={`${
                filterType === 'historical' ? 'col-span-2 sm:col-span-1' : ''
              } min-h-[44px] sm:min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800 hover:bg-[#F3EFE5] dark:hover:bg-slate-700 border border-[#DFD7C8] dark:border-slate-700 text-xs font-bold text-[#2D4739] dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors active:scale-95 whitespace-nowrap`}
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#9A7434] dark:text-amber-300 shrink-0" />
              <span>{sortOrder === 'asc' ? 'الأقدم أولاً' : 'الأحدث أولاً'}</span>
            </button>
          </div>
        </div>

        {/* -------------------------------------------------------- */}
        {/* 3. Vertical RTL Timeline Axis & Interactive Event Cards  */}
        {/* -------------------------------------------------------- */}
        {yearGroups.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/75 px-6 py-12 text-center shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-slate-800 border border-[#E6DFD1] dark:border-slate-700 flex items-center justify-center mx-auto mb-3">
              {filterType === 'historical' ? (
                <Landmark className="w-6 h-6 text-[#9A7434] dark:text-amber-300" />
              ) : (
                <Clock className="w-6 h-6 text-[#9A7434] dark:text-amber-300" />
              )}
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 mb-1">
              {filterType === 'historical'
                ? 'لا توجد أحداث تاريخية مضافة بعد'
                : 'لا توجد أحداث زمنية مطابقة للتصفية الحالية'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {filterType === 'historical'
                ? isAdmin
                  ? 'يمكنك توثيق المحطات الفارقة والوقائع والهجرات الخاصة بالأسرة عبر زر إضافة حدث تاريخي.'
                  : 'سيتم عرض الأحداث التاريخية والمحطات الفارقة الخاصة بأسرة البوحسون هنا فور إضافتها من إدارة المشجرة.'
                : 'جرّب اختيار جميع الأحداث أو عرض كل الأجيال لاستعراض التسلسل التاريخي الكامل للأسرة.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {filterType === 'historical' && isAdmin && (
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#9A7434] hover:bg-[#82612A] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة أول حدث تاريخي</span>
                </button>
              )}

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D4739] hover:bg-[#23392D] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>عرض كل الأحداث</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative pr-0.5 sm:pr-1">
            {/* Continuous Vertical Axis Rail anchored on the RIGHT (RTL) */}
            <div
              aria-hidden="true"
              className="absolute top-6 bottom-6 right-[29px] sm:right-[35px] w-[2px] bg-gradient-to-b from-[#C5A467]/80 via-[#2D4739]/30 to-[#7D3C4E]/35 rounded-full pointer-events-none"
            />

            <ol className="space-y-5 sm:space-y-6">
              {yearGroups.map((group) => {
                // Medallion styling based on event types in this year
                const medallionTone = group.hasHistorical
                  ? 'border-[#C5A467] bg-[#FFFDF7] dark:bg-[#1a1f2e] text-[#8F6A2B] dark:text-amber-300 shadow-[0_4px_16px_-4px_rgba(197,164,103,0.45)]'
                  : group.hasBirth && group.hasDeath
                  ? 'border-[#C5A467] bg-white dark:bg-[#111c2e] text-[#9A7434] dark:text-amber-300 shadow-[0_4px_14px_-4px_rgba(197,164,103,0.35)]'
                  : group.hasDeath
                  ? 'border-[#7D3C4E]/80 bg-white dark:bg-[#111c2e] text-[#7D3C4E] dark:text-rose-300 shadow-[0_4px_14px_-4px_rgba(125,60,78,0.25)]'
                  : 'border-[#2D4739]/80 bg-white dark:bg-[#111c2e] text-[#2D4739] dark:text-emerald-300 shadow-[0_4px_14px_-4px_rgba(45,71,57,0.25)]';

                return (
                  <li
                    key={group.key}
                    className="relative flex items-start gap-3 sm:gap-5"
                  >
                    {/* Right-Side Year Medallion on the Vertical Rail */}
                    <div className="relative z-10 shrink-0 pt-0.5">
                      <div
                        className={`w-[58px] h-[58px] sm:w-[68px] sm:h-[68px] rounded-2xl border-2 flex flex-col items-center justify-center tabular-nums select-none ${medallionTone}`}
                      >
                        <span className="text-[13.5px] sm:text-[15px] font-extrabold leading-none tracking-tight">
                          {group.yearLabel}
                        </span>
                        <span className="text-[10px] font-bold opacity-80 mt-1 leading-none">
                          {group.calendarMarker}
                        </span>
                      </div>
                    </div>

                    {/* Left-Side Stacked Event Cards for this Year */}
                    <div className="flex-1 min-w-0 space-y-2.5 pt-0.5">
                      {group.events.map((event) => {
                        // ----------------------------------------------------
                        // A. Historical Family Event Card (Warm Gold Heritage)
                        // ----------------------------------------------------
                        if (event.type === 'historical') {
                          const hist = event.historicalEvent;
                          const catMeta = CATEGORY_META[hist.category] || CATEGORY_META.historical;
                          const CatIcon = catMeta.Icon;
                          const isConfirmingDelete = confirmDeleteId === hist.id;
                          const isDeletingThis = deletingId === hist.id;

                          return (
                            <article
                              key={event.id}
                              className="relative w-full text-right rounded-2xl bg-gradient-to-bl from-[#FFFDF7] via-white to-[#FAF4E6] dark:from-[#171f33] dark:via-[#121b2d] dark:to-[#181f2e] border border-[#DEC798] dark:border-amber-500/35 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_6px_22px_-10px_rgba(154,116,52,0.22)] overflow-hidden"
                            >
                              {/* Warm Gold Top Accent Hairline */}
                              <div
                                aria-hidden="true"
                                className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-l from-[#9A7434] via-[#D4AF6A] to-[#B5893D]"
                              />

                              <div className="flex items-start gap-3">
                                {/* Category Emblem Icon */}
                                <span className="w-10 h-10 rounded-xl bg-[#C5A467]/15 dark:bg-amber-500/15 border border-[#C5A467]/35 dark:border-amber-400/25 flex items-center justify-center shrink-0 mt-0.5">
                                  <CatIcon className="w-5 h-5 text-[#9A7434] dark:text-amber-300" />
                                </span>

                                <div className="flex-1 min-w-0 space-y-1.5">
                                  {/* Unboxed Metadata Line: Category · Date · Location */}
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-bold leading-snug">
                                    <span className="text-[#9A7434] dark:text-amber-300">
                                      {catMeta.label}
                                    </span>

                                    {event.formattedDateText && (
                                      <>
                                        <span aria-hidden="true" className="text-[#D4AF6A]/80">·</span>
                                        <span className="text-slate-700 dark:text-slate-200 tabular-nums">
                                          {event.formattedDateText}
                                        </span>
                                      </>
                                    )}

                                    {hist.location && (
                                      <>
                                        <span aria-hidden="true" className="text-[#D4AF6A]/80">·</span>
                                        <span className="inline-flex items-center gap-1 text-[#5c6b66] dark:text-slate-300">
                                          <MapPin className="w-3 h-3 text-[#9A7434] dark:text-amber-300 shrink-0" />
                                          <span>{hist.location}</span>
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  {/* Historical Event Title */}
                                  <h2 className="text-[15.5px] sm:text-[17px] font-extrabold text-[#2B2111] dark:text-amber-50 leading-snug break-words">
                                    {hist.title}
                                  </h2>

                                  {/* Brief Event Description */}
                                  {hist.description && (
                                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed whitespace-pre-line break-words">
                                      {hist.description}
                                    </p>
                                  )}

                                  {/* Strictly Admin-Only Edit / Delete Controls */}
                                  {isAdmin && (
                                    <div className="pt-2.5 mt-1 border-t border-[#EFE5D0] dark:border-slate-700/70 flex flex-wrap items-center justify-end gap-2">
                                      {isConfirmingDelete ? (
                                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                                          <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                                            تأكيد حذف هذا الحدث؟
                                          </span>
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              disabled={isDeletingThis}
                                              onClick={() => handleConfirmDelete(hist.id)}
                                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors active:scale-95"
                                            >
                                              {isDeletingThis ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                              ) : (
                                                <Check className="w-3.5 h-3.5" />
                                              )}
                                              <span>نعم، حذف</span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isDeletingThis}
                                              onClick={() => setConfirmDeleteId(null)}
                                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                                            >
                                              <X className="w-3.5 h-3.5" />
                                              <span>إلغاء</span>
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleOpenEditModal(hist)}
                                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800/90 hover:bg-[#FAF3E3] dark:hover:bg-slate-700 border border-[#DFD1B4] dark:border-slate-700 text-[#7A5921] dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95"
                                          >
                                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                                            <span>تعديل</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(hist.id)}
                                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800/90 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95"
                                          >
                                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                            <span>حذف</span>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        }

                        // ----------------------------------------------------
                        // B. Family Member Birth / Death Event Card
                        // ----------------------------------------------------
                        const isBirth = event.type === 'birth';

                        return (
                          <button
                            key={event.id}
                            type="button"
                            onClick={() => onSelectMember(event.member)}
                            className={`group relative w-full text-right rounded-2xl bg-white dark:bg-[#111c2e] border px-4 py-3.5 shadow-[0_3px_14px_-6px_rgba(15,23,42,0.07)] transition-all duration-150 active:scale-[0.99] overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 ${
                              isBirth
                                ? 'border-[#E5DFD2] dark:border-slate-700/80 hover:border-[#2D4739]/55 dark:hover:border-emerald-400/50'
                                : 'border-[#EADCE0] dark:border-slate-700/80 hover:border-[#7D3C4E]/55 dark:hover:border-rose-400/50'
                            }`}
                          >
                            {/* Subtle Top Identity Hairline (Olive for Birth / Burgundy for Death) */}
                            <div
                              aria-hidden="true"
                              className={`absolute top-0 inset-x-0 h-[2.5px] ${
                                isBirth
                                  ? 'bg-gradient-to-l from-[#2D4739] via-[#2D4739]/70 to-[#C5A467]/60'
                                  : 'bg-gradient-to-l from-[#7D3C4E] via-[#7D3C4E]/75 to-[#C5A467]/45'
                              }`}
                            />

                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex-1 min-w-0 space-y-1">
                                {/* Quiet Unboxed Top Metadata Line: Event Type · Generation */}
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-bold leading-none">
                                  <span
                                    className={
                                      isBirth
                                        ? 'text-[#2D4739] dark:text-emerald-300'
                                        : 'text-[#7D3C4E] dark:text-rose-300'
                                    }
                                  >
                                    {isBirth
                                      ? event.member.is_living
                                        ? 'ولادة · على قيد الحياة'
                                        : 'ولادة'
                                      : event.member.gender === 'female'
                                      ? 'وفاة · رحمها الله'
                                      : 'وفاة · رحمه الله'}
                                  </span>

                                  <span
                                    aria-hidden="true"
                                    className="text-slate-300 dark:text-slate-600"
                                  >
                                    ·
                                  </span>

                                  <span className="text-[#9A7434] dark:text-amber-300 font-bold tabular-nums">
                                    الجيل {event.generation} • G{event.generation}
                                  </span>
                                </div>

                                {/* Member Full Name */}
                                <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-slate-100 leading-snug group-hover:text-[#2D4739] dark:group-hover:text-emerald-300 transition-colors break-words">
                                  {event.member.full_name}
                                </h2>

                                {/* Lifespan & Age Detail Line */}
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[#5c6b66] dark:text-slate-300 tabular-nums pt-0.5">
                                  {event.spanRange ? (
                                    <>
                                      <span dir="ltr" className="font-bold text-slate-700 dark:text-slate-200">
                                        {event.spanRange.core}
                                      </span>
                                      {event.spanRange.suffix && (
                                        <span className="font-bold text-slate-700 dark:text-slate-200">
                                          {event.spanRange.suffix}
                                        </span>
                                      )}
                                      {event.spanRange.ageText && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C5A467] font-bold">
                                            •
                                          </span>
                                          <span
                                            className={`font-bold ${
                                              isBirth
                                                ? 'text-[#2D4739] dark:text-emerald-300'
                                                : 'text-[#7D3C4E] dark:text-rose-300'
                                            }`}
                                          >
                                            {event.spanRange.ageText}
                                          </span>
                                        </>
                                      )}
                                    </>
                                  ) : event.singleDateText ? (
                                    <>
                                      <span>{event.singleDateText.prefix}</span>
                                      <span dir="ltr" className="font-bold text-slate-700 dark:text-slate-200">
                                        {event.singleDateText.core}
                                      </span>
                                      {event.singleDateText.suffix && (
                                        <span className="font-bold text-slate-700 dark:text-slate-200">
                                          {event.singleDateText.suffix}
                                        </span>
                                      )}
                                      {event.singleDateText.ageText && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C5A467] font-bold">
                                            •
                                          </span>
                                          <span className="font-bold text-[#2D4739] dark:text-emerald-300">
                                            {event.singleDateText.ageText}
                                          </span>
                                        </>
                                      )}
                                    </>
                                  ) : null}
                                </div>
                              </div>

                              {/* Tap-to-Inspect Chevron Affordance */}
                              <span
                                aria-hidden="true"
                                className="w-8 h-8 rounded-xl bg-[#FAF8F3] dark:bg-slate-800/80 border border-[#EAE4D7] dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400 group-hover:text-[#2D4739] dark:group-hover:text-emerald-300 group-hover:-translate-x-0.5 transition-all"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {/* Admin-Only Add / Edit Historical Event Modal / Bottom Sheet */}
      {isAdmin && (
        <TimelineEventModal
          isOpen={isEventModalOpen}
          editingEvent={editingEvent}
          onClose={() => {
            setIsEventModalOpen(false);
            setEditingEvent(null);
          }}
          onSave={handleSaveHistoricalEvent}
        />
      )}
    </section>
  );
};
