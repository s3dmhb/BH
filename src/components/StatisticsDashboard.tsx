import React, { useMemo, useState } from 'react';
import { FamilyMember, FamilyStats } from '../types/family';
import { HeritageCrest } from './HeritageCrest';
import { getSubFamilyTags } from '../utils/subFamilyUtils';
import { computeMaritalAlliances } from '../utils/maritalAlliances';
import { MaritalAllianceModal } from './MaritalAllianceModal';
import { matchesArabic } from '../utils/arabicUtils';
import {
  Users,
  UserCheck,
  HeartHandshake,
  Layers,
  Sparkles,
  Search,
  X,
  Clock,
  ChevronLeft
} from 'lucide-react';

interface StatisticsDashboardProps {
  stats: FamilyStats;
  members: FamilyMember[];
  onOpenTimeline?: () => void;
  onOpenDirectory?: () => void;
  onSelectMember?: (member: FamilyMember) => void;
}

type AllianceFilter = 'all' | 'buainain' | 'other';

function formatMarriageCountLabel(count: number): string {
  if (count === 1) return 'مصاهرة';
  if (count === 2) return 'مصاهرتان';
  if (count <= 10) return 'مصاهرات';
  return 'مصاهرة';
}

function formatFamilyCountLabel(count: number): string {
  if (count === 1) return 'أسرة';
  if (count === 2) return 'أسرتان';
  if (count <= 10) return 'أسر';
  return 'أسرة';
}

