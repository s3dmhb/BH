import React, { useState, useMemo, useRef, useEffect } from 'react';
import { FamilyMember } from '../types/family';
import { FemaleHeritageBadge, HeritageCrest } from './HeritageCrest';
import { SubFamilyBadge } from './SubFamilyBadge';
import { matchesArabic, getFirstNameOnly } from '../utils/arabicUtils';
import {
  GitMerge,
  Search,
  X,
  ArrowLeftRight,
  Crown,
  Eye,
  GitFork,
  Sparkles,
  AlertCircle,
  Pin
} from 'lucide-react';

interface KinshipCalculatorViewProps {
  members: FamilyMember[];
  memberMap: Map<string, FamilyMember>;
  onSelectMember: (member: FamilyMember) => void;
  onViewLineage?: (member: FamilyMember) => void;
  pinnedMember?: FamilyMember | null;
}

interface KinshipResult {
  lca: FamilyMember;
  pathA: FamilyMember[]; // [personA, ..., lca]
  pathB: FamilyMember[]; // [personB, ..., lca]
  dA: number;
  dB: number;
  title: string;
  subtitle: string;
  reciprocalSummary: string;
}

function getArabicOrdinalFeminine(n: number): string {
  const map: Record<number, string> = {
    1: 'الأولى',
    2: 'الثانية',
    3: 'الثالثة',
    4: 'الرابعة',
    5: 'الخامسة',
    6: 'السادسة',
    7: 'السابعة',
    8: 'الثامنة'
  };
  return map[n] || `رقم ${n}`;
}

function getArabicGenerationSteps(n: number): string {
  if (n === 1) return 'جيل واحد';
  if (n === 2) return 'جيلين';
  if (n >= 3 && n <= 10) return `${n} أجيال`;
  return `${n} جيلاً`;
}

/**
 * Resolves exact Arabic kinship terminology from Lowest Common Ancestor step distances (dA, dB)
 */
