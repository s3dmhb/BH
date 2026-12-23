import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { FamilyMember } from '../types/family';
import { FemaleHeritageBadge } from './HeritageCrest';
import { MemberAvatarImg } from './MemberAvatarImg';
import { SubFamilyBadge } from './SubFamilyBadge';
import { matchesArabic, getTreeCardDisplayName } from '../utils/arabicUtils';
import { matchesSubFamilyFilter } from '../utils/subFamilyUtils';
import { buildMemberOrderIndexMap, sortSiblingsOldestFirst } from '../utils/exportHelpers';
import {
  ListTree,
  Search,
  ChevronDown,
  ChevronLeft,
  Eye,
  Users2,
  Maximize2,
  Minimize2,
  X,
  GitFork
} from 'lucide-react';

interface OutlineTreeViewProps {
  members: FamilyMember[];
  memberMap: Map<string, FamilyMember>;
  onSelectMember: (member: FamilyMember) => void;
  onViewLineage?: (member: FamilyMember) => void;
}

export const OutlineTreeView: React.FC<OutlineTreeViewProps> = ({
  members,
  memberMap,
  onSelectMember,
  onViewLineage
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'living' | 'deceased'>('all');
  const [subFamilyFilter, setSubFamilyFilter] = useState<string>('all');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');

  // Build parent -> sorted children map and root nodes
  const { rootMembers, childrenMap, branches } = useMemo(() => {
    const cMap = new Map<string, FamilyMember[]>();
    const roots: FamilyMember[] = [];
    const branchSet = new Set<string>();

    members.forEach(m => {
      if (m.branch) branchSet.add(m.branch);
      if (!m.father_id) {
        roots.push(m);
      } else {
        const list = cMap.get(m.father_id) || [];
        list.push(m);
        cMap.set(m.father_id, list);
      }
    });

    const indexMap = buildMemberOrderIndexMap(members);
    const sortedRoots = sortSiblingsOldestFirst(roots, indexMap);
    cMap.forEach((arr, key) => {
      cMap.set(key, sortSiblingsOldestFirst(arr, indexMap));
    });

    return {
      rootMembers: sortedRoots,
      childrenMap: cMap,
      branches: Array.from(branchSet)
    };
  }, [members]);

  // Direct children & total descendants counts per member
  const descendantsCountMap = useMemo(() => {
    const counts = new Map<string, { direct: number; total: number }>();

    const compute = (id: string, visited = new Set<string>()): number => {
      if (counts.has(id)) return counts.get(id)!.total;
      if (visited.has(id)) return 0;
      visited.add(id);

      const directChildren = childrenMap.get(id) || [];
      let total = directChildren.length;
      for (const child of directChildren) {
        total += compute(child.id, visited);
      }
      counts.set(id, { direct: directChildren.length, total });
      return total;
    };

    members.forEach(m => compute(m.id));
    return counts;
  }, [members, childrenMap]);

  // Default expanded: root patriarchs (shows Gen 1 & Gen 2 cleanly on initial mobile view)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    members.forEach(m => {
      if (!m.father_id) initial.add(m.id);
    });
    return initial;
  });

  // Ensure roots are expanded once members load asynchronously
  useEffect(() => {
    if (rootMembers.length > 0 && expandedIds.size === 0) {
      setExpandedIds(new Set(rootMembers.map(r => r.id)));
    }
  }, [rootMembers, expandedIds.size]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    genderFilter !== 'all' ||
    statusFilter !== 'all' ||
    subFamilyFilter !== 'all' ||
    selectedBranch !== 'all';

  // Determine exact matching members and visible branch IDs (matches + their ancestors)
  const { directMatchIds, visibleNodeIds, autoExpandedIds } = useMemo(() => {
    const matches = new Set<string>();
    const visible = new Set<string>();
    const autoExpand = new Set<string>();

    if (!hasActiveFilter) {
      members.forEach(m => visible.add(m.id));
      return { directMatchIds: matches, visibleNodeIds: visible, autoExpandedIds: autoExpand };
    }

    const q = searchQuery.trim();
    members.forEach(m => {
      if (genderFilter !== 'all' && m.gender !== genderFilter) return;
      if (statusFilter === 'living' && !m.is_living) return;
      if (statusFilter === 'deceased' && m.is_living) return;
      if (selectedBranch !== 'all' && m.branch !== selectedBranch) return;
      if (subFamilyFilter !== 'all' && !matchesSubFamilyFilter(m, subFamilyFilter, memberMap)) return;

      if (q) {
        const matchName = matchesArabic(m.full_name, q);
        const matchNick = matchesArabic(m.nickname, q);
        const matchBranch = matchesArabic(m.branch, q);
        const matchSpouse = matchesArabic(m.spouse_info, q);
        if (!matchName && !matchNick && !matchBranch && !matchSpouse) return;
      }

      matches.add(m.id);
      visible.add(m.id);

      // Keep all ancestors visible and auto-expanded so match is reachable in hierarchy
      let currFatherId = m.father_id;
      const visited = new Set<string>();
      while (currFatherId && !visited.has(currFatherId)) {
        visited.add(currFatherId);
        visible.add(currFatherId);
        autoExpand.add(currFatherId);
        const father = memberMap.get(currFatherId);
        currFatherId = father?.father_id || null;
      }
    });

    return { directMatchIds: matches, visibleNodeIds: visible, autoExpandedIds: autoExpand };
  }, [members, memberMap, hasActiveFilter, searchQuery, genderFilter, statusFilter, subFamilyFilter, selectedBranch]);

  const effectiveExpandedIds = useMemo(() => {
    if (autoExpandedIds.size === 0) return expandedIds;
    const merged = new Set(expandedIds);
    autoExpandedIds.forEach(id => merged.add(id));
    return merged;
  }, [expandedIds, autoExpandedIds]);

  const toggleNode = useCallback((id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleExpandAll = () => {
    const allParents = new Set<string>();
    childrenMap.forEach((children, parentId) => {
      if (children.length > 0) allParents.add(parentId);
    });
    setExpandedIds(allParents);
  };

  const handleCollapseAll = () => {
    // Collapse all branches back to Generation 1 (roots only)
    setExpandedIds(new Set());
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setGenderFilter('all');
    setStatusFilter('all');
    setSubFamilyFilter('all');
    setSelectedBranch('all');
  };

  // Recursive Accordion Node Renderer
  const renderNode = (member: FamilyMember, depth: number, isLastSibling: boolean): React.ReactNode => {
    if (!visibleNodeIds.has(member.id)) return null;

    const allChildren = childrenMap.get(member.id) || [];
    const visibleChildren = allChildren.filter(c => visibleNodeIds.has(c.id));
    const hasChildren = allChildren.length > 0;
    const isExpanded = effectiveExpandedIds.has(member.id);
    const counts = descendantsCountMap.get(member.id) || { direct: 0, total: 0 };
    const isMale = member.gender === 'male';
    const isDirectMatch = hasActiveFilter && directMatchIds.has(member.id);
    const isRoot = !member.father_id;
    const displayName = getTreeCardDisplayName(member);

    // Subtle visual generation indicator color
    const genToneClass =
      (member.generation || 1) === 1
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : isMale
        ? 'bg-sky-50 text-sky-800 border-sky-200'
        : 'bg-rose-50 text-rose-800 border-rose-200';

    return (
      <div key={member.id} className="relative">
        {/* Horizontal elbow connector linking nested child row to parent's vertical branch guide */}
        {depth > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-3 sm:-right-5 top-6 w-3 sm:w-5 h-px bg-slate-300"
          />
        )}

        {/* Mask vertical line below last sibling for clean architectural tree stem */}
        {depth > 0 && isLastSibling && (
          <span
            aria-hidden="true"
            className="absolute -right-[13px] sm:-right-[21px] top-6 bottom-0 w-1 bg-[#f8fafc]"
          />
        )}

        {/* Member Row Card */}
        <div
          className={`group rounded-2xl border transition-all duration-200 mb-2 ${
            isDirectMatch
              ? 'bg-sky-50/90 border-sky-400 ring-2 ring-sky-400/25 shadow-sm'
              : isRoot
              ? 'bg-gradient-to-l from-amber-50/70 via-white to-white border-amber-300/90 shadow-sm'
              : isMale
              ? member.is_living
                ? 'bg-white border-slate-200/95 hover:border-sky-300 shadow-xs'
                : 'bg-slate-50/85 border-slate-200 hover:border-slate-300 shadow-xs'
              : member.is_living
              ? 'bg-white border-rose-200/90 hover:border-rose-300 shadow-xs'
              : 'bg-rose-50/40 border-rose-200/80 hover:border-rose-300 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-3 p-2.5 sm:p-3">
            {/* Expand / Collapse Trigger (Minimum 40px touch area on mobile) */}
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleNode(member.id)}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? `طي ذرية ${member.full_name}` : `فتح ذرية ${member.full_name}`}
                className={`w-9 h-9 sm:w-8 sm:h-8 rounded-xl border flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  isExpanded
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-slate-50 hover:bg-sky-50 text-slate-600 hover:text-sky-700 border-slate-200'
                }`}
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
            ) : (
              <div className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center shrink-0">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isMale ? 'bg-sky-300' : 'bg-rose-300'
                  }`}
                />
              </div>
            )}

            {/* Main Clickable Area: Toggles Branch if Parent, or Opens Details if Leaf */}
            <div
              onClick={() => (hasChildren ? toggleNode(member.id) : onSelectMember(member))}
              className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 cursor-pointer select-none"
            >
              {/* Avatar or Female Heritage Crest (Strictly NO female photo) */}
              <div className="shrink-0 relative">
                {isMale ? (
                  <MemberAvatarImg
                    src={member.avatar_url}
                    alt={member.full_name}
                    imgClassName="w-10 h-10 rounded-xl object-cover border border-sky-300 shadow-xs"
                    fallback={
                      <div className="w-10 h-10 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-800 font-bold text-sm shadow-xs">
                        {displayName.charAt(0)}
                      </div>
                    }
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shadow-xs">
                    <FemaleHeritageBadge size={24} />
                  </div>
                )}
              </div>

              {/* Name, Generation, Status & Descendants Summary */}
              <div className="flex-1 min-w-0 text-right">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3
                    className="text-sm sm:text-[15px] font-bold text-slate-900 truncate max-w-full"
                    title={member.full_name}
                  >
                    {displayName}
                  </h3>
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border tabular-nums shrink-0 ${genToneClass}`}
                  >
                    الجيل {member.generation || 1}
                  </span>
                </div>

                {/* Clean Unboxed Metadata Line */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                  <span
                    className={
                      member.is_living
                        ? isMale
                          ? 'text-sky-700 font-medium'
                          : 'text-rose-700 font-medium'
                        : 'text-slate-500'
                    }
                  >
                    {member.is_living
                      ? isMale ? 'حفظه الله' : 'حفظها الله'
                      : isMale ? 'رحمه الله' : 'رحمها الله'}
                  </span>

                  {member.nickname && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-600 truncate max-w-[130px]">{member.nickname}</span>
                    </>
                  )}

                  {hasChildren && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 text-sky-700 font-semibold tabular-nums">
                        <Users2 className="w-3 h-3 shrink-0" />
                        <span>
                          {counts.direct} أبناء
                          {counts.total > counts.direct ? ` (${counts.total} ذرية)` : ''}
                        </span>
                      </span>
                    </>
                  )}
                </div>

                {/* Sub-family tag on larger rows or root */}
                <div className="mt-1 hidden xs:block">
                  <SubFamilyBadge member={member} memberMap={memberMap} size="xs" />
                </div>
              </div>
            </div>

            {/* Action Buttons: Quick Lineage (desktop) + Details Button (always visible) */}
            <div className="flex items-center gap-1 shrink-0">
              {onViewLineage && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onViewLineage(member);
                  }}
                  title="استعراض عمود النسب"
                  aria-label={`عمود نسب ${member.full_name}`}
                  className="hidden sm:flex w-9 h-9 rounded-xl bg-amber-50/80 hover:bg-amber-100 border border-amber-200/90 text-amber-800 items-center justify-center transition-all active:scale-95"
                >
                  <GitFork className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMember(member);
                }}
                title="فتح بطاقة التفاصيل الكاملة"
                aria-label={`تفاصيل ${member.full_name}`}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200/90 text-sky-800 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">التفاصيل</span>
              </button>
            </div>
          </div>
        </div>

        {/* Nested Children Branch Container with Clean Vertical RTL Connector Guide */}
        {hasChildren && isExpanded && visibleChildren.length > 0 && (
          <div
            className={`relative border-r-2 border-slate-200/90 ${
              depth >= 4 ? 'mr-3 pr-3 sm:mr-5 sm:pr-5' : 'mr-4 pr-3 sm:mr-6 sm:pr-5'
            }`}
          >
            {visibleChildren.map((child, idx) =>
              renderNode(child, depth + 1, idx === visibleChildren.length - 1)
            )}
          </div>
        )}
      </div>
    );
  };

  const visibleRoots = rootMembers.filter(r => visibleNodeIds.has(r.id));

  return (
    <div className="w-full min-w-0 max-w-4xl 2xl:max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-8 md:pb-10">
      {/* Header & Smart Controls Panel */}
      <div className="glass-panel rounded-3xl p-4 sm:p-6 mb-5 sm:mb-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0 shadow-xs">
              <ListTree className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                القائمة الشجرية الذكية
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                تصفّح هرمي عمودي مريح بيد واحدة مع فتح وطيّ الأعقاب والفروع
              </p>
            </div>
          </div>

          {/* Expand All / Collapse All Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExpandAll}
              className="min-h-[40px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>فتح الكل</span>
            </button>

            <button
              type="button"
              onClick={handleCollapseAll}
              className="min-h-[40px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>طيّ الكل</span>
            </button>
          </div>
        </div>

        {/* Live Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-indigo-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم أو اللقب أو الفرع لتوسيع مساره تلقائياً..."
            className="w-full bg-white border border-slate-300 rounded-2xl pr-10 pl-10 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 shadow-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="مسح البحث"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            {/* Gender Filter */}
            <div className="flex items-center gap-0.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
              {(['all', 'male', 'female'] as const).map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenderFilter(g)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    genderFilter === g
                      ? g === 'female'
                        ? 'bg-rose-50 text-rose-800 border border-rose-200 shadow-xs'
                        : g === 'male'
                        ? 'bg-sky-50 text-sky-800 border border-sky-200 shadow-xs'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g === 'all' ? 'الكل' : g === 'male' ? 'الذكور' : 'الإناث'}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-0.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
              {(['all', 'living', 'deceased'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'كافة الحالات' : st === 'living' ? 'أحياء' : 'متوفون'}
                </button>
              ))}
            </div>

            {/* Sub-family Selector */}
            <select
              value={subFamilyFilter}
              onChange={e => setSubFamilyFilter(e.target.value)}
              className="bg-white border border-slate-300 text-slate-800 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 shadow-xs"
            >
              <option value="all">كافة الوسوم</option>
              <option value="albuhasson">البوحسون</option>
              <option value="alnesf">النصف</option>
              <option value="aldarwish">الدرويش</option>
              <option value="alazraq">الأزرق</option>
              <option value="jaber">آل جابر</option>
              <option value="nawasir">النواصر</option>
            </select>

            {branches.length > 0 && (
              <select
                value={selectedBranch}
                onChange={e => setSelectedBranch(e.target.value)}
                className="bg-white border border-slate-300 text-slate-800 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 shadow-xs"
              >
                <option value="all">كافة الفروع</option>
                {branches.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            )}
          </div>

          {/* Count & Reset */}
          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>
              {hasActiveFilter
                ? `${directMatchIds.size} نتيجة مطابقة`
                : `${members.length} فرد في الشجرة`}
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-indigo-700 hover:underline font-bold"
              >
                إعادة ضبط
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Nested Outline Tree */}
      {visibleRoots.length === 0 ? (
        <div className="glass-panel rounded-3xl p-10 text-center border border-slate-200">
          <p className="text-sm font-bold text-slate-800 mb-2">
            لا توجد نتائج مطابقة لمعايير التصفية الحالية.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold transition-colors"
          >
            إظهار الشجرة كاملة
          </button>
        </div>
      ) : (
        <div className="space-y-1">
          {visibleRoots.map((root, idx) =>
            renderNode(root, 0, idx === visibleRoots.length - 1)
          )}
        </div>
      )}
    </div>
  );
};
