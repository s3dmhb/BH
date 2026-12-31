import React, { useState, useMemo, useEffect, useRef } from 'react';
import { FamilyMember } from '../types/family';
import { HeritageCrest, FemaleHeritageBadge } from './HeritageCrest';
import { MemberAvatarImg } from './MemberAvatarImg';
import { SubFamilyBadge } from './SubFamilyBadge';
import { Search, GitFork, ArrowDown, Copy, Check, Calendar, Heart, Shield, CheckCircle2 } from 'lucide-react';
import { matchesArabic, getFirstNameOnly, normalizeArabic } from '../utils/arabicUtils';
import { formatRawDateEndpoint } from '../utils/lifespanFormat';
import { RtlDateEndpoint, RtlDateRange } from './RtlDateRange';

interface LineagePathViewProps {
  members: FamilyMember[];
  memberMap: Map<string, FamilyMember>;
  getPaternalLineage: (id: string) => FamilyMember[];
  onSelectMember: (member: FamilyMember) => void;
  targetMember?: FamilyMember | null;
}

export const LineagePathView: React.FC<LineagePathViewProps> = ({
  members,
  memberMap,
  getPaternalLineage,
  onSelectMember,
  targetMember = null
}) => {
  // Default to a 4th or 5th generation member to show a rich multi-step lineage
  const defaultMember = useMemo(() => {
    return members.find(m => m.generation === 5) || members.find(m => m.generation === 4) || members[0];
  }, [members]);

  const [selectedId, setSelectedId] = useState<string>(() =>
    targetMember?.id || (defaultMember ? defaultMember.id : '')
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [showCopyToast, setShowCopyToast] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  // Sync automatically whenever a targetMember is passed from Tree / Directory / Modal / Header
  useEffect(() => {
    if (targetMember?.id) {
      setSelectedId(targetMember.id);
      setSearchQuery('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [targetMember]);

  // Fallback once members load if no target or selection was set yet
  useEffect(() => {
    if (!selectedId && !targetMember && defaultMember) {
      setSelectedId(defaultMember.id);
    }
  }, [selectedId, targetMember, defaultMember]);

  // Filtered members for selector
  const selectableMembers = useMemo(() => {
    if (!searchQuery.trim()) return members;
    return members.filter(m =>
      matchesArabic(m.full_name, searchQuery) ||
      matchesArabic(m.nickname, searchQuery)
    );
  }, [members, searchQuery]);

  // Compute unbroken ancestral chain
  const chain = useMemo(() => {
    if (!selectedId) return [];
    return getPaternalLineage(selectedId);
  }, [selectedId, getPaternalLineage]);

  // Currently active member object
  const activeMember = useMemo(() => memberMap.get(selectedId), [selectedId, memberMap]);

  // Full formatted lineage prose string (e.g. فلان بن فلان بن فلان ... البوحسون)
  const fullLineageProse = useMemo(() => {
    if (chain.length === 0) return '';

    let prose = '';
    chain.forEach((m, idx) => {
      const isLast = idx === chain.length - 1;
      const segmentName = isLast ? m.full_name.trim() : getFirstNameOnly(m.full_name);

      if (idx === 0) {
        prose = segmentName;
      } else {
        const prevMember = chain[idx - 1];
        const connector = idx === 1 && prevMember.gender === 'female' ? ' بنت ' : ' بن ';
        prose += `${connector}${segmentName}`;
      }
    });

    if (!normalizeArabic(prose).includes('البوحسون')) {
      prose = `${prose} البوحسون`;
    }
    return prose;
  }, [chain]);

  const handleCopyLineage = async () => {
    if (!fullLineageProse) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(fullLineageProse);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = fullLineageProse;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setShowCopyToast(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopied(false);
      }, 2400);
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setShowCopyToast(false);
      }, 3200);
    } catch {
      setCopied(false);
    }
  };

  const getRelationshipName = (depth: number, total: number, gender: 'male' | 'female') => {
    if (depth === 0) return gender === 'male' ? 'صاحب النسب المختار' : 'صاحبة النسب المختارة';
    if (depth === 1) return 'الأب المباشر';
    if (depth === 2) return 'الجد (والد الأب)';
    if (depth === 3) return 'والد الجد (الجد الثاني)';
    if (depth === total - 1) return 'الجد المؤسس (رأس النسب)';
    return `الجد السابق (مرتبة ${depth})`;
  };

  return (
    <div className="w-full min-w-0 max-w-5xl 2xl:max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-10 md:pb-12">
      {/* Top Banner / Selection */}
      <div className="bg-white/95 rounded-3xl p-4 sm:p-6 md:p-8 mb-6 sm:mb-8 border border-slate-200/90 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6 mb-4 sm:mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0 shadow-xs">
              <GitFork className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
                مسار النسب وسلسلة الأجداد
              </h2>
              <p className="text-[11px] sm:text-xs md:text-sm text-slate-500 font-medium">
                تتبّع السلسلة الأبوية المتصلة صعوداً من أي فرد حتى الجد المؤسس
              </p>
            </div>
          </div>

          {/* Member Search & Selector */}
          <div className="flex-1 max-w-md">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              اختر فرداً لاستعراض مسار نسبه:
            </label>
            <div className="relative">
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-4 py-2.5 text-xs md:text-sm focus:outline-none focus:border-sky-500 focus:bg-white shadow-xs"
              >
                {selectableMembers.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.nickname || (m.gender === 'male' ? 'ابن' : 'ابنة')}) - الجيل {m.generation}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Full Lineage String Card */}
        {activeMember && (
          <div className="bg-gradient-to-l from-sky-50/70 via-slate-50 to-amber-50/50 rounded-2xl p-4 sm:p-5 border border-slate-200/90 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold text-sky-800 mb-1.5">
                <span>عمود النسب المتصل ({chain.length} {chain.length > 2 ? 'أجيال' : 'جيل'})</span>
              </div>
              <p className="text-sm sm:text-base md:text-lg font-bold text-slate-900 font-serif leading-relaxed">
                {fullLineageProse}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyLineage}
              className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shrink-0 transition-all active:scale-95 shadow-sm whitespace-nowrap ${
                copied
                  ? 'bg-emerald-600 text-white border border-emerald-500 shadow-emerald-200/60'
                  : 'bg-sky-600 hover:bg-sky-700 text-white border border-sky-500 shadow-sky-200/60'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'تم نسخ عمود النسب' : 'نسخ عمود النسب كاملاً'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Apple Glass Copy Confirmation Toast */}
      {showCopyToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md glass-panel rounded-2xl px-4 py-3 border border-emerald-300/90 shadow-2xl flex items-center gap-3 animate-apple-modal"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 text-right">
            <p className="text-xs sm:text-sm font-bold text-slate-900">
              تم نسخ عمود النسب إلى الحافظة
            </p>
            <p className="text-[11px] text-slate-600 truncate mt-0.5">
              {fullLineageProse}
            </p>
          </div>
        </div>
      )}

      {/* Vertical Pedigree Chain Timeline */}
      <div className="relative flex flex-col items-center">
        {/* Continuous vertical connecting line */}
        <div className="absolute top-10 bottom-10 right-1/2 translate-x-1/2 w-0.5 bg-gradient-to-b from-sky-400 via-indigo-400 to-amber-500 z-0 opacity-60" />

        {chain.map((member, index) => {
          const isTarget = index === 0;
          const isRoot = index === chain.length - 1;
          const isMale = member.gender === 'male';

          return (
            <React.Fragment key={member.id}>
              {/* Node Card */}
              <div className="relative z-10 w-full max-w-2xl my-3 group">
                <div
                  onClick={() => onSelectMember(member)}
                  className={`rounded-2xl p-5 md:p-6 cursor-pointer border transition-all duration-300 ${
                    isRoot
                      ? 'bg-amber-50/90 border-amber-300 shadow-md'
                      : isTarget
                      ? isMale
                        ? 'bg-white border-sky-400 shadow-md ring-2 ring-sky-400/30'
                        : 'bg-white border-rose-400 shadow-md ring-2 ring-rose-400/30'
                      : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      {/* Avatar / Badge */}
                      <div className="shrink-0">
                        {isRoot ? (
                          <HeritageCrest size={56} className="drop-shadow-sm" />
                        ) : isMale ? (
                          <MemberAvatarImg
                            src={member.avatar_url}
                            alt={member.full_name}
                            imgClassName="w-14 h-14 rounded-2xl object-cover border border-sky-300 shadow-xs"
                            fallback={
                              <div className="w-14 h-14 rounded-2xl bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-800 font-bold text-xl shadow-xs">
                                {member.full_name.charAt(0)}
                              </div>
                            }
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center shadow-xs">
                            <FemaleHeritageBadge size={34} />
                          </div>
                        )}
                      </div>

                      {/* Information */}
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                              isRoot
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : isTarget
                                ? 'bg-sky-100 text-sky-900 border border-sky-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {getRelationshipName(index, chain.length, member.gender)}
                          </span>
                          <span className="text-xs text-slate-500 font-mono">
                            الجيل {member.generation || 1}
                          </span>
                        </div>

                        <h3 className="text-base md:text-lg font-bold text-slate-900 mb-0.5">
                          {member.full_name}
                        </h3>

                        {member.nickname && (
                          <p className={`text-xs font-semibold mb-1 ${isMale ? 'text-sky-700' : 'text-rose-700'}`}>
                            {member.nickname}
                          </p>
                        )}

                        <div className="mb-2">
                          <SubFamilyBadge member={member} memberMap={memberMap} size="xs" />
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mt-2">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span dir="rtl" className="inline-flex items-center gap-1 tabular-nums">
                              {(() => {
                                const birthEp = formatRawDateEndpoint(member.birth_date);
                                const deathEp = !member.is_living
                                  ? formatRawDateEndpoint(member.death_date)
                                  : null;
                                if (birthEp && deathEp) {
                                  return <RtlDateRange birth={birthEp} death={deathEp} />;
                                }
                                if (birthEp) {
                                  return (
                                    <>
                                      <RtlDateEndpoint endpoint={birthEp} />
                                      {member.is_living && <span>(معاصر)</span>}
                                    </>
                                  );
                                }
                                if (deathEp) {
                                  return (
                                    <>
                                      <span>{isMale ? 'توفي' : 'توفيت'}</span>
                                      <RtlDateEndpoint endpoint={deathEp} />
                                    </>
                                  );
                                }
                                return member.is_living ? '(معاصر)' : '—';
                              })()}
                            </span>
                          </div>

                          {member.spouse_info && (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Heart className={`w-3.5 h-3.5 ${isMale ? 'text-sky-600' : 'text-rose-600'}`} />
                              <span>{isMale ? 'الزوجات: ' : 'الزوج: '}{member.spouse_info}</span>
                            </div>
                          )}
                        </div>

                        {member.bio && (
                          <p className="text-xs text-slate-600 leading-relaxed mt-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="text-xs text-sky-600 group-hover:text-sky-800 shrink-0 font-medium hidden sm:inline">
                      عرض الملف الكامل ←
                    </span>
                  </div>
                </div>
              </div>

              {/* Down Arrow separator between ancestors */}
              {!isRoot && (
                <div className="relative z-10 my-1 flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full bg-white border border-slate-300 text-sky-600 flex items-center justify-center shadow-xs">
                    <ArrowDown className="w-4 h-4" />
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