function describeArabicKinship(
  personA: FamilyMember,
  personB: FamilyMember,
  dA: number,
  dB: number,
  lca: FamilyMember
): { title: string; subtitle: string; reciprocalSummary: string } {
  const nameA = getFirstNameOnly(personA.full_name);
  const nameB = getFirstNameOnly(personB.full_name);
  const maleA = personA.gender === 'male';
  const maleB = personB.gender === 'male';
  const lcaName = lca.full_name;

  // Same person
  if (dA === 0 && dB === 0) {
    return {
      title: 'نفس الشخص',
      subtitle: 'تم اختيار الفرد ذاته في الطرف الأول والطرف الثاني',
      reciprocalSummary: `${personA.full_name} هو نفس السجل المختار في الطرفين.`
    };
  }

  // Direct Vertical Lineage: A is ancestor of B
  if (dA === 0) {
    if (dB === 1) {
      return {
        title: 'أب مباشر',
        subtitle: `${nameA} هو والد ${nameB}`,
        reciprocalSummary: `${nameA} هو الأب المباشر لـ ${nameB}، و${nameB} ${maleB ? 'ابن' : 'ابنة'} ${nameA}.`
      };
    }
    if (dB === 2) {
      return {
        title: 'جد مباشر',
        subtitle: `${nameA} هو جدّ ${nameB} لأبيه`,
        reciprocalSummary: `${nameA} هو الجدّ المباشر لـ ${nameB}، و${nameB} ${maleB ? 'حفيد' : 'حفيدة'} ${nameA}.`
      };
    }
    return {
      title: `جدّ أعلى (الجدّ رقم ${dB - 1})`,
      subtitle: `${nameA} من أجداد ${nameB} في عمود النسب المباشر بفارق ${getArabicGenerationSteps(dB)}`,
      reciprocalSummary: `${nameB} من ذرية وأحفاد ${nameA} مباشرةً عبر ${getArabicGenerationSteps(dB)}.`
    };
  }

  // Direct Vertical Lineage: B is ancestor of A
  if (dB === 0) {
    if (dA === 1) {
      return {
        title: maleA ? 'ابن مباشر' : 'ابنة مباشرة',
        subtitle: `${nameB} هو والد ${nameA}`,
        reciprocalSummary: `${nameA} ${maleA ? 'ابن مباشر' : 'ابنة مباشرة'} لـ ${nameB}.`
      };
    }
    if (dA === 2) {
      return {
        title: maleA ? 'حفيد مباشر' : 'حفيدة مباشرة',
        subtitle: `${nameB} هو جدّ ${nameA} لأبيه`,
        reciprocalSummary: `${nameA} ${maleA ? 'حفيد مباشر' : 'حفيدة مباشرة'} لـ ${nameB}.`
      };
    }
    return {
      title: maleA ? `حفيد من الجيل ${dA}` : `حفيدة من الجيل ${dA}`,
      subtitle: `${nameA} من ذرية ${nameB} المباشرة بفارق ${getArabicGenerationSteps(dA)}`,
      reciprocalSummary: `${nameB} هو الجدّ الأعلى المباشر لـ ${nameA} على بُعد ${getArabicGenerationSteps(dA)}.`
    };
  }

  // Siblings (Same Father)
  if (dA === 1 && dB === 1) {
    const title = maleA && maleB ? 'إخوة (أخ شقيق / لأب)' : !maleA && !maleB ? 'أختان (من الأب)' : 'أخ وأخت';
    return {
      title,
      subtitle: `يجمعهما الأب المباشر ${lcaName}`,
      reciprocalSummary: `${nameA} ${maleA ? 'أخ' : 'أخت'} لـ ${nameB}، ووالدهما هو ${lcaName}.`
    };
  }

  // Direct Uncle / Aunt & Nephew / Niece
  if (dA === 1 && dB === 2) {
    return {
      title: maleA ? 'عمّ مباشر' : 'عمّة مباشرة',
      subtitle: `${nameA} ${maleA ? 'أخو والد' : 'أخت والد'} ${nameB}`,
      reciprocalSummary: `${nameA} ${maleA ? 'هو عمّ' : 'هي عمّة'} ${nameB} مباشرةً، و${nameB} ${maleB ? 'ابن أخي' : 'ابنة أخي'} ${nameA}.`
    };
  }
  if (dA === 2 && dB === 1) {
    return {
      title: maleA ? 'ابن أخ' : 'ابنة أخ',
      subtitle: `${nameB} ${maleB ? 'هو عمّ' : 'هي عمّة'} ${nameA} المباشر`,
      reciprocalSummary: `${nameA} ${maleA ? 'ابن أخي' : 'ابنة أخي'} ${nameB}، و${nameB} ${maleB ? 'عمّ' : 'عمّة'} ${nameA}.`
    };
  }

  // Great-Uncle / Great-Aunt
  if (dA === 1 && dB >= 3) {
    const label = dB === 3 ? (maleA ? 'عمّ الأب (العمّ الأكبر)' : 'عمّة الأب (العمّة الكبرى)') : (maleA ? 'عمّ الجدّ' : 'عمّة الجدّ');
    return {
      title: label,
      subtitle: `يلتقيان في الجدّ المشترك ${lcaName} بفارق ${getArabicGenerationSteps(dB - dA)}`,
      reciprocalSummary: `${nameA} يُعدّ ${label} بالنسبة لـ ${nameB}.`
    };
  }
  if (dB === 1 && dA >= 3) {
    const oppLabel = dA === 3 ? (maleB ? 'عمّ الأب' : 'عمّة الأب') : (maleB ? 'عمّ الجدّ' : 'عمّة الجدّ');
    return {
      title: maleA ? 'حفيد الأخ' : 'حفيدة الأخ',
      subtitle: `${nameB} يُعدّ ${oppLabel} بالنسبة لـ ${nameA}`,
      reciprocalSummary: `${nameA} من ذرية أخي ${nameB}، ويلتقيان في ${lcaName}.`
    };
  }

  // Same-Generation Cousins
  if (dA === dB) {
    if (dA === 2) {
      return {
        title: maleA ? 'ابن عمّ مباشر' : 'ابنة عمّ مباشرة',
        subtitle: `أبناء عمومة مباشرين — يلتقيان في الجدّ المباشر ${lcaName}`,
        reciprocalSummary: `${nameA} و${nameB} أبناء عمومة من الدرجة الأولى، وجدّهما المشترك هو ${lcaName}.`
      };
    }
    const degree = dA - 1;
    const ordinal = getArabicOrdinalFeminine(degree);
    return {
      title: `أبناء عمومة من الدرجة ${ordinal}`,
      subtitle: `من نفس الجيل ويلتقيان في الجدّ المشترك ${lcaName}`,
      reciprocalSummary: `${nameA} و${nameB} أبناء عمومة من الدرجة ${ordinal}، ويجتمع نسبهما في ${lcaName}.`
    };
  }

  // Cross-Generation Cousins
  const minD = Math.min(dA, dB);
  const gap = Math.abs(dA - dB);
  const cousinDegree = getArabicOrdinalFeminine(minD - 1);

  if (dA === 2 && dB === 3) {
    return {
      title: maleA ? 'ابن عمّ الأب' : 'ابنة عمّ الأب',
      subtitle: `قرابة عمومة من الدرجة الأولى بفارق جيل واحد`,
      reciprocalSummary: `${nameA} ${maleA ? 'ابن عمّ والد' : 'ابنة عمّ والد'} ${nameB}، ويجتمع نسبهما في الجدّ ${lcaName}.`
    };
  }
  if (dA === 3 && dB === 2) {
    return {
      title: maleA ? 'ابن ابن العمّ المباشر' : 'ابنة ابن العمّ المباشر',
      subtitle: `قرابة عمومة من الدرجة الأولى بفارق جيل واحد`,
      reciprocalSummary: `${nameB} ${maleB ? 'ابن عمّ والد' : 'ابنة عمّ والد'} ${nameA}، ويجتمع نسبهما في الجدّ ${lcaName}.`
    };
  }

  const seniorName = dA < dB ? nameA : nameB;
  const juniorName = dA < dB ? nameB : nameA;

  return {
    title: `قرابة عمومة من الدرجة ${cousinDegree}`,
    subtitle: `بفارق ${getArabicGenerationSteps(gap)} — الجدّ المشترك هو ${lcaName}`,
    reciprocalSummary: `${seniorName} في طبقة أعمام ${juniorName} (عمومة من الدرجة ${cousinDegree} بفارق ${getArabicGenerationSteps(gap)})، ويلتقيان في ${lcaName}.`
  };
}