export const StatisticsDashboard: React.FC<StatisticsDashboardProps> = React.memo(({
  stats,
  members,
  onOpenTimeline,
  onOpenDirectory,
  onSelectMember
}) => {
  const [allianceFilter, setAllianceFilter] = useState<AllianceFilter>('all');
  const [allianceSearch, setAllianceSearch] = useState('');
  const [selectedAllianceKey, setSelectedAllianceKey] = useState<string | null>(null);

  // Compute sub-family distributions & detailed marital alliances (strictly read-only)
  const detailedStats = useMemo(() => {
    let albuhassonCount = 0;
    let alnesfCount = 0;
    let aldarwishCount = 0;
    let alazraqCount = 0;
    let jaberCount = 0;
    let nawasirCount = 0;
    let bothCount = 0;

    for (const m of members) {
      const tags = getSubFamilyTags(m);
      if (tags.some((t) => t.category === 'albuhasson')) albuhassonCount++;
      if (tags.some((t) => t.category === 'alnesf')) alnesfCount++;
      if (tags.some((t) => t.category === 'aldarwish')) aldarwishCount++;
      if (tags.some((t) => t.category === 'alazraq')) alazraqCount++;
      if (tags.some((t) => t.category === 'jaber')) jaberCount++;
      if (tags.some((t) => t.category === 'nawasir')) nawasirCount++;
      if (tags.some((t) => t.category === 'both')) bothCount++;
    }

    const alliancesReport = computeMaritalAlliances(members);

    return {
      alliancesReport,
      albuhassonCount,
      alnesfCount,
      aldarwishCount,
      alazraqCount,
      jaberCount,
      nawasirCount,
      bothCount
    };
  }, [members]);

  const { alliancesReport } = detailedStats;

  const filteredAlliances = useMemo(() => {
    const query = allianceSearch.trim();
    return alliancesReport.alliances.filter((entry) => {
      if (allianceFilter === 'buainain' && !entry.isBuainainTribe) return false;
      if (allianceFilter === 'other' && entry.isBuainainTribe) return false;
      if (query && !matchesArabic(entry.family, query)) return false;
      return true;
    });
  }, [alliancesReport.alliances, allianceFilter, allianceSearch]);

  const maxAllianceCount = alliancesReport.alliances[0]?.count || 1;

  const selectedAlliance = useMemo(
    () =>
      selectedAllianceKey
        ? alliancesReport.alliances.find((a) => a.key === selectedAllianceKey) || null
        : null,
    [selectedAllianceKey, alliancesReport.alliances]
  );

  const malePercent = Math.round((stats.males / (stats.total || 1)) * 100);
  const femalePercent = 100 - malePercent;
  const livingPercent = Math.round((stats.living / (stats.total || 1)) * 100);
  const deceasedPercent = 100 - livingPercent;

  const subFamilySummaryCards = [
    {
      title: 'عائلة البوحسون',
      count: detailedStats.albuhassonCount,
      description: 'سلالة وأبناء الجد المؤسس حسن بن محمد البوحسون',
      accent: 'olive' as const
    },
    {
      title: 'عائلة النصف',
      count: detailedStats.alnesfCount,
      description: 'تفرعات وأنساب عائلة النصف من قبيلة آل بوعينين',
      accent: 'olive' as const
    },
    {
      title: 'عائلة الدرويش',
      count: detailedStats.aldarwishCount,
      description: 'تفرعات وأنساب عائلة الدرويش من قبيلة آل بوعينين',
      accent: 'burgundy' as const
    },
    {
      title: 'عائلة الأزرق',
      count: detailedStats.alazraqCount,
      description: 'تفرعات وأنساب عائلة الأزرق من قبيلة آل بوعينين',
      accent: 'burgundy' as const
    },
    {
      title: 'تفرعات آل جابر',
      count: detailedStats.jaberCount,
      description: 'أفراد العائلة المنتسبون عبر فروع آل جابر',
      accent: 'olive' as const
    },
    {
      title: 'فخذ النواصر',
      count: detailedStats.nawasirCount,
      description: 'أفراد العائلة المنتسبون عبر فخذ النواصر',
      accent: 'burgundy' as const
    },
    {
      title: 'النسب الجامع والمؤسس (آل جابر والنواصر)',
      count: detailedStats.bothCount,
      description: 'الجد المؤسس والأصول الجامعة بين فخذ النواصر وآل جابر وقبيلة آل بوعينين',
      accent: 'olive' as const,
      wide: true
    }
  ];

  const showFilterTabs =
    alliancesReport.buainainFamiliesCount > 0 && alliancesReport.otherFamiliesCount > 0;

  return (
    <div
      dir="rtl"
      className="w-full min-w-0 max-w-7xl 2xl:max-w-[1600px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-12 space-y-6 sm:space-y-7"
    >
      {/* Editorial Page Header */}
      <header className="bg-white rounded-3xl p-5 sm:p-6 md:p-7 border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <HeritageCrest size={52} className="shrink-0" />
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#2D4739] tracking-tight">
              الإحصائيات والتحليلات الأسرية
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-medium mt-0.5 leading-relaxed">
              مشجرة عائلة البوحسون · فخذ النواصر · آل جابر · قبيلة آل بوعينين
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start md:self-auto">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200/90">
            <span className="text-slate-500 font-medium">الجد المؤسس:</span>
            <span className="font-bold text-[#2D4739]">{stats.patriarchName}</span>
          </div>

          {onOpenDirectory && (
            <button
              type="button"
              onClick={onOpenDirectory}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-white hover:bg-[#2D4739]/[0.06] text-[#2D4739] border border-[#2D4739]/25 text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xs transition-all active:scale-[0.98] whitespace-nowrap"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>دليل الأفراد</span>
              <ChevronLeft className="w-4 h-4 shrink-0 opacity-80" />
            </button>
          )}

          {onOpenTimeline && (
            <button
              type="button"
              onClick={onOpenTimeline}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#2D4739] hover:bg-[#23392D] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xs transition-all active:scale-[0.98] whitespace-nowrap"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>الخط الزمني للأجيال</span>
              <ChevronLeft className="w-4 h-4 shrink-0 opacity-85" />
            </button>
          )}
        </div>
      </header>

      {/* Primary KPI Strip (Tabular Figures) */}
      <section aria-label="المؤشرات الرئيسية" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between gap-2 text-slate-500 text-xs font-semibold mb-2">
            <span>إجمالي أفراد الشجرة</span>
            <Users className="w-4 h-4 text-[#2D4739] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#2D4739] tabular-nums mb-1">
            {stats.total}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
            سجلات موثّقة في المشجرة
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between gap-2 text-slate-500 text-xs font-semibold mb-2">
            <span>الأحياء</span>
            <UserCheck className="w-4 h-4 text-[#2D4739] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#2D4739] tabular-nums mb-1">
            {stats.living}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium tabular-nums">
            {livingPercent}% من إجمالي العائلة
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between gap-2 text-slate-500 text-xs font-semibold mb-2">
            <span>عمق الأجيال</span>
            <Layers className="w-4 h-4 text-[#7D3C4E] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#7D3C4E] tabular-nums mb-1">
            {stats.generationsCount}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
            أجيال متصلة من الجد المؤسس
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between gap-2 text-slate-500 text-xs font-semibold mb-2">
            <span>أسر المصاهرة</span>
            <HeartHandshake className="w-4 h-4 text-[#7D3C4E] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#7D3C4E] tabular-nums mb-1">
            {alliancesReport.totalFamilies}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium tabular-nums">
            {alliancesReport.totalNamedMarriages} {formatMarriageCountLabel(alliancesReport.totalNamedMarriages)} موثّقة
          </p>
        </div>
      </section>

      {/* Detailed Marital Alliances Section (Focal Anchor) */}
      <section
        aria-labelledby="marital-alliances-heading"
        className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden"
      >
        {/* Section Header + Prominent Family Count Summary */}
        <div className="p-5 sm:p-6 md:p-7 border-b border-slate-200/80 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#7D3C4E]/10 border border-[#7D3C4E]/15 text-[#7D3C4E] flex items-center justify-center shrink-0">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="marital-alliances-heading"
                  className="text-lg sm:text-xl font-extrabold text-[#2D4739] leading-snug"
                >
                  أواصر المصاهرة والقرابة التاريخية
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
                  سجل تفصيلي لجميع الأسر الكريمة المرتبطة بعائلة البوحسون عبر الأجيال داخل قبيلة آل بوعينين وخارجها
                </p>
              </div>
            </div>

            {/* Prominent Total Alliance Families Metric */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-[#2D4739]/[0.05] border border-[#2D4739]/15 rounded-2xl px-4 py-3 shrink-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-slate-700">
                  إجمالي أسر المصاهرة:
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-[#2D4739] tabular-nums">
                  {alliancesReport.totalFamilies}
                </span>
                <span className="text-xs sm:text-sm font-bold text-[#2D4739]">
                  {formatFamilyCountLabel(alliancesReport.totalFamilies)}
                </span>
              </div>

              <span aria-hidden="true" className="hidden sm:inline text-slate-300">
                |
              </span>

              <div className="text-xs font-semibold text-[#7D3C4E] tabular-nums">
                {alliancesReport.totalNamedMarriages}{' '}
                {formatMarriageCountLabel(alliancesReport.totalNamedMarriages)}
              </div>
            </div>
          </div>

          {/* Interactive Filter Tabs & Quick Search (Mobile-Friendly >= 44px Targets) */}
          {(showFilterTabs || alliancesReport.totalFamilies > 6) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              {showFilterTabs && (
                <div
                  role="tablist"
                  aria-label="تصفية أسر المصاهرة"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl self-start max-w-full overflow-x-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={allianceFilter === 'all'}
                    onClick={() => setAllianceFilter('all')}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 tabular-nums ${
                      allianceFilter === 'all'
                        ? 'bg-white text-[#2D4739] shadow-xs border border-[#2D4739]/15'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    الكل ({alliancesReport.totalFamilies})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={allianceFilter === 'buainain'}
                    onClick={() => setAllianceFilter('buainain')}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 tabular-nums ${
                      allianceFilter === 'buainain'
                        ? 'bg-white text-[#2D4739] shadow-xs border border-[#2D4739]/15'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    أسر آل بوعينين ({alliancesReport.buainainFamiliesCount})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={allianceFilter === 'other'}
                    onClick={() => setAllianceFilter('other')}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 tabular-nums ${
                      allianceFilter === 'other'
                        ? 'bg-white text-[#7D3C4E] shadow-xs border border-[#7D3C4E]/20'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    أسر أخرى ({alliancesReport.otherFamiliesCount})
                  </button>
                </div>
              )}

              {alliancesReport.totalFamilies > 6 && (
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#2D4739] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={allianceSearch}
                    onChange={(e) => setAllianceSearch(e.target.value)}
                    placeholder="ابحث عن اسم أسرة..."
                    className="w-full min-h-[44px] sm:min-h-[38px] bg-slate-50/80 focus:bg-white border border-slate-200 focus:border-[#2D4739] rounded-xl pr-10 pl-9 py-2 text-base sm:text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2D4739]/15 transition-all"
                  />
                  {allianceSearch && (
                    <button
                      type="button"
                      onClick={() => setAllianceSearch('')}
                      aria-label="مسح البحث"
                      className="absolute left-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] text-slate-400 hover:text-slate-700 flex items-center justify-center rounded-lg"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Detailed Alliances List / Grid */}
        {alliancesReport.totalFamilies === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            لا توجد سجلات مصاهرة موثّقة بأسماء أسر حالياً في قاعدة البيانات.
          </div>
        ) : filteredAlliances.length === 0 ? (
          <div className="py-10 px-6 text-center space-y-2.5">
            <p className="text-sm font-bold text-slate-700">
              لا توجد أسرة مطابقة للبحث «{allianceSearch}»
            </p>
            <button
              type="button"
              onClick={() => {
                setAllianceSearch('');
                setAllianceFilter('all');
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
            >
              عرض جميع الأسر
            </button>
          </div>
        ) : (
          <div className="p-3.5 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
              {filteredAlliances.map((alliance, idx) => {
                const barWidthPercent = Math.max(
                  8,
                  Math.round((alliance.count / maxAllianceCount) * 100)
                );
                const isTribe = alliance.isBuainainTribe;

                return (
                  <button
                    key={alliance.key}
                    type="button"
                    onClick={() => setSelectedAllianceKey(alliance.key)}
                    aria-label={`عرض تفاصيل مصاهرات ${alliance.family} (${alliance.count})`}
                    className={`group w-full text-right cursor-pointer bg-slate-50/60 hover:bg-white border border-slate-200/80 rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 transition-all duration-150 hover:shadow-[0_6px_18px_-8px_rgba(15,23,42,0.14)] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      isTribe
                        ? 'hover:border-[#2D4739]/45'
                        : 'hover:border-[#7D3C4E]/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* Quiet Editorial Rank Index */}
                      <span className="w-7 text-center text-xs font-bold text-slate-400 tabular-nums shrink-0">
                        {idx + 1}
                      </span>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h3
                            className={`text-sm sm:text-[15px] font-bold text-slate-900 leading-snug break-words transition-colors ${
                              isTribe
                                ? 'group-hover:text-[#2D4739]'
                                : 'group-hover:text-[#7D3C4E]'
                            }`}
                          >
                            {alliance.family}
                          </h3>
                          <span className="text-[11px] font-medium text-slate-500">
                            {isTribe ? '· قبيلة آل بوعينين' : '· أسرة كريمة'}
                          </span>
                        </div>

                        {/* Subtle Proportional Indicator */}
                        <div className="h-1.5 w-full max-w-[220px] rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            style={{ width: `${barWidthPercent}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              isTribe ? 'bg-[#2D4739]' : 'bg-[#7D3C4E]'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Clear Compact Marriage Count Badge + Interactive Chevron */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <div
                        className={`min-w-[66px] sm:min-w-[72px] px-2.5 py-1.5 rounded-xl border text-center transition-colors ${
                          isTribe
                            ? 'bg-[#2D4739]/[0.07] group-hover:bg-[#2D4739]/[0.12] border-[#2D4739]/20 text-[#2D4739]'
                            : 'bg-[#7D3C4E]/[0.07] group-hover:bg-[#7D3C4E]/[0.12] border-[#7D3C4E]/20 text-[#7D3C4E]'
                        }`}
                      >
                        <div className="text-base sm:text-lg font-extrabold leading-none tabular-nums">
                          {alliance.count}
                        </div>
                        <div className="text-[10px] font-bold mt-0.5 leading-tight opacity-85">
                          {formatMarriageCountLabel(alliance.count)}
                        </div>
                      </div>

                      <ChevronLeft
                        aria-hidden="true"
                        className={`w-4 h-4 text-slate-400 transition-all duration-150 group-hover:-translate-x-0.5 shrink-0 ${
                          isTribe
                            ? 'group-hover:text-[#2D4739]'
                            : 'group-hover:text-[#7D3C4E]'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {alliancesReport.unspecifiedFamilyCount > 0 && (
              <p className="mt-4 pt-3.5 border-t border-slate-100 text-xs text-slate-500 font-medium leading-relaxed">
                ملاحظة: توجد{' '}
                <strong className="text-slate-700 tabular-nums">
                  {alliancesReport.unspecifiedFamilyCount}
                </strong>{' '}
                حالة مصاهرة أخرى مسجّلة بالاسم الأول والأب فقط دون تدوين اسم الأسرة، لذا لم تُدرج ضمن تعداد الأسر أعلاه.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Demographic Breakdown & Vital Status Cards */}
      <section aria-label="التوزيع الديموغرافي والحالة الحياتية" className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Gender Breakdown */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#2D4739] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#2D4739] shrink-0" />
              <span>التوزيع الديموغرافي (الذكور والإناث)</span>
            </h2>
            <span className="text-xs text-slate-500 font-semibold tabular-nums whitespace-nowrap">
              {stats.total} فرد
            </span>
          </div>

          <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden flex border border-slate-200/80 p-0.5">
            <div
              style={{ width: `${malePercent}%` }}
              className="h-full bg-[#2D4739] rounded-r-full transition-all duration-300"
              title={`الذكور: ${stats.males} (${malePercent}%)`}
            />
            <div
              style={{ width: `${femalePercent}%` }}
              className="h-full bg-[#7D3C4E] rounded-l-full transition-all duration-300"
              title={`الإناث: ${stats.females} (${femalePercent}%)`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 pt-1">
            <div className="bg-[#2D4739]/[0.05] border border-[#2D4739]/15 rounded-2xl p-3.5 text-right">
              <span className="text-xs text-[#2D4739] font-bold block mb-0.5">الذكور</span>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {stats.males}{' '}
                <span className="text-xs font-semibold text-slate-500">({malePercent}%)</span>
              </div>
            </div>

            <div className="bg-[#7D3C4E]/[0.05] border border-[#7D3C4E]/15 rounded-2xl p-3.5 text-right">
              <span className="text-xs text-[#7D3C4E] font-bold block mb-0.5">الإناث</span>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {stats.females}{' '}
                <span className="text-xs font-semibold text-slate-500">({femalePercent}%)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Vital Status */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#2D4739] flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#2D4739] shrink-0" />
              <span>الحالة الحياتية (الأحياء والمتوفون)</span>
            </h2>
            <span className="text-xs text-slate-500 font-semibold tabular-nums whitespace-nowrap">
              {stats.total} فرد
            </span>
          </div>

          <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden flex border border-slate-200/80 p-0.5">
            <div
              style={{ width: `${livingPercent}%` }}
              className="h-full bg-[#2D4739] rounded-r-full transition-all duration-300"
              title={`الأحياء: ${stats.living} (${livingPercent}%)`}
            />
            <div
              style={{ width: `${deceasedPercent}%` }}
              className="h-full bg-slate-300 rounded-l-full transition-all duration-300"
              title={`المتوفون: ${stats.deceased} (${deceasedPercent}%)`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 pt-1">
            <div className="bg-[#2D4739]/[0.05] border border-[#2D4739]/15 rounded-2xl p-3.5 text-right">
              <span className="text-xs text-[#2D4739] font-bold block mb-0.5">الأحياء</span>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {stats.living}{' '}
                <span className="text-xs font-semibold text-slate-500">({livingPercent}%)</span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-right">
              <span className="text-xs text-slate-700 font-bold block mb-0.5">
                المتوفون (رحمهم الله)
              </span>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {stats.deceased}{' '}
                <span className="text-xs font-semibold text-slate-500">({deceasedPercent}%)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sub-Families Lineage Distribution (Clean Editorial Grid) */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-slate-200/80 pb-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#7D3C4E] shrink-0" />
            <h2 className="text-base font-bold text-[#2D4739]">
              توزيع العائلات الفرعية والانتماءات
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            البوحسون · النصف · الدرويش · الأزرق · آل جابر · النواصر
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-1">
          {subFamilySummaryCards.map((card) => {
            const pct = Math.round((card.count / (stats.total || 1)) * 100);
            const isOlive = card.accent === 'olive';
            return (
              <div
                key={card.title}
                className={`rounded-2xl p-4 border border-slate-200/90 bg-slate-50/50 space-y-2 ${
                  card.wide ? 'col-span-2' : ''
                }`}
              >
                <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                  {card.title}
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
                      isOlive ? 'text-[#2D4739]' : 'text-[#7D3C4E]'
                    }`}
                  >
                    {card.count}
                  </span>
                  <span className="text-xs font-bold text-slate-500 tabular-nums">{pct}%</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{card.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Marital Alliance Details Modal / Mobile Bottom Sheet */}
      <MaritalAllianceModal
        alliance={selectedAlliance}
        onClose={() => setSelectedAllianceKey(null)}
        onSelectMember={onSelectMember}
      />
    </div>
  );
});

StatisticsDashboard.displayName = 'StatisticsDashboard';
