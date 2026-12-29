import React, { useMemo, useState } from 'react';
import { FamilyMember, ViewMode } from '../types/family';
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
  Layers
} from 'lucide-react';

interface TimelineViewProps {
  members: FamilyMember[];
  onSelectMember: (member: FamilyMember) => void;
  onNavigate?: (view: ViewMode) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  members,
  onSelectMember,
  onNavigate
}) => {
  const [filterType, setFilterType] = useState<TimelineFilterType>('all');
  const [selectedGeneration, setSelectedGeneration] = useState<number | 'all'>('all');
  const [sortOrder, setSortOrder] = useState<TimelineSortOrder>('asc');

  // Extract all dated birth & death events from members (strictly read-only)
  const summary = useMemo(() => buildGenerationsTimeline(members), [members]);

  // Apply interactive event type & generation filters
  const filteredEvents = useMemo(() => {
    return summary.events.filter((ev) => {
      if (filterType !== 'all' && ev.type !== filterType) return false;
      if (selectedGeneration !== 'all' && ev.generation !== selectedGeneration) return false;
      return true;
    });
  }, [summary.events, filterType, selectedGeneration]);

  // Group chronologically by year medallion
  const yearGroups = useMemo(
    () => groupTimelineEventsByYear(filteredEvents, sortOrder),
    [filteredEvents, sortOrder]
  );

  const hasActiveFilter = filterType !== 'all' || selectedGeneration !== 'all';

  const handleResetFilters = () => {
    setFilterType('all');
    setSelectedGeneration('all');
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
                  تسلسل تاريخي للمواليد والوفيات المسجّلة في مشجرة البوحسون
                </p>
              </div>
            </div>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('stats')}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl bg-[#FAF8F3] dark:bg-slate-800/80 hover:bg-[#F3EFE5] dark:hover:bg-slate-700 border border-[#E2DACB] dark:border-slate-700 text-xs font-bold text-[#2D4739] dark:text-slate-200 flex items-center justify-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors active:scale-95 whitespace-nowrap"
              >
                <ChevronRight className="w-4 h-4 shrink-0" />
                <span>العودة للإحصائيات</span>
              </button>
            )}
          </div>

          {/* Quiet Unboxed Inline Summary Metrics */}
          {summary.totalCount > 0 && (
            <div className="mt-3.5 pt-3 border-t border-[#EFECE4] dark:border-slate-800 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#5c6b66] dark:text-slate-300 tabular-nums">
              <span className="text-[#2D4739] dark:text-emerald-300 font-bold">
                {summary.totalCount} حدثاً موثّقاً
              </span>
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

        {/* -------------------------------------------------------- */}
        {/* 2. Quick Filter Controls & Sort Toggle (Mobile-First)    */}
        {/* -------------------------------------------------------- */}
        <div
          aria-label="تصفية وترتيب الخط الزمني"
          className="rounded-2xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/75 p-3 sm:p-4 shadow-xs space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3"
        >
          {/* Event Type Segmented Filter Buttons */}
          <div
            role="tablist"
            aria-label="تصفية حسب نوع الحدث"
            className="grid grid-cols-3 gap-1 p-1 bg-[#F5F2EB] dark:bg-slate-800/90 rounded-xl sm:flex sm:items-center shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'all'}
              onClick={() => setFilterType('all')}
              className={`min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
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
              aria-selected={filterType === 'birth'}
              onClick={() => setFilterType('birth')}
              className={`min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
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
              onClick={() => setFilterType('death')}
              className={`min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap tabular-nums active:scale-[0.98] ${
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
            {summary.generations.length > 1 && (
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
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800 hover:bg-[#F3EFE5] dark:hover:bg-slate-700 border border-[#DFD7C8] dark:border-slate-700 text-xs font-bold text-[#2D4739] dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors active:scale-95 whitespace-nowrap"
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
              <Clock className="w-6 h-6 text-[#9A7434] dark:text-amber-300" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 mb-1">
              لا توجد أحداث زمنية مطابقة للتصفية الحالية
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              جرّب اختيار جميع الأحداث أو عرض كل الأجيال لاستعراض التسلسل التاريخي الكامل للأسرة.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 min-h-[44px] px-4 py-2 rounded-xl bg-[#2D4739] hover:bg-[#23392D] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة ضبط التصفية</span>
              </button>
            )}
          </div>
        ) : (
          <div className="relative pr-0.5 sm:pr-1">
            {/* Continuous Vertical Axis Rail anchored on the RIGHT (RTL) */}
            <div
              aria-hidden="true"
              className="absolute top-6 bottom-6 right-[29px] sm:right-[35px] w-[2px] bg-gradient-to-b from-[#C5A467]/75 via-[#2D4739]/30 to-[#7D3C4E]/35 rounded-full pointer-events-none"
            />

            <ol className="space-y-5 sm:space-y-6">
              {yearGroups.map((group) => {
                // Medallion styling based on event types in this year
                const medallionTone =
                  group.hasBirth && group.hasDeath
                    ? 'border-[#C5A467] text-[#9A7434] dark:text-amber-300 shadow-[0_4px_14px_-4px_rgba(197,164,103,0.35)]'
                    : group.hasDeath
                    ? 'border-[#7D3C4E]/80 text-[#7D3C4E] dark:text-rose-300 shadow-[0_4px_14px_-4px_rgba(125,60,78,0.25)]'
                    : 'border-[#2D4739]/80 text-[#2D4739] dark:text-emerald-300 shadow-[0_4px_14px_-4px_rgba(45,71,57,0.25)]';

                return (
                  <li
                    key={group.key}
                    className="relative flex items-start gap-3 sm:gap-5"
                  >
                    {/* Right-Side Year Medallion on the Vertical Rail */}
                    <div className="relative z-10 shrink-0 pt-0.5">
                      <div
                        className={`w-[58px] h-[58px] sm:w-[68px] sm:h-[68px] rounded-2xl bg-white dark:bg-[#111c2e] border-2 flex flex-col items-center justify-center tabular-nums select-none ${medallionTone}`}
                      >
                        <span className="text-[13.5px] sm:text-[15px] font-extrabold leading-none tracking-tight">
                          {group.yearLabel}
                        </span>
                        <span className="text-[10px] font-bold opacity-75 mt-1 leading-none">
                          {group.calendarMarker}
                        </span>
                      </div>
                    </div>

                    {/* Left-Side Stacked Event Cards for this Year */}
                    <div className="flex-1 min-w-0 space-y-2.5 pt-0.5">
                      {group.events.map((event) => {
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
    </section>
  );
};
