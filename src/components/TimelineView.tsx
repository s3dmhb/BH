import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  TimelineHistoricalEventItem,
  TimelineMemberEventItem,
  TimelineSortOrder
} from '../utils/timelineBuilder';
import { RtlDateEndpoint, RtlDateRange } from './RtlDateRange';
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

interface HistoricalEventCardProps {
  event: TimelineHistoricalEventItem;
  isAdmin: boolean;
  isConfirmingDelete: boolean;
  isDeletingThis: boolean;
  onEdit: (event: HistoricalTimelineEvent) => void;
  onRequestDelete: (eventId: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (eventId: string) => void;
}

const HistoricalEventCard = React.memo<HistoricalEventCardProps>(({
  event,
  isAdmin,
  isConfirmingDelete,
  isDeletingThis,
  onEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete
}) => {
  const hist = event.historicalEvent;
  const catMeta = CATEGORY_META[hist.category] || CATEGORY_META.historical;
  const CatIcon = catMeta.Icon;

  return (
    <article
      dir="rtl"
      className="relative w-full text-right rounded-2xl bg-[#FCF8EE] dark:bg-[#221b0e] border border-[#E4CF9B] dark:border-amber-600/50 border-r-4 border-r-[#C49A3A] dark:border-r-amber-400 px-3 py-2.5 sm:px-4 sm:py-3 shadow-[0_4px_16px_-10px_rgba(184,134,11,0.28)] overflow-hidden"
    >
      <div className="space-y-1 text-right">
        {/* Tidy Single-Flow Top Row: Emblem + Category Badge + Date + Location */}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-bold leading-none">
          <span
            aria-hidden="true"
            className="w-6 h-6 rounded-lg bg-[#F3E5BE] dark:bg-amber-500/20 border border-[#C49A3A]/60 dark:border-amber-400/35 flex items-center justify-center shrink-0"
          >
            <CatIcon className="w-3.5 h-3.5 text-[#8E6510] dark:text-amber-300" />
          </span>

          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#9A6F14] dark:bg-amber-600 text-white text-[10.5px] sm:text-[11px] font-bold leading-tight shadow-2xs shrink-0">
            {catMeta.label}
          </span>

          {event.formattedDateText && (
            <span className="text-[#6E4F0E] dark:text-amber-200 text-[11px] font-bold tabular-nums">
              {event.formattedDateText}
            </span>
          )}

          {hist.location && (
            <>
              <span aria-hidden="true" className="text-[#C49A3A]">·</span>
              <span className="inline-flex items-center gap-0.5 text-[#5A4929] dark:text-amber-100/85 text-[11px]">
                <MapPin className="w-3 h-3 text-[#9A6F14] dark:text-amber-300 shrink-0" />
                <span>{hist.location}</span>
              </span>
            </>
          )}
        </div>

        {/* Historical Event Title (Balanced Multi-Line) */}
        <h2 className="text-[14.5px] sm:text-base font-extrabold text-[#2B200B] dark:text-amber-50 leading-snug text-right text-balance break-words pt-0.5">
          {hist.title}
        </h2>

        {/* Brief Event Description (Balanced Multi-Line) */}
        {hist.description && (
          <p className="text-[12.5px] sm:text-[13px] text-[#4A3B1F] dark:text-slate-200 font-medium leading-relaxed text-right text-balance whitespace-pre-line break-words">
            {hist.description}
          </p>
        )}

        {/* Strictly Admin-Only Compact Edit / Delete Controls */}
        {isAdmin && (
          <div className="pt-2 mt-1.5 border-t border-[#EFE5D0] dark:border-slate-700/70 flex flex-wrap items-center justify-end gap-1.5">
            {isConfirmingDelete ? (
              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  تأكيد حذف هذا الحدث؟
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isDeletingThis}
                    onClick={() => onConfirmDelete(hist.id)}
                    className="py-1 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors active:scale-95"
                  >
                    {isDeletingThis ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                    <span>نعم، حذف</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingThis}
                    onClick={onCancelDelete}
                    className="py-1 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                  >
                    <X className="w-3 h-3" />
                    <span>إلغاء</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(hist)}
                  className="py-1 px-3 rounded-lg bg-white dark:bg-slate-800/90 hover:bg-[#FAF3E3] dark:hover:bg-slate-700 border border-[#DFD1B4] dark:border-slate-700 text-[#7A5921] dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 transition-colors active:scale-95"
                >
                  <Pencil className="w-3 h-3 shrink-0" />
                  <span>تعديل</span>
                </button>

                <button
                  type="button"
                  onClick={() => onRequestDelete(hist.id)}
                  className="py-1 px-3 rounded-lg bg-white dark:bg-slate-800/90 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1 transition-colors active:scale-95"
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span>حذف</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
});

HistoricalEventCard.displayName = 'HistoricalEventCard';

interface MemberTimelineCardProps {
  event: TimelineMemberEventItem;
  onSelectMember: (member: FamilyMember) => void;
}

const MemberTimelineCard = React.memo<MemberTimelineCardProps>(({
  event,
  onSelectMember
}) => {
  const isBirth = event.type === 'birth';

  return (
    <button
      type="button"
      dir="rtl"
      onClick={() => onSelectMember(event.member)}
      className={`group relative w-full text-right rounded-2xl border border-r-4 px-3 py-2.5 sm:px-4 sm:py-3 shadow-[0_3px_12px_-6px_rgba(15,23,42,0.08)] transition-all duration-150 active:scale-[0.99] overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 ${
        isBirth
          ? 'bg-[#F5FAF7] dark:bg-[#0f1f1a] border-[#C9DDD1] dark:border-emerald-800/65 border-r-[#2D4739] dark:border-r-emerald-500 hover:border-[#2D4739] dark:hover:border-emerald-400 hover:bg-[#EEF6F1] dark:hover:bg-[#132620]'
          : 'bg-[#FCF5F7] dark:bg-[#22131a] border-[#E7CDD4] dark:border-rose-900/65 border-r-[#7D3C4E] dark:border-r-rose-500 hover:border-[#7D3C4E] dark:hover:border-rose-400 hover:bg-[#F9ECF0] dark:hover:bg-[#291720]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0 space-y-1 text-right">
          {/* Compact Event Type Badge + Generation on Single Tidy Row */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] sm:text-[11px] font-bold leading-none">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] sm:text-[11px] font-bold leading-tight text-white shadow-2xs shrink-0 ${
                isBirth
                  ? 'bg-[#2D4739] dark:bg-emerald-700'
                  : 'bg-[#7D3C4E] dark:bg-rose-800'
              }`}
            >
              {isBirth
                ? event.member.is_living
                  ? 'ولادة · على قيد الحياة'
                  : 'ولادة'
                : event.member.gender === 'female'
                ? 'وفاة · رحمها الله'
                : 'وفاة · رحمه الله'}
            </span>

            <span className="text-[#8E6510] dark:text-amber-300 font-bold tabular-nums whitespace-nowrap">
              الجيل {event.generation} • G{event.generation}
            </span>
          </div>

          {/* Member Full Name (Compact & Balanced Multi-Line Wrap) */}
          <h2
            className={`text-[13.5px] sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-snug text-right text-balance transition-colors break-words ${
              isBirth
                ? 'group-hover:text-[#2D4739] dark:group-hover:text-emerald-300'
                : 'group-hover:text-[#7D3C4E] dark:group-hover:text-rose-300'
            }`}
          >
            {event.member.full_name}
          </h2>

          {/* Strict RTL Lifespan & Age Detail Line (Birth RIGHT – Death LEFT) */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            {event.spanRange ? (
              <>
                <RtlDateRange
                  birth={event.spanRange.birth}
                  death={event.spanRange.death}
                  className="font-bold text-slate-800 dark:text-slate-100"
                />
                {event.spanRange.ageText && (
                  <>
                    <span aria-hidden="true" className="text-[#C49A3A] font-bold">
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
                <RtlDateEndpoint
                  endpoint={event.singleDateText.endpoint}
                  className="font-bold text-slate-800 dark:text-slate-100"
                />
                {event.singleDateText.ageText && (
                  <>
                    <span aria-hidden="true" className="text-[#C49A3A] font-bold">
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

        {/* Vertically Centered Tap-to-Inspect Chevron */}
        <span
          aria-hidden="true"
          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl border flex items-center justify-center shrink-0 self-center group-hover:-translate-x-0.5 transition-all ${
            isBirth
              ? 'bg-[#E8F2EC] dark:bg-emerald-900/40 border-[#C5DBC9] dark:border-emerald-700/60 text-[#2D4739] dark:text-emerald-300'
              : 'bg-[#F7E8EC] dark:bg-rose-900/40 border-[#E3C6CE] dark:border-rose-700/60 text-[#7D3C4E] dark:text-rose-300'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </span>
      </div>
    </button>
  );
});

MemberTimelineCard.displayName = 'MemberTimelineCard';

export const TimelineView: React.FC<TimelineViewProps> = React.memo(({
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

  const handleOpenAddModal = useCallback(() => {
    if (!isAdmin) return;
    setEditingEvent(null);
    setActionFeedback(null);
    setIsEventModalOpen(true);
  }, [isAdmin]);

  const handleOpenEditModal = useCallback((event: HistoricalTimelineEvent) => {
    if (!isAdmin) return;
    setEditingEvent(event);
    setConfirmDeleteId(null);
    setActionFeedback(null);
    setIsEventModalOpen(true);
  }, [isAdmin]);

  const handleRequestDeleteEvent = useCallback((eventId: string) => {
    setConfirmDeleteId(eventId);
  }, []);

  const handleCancelDeleteEvent = useCallback(() => {
    setConfirmDeleteId(null);
  }, []);

  const handleSaveHistoricalEvent = useCallback(async (
    input: HistoricalTimelineEventInput,
    editingId?: string
  ) => {
    if (!isAdmin) return;
    if (editingId) {
      await updateTimelineEvent(editingId, input);
    } else {
      await addTimelineEvent(input);
    }
  }, [isAdmin, updateTimelineEvent, addTimelineEvent]);

  const handleConfirmDelete = useCallback(async (eventId: string) => {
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
  }, [isAdmin, deleteTimelineEvent]);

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

          {/* Inline Color-Coded Summary Legend & Date Span */}
          {summary.totalCount > 0 && (
            <div className="mt-3.5 pt-3 border-t border-[#EFECE4] dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="text-slate-800 dark:text-slate-100 font-bold">
                {summary.totalCount} حدثاً موثّقاً
              </span>
              {summary.historicalCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1.5 text-[#8E6510] dark:text-amber-300 font-bold">
                    <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#C49A3A]" />
                    <span>
                      {summary.historicalCount} {summary.historicalCount === 1 ? 'حدث تاريخي' : 'أحداث تاريخية'}
                    </span>
                  </span>
                </>
              )}
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1.5 text-[#2D4739] dark:text-emerald-300 font-bold">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#2D4739] dark:bg-emerald-400" />
                <span>{summary.birthsCount} ولادة</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1.5 text-[#7D3C4E] dark:text-rose-300 font-bold">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#7D3C4E] dark:bg-rose-400" />
                <span>{summary.deathsCount} وفاة</span>
              </span>
              {summary.earliestYearEndpoint && summary.latestYearEndpoint && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span dir="rtl" className="inline-flex items-center gap-1 text-[#8E6510] dark:text-amber-300 font-bold">
                    <span>من</span>
                    <RtlDateEndpoint endpoint={summary.earliestYearEndpoint} />
                    <span>إلى</span>
                    <RtlDateEndpoint endpoint={summary.latestYearEndpoint} />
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
          {/* Event Type Segmented Filter Buttons (Distinct Color Coding per Category) */}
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
                  ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/75 dark:hover:bg-slate-700/60'
              }`}
            >
              الكل ({summary.totalCount})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'historical'}
              onClick={() => handleSelectFilter('historical')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] inline-flex items-center justify-center gap-1.5 ${
                filterType === 'historical'
                  ? 'bg-[#9A6F14] text-white shadow-xs ring-1 ring-[#C49A3A]/60'
                  : 'text-[#8B620E] dark:text-amber-300 hover:bg-[#FCF8EE] dark:hover:bg-amber-950/40'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  filterType === 'historical' ? 'bg-[#F8E2A8]' : 'bg-[#C49A3A]'
                }`}
              />
              <span>أحداث تاريخية ({summary.historicalCount})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'birth'}
              onClick={() => handleSelectFilter('birth')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] inline-flex items-center justify-center gap-1.5 ${
                filterType === 'birth'
                  ? 'bg-[#2D4739] text-white shadow-xs'
                  : 'text-[#2D4739] dark:text-emerald-300 hover:bg-[#F5FAF7] dark:hover:bg-emerald-950/40'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  filterType === 'birth' ? 'bg-emerald-300' : 'bg-[#2D4739] dark:bg-emerald-400'
                }`}
              />
              <span>المواليد ({summary.birthsCount})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'death'}
              onClick={() => handleSelectFilter('death')}
              className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] inline-flex items-center justify-center gap-1.5 ${
                filterType === 'death'
                  ? 'bg-[#7D3C4E] text-white shadow-xs'
                  : 'text-[#7D3C4E] dark:text-rose-300 hover:bg-[#FCF5F7] dark:hover:bg-rose-950/40'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  filterType === 'death' ? 'bg-rose-200' : 'bg-[#7D3C4E] dark:bg-rose-400'
                }`}
              />
              <span>الوفيات ({summary.deathsCount})</span>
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
              className="absolute top-6 bottom-6 right-[27px] sm:right-[33px] w-[2px] bg-gradient-to-b from-[#C5A467]/80 via-[#2D4739]/30 to-[#7D3C4E]/35 rounded-full pointer-events-none"
            />

            <ol className="space-y-3 sm:space-y-4">
              {yearGroups.map((group) => {
                // High-contrast solid Year Medallion matching event category color
                const medallionTone = group.hasHistorical
                  ? 'bg-[#9A6F14] dark:bg-amber-600 text-white border-[#C49A3A] dark:border-amber-400 shadow-[0_5px_14px_-4px_rgba(184,134,11,0.5)]'
                  : group.hasBirth && group.hasDeath
                  ? 'bg-gradient-to-bl from-[#2D4739] via-[#514243] to-[#7D3C4E] text-white border-[#C49A3A] dark:border-amber-400/75 shadow-[0_5px_14px_-4px_rgba(45,71,57,0.42)]'
                  : group.hasDeath
                  ? 'bg-[#7D3C4E] dark:bg-rose-800 text-white border-[#5D2A38] dark:border-rose-500 shadow-[0_5px_14px_-4px_rgba(125,60,78,0.45)]'
                  : 'bg-[#2D4739] dark:bg-emerald-700 text-white border-[#1F3429] dark:border-emerald-500 shadow-[0_5px_14px_-4px_rgba(45,71,57,0.45)]';

                return (
                  <li
                    key={group.key}
                    className="relative flex items-start gap-2.5 sm:gap-4"
                  >
                    {/* Right-Side Year Medallion on the Vertical Rail */}
                    <div className="relative z-10 shrink-0 pt-0.5">
                      <div
                        className={`w-[52px] h-[52px] sm:w-[60px] sm:h-[60px] rounded-2xl border-2 flex flex-col items-center justify-center tabular-nums select-none ${medallionTone}`}
                      >
                        <span className="text-[13px] sm:text-[14.5px] font-extrabold leading-none tracking-tight">
                          {group.yearLabel}
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-bold text-white/90 mt-1 leading-none">
                          {group.calendarMarker}
                        </span>
                      </div>
                    </div>

                    {/* Left-Side Stacked Event Cards for this Year */}
                    <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                      {group.events.map((event) => {
                        if (event.type === 'historical') {
                          return (
                            <HistoricalEventCard
                              key={event.id}
                              event={event}
                              isAdmin={isAdmin}
                              isConfirmingDelete={confirmDeleteId === event.historicalEvent.id}
                              isDeletingThis={deletingId === event.historicalEvent.id}
                              onEdit={handleOpenEditModal}
                              onRequestDelete={handleRequestDeleteEvent}
                              onCancelDelete={handleCancelDeleteEvent}
                              onConfirmDelete={handleConfirmDelete}
                            />
                          );
                        }

                        return (
                          <MemberTimelineCard
                            key={event.id}
                            event={event}
                            onSelectMember={onSelectMember}
                          />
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
});

TimelineView.displayName = 'TimelineView';
