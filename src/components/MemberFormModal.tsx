import React, { useEffect, useMemo, useState, useRef } from 'react';
import { FamilyMember, Gender, MarriageRecord, MarriageStatus } from '../types/family';
import { uploadMemberAvatar, deleteMemberAvatar } from '../utils/avatarStorage';
import {
  getDefaultMarriageLabel,
  getFatherWifeOptions,
  MARRIAGE_STATUS_LABELS,
  MAX_MARRIAGES_PER_MEMBER,
  normalizeMarriageName,
  sanitizeMarriageRecords
} from '../utils/marriageHelpers';
import { toLatinDigits } from '../utils/exportHelpers';
import {
  X,
  Save,
  User,
  UserPlus,
  Heart,
  Image,
  ShieldAlert,
  Trash2,
  Upload,
  Loader2,
  CheckCircle2,
  Camera,
  Plus,
  ChevronUp,
  ChevronDown,
  Link2
} from 'lucide-react';

interface MemberFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<FamilyMember, 'id'>, customId?: string) => void;
  onDelete?: (id: string) => void;
  onAvatarUpdate?: (memberId: string, avatarUrl: string) => Promise<void> | void;
  isAdmin?: boolean;
  initialData?: FamilyMember | null;
  members: FamilyMember[];
}

export const MemberFormModal: React.FC<MemberFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  onAvatarUpdate,
  isAdmin = true,
  initialData,
  members
}) => {
  const isEditing = Boolean(initialData);
  const [draftMemberId] = useState<string>(() => initialData?.id || `albuhasson-${Date.now()}`);
  const activeMemberId = initialData?.id || draftMemberId;
  const avatarFileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [fullName, setFullName] = useState(initialData?.full_name || '');
  const [nickname, setNickname] = useState(initialData?.nickname || '');
  const [gender, setGender] = useState<Gender>(initialData?.gender || 'male');
  const [fatherId, setFatherId] = useState<string>(initialData?.father_id || '');
  const [birthDate, setBirthDate] = useState(initialData?.birth_date || '');
  const [deathDate, setDeathDate] = useState(
    initialData && !initialData.is_living ? initialData.death_date || '' : ''
  );
  const [isLiving, setIsLiving] = useState(initialData ? initialData.is_living : true);
  const [branch, setBranch] = useState(initialData?.branch || 'الفرع الرئيسي');
  const [subFamily, setSubFamily] = useState<string>(initialData?.sub_family || 'auto');
  const [sortOrder, setSortOrder] = useState<string>(() =>
    typeof initialData?.sort_order === 'number' && Number.isFinite(initialData.sort_order)
      ? String(initialData.sort_order)
      : ''
  );

  // Legacy/primary spouse field (kept intact for backward compatibility)
  const [spouseInfo, setSpouseInfo] = useState(initialData?.spouse_info || '');
  // Optional structured marriages list (for both men and women)
  const [marriages, setMarriages] = useState<MarriageRecord[]>(() =>
    Array.isArray(initialData?.marriages) ? initialData.marriages.map((m) => ({ ...m })) : []
  );

  // Male-specific fields
  const [bio, setBio] = useState(initialData?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(initialData?.avatar_url || '');

  // Female-specific fields
  const [childrenSummary, setChildrenSummary] = useState(initialData?.children_summary || '');
  const [notes, setNotes] = useState(initialData?.notes || '');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isDeletingAvatar, setIsDeletingAvatar] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);

  // Quick lookup map for father wives and optional spouse linking
  const memberMap = useMemo(() => {
    const map = new Map<string, FamilyMember>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  // Eligible fathers list: all male members excluding self
  const eligibleFathers = useMemo(
    () => members.filter((m) => m.gender === 'male' && m.id !== initialData?.id),
    [members, initialData?.id]
  );

  // Eligible opposite-gender members for optional spouse linking inside the tree
  const eligibleSpouseLinks = useMemo(
    () =>
      members
        .filter((m) => m.gender !== gender && m.id !== initialData?.id)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar')),
    [members, gender, initialData?.id]
  );

  // Selected father's recorded wives (merged from legacy spouse_info + structured marriages)
  const selectedFather = useMemo(
    () => (fatherId ? memberMap.get(fatherId) || null : null),
    [fatherId, memberMap]
  );

  const fatherWifeOptions = useMemo(
    () => getFatherWifeOptions(selectedFather, memberMap),
    [selectedFather, memberMap]
  );

  const defaultFatherWife = useMemo(
    () => fatherWifeOptions.find((w) => w.isDefault) || fatherWifeOptions[0] || null,
    [fatherWifeOptions]
  );

  // Mother selection state (auto default | father wife option | custom manual text)
  const initialMotherSetup = useMemo(() => {
    const savedName = initialData?.mother_name?.trim() || '';
    const savedId = initialData?.mother_id || null;
    if (!savedName && !savedId) {
      return { mode: '__auto__', customName: '' };
    }
    const initFather = initialData?.father_id ? memberMap.get(initialData.father_id) || null : null;
    const initOptions = getFatherWifeOptions(initFather, memberMap);
    const matched = initOptions.find(
      (opt) =>
        (savedId && opt.memberId === savedId) ||
        (savedName && normalizeMarriageName(opt.name) === normalizeMarriageName(savedName))
    );
    if (matched) {
      return { mode: `wife:${matched.name}`, customName: '' };
    }
    return { mode: '__custom__', customName: savedName };
  }, [initialData, memberMap]);

  const [motherMode, setMotherMode] = useState<string>(initialMotherSetup.mode);
  const [customMotherName, setCustomMotherName] = useState<string>(initialMotherSetup.customName);

  // Marriage list handlers (Admin-only)
  const handleAddMarriage = () => {
    if (!isAdmin || marriages.length >= MAX_MARRIAGES_PER_MEMBER) return;
    setMarriages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}-${prev.length + 1}`,
        spouse_name: '',
        spouse_member_id: null,
        status: 'current',
        label: '',
        notes: ''
      }
    ]);
  };

  const handleUpdateMarriage = (index: number, patch: Partial<MarriageRecord>) => {
    setMarriages((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleLinkSpouseMember = (index: number, linkedId: string) => {
    const linked = linkedId ? memberMap.get(linkedId) || null : null;
    setMarriages((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (!linked) {
          return { ...item, spouse_member_id: null };
        }
        return {
          ...item,
          spouse_member_id: linked.id,
          spouse_name: linked.full_name
        };
      })
    );
  };

  const handleMoveMarriage = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= marriages.length) return;
    setMarriages((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleRemoveMarriage = (index: number) => {
    setMarriages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    if (!file || !isAdmin) return;

    setAvatarFeedback(null);
    setIsUploadingAvatar(true);

    try {
      const result = await uploadMemberAvatar(activeMemberId, file);
      setAvatarUrl(result.url);
      setAvatarPreviewError(false);

      if (initialData && onAvatarUpdate) {
        await onAvatarUpdate(initialData.id, result.url);
      }

      setAvatarFeedback({
        type: 'success',
        text: `تم ضغط الصورة ورفعها بنجاح (${result.sizeKB} كيلوبايت · WebP ${result.width}×${result.height})`
      });
    } catch (err) {
      setAvatarFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذّر رفع الصورة. يرجى المحاولة مجدداً.'
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleDeleteAvatar = async () => {
    if (!isAdmin || (!avatarUrl.trim() && !initialData?.avatar_url)) return;

    setAvatarFeedback(null);
    setIsDeletingAvatar(true);

    try {
      await deleteMemberAvatar(activeMemberId);
      setAvatarUrl('');
      setAvatarPreviewError(false);

      if (initialData && onAvatarUpdate) {
        await onAvatarUpdate(initialData.id, '');
      }

      setAvatarFeedback({
        type: 'success',
        text: 'تم حذف الصورة الشخصية بنجاح.'
      });
    } catch (err) {
      setAvatarFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذّر حذف الصورة. يرجى المحاولة مجدداً.'
      });
    } finally {
      setIsDeletingAvatar(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMessage('يرجى إدخال الاسم الكامل للشخص.');
      return;
    }

    const cleanMarriages = sanitizeMarriageRecords(marriages);
    const hadExistingMarriages = Boolean(initialData?.marriages && initialData.marriages.length > 0);

    // Resolve explicit mother fields cleanly (preserving undefined when untouched on legacy records)
    let resolvedMotherName: string | undefined = undefined;
    let resolvedMotherId: string | null | undefined = undefined;
    const hadExistingMother = Boolean(initialData?.mother_name || initialData?.mother_id);

    if (motherMode === '__auto__') {
      if (hadExistingMother) {
        resolvedMotherName = '';
        resolvedMotherId = null;
      }
    } else if (motherMode === '__custom__') {
      const trimmedCustom = customMotherName.trim();
      if (trimmedCustom) {
        resolvedMotherName = trimmedCustom;
        resolvedMotherId = null;
      } else if (hadExistingMother) {
        resolvedMotherName = '';
        resolvedMotherId = null;
      }
    } else if (motherMode.startsWith('wife:')) {
      const chosenName = motherMode.slice(5);
      const matchedOpt = fatherWifeOptions.find((opt) => opt.name === chosenName);
      resolvedMotherName = matchedOpt?.name || chosenName;
      resolvedMotherId = matchedOpt?.memberId || null;
    }

    // Parse optional manual sibling sort_order (leave undefined if untouched on legacy records)
    let resolvedSortOrder: number | null | undefined = undefined;
    const trimmedSortOrder = toLatinDigits(sortOrder).trim();
    const hadExistingSortOrder =
      typeof initialData?.sort_order === 'number' && Number.isFinite(initialData.sort_order);
    if (trimmedSortOrder !== '') {
      const parsedOrder = Number.parseInt(trimmedSortOrder, 10);
      if (Number.isFinite(parsedOrder) && parsedOrder >= 0 && parsedOrder <= 10000) {
        resolvedSortOrder = parsedOrder;
      }
    } else if (hadExistingSortOrder) {
      resolvedSortOrder = null;
    }

    const payload: Omit<FamilyMember, 'id'> = {
      full_name: fullName.trim(),
      nickname: nickname.trim(),
      gender,
      father_id: fatherId.trim() ? fatherId : null,
      birth_date: birthDate.trim(),
      death_date: isLiving ? '' : deathDate.trim(),
      is_living: isLiving,
      branch: branch.trim() || 'الفرع العام',
      sub_family: subFamily === 'auto' ? undefined : (subFamily.trim() || undefined),
      ...(resolvedSortOrder !== undefined ? { sort_order: resolvedSortOrder } : {}),
      spouse_info: spouseInfo.trim() || undefined,
      ...(cleanMarriages.length > 0 || hadExistingMarriages ? { marriages: cleanMarriages } : {}),
      ...(resolvedMotherName !== undefined ? { mother_name: resolvedMotherName } : {}),
      ...(resolvedMotherId !== undefined ? { mother_id: resolvedMotherId } : {}),
      // Strictly enforce male vs female fields
      ...(gender === 'male'
        ? {
            bio: bio.trim() || undefined,
            avatar_url: avatarUrl.trim()
          }
        : {
            children_summary: childrenSummary.trim() || undefined,
            notes: notes.trim() || undefined
          })
    };

    onSubmit(payload, isEditing ? undefined : draftMemberId);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="animate-apple-modal relative w-full max-w-2xl max-h-[92dvh] sm:max-h-[88dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 md:p-8 pb-safe border border-slate-200 shadow-2xl text-right"
      >
        
        {/* Mobile drag handle */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Close Button */}
        <button
          onClick={onClose}
          type="button"
          aria-label="إغلاق النافذة"
          className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 z-10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Title */}
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 mb-5">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
            {isEditing ? <User className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {isEditing ? 'تعديل بيانات فرد في الشجرة' : 'إضافة فرد جديد إلى شجرة العائلة'}
            </h2>
            <p className="text-xs text-sky-800 font-medium">
              إدارة بيانات أنساب عائلة البوحسون وتوثيق السجلات
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-800 font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs md:text-sm">
          
          {/* Gender Selector Toggle */}
          <div>
            <label className="block text-slate-700 font-bold mb-1.5">الجنس:</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setGender('male')}
                className={`py-2.5 px-4 rounded-xl border font-bold flex items-center justify-center gap-2 transition-all ${
                  gender === 'male'
                    ? 'bg-sky-50 text-sky-900 border-sky-400 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-sky-300'
                }`}
              >
                <span>ذكر (رجل)</span>
              </button>

              <button
                type="button"
                onClick={() => setGender('female')}
                className={`py-2.5 px-4 rounded-xl border font-bold flex items-center justify-center gap-2 transition-all ${
                  gender === 'female'
                    ? 'bg-rose-50 text-rose-900 border-rose-400 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-rose-300'
                }`}
              >
                <span>أنثى (امرأة - بدون صورة)</span>
              </button>
            </div>
          </div>

          {/* Full Name & Nickname */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                الاسم الكامل رباعياً: <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: محمد بن حسن بن محمد البوحسون"
                required
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                اسم الشهرة / اللقب (للبحث السريع):
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="مثال: الوجيه، أبو أحمد، النوخذة، المستشار"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
              />
            </div>
          </div>

          {/* Father Selector & Branch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                نسب الأب (ربط السلالة الأبوية):
              </label>
              <select
                value={fatherId}
                onChange={(e) => {
                  const nextFatherId = e.target.value;
                  setFatherId(nextFatherId);
                  if (motherMode.startsWith('wife:')) {
                    setMotherMode('__auto__');
                  }
                }}
                className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-[#2D4739] shadow-sm"
              >
                <option value="">-- الجد المؤسس (لا يوجد أب مسجل) --</option>
                {eligibleFathers.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.full_name} ({f.nickname || `الجيل ${f.generation}`})
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  الأم (اختياري — لتمييز الأبناء غير الأشقاء):
                </label>
                <select
                  value={motherMode}
                  onChange={(e) => setMotherMode(e.target.value)}
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-[#7D3C4E] shadow-sm"
                >
                  <option value="__auto__">
                    {defaultFatherWife
                      ? `تلقائي — الزوجة الافتراضية للأب (${defaultFatherWife.name})`
                      : 'تلقائي — غير محدد (الزوجة الافتراضية للأب)'}
                  </option>
                  {fatherWifeOptions.map((wife) => (
                    <option key={wife.key} value={`wife:${wife.name}`}>
                      {wife.name}
                      {wife.status !== 'unspecified' ? ` (${MARRIAGE_STATUS_LABELS[wife.status]})` : ''}
                    </option>
                  ))}
                  <option value="__custom__">إدخال اسم الأم يدوياً...</option>
                </select>

                {motherMode === '__custom__' ? (
                  <input
                    type="text"
                    value={customMotherName}
                    onChange={(e) => setCustomMotherName(e.target.value)}
                    placeholder="اكتب اسم الأم الكامل..."
                    className="mt-2 w-full min-h-[44px] bg-white border border-[#7D3C4E]/40 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#7D3C4E] shadow-xs"
                  />
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                    {fatherWifeOptions.length > 1
                      ? 'للأب أكثر من زوجة مسجلة؛ يمكنك تحديد والدة هذا الفرد بدقة من القائمة.'
                      : 'عند عدم التحديد تُعتمد الزوجة الافتراضية للأب تلقائياً دون تعديل السجلات السابقة.'}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                الفرع العائلي:
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="مثال: فرع محمد، فرع علي، فرع إبراهيم"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-bold mb-1">
                وسم العائلة الفرعية:
              </label>
              <select
                value={subFamily}
                onChange={(e) => setSubFamily(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-sky-500 shadow-sm"
              >
                <option value="auto">تلقائي (حسب شجرة النسب والفرع)</option>
                <option value="البوحسون">البوحسون (الفرع والنسب الأصيل)</option>
                <option value="النصف">النصف (وسم نيلي)</option>
                <option value="الدرويش">الدرويش (وسم نحاسي)</option>
                <option value="الأزرق">الأزرق (وسم سماوي)</option>
                <option value="آل جابر">آل جابر (وسم ذهبي)</option>
                <option value="النواصر">النواصر (وسم تركوازي)</option>
                <option value="آل جابر والنواصر">آل جابر والنواصر (الجامع)</option>
              </select>
            </div>
          </div>

          {/* Vital Status & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                الحالة الحياتية:
              </label>
              <div className="flex items-center gap-2 h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-300">
                <input
                  type="checkbox"
                  id="isLivingCheck"
                  checked={isLiving}
                  onChange={(e) => {
                    const nextLiving = e.target.checked;
                    setIsLiving(nextLiving);
                    if (nextLiving) {
                      setDeathDate('');
                    }
                  }}
                  className="w-4 h-4 text-sky-600 rounded focus:ring-sky-500"
                />
                <label htmlFor="isLivingCheck" className="text-xs text-slate-900 font-bold cursor-pointer select-none">
                  على قيد الحياة
                </label>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                سنة الميلاد:
              </label>
              <input
                type="text"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                placeholder="مثال: 1965"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                سنة الوفاة (إن كان متوفى):
              </label>
              <input
                type="text"
                disabled={isLiving}
                value={deathDate}
                onChange={(e) => setDeathDate(e.target.value)}
                placeholder={isLiving ? (gender === 'female' ? 'حفظها الله' : 'حفظه الله') : 'مثال: 2015'}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm disabled:bg-slate-100 disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Optional Manual Sibling Sort Order (Older -> Younger) */}
          <div className="p-3.5 rounded-2xl bg-slate-50/85 border border-slate-200/90">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="member-sort-order-input"
                  className="block text-slate-700 font-bold mb-0.5"
                >
                  الترتيب بين الإخوة — اختياري (الأكبر فالأصغر):
                </label>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  يُستخدم عند عدم توفر سنة ميلاد دقيقة (1 للأكبر يميناً، 2 للثاني...). اتركه فارغاً للاعتماد على تاريخ الميلاد تلقائياً.
                </p>
              </div>
              <input
                id="member-sort-order-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={10000}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                placeholder="مثال: 1"
                className="w-full sm:w-32 min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#2D4739] shadow-xs text-center font-bold tabular-nums"
              />
            </div>
          </div>

          {/* Conditional Fields based on Gender */}
          {gender === 'male' ? (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <h4 className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                <User className="w-4 h-4 text-sky-600" />
                <span>حقول خاصة بالذكور:</span>
              </h4>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  أسماء الزوجات والمصاهرات:
                </label>
                <input
                  type="text"
                  value={spouseInfo}
                  onChange={(e) => setSpouseInfo(e.target.value)}
                  placeholder="مثال: مريم بنت راشد آل بوعينين، نورة بنت عبد العزيز"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  السيرة الذاتية والنبذة التاريخية والوظيفة:
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="اكتب نبذة تاريخية، المؤهلات، الإنجازات، المناصب، الأعمال الخيرية..."
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-slate-700 font-bold flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-sky-600" />
                    <span>الصورة الشخصية (للذكور فقط):</span>
                  </label>
                  <span className="text-[10px] font-medium text-slate-500">
                    ضغط تلقائي WebP · 300×300
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                  {/* Live Avatar Preview */}
                  <div className="w-16 h-16 rounded-2xl overflow-hidden border border-sky-200 bg-white flex items-center justify-center shrink-0 shadow-xs relative">
                    {avatarUrl.trim() && !avatarPreviewError ? (
                      <img
                        src={avatarUrl.trim()}
                        alt={fullName || 'معاينة الصورة'}
                        loading="lazy"
                        decoding="async"
                        onError={() => setAvatarPreviewError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-7 h-7 text-sky-600/60" />
                    )}
                    {(isUploadingAvatar || isDeletingAvatar) && (
                      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                      </div>
                    )}
                  </div>

                  {/* Admin Upload & Delete Actions */}
                  {isAdmin && (
                    <div className="flex-1 w-full space-y-2">
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileSelected}
                        disabled={isUploadingAvatar || isDeletingAvatar}
                        className="hidden"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => avatarFileInputRef.current?.click()}
                          disabled={isUploadingAvatar || isDeletingAvatar}
                          className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {isUploadingAvatar ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>جاري الضغط والرفع...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5" />
                              <span>{avatarUrl.trim() ? 'تغيير الصورة من الجهاز' : 'رفع صورة من الجهاز'}</span>
                            </>
                          )}
                        </button>

                        {avatarUrl.trim() && (
                          <button
                            type="button"
                            onClick={handleDeleteAvatar}
                            disabled={isUploadingAvatar || isDeletingAvatar}
                            className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {isDeletingAvatar ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>جاري الحذف...</span>
                              </>
                            ) : (
                              <>
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>حذف الصورة</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        تُقصّ الصورة تلقائياً إلى مربع (300×300 بكسل) وتُضغط بصيغة WebP خفيفة (20–40 كيلوبايت) قبل رفعها إلى السحابة.
                      </p>
                    </div>
                  )}
                </div>

                {avatarFeedback && (
                  <div
                    className={`p-2.5 rounded-xl text-[11px] font-bold flex items-center gap-2 ${
                      avatarFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-800'
                    }`}
                  >
                    {avatarFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{avatarFeedback.text}</span>
                  </div>
                )}

                {/* Backup Manual URL Input */}
                <div className="pt-2 border-t border-slate-200/80">
                  <label className="block text-[11px] text-slate-600 font-bold mb-1 flex items-center gap-1.5">
                    <Image className="w-3.5 h-3.5 text-slate-500" />
                    <span>أو أدخل رابط الصورة يدوياً (خيار احتياطي):</span>
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={avatarUrl}
                    onChange={(e) => {
                      setAvatarUrl(e.target.value);
                      setAvatarPreviewError(false);
                    }}
                    placeholder="https://example.com/photo.webp"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 font-mono text-xs shadow-xs text-left"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-3 border-t border-rose-200">
              <h4 className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-rose-600" />
                <span>حقول خاصة بالإناث (محفوظة بالكامل بدون أي صورة):</span>
              </h4>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  اسم الزوج (الحقل الأساسي الافتراضي):
                </label>
                <input
                  type="text"
                  value={spouseInfo}
                  onChange={(e) => setSpouseInfo(e.target.value)}
                  placeholder="مثال: محمد بن علي آل بوعينين"
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#7D3C4E] shadow-sm"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  ملخص أسماء الأبناء والبنات:
                </label>
                <input
                  type="text"
                  value={childrenSummary}
                  onChange={(e) => setChildrenSummary(e.target.value)}
                  placeholder="مثال: عبد الله، فهد، سارة، نورة"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-rose-400 shadow-sm"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  ملاحظات خاصة:
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أعمال البر، الدور الاجتماعي والتربوي، مراجع النسب..."
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-rose-400 shadow-sm"
                />
              </div>
            </div>
          )}

          {/* Structured Multiple & Previous Marriages Manager (Admin-only, works for both men and women) */}
          {isAdmin && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4
                    className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
                      gender === 'male' ? 'text-[#2D4739]' : 'text-[#7D3C4E]'
                    }`}
                  >
                    <Heart className="w-4 h-4 shrink-0" />
                    <span>
                      {gender === 'male'
                        ? 'سجل الزيجات المتعددة والسابقة (اختياري):'
                        : 'سجل الزيجات الحالية والسابقة (اختياري):'}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    {gender === 'male'
                      ? 'لتوثيق تعدد الزوجات أو الزواج السابق (طلاق / وفاة) مع بقاء الحقل الأساسي أعلاه متوافقاً تلقائياً.'
                      : 'لتوثيق الزواج السابق (طلاق / وفاة) والزواج الثاني أو ربط الزوج بسجل داخل الشجرة.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddMarriage}
                  disabled={marriages.length >= MAX_MARRIAGES_PER_MEMBER}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shadow-xs transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${
                    gender === 'male'
                      ? 'bg-[#2D4739] hover:bg-[#23392D]'
                      : 'bg-[#7D3C4E] hover:bg-[#662F3F]'
                  }`}
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>إضافة زيجة</span>
                </button>
              </div>

              {marriages.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-dashed border-slate-300 text-[11px] text-slate-600 leading-relaxed">
                  لا توجد زيجات تفصيلية إضافية مسجلة لهذا الفرد حالياً. اضغط على{' '}
                  <span className="font-bold text-slate-800">«إضافة زيجة»</span> لتوثيق زوجة ثانية أو زواج سابق (طلاق / وفاة).
                </div>
              ) : (
                <div className="space-y-3">
                  {marriages.map((marriage, idx) => {
                    const fallbackOrdinal = getDefaultMarriageLabel(gender, idx, marriages.length);
                    return (
                      <div
                        key={marriage.id || idx}
                        className={`p-3.5 rounded-2xl border space-y-3 ${
                          gender === 'male'
                            ? 'bg-[#2D4739]/[0.03] border-[#2D4739]/20'
                            : 'bg-[#7D3C4E]/[0.03] border-[#7D3C4E]/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                          <span
                            className={`text-xs font-bold ${
                              gender === 'male' ? 'text-[#2D4739]' : 'text-[#7D3C4E]'
                            }`}
                          >
                            {marriage.label?.trim() || fallbackOrdinal}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveMarriage(idx, -1)}
                              disabled={idx === 0}
                              aria-label="نقل للأعلى"
                              title="نقل للأعلى"
                              className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center disabled:opacity-35 transition-colors"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveMarriage(idx, 1)}
                              disabled={idx === marriages.length - 1}
                              aria-label="نقل للأسفل"
                              title="نقل للأسفل"
                              className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center disabled:opacity-35 transition-colors"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMarriage(idx)}
                              aria-label="حذف الزيجة"
                              title="حذف الزيجة"
                              className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-700 font-bold mb-1">
                              {gender === 'male' ? 'اسم الزوجة:' : 'اسم الزوج:'}
                            </label>
                            <input
                              type="text"
                              value={marriage.spouse_name}
                              onChange={(e) =>
                                handleUpdateMarriage(idx, { spouse_name: e.target.value })
                              }
                              placeholder={
                                gender === 'male'
                                  ? 'مثال: نورة بنت محمد الخاطر'
                                  : 'مثال: عبدالله بن راشد البوحسون'
                              }
                              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#2D4739]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-700 font-bold mb-1 flex items-center gap-1">
                              <Link2 className="w-3.5 h-3.5 text-slate-500" />
                              <span>ربط بسجل داخل الشجرة (اختياري):</span>
                            </label>
                            <select
                              value={marriage.spouse_member_id || ''}
                              onChange={(e) => handleLinkSpouseMember(idx, e.target.value)}
                              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-[#2D4739]"
                            >
                              <option value="">-- بدون ربط (اسم خارجي / نص حر) --</option>
                              {eligibleSpouseLinks.map((candidate) => (
                                <option key={candidate.id} value={candidate.id}>
                                  {candidate.full_name} (الجيل {candidate.generation || 1})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-700 font-bold mb-1">
                              حالة الزواج:
                            </label>
                            <select
                              value={marriage.status}
                              onChange={(e) =>
                                handleUpdateMarriage(idx, {
                                  status: e.target.value as MarriageStatus
                                })
                              }
                              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-[#2D4739]"
                            >
                              <option value="current">قائمة</option>
                              <option value="divorced">سابقة — طلاق</option>
                              <option value="widowed">سابقة — وفاة</option>
                              <option value="unspecified">غير محدد</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-700 font-bold mb-1">
                              الترتيب / التسمية (اختياري):
                            </label>
                            <input
                              type="text"
                              value={marriage.label || ''}
                              onChange={(e) =>
                                handleUpdateMarriage(idx, { label: e.target.value })
                              }
                              placeholder={
                                gender === 'male'
                                  ? 'مثال: الزوجة الأولى، الزوجة الثانية'
                                  : 'مثال: الزواج الأول، الزواج الثاني'
                              }
                              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#2D4739]"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-slate-700 font-bold mb-1">
                              ملاحظة مختصرة (اختياري):
                            </label>
                            <input
                              type="text"
                              value={marriage.notes || ''}
                              onChange={(e) =>
                                handleUpdateMarriage(idx, { notes: e.target.value })
                              }
                              placeholder="تفاصيل إضافية مختصرة حول الزيجة إن وُجدت..."
                              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#2D4739]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Delete confirmation inline box */}
          {confirmDelete && initialData && onDelete && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-400 text-right animate-in fade-in duration-150">
              <p className="text-xs text-rose-900 font-bold mb-2">
                هل أنت متأكد من حذف سجل "{initialData.full_name}" بشكل نهائي؟
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(initialData.id);
                    onClose();
                  }}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>تأكيد الحذف</span>
                </button>
              </div>
            </div>
          )}

          {/* Submit Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 pb-2 border-t border-slate-200">
            <div>
              {isEditing && initialData && onDelete && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-300 flex items-center gap-1.5 transition-colors active:scale-95"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف السجل</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-[40px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors active:scale-95"
              >
                إلغاء
              </button>

              <button
                type="submit"
                className="min-h-[44px] sm:min-h-[40px] px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-sky-600/30 transition-all active:scale-95"
              >
                <Save className="w-4 h-4" />
                <span>{isEditing ? 'حفظ التعديلات' : 'إضافة الفرد للشجرة'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
