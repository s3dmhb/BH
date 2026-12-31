import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FamilyMember } from '../types/family';
import { FemaleHeritageBadge } from './HeritageCrest';
import { MemberAvatarImg } from './MemberAvatarImg';
import { getFirstNameOnly } from '../utils/arabicUtils';
import {
  getMemberMarriages,
  MARRIAGE_STATUS_LABELS,
  resolveMemberMother
} from '../utils/marriageHelpers';
import {
  formatMemberCardLifespan,
  formatRawDateEndpoint
} from '../utils/lifespanFormat';
import { RtlDateEndpoint, RtlDateRange } from './RtlDateRange';
import {
  X,
  Edit3,
  Trash2,
  GitFork,
  GitBranch,
  Calendar,
  Heart,
  Users2,
  FileText,
  ShieldAlert,
  Lock,
  Pin,
  PinOff,
  Link2,
  Check,
  Share2,
  MessageSquarePlus,
  ExternalLink,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Save,
  Loader2
} from 'lucide-react';

interface MemberDetailModalProps {
  member: FamilyMember | null;
  onClose: () => void;
  onEdit: (member: FamilyMember) => void;
  onDelete: (id: string) => void;
  onViewLineage: (member: FamilyMember) => void;
  onFocusSubtree?: (member: FamilyMember) => void;
  onSelectMember?: (member: FamilyMember) => void;
  onSaveChildrenOrder?: (orderedChildIds: string[]) => Promise<boolean> | boolean | void;
  father: FamilyMember | null;
  childrenList: FamilyMember[];
  memberMap?: Map<string, FamilyMember>;
  lineageChain?: FamilyMember[];
  isAdmin: boolean;
  onRequireLogin: () => void;
  isPinned?: boolean;
  onTogglePin?: (member: FamilyMember) => void;
  onRequestSuggestion?: (member: FamilyMember) => void;
}

/**
 * Formats paternal lineage chain (root -> ... -> member) into Arabic "فلان بن فلان بن ... البوحسون".
 */
function buildFormattedLineageText(member: FamilyMember, lineageChain?: FamilyMember[]): string {
  if (!lineageChain || lineageChain.length === 0) {
    return member.full_name;
  }
  // lineageChain from getPaternalLineage is [root, ..., father, member]
  const reversed = [...lineageChain].reverse();
  const isFemale = member.gender === 'female';
  const parts: string[] = [];

  reversed.forEach((node, idx) => {
    const isLast = idx === reversed.length - 1;
    const label = isLast ? node.full_name : getFirstNameOnly(node.full_name);
    if (idx === 0) {
      parts.push(label);
    } else if (idx === 1) {
      parts.push(`${isFemale ? 'بنت' : 'بن'} ${label}`);
    } else {
      parts.push(`بن ${label}`);
    }
  });

  const joined = parts.join(' ');
  return joined.includes('البوحسون') ? joined : `${joined} البوحسون`;
}

