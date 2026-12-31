import React from 'react';
import {
  Sparkles,
  ChevronLeft,
  ChevronDown,
  Users2,
  Plus,
  Minimize2,
  Eye,
} from 'lucide-react';
import { FamilyMember } from '../types/family';
import { FemaleHeritageBadge } from './HeritageCrest';
import { MemberAvatarImg } from './MemberAvatarImg';
import { getTreeCardDisplayName } from '../utils/arabicUtils';
import { formatMemberCardLifespan } from '../utils/lifespanFormat';
import { RtlDateEndpoint, RtlDateRange } from './RtlDateRange';

export interface BranchBadgeInfo {
  label: string;
  toneClass: string;
}

export interface TreeNodeCardProps {
  member: FamilyMember;
  posX: number;
  posY: number;
  cardWidth: number;
  cardHeight?: number;
  layoutMode: 'horizontal' | 'vertical';
  directCount: number;
  totalCount: number;
  isCollapsed: boolean;
  isMatch: boolean;
  isTarget: boolean;
  isAncestor: boolean;
  isDescendant: boolean;
  kinshipTag: string | null;
  isRootNode: boolean;
  branchBadge: BranchBadgeInfo | null;
  onHoverEnter: (memberId: string) => void;
  onHoverLeave: () => void;
  onCardClick: (member: FamilyMember) => void;
  onToggleCollapse: (memberId: string, e: React.MouseEvent) => void;
}

/**
 * Memoized single tree member card.
 * Prevents full-tree reconciliation during hover, focus, pan, zoom, and touch gestures.
 */
