import React, { useEffect, useState, useRef } from 'react';
import { FamilyMember, Gender } from '../types/family';
import { uploadMemberAvatar, deleteMemberAvatar } from '../utils/avatarStorage';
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
  Camera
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
  const [deathDate, setDeathDate] = useState(initialData?.death_date || '');
  const [isLiving, setIsLiving] = useState(initialData ? initialData.is_living : true);
  const [branch, setBranch] = useState(initialData?.branch || 'الفرع الرئيسي');
  const [subFamily, setSubFamily] = useState<string>(initialData?.sub_family || 'auto');

  // Male-specific fields
  const [spouseInfo, setSpouseInfo] = useState(initialData?.spouse_info || '');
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

  // Eligible fathers list: all male members excluding self
  const eligibleFathers = members.filter(m => m.gender === 'male' && m.id !== initialData?.id);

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

    const payload: Omit<FamilyMember, 'id'> = {
      full_name: fullName.trim(),
      nickname: nickname.trim(),
      gender,
      father_id: fatherId.trim() ? fatherId : null,
      birth_date: birthDate.trim(),
      death_date: isLiving ? undefined : deathDate.trim() || undefined,
      is_living: isLiving,
      branch: branch.trim() || 'الفرع العام',
      sub_family: subFamily === 'auto' ? undefined : (subFamily.trim() || undefined),
      spouse_info: spouseInfo.trim() || undefined,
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
                onChange={(e) => setFatherId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-sky-500 shadow-sm"
              >
                <option value="">-- الجد المؤسس (لا يوجد أب مسجل) --</option>
                {eligibleFathers.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.full_name} ({f.nickname || `الجيل ${f.generation}`})
                  </option>
                ))}
              </select>
            </div>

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
                  onChange={(e) => setIsLiving(e.target.checked)}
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
                  اسم الزوج:
                </label>
                <input
                  type="text"
                  value={spouseInfo}
                  onChange={(e) => setSpouseInfo(e.target.value)}
                  placeholder="مثال: محمد بن علي آل بوعينين"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-rose-400 shadow-sm"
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