export const MemberDetailModal: React.FC<MemberDetailModalProps> = ({
  member,
  onClose,
  onEdit,
  onDelete,
  onViewLineage,
  onFocusSubtree,
  onSelectMember,
  onSaveChildrenOrder,
  father,
  childrenList,
  memberMap,
  lineageChain,
  isAdmin,
  onRequireLogin,
  isPinned = false,
  onTogglePin,
  onRequestSuggestion
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isReorderingChildren, setIsReorderingChildren] = useState(false);
  const [draftOrderedChildren, setDraftOrderedChildren] = useState<FamilyMember[]>([]);
  const [draggedChildId, setDraggedChildId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const linkCopiedTimerRef = useRef<number | null>(null);
  const orderFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (linkCopiedTimerRef.current !== null) {
        window.clearTimeout(linkCopiedTimerRef.current);
        linkCopiedTimerRef.current = null;
      }
      if (orderFeedbackTimerRef.current !== null) {
        window.clearTimeout(orderFeedbackTimerRef.current);
        orderFeedbackTimerRef.current = null;
      }
    };
  }, []);

  const directShareUrl = useMemo(() => {
    if (!member || typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(member.id)}`;
  }, [member]);

  const formattedLineage = useMemo(() => {
    if (!member) return '';
    return buildFormattedLineageText(member, lineageChain);
  }, [member, lineageChain]);

  const resolvedMarriages = useMemo(() => {
    if (!member) return [];
    return getMemberMarriages(member, memberMap);
  }, [member, memberMap]);

  const resolvedMother = useMemo(() => {
    if (!member) return null;
    return resolveMemberMother(member, father, memberMap);
  }, [member, father, memberMap]);

  useEffect(() => {
    setConfirmDelete(false);
    setLinkCopied(false);
    setIsReorderingChildren(false);
    setDraftOrderedChildren([]);
    setDraggedChildId(null);
    setOrderFeedback(null);
  }, [member?.id]);

  useEffect(() => {
    if (!member) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [member, onClose]);

  const whatsappShareUrl = useMemo(() => {
    if (!member) return '#';
    const message = [
      `🌿 *${member.full_name}*`,
      member.nickname ? `(${member.nickname})` : '',
      `📜 *عمود النسب:* ${formattedLineage}`,
      `🏛️ مشجرة البوحسون التفاعلية · فخذ النواصر · آل جابر · قبيلة آل بوعينين`,
      `🔗 *الرابط المباشر:* ${directShareUrl}`
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }, [member, formattedLineage, directShareUrl]);

  if (!member) return null;

  const isMale = member.gender === 'male';

  const handleConfirmDelete = () => {
    if (isAdmin) {
      onDelete(member.id);
      onClose();
    }
  };

  const handleCopyDirectLink = async () => {
    if (!directShareUrl) return;
    try {
      await navigator.clipboard.writeText(directShareUrl);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = directShareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setLinkCopied(true);
    if (linkCopiedTimerRef.current !== null) {
      window.clearTimeout(linkCopiedTimerRef.current);
    }
    linkCopiedTimerRef.current = window.setTimeout(() => {
      linkCopiedTimerRef.current = null;
      setLinkCopied(false);
    }, 2500);
  };

  const handleStartReorderChildren = () => {
    if (!isAdmin || childrenList.length < 2) return;
    setOrderFeedback(null);
    setDraftOrderedChildren([...childrenList]);
    setIsReorderingChildren(true);
  };

  const handleCancelReorderChildren = () => {
    setIsReorderingChildren(false);
    setDraftOrderedChildren([]);
    setDraggedChildId(null);
  };

  const handleMoveDraftChild = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftOrderedChildren.length) return;
    setDraftOrderedChildren((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleDropDraftChild = (targetId: string) => {
    if (!draggedChildId || draggedChildId === targetId) return;
    setDraftOrderedChildren((prev) => {
      const fromIdx = prev.findIndex((c) => c.id === draggedChildId);
      const toIdx = prev.findIndex((c) => c.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggedChildId(null);
  };

  const handleSaveDraftOrder = async () => {
    if (!isAdmin || !onSaveChildrenOrder || draftOrderedChildren.length === 0) return;
    setIsSavingOrder(true);
    setOrderFeedback(null);
    try {
      const ok = await onSaveChildrenOrder(draftOrderedChildren.map((c) => c.id));
      if (ok === false) {
        setOrderFeedback({ type: 'error', text: 'تعذر حفظ الترتيب في السحابة، يرجى المحاولة مرة أخرى.' });
      } else {
        setIsReorderingChildren(false);
        setDraftOrderedChildren([]);
        setOrderFeedback({ type: 'success', text: 'تم حفظ ترتيب الأبناء (الأكبر فالأصغر) بنجاح.' });
        if (orderFeedbackTimerRef.current !== null) {
          window.clearTimeout(orderFeedbackTimerRef.current);
        }
        orderFeedbackTimerRef.current = window.setTimeout(() => {
          orderFeedbackTimerRef.current = null;
          setOrderFeedback((prev) => (prev?.type === 'success' ? null : prev));
        }, 3500);
      }
    } catch {
      setOrderFeedback({ type: 'error', text: 'حدث خطأ أثناء حفظ ترتيب الأبناء.' });
    } finally {
      setIsSavingOrder(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Modal Card - Bottom sheet on mobile, rounded card on desktop */}
      <div
        role="dialog"
        aria-modal="true"
        className="animate-apple-modal relative w-full max-w-2xl max-h-[92dvh] sm:max-h-[88dvh] overflow-y-auto overflow-x-hidden app-scroll-area bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 md:p-8 pb-safe border border-slate-200 shadow-2xl text-right"
      >
        
        {/* Mobile Drag Indicator */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق النافذة"
          className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 z-10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Member Header */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 border-b border-slate-200/90 pb-5 mb-5">
          {/* Avatar or Badge */}
          <div className="shrink-0 relative">
            {isMale ? (
              <MemberAvatarImg
                src={member.avatar_url}
                alt={member.full_name}
                imgClassName="w-20 h-20 rounded-2xl object-cover border-2 border-sky-200 shadow-md"
                fallback={
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-sky-100/80 border border-sky-200 flex items-center justify-center text-sky-800 font-extrabold text-3xl shadow-sm">
                    {member.full_name.charAt(0)}
                  </div>
                }
              />
            ) : (
              /* Strictly NO photo for females */
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-rose-50 to-white border border-rose-200 flex items-center justify-center shadow-sm">
                <FemaleHeritageBadge size={48} />
              </div>
            )}
            <span className="absolute -bottom-2 -left-2 text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-sky-800 shadow-sm">
              الجيل {member.generation || 1}
            </span>
          </div>

          {/* Titles & Status */}
          <div className="flex-1 min-w-0 text-center sm:text-right">
            <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight mb-1 break-words">
              {member.full_name}
            </h2>

            {member.nickname && (
              <p className={`text-sm font-bold mb-1.5 ${isMale ? 'text-sky-700' : 'text-rose-700'}`}>
                {member.nickname}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-xs font-semibold text-slate-600">
              <span
                className={
                  member.is_living
                    ? isMale
                      ? 'text-sky-700'
                      : 'text-rose-700'
                    : 'text-slate-600'
                }
              >
                {member.is_living
                  ? isMale ? 'على قيد الحياة · حفظه الله' : 'على قيد الحياة · حفظها الله'
                  : isMale ? 'متوفى · رحمه الله' : 'متوفاة · رحمها الله'}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{member.branch || 'الفرع العام'}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{isMale ? 'ذكر' : 'أنثى'}</span>
            </div>

            {(() => {
              const lifespan = formatMemberCardLifespan(member);
              if (!lifespan) return null;
              return (
                <div className="mt-2 inline-flex flex-wrap items-center justify-center sm:justify-start gap-1.5 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200/90 px-2.5 py-1 rounded-xl tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#2D4739] shrink-0" />
                  {lifespan.prefix && <span className="font-semibold text-slate-600">{lifespan.prefix}</span>}
                  {lifespan.mode === 'range' && lifespan.birthEndpoint && lifespan.deathEndpoint ? (
                    <RtlDateRange
                      birth={lifespan.birthEndpoint}
                      death={lifespan.deathEndpoint}
                      className="text-slate-900"
                    />
                  ) : lifespan.birthEndpoint ? (
                    <RtlDateEndpoint endpoint={lifespan.birthEndpoint} className="text-slate-900" />
                  ) : lifespan.deathEndpoint ? (
                    <RtlDateEndpoint endpoint={lifespan.deathEndpoint} className="text-slate-900" />
                  ) : null}
                  {lifespan.ageBadge && (
                    <span className={isMale ? 'text-[#2D4739]' : 'text-[#7D3C4E]'}>
                      {lifespan.ageBadge}
                    </span>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Smart Personalization & Sharing Action Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
          {onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(member)}
              className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                isPinned
                  ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                  : 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-300'
              }`}
            >
              {isPinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">هويتي المثبّتة ✓</span>
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">هذا أنا (تثبيت هويتي)</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyDirectLink}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
              linkCopied
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-300'
            }`}
          >
            {linkCopied ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">تم نسخ الرابط ✓</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span className="truncate">مشاركة الرابط</span>
              </>
            )}
          </button>

          <a
            href={whatsappShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300 flex items-center justify-center gap-1.5 transition-all active:scale-95"
          >
            <Share2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">مشاركة واتساب</span>
          </a>

          {onRequestSuggestion && (
            <button
              type="button"
              onClick={() => onRequestSuggestion(member)}
              className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300 flex items-center justify-center gap-1.5 transition-all active:scale-95"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="truncate">طلب إضافة / تعديل</span>
            </button>
          )}
        </div>

        {/* Detailed Metadata Grid */}
        <div className="space-y-3.5 text-sm text-slate-800">
          {/* Lifespan & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-200/90 shadow-xs">
              <span className="text-slate-500 block text-[11px] mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-sky-600" />
                <span>سنة الميلاد:</span>
              </span>
              <span className="font-bold text-slate-900">
                {(() => {
                  const birthEp = formatRawDateEndpoint(member.birth_date);
                  return birthEp ? <RtlDateEndpoint endpoint={birthEp} /> : 'غير مدون';
                })()}
              </span>
            </div>

            <div className="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-200/90 shadow-xs">
              <span className="text-slate-500 block text-[11px] mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>سنة الوفاة / الحالة:</span>
              </span>
              <span className="font-bold text-slate-900">
                {member.is_living
                  ? isMale ? 'حفظه الله وأطال في عمره' : 'حفظها الله وأطال في عمرها'
                  : (() => {
                      const deathEp = formatRawDateEndpoint(member.death_date);
                      return deathEp ? <RtlDateEndpoint endpoint={deathEp} /> : 'غير مدون';
                    })()}
              </span>
            </div>
          </div>

          {/* Father, Mother & Ancestry */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-slate-500 block text-[11px] mb-1">نسب الأب:</span>
                {father && onSelectMember ? (
                  <button
                    type="button"
                    onClick={() => onSelectMember(father)}
                    className="font-bold text-slate-900 hover:text-[#2D4739] text-sm text-right transition-colors underline-offset-4 hover:underline"
                  >
                    {father.full_name}
                  </button>
                ) : (
                  <span className="font-bold text-slate-900 text-sm">
                    {father ? father.full_name : 'الجد المؤسس (رأس هذا الفرع)'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewLineage(member);
                }}
                className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-xl text-xs font-bold text-[#2D4739] bg-[#2D4739]/[0.07] hover:bg-[#2D4739]/[0.13] border border-[#2D4739]/25 flex items-center justify-center gap-1.5 shrink-0 transition-colors active:scale-95"
              >
                <GitFork className="w-3.5 h-3.5" />
                <span>تحديد موقعه في الشجرة</span>
              </button>
            </div>

            {resolvedMother && (
              <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-slate-500 block text-[11px] mb-0.5">الأم:</span>
                  {resolvedMother.linkedMember && onSelectMember ? (
                    <button
                      type="button"
                      onClick={() => onSelectMember(resolvedMother.linkedMember!)}
                      className="font-bold text-[#7D3C4E] hover:underline underline-offset-4 text-sm text-right inline-flex items-center gap-1.5"
                    >
                      <span>{resolvedMother.name}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    </button>
                  ) : (
                    <span className="font-bold text-slate-800 text-sm">
                      {resolvedMother.name}
                    </span>
                  )}
                </div>

                {resolvedMother.source === 'default_father_spouse' &&
                  resolvedMother.fatherHasMultipleWives && (
                    <span className="text-[11px] font-medium text-slate-500">
                      (الزوجة الافتراضية للأب)
                    </span>
                  )}
              </div>
            )}
          </div>

          {/* Unified Marriages Section (supports single, polygamy, and previous marriages for both men & women) */}
          {resolvedMarriages.length > 0 && (
            <div
              className={`p-4 rounded-2xl border ${
                isMale
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-rose-50/50 border-rose-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span
                  className={`font-bold text-xs flex items-center gap-1.5 ${
                    isMale ? 'text-[#2D4739]' : 'text-[#7D3C4E]'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      isMale ? 'text-[#7D3C4E]' : 'text-rose-600'
                    }`}
                  />
                  <span>
                    {isMale
                      ? resolvedMarriages.length > 1
                        ? `الزوجات والمصاهرات (${resolvedMarriages.length}):`
                        : 'الزوجة والمصاهرة:'
                      : resolvedMarriages.length > 1
                      ? `الزيجات والمصاهرات (${resolvedMarriages.length}):`
                      : 'الزوج:'}
                  </span>
                </span>
              </div>

              <div className="space-y-2">
                {resolvedMarriages.map((marriage) => {
                  const showMetaHeader =
                    resolvedMarriages.length > 1 ||
                    marriage.status !== 'unspecified' ||
                    marriage.source === 'structured';

                  const statusStyle =
                    marriage.status === 'current'
                      ? 'bg-[#2D4739]/[0.08] text-[#2D4739] border-[#2D4739]/20'
                      : marriage.status === 'widowed'
                      ? 'bg-[#7D3C4E]/[0.08] text-[#7D3C4E] border-[#7D3C4E]/20'
                      : 'bg-slate-100 text-slate-600 border-slate-200';

                  return (
                    <div
                      key={marriage.id}
                      className="rounded-xl bg-white/90 border border-slate-200/85 px-3.5 py-2.5 shadow-2xs"
                    >
                      {showMetaHeader && (
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-bold text-slate-500">
                            {marriage.label}
                          </span>

                          {marriage.status !== 'unspecified' && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusStyle}`}
                            >
                              {MARRIAGE_STATUS_LABELS[marriage.status]}
                            </span>
                          )}
                        </div>
                      )}

                      {marriage.linkedMember && onSelectMember ? (
                        <button
                          type="button"
                          onClick={() => onSelectMember(marriage.linkedMember!)}
                          className="font-bold text-slate-900 hover:text-[#2D4739] text-sm text-right inline-flex items-center gap-1.5 transition-colors hover:underline underline-offset-4"
                        >
                          <span>{marriage.spouseName}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        </button>
                      ) : (
                        <p className="font-semibold text-slate-800 leading-relaxed">
                          {marriage.spouseName}
                        </p>
                      )}

                      {marriage.notes && (
                        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                          {marriage.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Gender-specific information */}
          {isMale ? (
            <>
              {member.bio && (
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <span className="text-sky-900 font-bold block text-xs mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-sky-600" />
                    <span>السيرة الذاتية والنبذة التاريخية:</span>
                  </span>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">{member.bio}</p>
                </div>
              )}
            </>
          ) : (
            <>
              {member.children_summary && (
                <div className="bg-rose-50/50 p-4 rounded-2xl border border-rose-200">
                  <span className="text-rose-900 font-bold block text-xs mb-1.5 flex items-center gap-1.5">
                    <Users2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>أسماء الأبناء والبنات:</span>
                  </span>
                  <p className="text-slate-700 leading-relaxed">{member.children_summary}</p>
                </div>
              )}

              {member.notes && (
                <div className="bg-rose-50/50 p-4 rounded-2xl border border-rose-200">
                  <span className="text-rose-900 font-bold block text-xs mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-rose-600" />
                    <span>ملاحظات خاصة:</span>
                  </span>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">{member.notes}</p>
                </div>
              )}
            </>
          )}

          {/* Children List in Database (with Admin-Only Manual Reorder Mode) */}
          {childrenList.length > 0 && (
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-600 font-bold text-xs flex items-center gap-1.5">
                  <Users2 className="w-3.5 h-3.5 text-sky-600" />
                  <span>الذرية المسجلة في الشجرة ({childrenList.length} فرد):</span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && childrenList.length > 1 && onSaveChildrenOrder && !isReorderingChildren && (
                    <button
                      type="button"
                      onClick={handleStartReorderChildren}
                      className="min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-xl text-xs font-bold text-[#2D4739] bg-[#2D4739]/[0.08] hover:bg-[#2D4739]/[0.15] border border-[#2D4739]/25 flex items-center gap-1.5 transition-all active:scale-95 shrink-0"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                      <span>ترتيب الأبناء</span>
                    </button>
                  )}

                  {onFocusSubtree && !isReorderingChildren && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onFocusSubtree(member);
                      }}
                      className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 shadow-xs flex items-center gap-1.5 transition-all active:scale-95 shrink-0"
                    >
                      <GitBranch className="w-3.5 h-3.5 shrink-0" />
                      <span>عرض شجرة هذا الفرع فقط</span>
                    </button>
                  )}
                </div>
              </div>

              {orderFeedback && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                    orderFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {orderFeedback.type === 'success' ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{orderFeedback.text}</span>
                </div>
              )}

              {isReorderingChildren && isAdmin ? (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-medium text-slate-600 leading-relaxed">
                    رتّب الأبناء من <strong className="text-slate-900">الأكبر (رقم 1 · يمين الشجرة)</strong> إلى الأصغر باستخدام الأسهم أو السحب والإفلات، ثم اضغط <strong className="text-[#2D4739]">حفظ الترتيب</strong>.
                  </p>

                  <div className="space-y-1.5">
                    {draftOrderedChildren.map((child, idx) => {
                      const showChildMother =
                        resolvedMarriages.length > 1 && Boolean(child.mother_name?.trim());
                      const isDragging = draggedChildId === child.id;
                      return (
                        <div
                          key={child.id}
                          draggable
                          onDragStart={() => setDraggedChildId(child.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropDraftChild(child.id)}
                          onDragEnd={() => setDraggedChildId(null)}
                          className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white border transition-all ${
                            isDragging
                              ? 'border-[#2D4739] opacity-60 shadow-sm'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="text-slate-400 cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
                              aria-hidden="true"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <span className="w-6 h-6 rounded-lg bg-[#2D4739]/[0.09] text-[#2D4739] text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <span className="block text-xs sm:text-sm font-bold text-slate-900 truncate">
                                {child.full_name}
                              </span>
                              <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                                <span>{child.gender === 'male' ? 'ابن' : 'ابنة'}</span>
                                {child.birth_date && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>مواليد {child.birth_date}</span>
                                  </>
                                )}
                                {showChildMother && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#7D3C4E]">الأم: {child.mother_name}</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveDraftChild(idx, -1)}
                              disabled={idx === 0 || isSavingOrder}
                              aria-label={`تقديم ${child.full_name}`}
                              title="تقديم (أكبر)"
                              className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center disabled:opacity-35 transition-colors active:scale-95"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveDraftChild(idx, 1)}
                              disabled={idx === draftOrderedChildren.length - 1 || isSavingOrder}
                              aria-label={`تأخير ${child.full_name}`}
                              title="تأخير (أصغر)"
                              className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center disabled:opacity-35 transition-colors active:scale-95"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={handleCancelReorderChildren}
                      disabled={isSavingOrder}
                      className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold transition-colors disabled:opacity-50"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDraftOrder}
                      disabled={isSavingOrder}
                      className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#2D4739] hover:bg-[#23392D] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 disabled:opacity-60"
                    >
                      {isSavingOrder ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>جاري حفظ الترتيب...</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4 shrink-0" />
                          <span>حفظ الترتيب</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {childrenList.map((c) => {
                    const showChildMother =
                      resolvedMarriages.length > 1 && Boolean(c.mother_name?.trim());
                    const chipContent = (
                      <>
                        {isAdmin && typeof c.sort_order === 'number' && (
                          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 ml-1.5 rounded bg-[#2D4739]/[0.09] text-[#2D4739] text-[10px] font-extrabold tabular-nums">
                            {c.sort_order}
                          </span>
                        )}
                        <span>
                          {c.full_name} ({c.gender === 'male' ? 'ابن' : 'ابنة'})
                        </span>
                        {showChildMother && (
                          <span className="text-[11px] font-medium text-[#7D3C4E] border-r border-slate-200 pr-1.5 mr-1.5">
                            الأم: {c.mother_name}
                          </span>
                        )}
                      </>
                    );

                    return onSelectMember ? (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectMember(c)}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 hover:border-[#2D4739]/35 text-xs font-semibold text-slate-800 shadow-xs transition-colors text-right"
                      >
                        {chipContent}
                      </button>
                    ) : (
                      <span
                        key={c.id}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 shadow-xs"
                      >
                        {chipContent}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Delete Confirmation Box (In-UI, only for admin) */}
        {isAdmin && confirmDelete && (
          <div className="mt-6 p-4 rounded-2xl bg-rose-50 border-2 border-rose-400 text-right animate-in fade-in duration-150">
            <div className="flex items-start gap-3 mb-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-rose-950 mb-1">
                  تأكيد حذف سجل الفرد نهائياً
                </h4>
                <p className="text-xs text-rose-800 leading-relaxed">
                  هل أنت متأكد من حذف سجل <strong className="text-rose-950 underline">{member.full_name}</strong>؟
                  {childrenList.length > 0 && (
                    <span className="block mt-1 font-bold text-amber-900">
                      تنبيه: هذا الفرد مسجل كأب لـ ({childrenList.length}) من الأبناء. سيتم نقل أبنائه إلى الجد السابق تلقائياً للحفاظ على تماسك الشجرة.
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-rose-200">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs sm:text-sm font-bold"
              >
                إلغاء التراجع
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Trash2 className="w-4 h-4" />
                <span>نعم، حذف السجل الآن</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal Action Buttons */}
        {!confirmDelete && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-5 mt-6 border-t border-slate-200 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isAdmin) {
                    onClose();
                    onRequireLogin();
                  } else {
                    onClose();
                    onEdit(member);
                  }
                }}
                className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-300 flex items-center gap-1.5 transition-colors active:scale-95"
              >
                {isAdmin ? <Edit3 className="w-4 h-4 text-sky-700" /> : <Lock className="w-3.5 h-3.5 text-amber-600" />}
                <span>{isAdmin ? 'تعديل السجل' : 'تعديل (إذن المدير)'}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 hover:text-white hover:bg-rose-600 border border-rose-300 flex items-center gap-1.5 transition-colors active:scale-95"
                  title="حذف هذا السجل نهائياً"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف السجل</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[38px] px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors active:scale-95"
            >
              إغلاق
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