export const TreeNodeCard = React.memo<TreeNodeCardProps>(
  ({
    member,
    posX,
    posY,
    cardWidth,
    cardHeight = 130,
    layoutMode,
    directCount,
    totalCount,
    isCollapsed,
    isMatch,
    isTarget,
    isAncestor,
    isDescendant,
    kinshipTag,
    isRootNode,
    branchBadge,
    onHoverEnter,
    onHoverLeave,
    onCardClick,
    onToggleCollapse,
  }) => {
    const hasChildren = directCount > 0;
    const isMale = member.gender === 'male';
    const displayCardName = getTreeCardDisplayName(member);
    const firstLetter = displayCardName.trim().charAt(0) || 'ب';
    const lifespan = formatMemberCardLifespan(member);

    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          transform: `translate3d(${posX}px, ${posY}px, 0) translate(-50%, -50%)`,
          width: `${cardWidth}px`,
        }}
        onMouseEnter={() => onHoverEnter(member.id)}
        onMouseLeave={onHoverLeave}
        onClick={() => onCardClick(member)}
        className={`node-card group cursor-pointer transition-[box-shadow,border-color] duration-200 ${
          isTarget ? 'z-20' : 'z-10'
        }`}
      >
        {/* Kinship Relationship Label */}
        {kinshipTag && (
          <div className="absolute -top-3.5 right-4 z-20">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 shadow-md flex items-center gap-1 border border-amber-300">
              <Sparkles className="w-2.5 h-2.5" />
              <span>{kinshipTag}</span>
            </span>
          </div>
        )}

        {/* Folded Stack Silhouette */}
        {isCollapsed && (
          <div
            aria-hidden="true"
            className={`absolute inset-0 rounded-2xl border pointer-events-none transition-transform ${
              layoutMode === 'horizontal'
                ? '-translate-x-1.5 translate-y-1.5'
                : 'translate-y-1.5 scale-[0.97]'
            } ${
              isMale
                ? 'bg-sky-50/90 border-sky-200/90'
                : 'bg-rose-50/90 border-rose-200/90'
            }`}
          />
        )}

        {/* Outgoing Branch Continuation Stub & Tactile +N Handle */}
        {isCollapsed && (
          <button
            type="button"
            onClick={(e) => onToggleCollapse(member.id, e)}
            aria-label={`فتح ذرية ${member.full_name} (${directCount} مباشر)`}
            title={`يوجد ${directCount} أبناء (${totalCount} ذرية) — اضغط للفتح`}
            className={`absolute z-30 min-w-[44px] min-h-[44px] flex items-center justify-center group/stub focus:outline-none ${
              layoutMode === 'horizontal'
                ? '-left-8 top-1/2 -translate-y-1/2'
                : '-bottom-8 left-1/2 -translate-x-1/2 flex-col'
            }`}
          >
            {layoutMode === 'horizontal' ? (
              <div className="flex items-center">
                <span className="h-7 px-2 rounded-full bg-sky-600 group-hover/stub:bg-sky-700 text-white shadow-md border-2 border-white flex items-center gap-0.5 text-[11px] font-bold tabular-nums transition-transform group-hover/stub:scale-105 active:scale-95">
                  <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" />
                  <span>+{directCount}</span>
                </span>
                <span className="w-2.5 h-0.5 bg-sky-500" />
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <span className="w-0.5 h-2.5 bg-sky-500" />
                <span className="h-7 px-2.5 rounded-full bg-sky-600 group-hover/stub:bg-sky-700 text-white shadow-md border-2 border-white flex items-center gap-0.5 text-[11px] font-bold tabular-nums transition-transform group-hover/stub:scale-105 active:scale-95">
                  <span>+{directCount}</span>
                  <ChevronDown className="w-3.5 h-3.5 -ml-0.5" />
                </span>
              </div>
            )}
          </button>
        )}

        {/* Main Compact Card */}
        <div
          style={{ height: `${cardHeight}px` }}
          className={`relative z-10 flex flex-col justify-between rounded-2xl px-2.5 py-2 text-right overflow-hidden transition-colors duration-150 border ${
            isMale
              ? member.is_living
                ? 'glass-card border-sky-200/95 hover:border-sky-500 shadow-[0_4px_16px_-4px_rgba(2,132,199,0.12)]'
                : 'bg-slate-50/95 border-slate-300/90 hover:border-slate-400 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]'
              : member.is_living
              ? 'glass-card-female border-rose-200/95 hover:border-rose-500 shadow-[0_4px_16px_-4px_rgba(225,29,72,0.1)]'
              : 'bg-rose-50/55 border-rose-200/80 hover:border-rose-300 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.07)]'
          } ${
            isTarget
              ? 'ring-2 ring-amber-500 shadow-[0_0_28px_rgba(217,119,6,0.34)] border-amber-500'
              : isAncestor
              ? 'ring-2 ring-amber-400 shadow-[0_0_20px_rgba(217,119,6,0.22)] border-amber-400'
              : isDescendant
              ? 'ring-2 ring-teal-500 shadow-[0_0_20px_rgba(13,148,136,0.2)] border-teal-500'
              : isMatch
              ? 'ring-2 ring-sky-400 border-sky-500 shadow-[0_0_20px_rgba(2,132,199,0.22)]'
              : ''
          }`}
        >
          {/* Subtle Top Identity Accent Hairline */}
          <div
            aria-hidden="true"
            className={`absolute top-0 inset-x-0 h-[3px] ${
              isRootNode
                ? 'bg-gradient-to-l from-amber-500 via-sky-500 to-amber-500'
                : !member.is_living
                ? 'bg-slate-300'
                : isMale
                ? 'bg-sky-500/80'
                : 'bg-rose-400/85'
            }`}
          />

          {/* Upper Content: Identity Header + Lifespan & Age Strip */}
          <div className="min-w-0">
            {/* Header: Compact Emblem + Crisp First Name + Subtle Branch Pill */}
            <div className="flex items-start gap-2.5 pt-0.5">
              <div className="shrink-0 relative mt-0.5">
                {isMale ? (
                  <MemberAvatarImg
                    src={member.avatar_url}
                    alt={member.full_name}
                    imgClassName="w-9 h-9 rounded-xl object-cover border border-sky-200 shadow-xs"
                    fallback={
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-50 to-sky-100/90 border border-sky-200 flex items-center justify-center text-sky-800 font-extrabold text-sm shadow-xs">
                        {firstLetter}
                      </div>
                    }
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shadow-xs">
                    <FemaleHeritageBadge size={22} />
                  </div>
                )}

                <span
                  className={`absolute -bottom-1 -left-1 text-[8.5px] font-mono px-1 rounded font-bold shadow-xs ${
                    isMale
                      ? 'bg-white text-sky-800 border border-sky-200'
                      : 'bg-white text-rose-800 border border-rose-200'
                  }`}
                >
                  G{member.generation || 1}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <h3
                  className={`font-extrabold text-slate-900 leading-tight truncate ${
                    isRootNode ? 'text-[14px]' : 'text-[15px]'
                  }`}
                  title={member.full_name}
                >
                  {displayCardName}
                </h3>

                {branchBadge && (
                  <div className="mt-0.5 flex">
                    <span
                      title={branchBadge.label}
                      className={`inline-block max-w-full truncate text-[10px] font-semibold leading-tight px-1.5 py-0.5 rounded-md border ${branchBadge.toneClass}`}
                    >
                      {branchBadge.label}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1 text-[10.5px] leading-tight mt-0.5">
                  <span
                    className={`font-semibold truncate ${
                      member.is_living
                        ? isMale
                          ? 'text-sky-700'
                          : 'text-rose-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {member.is_living
                      ? isMale
                        ? 'حفظه الله'
                        : 'حفظها الله'
                      : isMale
                      ? 'رحمه الله'
                      : 'رحمها الله'}
                  </span>
                </div>
              </div>
            </div>

            {/* Clean Lifespan & Age Bar (only rendered when birth or death date exists) */}
            {lifespan && (
              <div
                title={lifespan.fullTitle}
                className="mt-1.5 flex items-center justify-between gap-1.5 text-[10.5px] leading-none text-[#5c6b66] dark:text-slate-300 font-medium tabular-nums min-w-0"
              >
                <span dir="rtl" className="inline-flex items-center gap-1 min-w-0 truncate font-semibold tracking-tight">
                  {lifespan.prefix && <span className="shrink-0 font-medium">{lifespan.prefix}</span>}
                  {lifespan.mode === 'range' && lifespan.birthEndpoint && lifespan.deathEndpoint ? (
                    <RtlDateRange
                      birth={lifespan.birthEndpoint}
                      death={lifespan.deathEndpoint}
                      className="font-semibold"
                    />
                  ) : lifespan.birthEndpoint ? (
                    <RtlDateEndpoint endpoint={lifespan.birthEndpoint} className="font-semibold" />
                  ) : lifespan.deathEndpoint ? (
                    <RtlDateEndpoint endpoint={lifespan.deathEndpoint} className="font-semibold" />
                  ) : (
                    <span dir="rtl" className="truncate font-semibold">
                      {lifespan.dateCore}
                    </span>
                  )}
                </span>

                {lifespan.ageBadge && (
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-[2px] text-[9.5px] font-bold leading-none ${
                      isMale
                        ? 'bg-[#2D4739]/[0.09] text-[#2D4739] dark:bg-[#2D4739]/40 dark:text-emerald-200'
                        : 'bg-[#7D3C4E]/[0.09] text-[#7D3C4E] dark:bg-[#7D3C4E]/40 dark:text-rose-200'
                    }`}
                  >
                    {lifespan.ageBadge}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Bottom Action Strip: Descendants Counter + Expand/Collapse */}
          <div className="pt-1 border-t border-slate-100/90 flex items-center justify-between gap-1 text-[10.5px] text-slate-600">
            {hasChildren ? (
              <>
                <span
                  className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 tabular-nums truncate"
                  title={`${directCount} أبناء مباشرين · ${totalCount} إجمالي الذرية`}
                >
                  <Users2 className="w-3 h-3 text-sky-600 shrink-0" />
                  <span>{directCount}</span>
                  {totalCount > directCount && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="text-sky-700">{totalCount} ذرية</span>
                    </>
                  )}
                </span>

                <button
                  type="button"
                  onClick={(e) => onToggleCollapse(member.id, e)}
                  className={`min-h-[28px] px-2.5 py-0.5 rounded-lg border flex items-center gap-1 text-[10.5px] font-bold active:scale-95 transition-colors whitespace-nowrap shrink-0 ${
                    isCollapsed
                      ? 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-sky-800 shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  }`}
                  title={isCollapsed ? 'فتح وعرض الذرية والأعقاب' : 'طي فروع الذرية'}
                >
                  {isCollapsed ? (
                    <>
                      <Plus className="w-3 h-3 text-sky-600" />
                      <span>فتح</span>
                    </>
                  ) : (
                    <>
                      <Minimize2 className="w-3 h-3 text-slate-500" />
                      <span>طي</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <span className="text-[10px] text-slate-500 truncate">
                  الجيل {member.generation || 1}
                </span>
                <span className="text-[10.5px] text-slate-600 flex items-center gap-1 group-hover:text-sky-700 shrink-0 font-semibold">
                  <Eye className="w-3 h-3" />
                  <span>التفاصيل</span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }
);

TreeNodeCard.displayName = 'TreeNodeCard';