interface MemberSearchPickerProps {
  label: string;
  accent: 'sky' | 'violet';
  members: FamilyMember[];
  memberMap: Map<string, FamilyMember>;
  selectedMember: FamilyMember | null;
  onSelect: (member: FamilyMember) => void;
  onInspect: (member: FamilyMember) => void;
  pinnedBadge?: string | null;
  onUsePinned?: () => void;
}

const MemberSearchPicker: React.FC<MemberSearchPickerProps> = ({
  label,
  accent,
  members,
  memberMap,
  selectedMember,
  onSelect,
  onInspect,
  pinnedBadge,
  onUsePinned
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return members.slice(0, 12);
    return members
      .filter(m => {
        const father = m.father_id ? memberMap.get(m.father_id) : null;
        return (
          matchesArabic(m.full_name, q) ||
          matchesArabic(m.nickname, q) ||
          matchesArabic(m.branch, q) ||
          (father ? matchesArabic(father.full_name, q) : false)
        );
      })
      .slice(0, 14);
  }, [members, memberMap, query]);

  const accentBorder = accent === 'sky' ? 'border-sky-300' : 'border-violet-300';
  const accentFocus = accent === 'sky' ? 'focus:border-sky-500 focus:ring-sky-100' : 'focus:border-violet-500 focus:ring-violet-100';
  const accentLabel = accent === 'sky' ? 'text-sky-800 bg-sky-50 border-sky-200' : 'text-violet-800 bg-violet-50 border-violet-200';
  const isMale = selectedMember?.gender === 'male';

  return (
    <div ref={wrapperRef} className="glass-panel rounded-2xl p-4 border border-slate-200/90 shadow-sm space-y-3 relative">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${accentLabel}`}>
            {label}
          </span>
          {pinnedBadge && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Pin className="w-3 h-3 text-emerald-600" />
              <span>{pinnedBadge}</span>
            </span>
          )}
          {!pinnedBadge && onUsePinned && (
            <button
              type="button"
              onClick={onUsePinned}
              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition-colors"
            >
              <Pin className="w-3 h-3" />
              <span>اختيار هويتي</span>
            </button>
          )}
        </div>
        {selectedMember && (
          <button
            type="button"
            onClick={() => onInspect(selectedMember)}
            className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 flex items-center gap-1"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>السجل الكامل</span>
          </button>
        )}
      </div>

      {/* Smart Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={e => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder="ابحث بالاسم أو اللقب لاختيار الفرد..."
          className={`w-full bg-white border border-slate-300 rounded-xl pr-9 pl-9 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all shadow-xs ${accentFocus}`}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="مسح البحث"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Dropdown Results */}
        {isOpen && (
          <div className="absolute top-full inset-x-0 mt-1.5 z-40 bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200 shadow-2xl max-h-64 overflow-y-auto p-1.5 space-y-1">
            {filtered.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500">
                لا توجد نتائج مطابقة لـ "{query}"
              </div>
            ) : (
              filtered.map(m => {
                const father = m.father_id ? memberMap.get(m.father_id) : null;
                const male = m.gender === 'male';
                const isSelected = selectedMember?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelect(m);
                      setQuery('');
                      setIsOpen(false);
                    }}
                    className={`w-full min-h-[46px] flex items-center gap-2.5 p-2 rounded-xl text-right transition-colors border ${
                      isSelected
                        ? 'bg-sky-50 border-sky-300'
                        : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="shrink-0">
                      {male ? (
                        m.avatar_url ? (
                          <img
                            src={m.avatar_url}
                            alt={m.full_name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover border border-sky-200"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-800 font-bold text-xs flex items-center justify-center border border-sky-200">
                            {getFirstNameOnly(m.full_name).charAt(0)}
                          </div>
                        )
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center">
                          <FemaleHeritageBadge size={20} />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{m.full_name}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        الجيل {m.generation || 1}
                        {father ? ` · الأب: ${getFirstNameOnly(father.full_name)}` : ' · الجد المؤسس'}
                        {m.nickname ? ` · ${m.nickname}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Selected Member Preview */}
      {selectedMember && (
        <div
          onClick={() => onInspect(selectedMember)}
          className={`rounded-xl p-3 bg-slate-50/90 hover:bg-white border ${accentBorder} cursor-pointer transition-all flex items-center gap-3`}
        >
          <div className="shrink-0">
            {isMale ? (
              selectedMember.avatar_url ? (
                <img
                  src={selectedMember.avatar_url}
                  alt={selectedMember.full_name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-sky-300 shadow-xs"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-800 font-bold text-base shadow-xs">
                  {getFirstNameOnly(selectedMember.full_name).charAt(0)}
                </div>
              )
            ) : (
              <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shadow-xs">
                <FemaleHeritageBadge size={26} />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 text-right">
            <h4 className="text-sm font-bold text-slate-900 truncate">{selectedMember.full_name}</h4>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
              <span className="font-mono font-semibold text-slate-700">الجيل {selectedMember.generation || 1}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{selectedMember.branch || 'الفرع العام'}</span>
            </div>
            <div className="mt-1">
              <SubFamilyBadge member={selectedMember} memberMap={memberMap} size="xs" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const KinshipCalculatorView: React.FC<KinshipCalculatorViewProps> = ({
  members,
  memberMap,
  onSelectMember,
  onViewLineage,
  pinnedMember
}) => {
  // Smart defaults: pick two different members from deeper generations to immediately demonstrate LCA calculation
  const defaultPair = useMemo(() => {
    const deeper = members.filter(m => (m.generation || 1) >= 3);
    if (deeper.length >= 2) {
      const first = pinnedMember || deeper[0];
      const second =
        deeper.find(m => m.id !== first.id && m.father_id !== first.father_id) ||
        deeper.find(m => m.id !== first.id) ||
        deeper[0];
      return { a: first.id, b: second.id };
    }
    return {
      a: pinnedMember?.id || members[0]?.id || '',
      b: members.find(m => m.id !== (pinnedMember?.id || members[0]?.id))?.id || members[0]?.id || ''
    };
  }, [members, pinnedMember]);

  const [personAId, setPersonAId] = useState<string>(() => pinnedMember?.id || defaultPair.a);
  const [personBId, setPersonBId] = useState<string>(() => defaultPair.b);

  // Automatically pre-fill Person A whenever the pinned identity is set or changed
  useEffect(() => {
    if (pinnedMember) {
      setPersonAId(pinnedMember.id);
      setPersonBId((prevB) => {
        if (!prevB || prevB === pinnedMember.id) {
          const alt =
            members.find((m) => m.id !== pinnedMember.id && (m.generation || 1) >= 3 && m.father_id !== pinnedMember.father_id) ||
            members.find((m) => m.id !== pinnedMember.id);
          return alt?.id || prevB;
        }
        return prevB;
      });
    }
  }, [pinnedMember?.id, members]);

  useEffect(() => {
    if (!personAId && defaultPair.a) setPersonAId(defaultPair.a);
    if (!personBId && defaultPair.b) setPersonBId(defaultPair.b);
  }, [personAId, personBId, defaultPair]);

  const personA = memberMap.get(personAId) || null;
  const personB = memberMap.get(personBId) || null;

  const handleSwap = () => {
    setPersonAId(personBId);
    setPersonBId(personAId);
  };

  // Compute Lowest Common Ancestor (LCA) via upward traversal through memberMap
  const kinshipResult: KinshipResult | null = useMemo(() => {
    if (!personA || !personB) return null;

    const buildChain = (start: FamilyMember): FamilyMember[] => {
      const chain: FamilyMember[] = [];
      const visited = new Set<string>();
      let curr: FamilyMember | undefined = start;
      while (curr && !visited.has(curr.id)) {
        visited.add(curr.id);
        chain.push(curr);
        curr = curr.father_id ? memberMap.get(curr.father_id) : undefined;
      }
      return chain;
    };

    const chainA = buildChain(personA);
    const chainB = buildChain(personB);

    const indexInB = new Map<string, number>();
    chainB.forEach((m, idx) => indexInB.set(m.id, idx));

    for (let dA = 0; dA < chainA.length; dA++) {
      const candidate = chainA[dA];
      const dB = indexInB.get(candidate.id);
      if (dB !== undefined) {
        const lca = candidate;
        const pathA = chainA.slice(0, dA + 1); // personA -> ... -> lca
        const pathB = chainB.slice(0, dB + 1); // personB -> ... -> lca
        const description = describeArabicKinship(personA, personB, dA, dB, lca);
        return {
          lca,
          pathA,
          pathB,
          dA,
          dB,
          ...description
        };
      }
    }

    return null;
  }, [personA, personB, memberMap]);

  // Helper to render one descending branch from LCA down to a selected person
  const renderBranchFromLCA = (
    pathToLca: FamilyMember[],
    accent: 'sky' | 'violet',
    sideLabel: string
  ) => {
    // Reverse so it flows downwards from LCA -> children -> ... -> target person
    const descending = [...pathToLca].reverse();
    // Skip index 0 (LCA itself, already displayed in apex card)
    const descendants = descending.slice(1);
    const lineColor = accent === 'sky' ? 'bg-sky-300' : 'bg-violet-300';
    const badgeColor =
      accent === 'sky'
        ? 'bg-sky-600 text-white border-sky-500'
        : 'bg-violet-600 text-white border-violet-500';
    const cardBorder = accent === 'sky' ? 'border-sky-300' : 'border-violet-300';

    return (
      <div className="flex flex-col items-center">
        <span className={`text-[11px] font-bold px-3 py-1 rounded-full mb-3 border ${
          accent === 'sky'
            ? 'bg-sky-50 text-sky-800 border-sky-200'
            : 'bg-violet-50 text-violet-800 border-violet-200'
        }`}>
          {sideLabel} ({descendants.length} {descendants.length === 1 ? 'درجة' : 'درجات'})
        </span>

        {descendants.length === 0 ? (
          <div className="w-full rounded-2xl p-4 bg-amber-50/70 border border-amber-200 text-center text-xs font-semibold text-amber-900">
            هو نفسه الجدّ المشترك المباشر
          </div>
        ) : (
          <div className="w-full flex flex-col items-center">
            {descendants.map((member, idx) => {
              const isLeafTarget = idx === descendants.length - 1;
              const male = member.gender === 'male';
              return (
                <React.Fragment key={member.id}>
                  {/* Vertical connector stem */}
                  <div className={`w-0.5 h-5 ${lineColor}`} />

                  <button
                    type="button"
                    onClick={() => onSelectMember(member)}
                    className={`w-full rounded-2xl p-3 text-right border transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center gap-3 ${
                      isLeafTarget
                        ? `bg-white ${cardBorder} ring-2 ${
                            accent === 'sky' ? 'ring-sky-400/30' : 'ring-violet-400/30'
                          } shadow-md`
                        : 'bg-white/90 border-slate-200 hover:border-slate-300 shadow-xs'
                    }`}
                  >
                    <div className="shrink-0">
                      {male ? (
                        member.avatar_url ? (
                          <img
                            src={member.avatar_url}
                            alt={member.full_name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-xl object-cover border border-sky-200"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl bg-sky-100 border border-sky-200 text-sky-800 font-bold text-xs flex items-center justify-center">
                            {getFirstNameOnly(member.full_name).charAt(0)}
                          </div>
                        )
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center">
                          <FemaleHeritageBadge size={22} />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {isLeafTarget ? member.full_name : getFirstNameOnly(member.full_name)}
                        </span>
                        <span
                          className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-md border shrink-0 tabular-nums ${
                            isLeafTarget ? badgeColor : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          G{member.generation || 1}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {isLeafTarget
                          ? sideLabel
                          : member.nickname || `الدرجة ${idx + 1} نزولاً من الجدّ المشترك`}
                      </p>
                    </div>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl 2xl:max-w-6xl mx-auto px-3 sm:px-6 py-5 pb-28 md:pb-12 space-y-6">
      {/* Header Hero Banner */}
      <div className="glass-panel rounded-3xl p-4 sm:p-6 md:p-7 border border-slate-200/90 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700 shrink-0 shadow-xs">
            <GitMerge className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              حاسبة صلة القرابة والجدّ المشترك
            </h2>
            <p className="text-[11px] sm:text-xs md:text-sm text-slate-500 mt-0.5">
              اختر فردين من عائلة البوحسون لمعرفة درجة القرابة الدقيقة وأقرب جدّ مشترك يجمعهما
            </p>
          </div>
        </div>

        {/* Dual Member Pickers with Swap Trigger */}
        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <MemberSearchPicker
            label="الطرف الأول"
            accent="sky"
            members={members}
            memberMap={memberMap}
            selectedMember={personA}
            onSelect={m => setPersonAId(m.id)}
            onInspect={onSelectMember}
            pinnedBadge={pinnedMember && personA?.id === pinnedMember.id ? 'هويتي المثبّتة' : null}
            onUsePinned={pinnedMember ? () => setPersonAId(pinnedMember.id) : undefined}
          />

          {/* Swap Button */}
          <div className="flex justify-center md:hidden -my-2 z-10">
            <button
              type="button"
              onClick={handleSwap}
              title="تبديل الطرفين"
              className="min-h-[40px] px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 shadow-sm text-xs font-bold text-slate-700 flex items-center gap-1.5 active:scale-95 transition-all"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-violet-600" />
              <span>تبديل الطرفين</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            title="تبديل الطرف الأول والثاني"
            aria-label="تبديل الطرفين"
            className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white hover:bg-violet-50 border border-slate-300 hover:border-violet-400 shadow-md items-center justify-center text-violet-700 active:scale-95 transition-all"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <MemberSearchPicker
            label="الطرف الثاني"
            accent="violet"
            members={members}
            memberMap={memberMap}
            selectedMember={personB}
            onSelect={m => setPersonBId(m.id)}
            onInspect={onSelectMember}
          />
        </div>
      </div>

      {/* Kinship Calculation Result Card */}
      {personA && personB && kinshipResult ? (
        <div className="space-y-6 animate-apple-view">
          {/* Primary Result Spotlight */}
          <div className="rounded-3xl p-5 sm:p-7 bg-gradient-to-br from-white via-sky-50/40 to-amber-50/50 border border-slate-200/95 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-2 text-right">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-800">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>نتيجة حساب صلة القرابة</span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {kinshipResult.title}
                </h3>

                <p className="text-xs sm:text-sm font-semibold text-slate-700">
                  {kinshipResult.subtitle}
                </p>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                  {kinshipResult.reciprocalSummary}
                </p>
              </div>

              {/* Compact Quantitative Kinship Metrics */}
              <div className="grid grid-cols-3 gap-2.5 shrink-0">
                <div className="bg-white/95 rounded-2xl p-3 border border-slate-200/90 text-center min-w-[82px]">
                  <span className="block text-[10px] text-slate-500 mb-1">خطوات الأول</span>
                  <span className="text-lg font-extrabold font-mono tabular-nums text-sky-700">
                    {kinshipResult.dA}
                  </span>
                </div>
                <div className="bg-white/95 rounded-2xl p-3 border border-slate-200/90 text-center min-w-[82px]">
                  <span className="block text-[10px] text-slate-500 mb-1">خطوات الثاني</span>
                  <span className="text-lg font-extrabold font-mono tabular-nums text-violet-700">
                    {kinshipResult.dB}
                  </span>
                </div>
                <div className="bg-white/95 rounded-2xl p-3 border border-amber-200 text-center min-w-[82px]">
                  <span className="block text-[10px] text-amber-800 mb-1">مجموع الدرجات</span>
                  <span className="text-lg font-extrabold font-mono tabular-nums text-amber-700">
                    {kinshipResult.dA + kinshipResult.dB}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Lineage Deep-Links */}
            {onViewLineage && (
              <div className="mt-5 pt-4 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onViewLineage(personA)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-xs font-semibold text-slate-700 hover:text-sky-800 flex items-center gap-1.5 transition-all"
                >
                  <GitFork className="w-3.5 h-3.5 text-sky-600" />
                  <span>عمود نسب {getFirstNameOnly(personA.full_name)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onViewLineage(personB)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-violet-50 border border-slate-200 hover:border-violet-300 text-xs font-semibold text-slate-700 hover:text-violet-800 flex items-center gap-1.5 transition-all"
                >
                  <GitFork className="w-3.5 h-3.5 text-violet-600" />
                  <span>عمود نسب {getFirstNameOnly(personB.full_name)}</span>
                </button>
              </div>
            )}
          </div>

          {/* Visual Convergence Diagram: Lowest Common Ancestor -> Two Branches */}
          <div className="glass-panel rounded-3xl p-5 sm:p-7 border border-slate-200/90 shadow-sm">
            <div className="text-center mb-6">
              <span className="text-xs font-bold text-amber-800 inline-flex items-center gap-1.5 mb-3">
                <Crown className="w-4 h-4 text-amber-500" />
                <span>أقرب جدّ مشترك يلتقي فيه الفرعان</span>
              </span>

              {/* LCA Apex Card */}
              <div className="max-w-md mx-auto">
                <button
                  type="button"
                  onClick={() => onSelectMember(kinshipResult.lca)}
                  className="w-full rounded-2xl p-4 bg-gradient-to-l from-amber-50 via-white to-amber-50/70 border-2 border-amber-300 hover:border-amber-400 shadow-md transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center gap-3.5 text-right"
                >
                  <div className="shrink-0">
                    <HeritageCrest size={48} className="drop-shadow-xs" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-amber-800">الجدّ المشترك الأقرب</span>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 tabular-nums">
                        الجيل {kinshipResult.lca.generation || 1}
                      </span>
                    </div>
                    <h4 className="text-base sm:text-lg font-extrabold text-slate-900 truncate mt-0.5">
                      {kinshipResult.lca.full_name}
                    </h4>
                    {kinshipResult.lca.nickname && (
                      <p className="text-xs font-semibold text-amber-800 truncate">
                        {kinshipResult.lca.nickname}
                      </p>
                    )}
                  </div>
                </button>
              </div>

              {/* Architectural Fork Stem */}
              <div className="flex flex-col items-center my-1">
                <div className="w-0.5 h-5 bg-amber-400" />
                <div className="hidden sm:block w-1/2 h-0.5 bg-gradient-to-l from-sky-400 via-amber-400 to-violet-400 rounded-full" />
              </div>
            </div>

            {/* Dual Descending Branches from LCA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 relative">
              {renderBranchFromLCA(kinshipResult.pathA, 'sky', 'مسار الطرف الأول')}
              {renderBranchFromLCA(kinshipResult.pathB, 'violet', 'مسار الطرف الثاني')}
            </div>
          </div>
        </div>
      ) : (
        personA && personB && (
          <div className="glass-panel rounded-3xl p-8 text-center border border-slate-200 space-y-2">
            <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">
              لم يتم العثور على جدّ مشترك مسجّل بين الطرفين
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              تأكد من ربط سجلّي الطرفين بسلسلة الآباء وصولاً إلى الجدّ المؤسس في شجرة العائلة.
            </p>
          </div>
        )
      )}
    </div>
  );
};
