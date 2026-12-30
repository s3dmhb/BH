import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FamilyMember } from '../types/family';
import { exportToJSON, exportToCSV, exportStandaloneHTML, exportTypeScriptFile } from '../utils/exportUtils';
import { downloadGEDCOM } from '../utils/gedcomExporter';
import { uploadMemberAvatar, deleteMemberAvatar } from '../utils/avatarStorage';
import {
  X,
  Download,
  Upload,
  FileSpreadsheet,
  FileCode,
  RotateCcw,
  Globe,
  CheckCircle2,
  AlertTriangle,
  Database,
  Lock,
  ShieldCheck,
  LogOut,
  Copy,
  GitBranch,
  Camera,
  Trash2,
  Loader2,
  Search,
  User as UserIcon,
  Save,
  Image as ImageIcon
} from 'lucide-react';

import { User } from 'firebase/auth';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: FamilyMember[];
  onImportJSON: (jsonString: string) => Promise<{ success: boolean; count?: number; error?: string }> | { success: boolean; count?: number; error?: string };
  onResetToDefault: () => void;
  onExportTypeScriptCode?: () => string;
  onSeedDatabaseToCloud?: () => Promise<{ success: boolean; count?: number; error?: string }>;
  isCloudConnected?: boolean;
  isSeeding?: boolean;
  currentUser?: User | null;
  isAdmin: boolean;
  onRequireLogin: () => void;
  onLogout: () => void;
  onUpdateMemberAvatar?: (memberId: string, avatarUrl: string) => Promise<void> | void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  members,
  onImportJSON,
  onResetToDefault,
  onExportTypeScriptCode,
  onSeedDatabaseToCloud,
  isCloudConnected = true,
  isSeeding = false,
  currentUser,
  isAdmin,
  onRequireLogin,
  onLogout,
  onUpdateMemberAvatar
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const notificationTimerRef = useRef<number | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current !== null) {
        window.clearTimeout(notificationTimerRef.current);
        notificationTimerRef.current = null;
      }
    };
  }, []);

  // Admin-only Quick Avatar Manager state
  const [avatarSearch, setAvatarSearch] = useState('');
  const [selectedAvatarMemberId, setSelectedAvatarMemberId] = useState<string>('');
  const [manualAvatarUrl, setManualAvatarUrl] = useState<string>('');
  const [isAvatarUploading, setIsAvatarUploading] = useState(false);
  const [isAvatarDeleting, setIsAvatarDeleting] = useState(false);
  const [isSavingManualUrl, setIsSavingManualUrl] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmReset(false);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const maleMembers = useMemo(
    () => members.filter(m => m.gender === 'male'),
    [members]
  );

  const filteredMaleMembers = useMemo(() => {
    const q = avatarSearch.trim().toLowerCase();
    if (!q) return maleMembers;
    return maleMembers.filter(
      m =>
        m.full_name.toLowerCase().includes(q) ||
        (m.nickname && m.nickname.toLowerCase().includes(q)) ||
        (m.branch && m.branch.toLowerCase().includes(q))
    );
  }, [maleMembers, avatarSearch]);

  const selectedAvatarMember = useMemo(
    () => maleMembers.find(m => m.id === selectedAvatarMemberId) || null,
    [maleMembers, selectedAvatarMemberId]
  );

  const handleSelectAvatarMember = (memberId: string) => {
    setSelectedAvatarMemberId(memberId);
    setPreviewImgError(false);
    const found = maleMembers.find(m => m.id === memberId);
    setManualAvatarUrl(found?.avatar_url || '');
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    if (notificationTimerRef.current !== null) {
      window.clearTimeout(notificationTimerRef.current);
    }
    notificationTimerRef.current = window.setTimeout(() => {
      notificationTimerRef.current = null;
      setNotification(null);
    }, 5000);
  };

  const handleAdminAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    if (!file || !isAdmin || !selectedAvatarMember || !onUpdateMemberAvatar) return;

    setIsAvatarUploading(true);
    try {
      const result = await uploadMemberAvatar(selectedAvatarMember.id, file);
      await onUpdateMemberAvatar(selectedAvatarMember.id, result.url);
      setManualAvatarUrl(result.url);
      setPreviewImgError(false);
      showNotification(
        'success',
        `تم رفع وحفظ صورة "${selectedAvatarMember.full_name}" بنجاح (${result.sizeKB} كيلوبايت · WebP ${result.width}×${result.height}).`
      );
    } catch (err) {
      showNotification(
        'error',
        err instanceof Error ? err.message : 'فشل رفع الصورة إلى Firebase Storage.'
      );
    } finally {
      setIsAvatarUploading(false);
    }
  };

  const handleAdminAvatarDelete = async () => {
    if (!isAdmin || !selectedAvatarMember || !onUpdateMemberAvatar) return;

    setIsAvatarDeleting(true);
    try {
      await deleteMemberAvatar(selectedAvatarMember.id);
      await onUpdateMemberAvatar(selectedAvatarMember.id, '');
      setManualAvatarUrl('');
      setPreviewImgError(false);
      showNotification('success', `تم حذف الصورة الشخصية لـ "${selectedAvatarMember.full_name}" بنجاح.`);
    } catch (err) {
      showNotification(
        'error',
        err instanceof Error ? err.message : 'فشل حذف الصورة الشخصية.'
      );
    } finally {
      setIsAvatarDeleting(false);
    }
  };

  const handleSaveManualAvatarUrl = async () => {
    if (!isAdmin || !selectedAvatarMember || !onUpdateMemberAvatar) return;

    setIsSavingManualUrl(true);
    try {
      const trimmed = manualAvatarUrl.trim();
      await onUpdateMemberAvatar(selectedAvatarMember.id, trimmed);
      setPreviewImgError(false);
      showNotification(
        'success',
        trimmed
          ? `تم تحديث رابط صورة "${selectedAvatarMember.full_name}" بنجاح.`
          : `تم مسح رابط صورة "${selectedAvatarMember.full_name}" بنجاح.`
      );
    } catch (err) {
      showNotification(
        'error',
        err instanceof Error ? err.message : 'تعذّر حفظ رابط الصورة.'
      );
    } finally {
      setIsSavingManualUrl(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (content) {
        const result = await onImportJSON(content);
        if (result.success) {
          showNotification('success', `تم استيراد ${result.count} فرداً بنجاح في قاعدة البيانات السحابية!`);
        } else {
          showNotification('error', result.error || 'فشل استيراد الملف. يرجى التأكد من صيغة JSON.');
        }
      }
    };
    reader.onerror = () => {
      showNotification('error', 'حدث خطأ أثناء قراءة الملف من جهازك.');
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmReset = () => {
    onResetToDefault();
    setConfirmReset(false);
    showNotification('success', 'تمت استعادة البيانات التراثية الأساسية بنجاح.');
  };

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
        className="animate-apple-modal relative w-full max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 md:p-8 pb-safe border border-slate-200 shadow-2xl text-right"
      >
        
        {/* Mobile handle */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق لوحة الإدارة"
          className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 z-10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 mb-4">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              لوحة الإدارة، النسخ الاحتياطي، ونشر GitHub Pages
            </h2>
            <p className="text-xs text-sky-800 font-bold">
              تصدير واستيراد قاعدة البيانات ومزامنة الشجرة التفاعلية
            </p>
          </div>
        </div>

        {/* Firebase Live Cloud Sync Banner */}
        <div className="mb-4 p-4 rounded-2xl bg-sky-50/70 border border-sky-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-700 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900 block">
                  المزامنة السحابية الحية (Firebase Firestore)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                  <span>متصلة ولحظية</span>
                </span>
              </div>
              <span className="text-[11px] text-slate-600">
                كل تعديل أو إضافة يتم حفظه في السحابة فوراً ويظهر لجميع الأفراد والمتصفحات في نفس الثانية.
              </span>
            </div>
          </div>

          {onSeedDatabaseToCloud && (
            <button
              onClick={async () => {
                const res = await onSeedDatabaseToCloud();
                if (res.success) {
                  showNotification('success', `تمت مزامنة ورفع ${res.count} فرداً من الشجرة التراثية إلى سحابة Firestore بنجاح! تظهر للجميع فوراً.`);
                } else {
                  showNotification('error', res.error || 'فشلت المزامنة السحابية');
                }
              }}
              disabled={isSeeding}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap active:scale-95 disabled:opacity-50"
            >
              {isSeeding ? 'جاري المزامنة...' : 'مزامنة وتثبيت الشجرة في السحابة'}
            </button>
          )}
        </div>

        {/* Admin Login Status Banner */}
        <div className="mb-6 p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isAdmin
                ? 'bg-sky-100 text-sky-800 border border-sky-300'
                : 'bg-amber-100 text-amber-800 border border-amber-300'
            }`}>
              {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                {isAdmin
                  ? `جلسة المدير نشطة (${currentUser?.email || 'saad'})`
                  : 'صلاحيات المدير مغلقة'}
              </span>
              <span className="text-[11px] text-slate-600">
                {isAdmin
                  ? 'لديك كامل الصلاحيات لإضافة، تعديل، وحذف السجلات وتنعكس سحابياً فوراً.'
                  : 'سجل الدخول بحساب Google أو كلمة المرور لإجراء التعديلات وحفظها سحابياً.'}
              </span>
            </div>
          </div>

          <div>
            {isAdmin ? (
              <button
                onClick={onLogout}
                className="px-3.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            ) : (
              <button
                onClick={onRequireLogin}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-all"
              >
                تسجيل الدخول (Google / saad)
              </button>
            )}
          </div>
        </div>

        {/* Toast Notification */}
        {notification && (
          <div
            className={`mb-6 p-3.5 rounded-2xl flex items-center gap-2.5 text-xs font-bold ${
              notification.type === 'success'
                ? 'bg-emerald-50 border border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border border-rose-300 text-rose-900'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
        )}

        {/* Action Grid */}
        <div className="space-y-6 text-xs md:text-sm">

          {/* Section 0 (Admin Only): Member Avatars via Firebase Storage */}
          {isAdmin && onUpdateMemberAvatar && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-sky-50/80 to-white border border-sky-200 space-y-3.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-sky-600" />
                  <span>إدارة الصور الشخصية للأفراد (Firebase Storage):</span>
                </h3>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                  ضغط تلقائي WebP · 300×300
                </span>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                اختر الفرد من القائمة لرفع أو تغيير صورته الشخصية من جهازك أو الجوال (تُضغط تلقائياً إلى ~20–40 كيلوبايت وتُحفظ في حقل <code className="font-mono text-sky-800 bg-sky-50 px-1 rounded">avatar_url</code> دون المساس بأي بيانات أخرى).
              </p>

              {/* Search + Select Member */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={avatarSearch}
                    onChange={(e) => setAvatarSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو اللقب أو الفرع..."
                    className="w-full bg-white border border-slate-300 rounded-xl pr-8 pl-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <select
                  value={selectedAvatarMemberId}
                  onChange={(e) => handleSelectAvatarMember(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                >
                  <option value="">-- اختر فرداً لإدارة صورته ({filteredMaleMembers.length}) --</option>
                  {filteredMaleMembers.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.avatar_url ? '🖼️ ' : ''}{m.full_name} {m.nickname ? `(${m.nickname})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selected Member Avatar Controls */}
              {selectedAvatarMember && (
                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden border border-sky-200 bg-sky-50/60 flex items-center justify-center shrink-0 relative">
                      {selectedAvatarMember.avatar_url && !previewImgError ? (
                        <img
                          src={selectedAvatarMember.avatar_url}
                          alt={selectedAvatarMember.full_name}
                          loading="lazy"
                          decoding="async"
                          onError={() => setPreviewImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-7 h-7 text-sky-600/60" />
                      )}
                      {(isAvatarUploading || isAvatarDeleting) && (
                        <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                          <Loader2 className="w-5 h-5 text-white animate-spin" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2 w-full">
                      <div>
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {selectedAvatarMember.full_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {selectedAvatarMember.branch} · الجيل {selectedAvatarMember.generation}
                        </div>
                      </div>

                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAdminAvatarFileChange}
                        disabled={isAvatarUploading || isAvatarDeleting}
                        className="hidden"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => avatarFileInputRef.current?.click()}
                          disabled={isAvatarUploading || isAvatarDeleting}
                          className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {isAvatarUploading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>جاري الضغط والرفع...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5" />
                              <span>{selectedAvatarMember.avatar_url ? 'تغيير الصورة من الجهاز' : 'رفع صورة من الجهاز'}</span>
                            </>
                          )}
                        </button>

                        {selectedAvatarMember.avatar_url && (
                          <button
                            type="button"
                            onClick={handleAdminAvatarDelete}
                            disabled={isAvatarUploading || isAvatarDeleting}
                            className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {isAvatarDeleting ? (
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
                    </div>
                  </div>

                  {/* Backup Manual URL Input */}
                  <div className="pt-2.5 border-t border-slate-100">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>أو إدخال رابط الصورة يدوياً (خيار احتياطي):</span>
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="url"
                        dir="ltr"
                        value={manualAvatarUrl}
                        onChange={(e) => setManualAvatarUrl(e.target.value)}
                        placeholder="https://example.com/avatar.webp"
                        className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500 text-left"
                      />
                      <button
                        type="button"
                        onClick={handleSaveManualAvatarUrl}
                        disabled={isSavingManualUrl || isAvatarUploading || isAvatarDeleting}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                      >
                        {isSavingManualUrl ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>حفظ الرابط</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 1: Backup & Exports */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-600" />
              <span>تصدير البيانات والنسخ الاحتياطي:</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Copy TypeScript Code for Permanent GitHub Project Sync */}
              <button
                onClick={() => {
                  if (onExportTypeScriptCode) {
                    const code = onExportTypeScriptCode();
                    navigator.clipboard.writeText(code);
                    showNotification('success', 'تم نسخ كود البيانات (TypeScript) بنجاح! الصقه هنا في محادثة المساعد لتحديث ملف المشروع فوراً.');
                  }
                }}
                className="p-4 rounded-2xl border border-emerald-300 hover:border-emerald-400 bg-emerald-50/50 text-right group transition-all shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800 mb-2 group-hover:scale-105 transition-transform">
                  <Copy className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-emerald-900 text-xs mb-1">1. نسخ كود البيانات للمشروع</h4>
                <p className="text-[11px] text-slate-600 leading-normal">
                  نسخ الكود ولصقه في المحادثة مع المساعد لتحديث ملف الكود المصدري قبل النشر إلى GitHub.
                </p>
              </button>

              {/* Download initialFamilyData.ts File */}
              <button
                onClick={() => {
                  exportTypeScriptFile(members);
                  showNotification('success', 'تم تنزيل ملف initialFamilyData.ts! يمكنك استبداله مباشرة في مجلد src/data/ في مستودع GitHub.');
                }}
                className="p-4 rounded-2xl border border-teal-300 hover:border-teal-400 bg-teal-50/50 text-right group transition-all shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-teal-100 border border-teal-300 flex items-center justify-center text-teal-800 mb-2 group-hover:scale-105 transition-transform">
                  <FileCode className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-teal-900 text-xs mb-1">2. تحميل ملف initialFamilyData.ts</h4>
                <p className="text-[11px] text-slate-600 leading-normal">
                  تحميل ملف الكود المصدري المحدث فوراً لرفعه واستبداله في GitHub.
                </p>
              </button>

              {/* Export JSON */}
              <button
                onClick={() => {
                  exportToJSON(members);
                  showNotification('success', 'تم تصدير ملف النسخة الاحتياطية JSON بنجاح.');
                }}
                className="p-4 rounded-2xl border border-slate-200 hover:border-slate-300 bg-white text-right group transition-all shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-700 mb-2 group-hover:scale-105 transition-transform">
                  <Database className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-slate-900 text-xs mb-1">نسخة احتياطية (JSON)</h4>
                <p className="text-[11px] text-slate-500 leading-normal">
                  حفظ نسخة كاملة من قاعدة بيانات الشجرة لاستعادتها لاحقاً.
                </p>
              </button>

              {/* Export CSV / Excel */}
              <button
                onClick={() => {
                  exportToCSV(members);
                  showNotification('success', 'تم تصدير ملف Excel/CSV المرمز باللغة العربية بنجاح.');
                }}
                className="p-4 rounded-2xl border border-slate-200 hover:border-slate-300 bg-white text-right group transition-all shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-700 mb-2 group-hover:scale-105 transition-transform">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-slate-900 text-xs mb-1">جداول إكسل (CSV)</h4>
                <p className="text-[11px] text-slate-500 leading-normal">
                  تصدير السجلات إلى جدول إكسل متوافق تماماً مع الحروف العربية.
                </p>
              </button>

              {/* Export Standard GEDCOM 5.5.1 (.ged) */}
              <button
                onClick={() => {
                  downloadGEDCOM(members);
                  showNotification(
                    'success',
                    `تم تصدير ملف الأنساب القياسي GEDCOM 5.5.1 (${members.length} فرداً · UTF-8) بنجاح!`
                  );
                }}
                className="p-4 rounded-2xl border border-sky-300 hover:border-sky-400 bg-sky-50/60 text-right group transition-all shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-800 mb-2 group-hover:scale-105 transition-transform">
                  <GitBranch className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sky-950 text-xs mb-1">
                  تصدير ملف أنساب قياسي (GEDCOM .ged)
                </h4>
                <p className="text-[11px] text-slate-600 leading-normal">
                  ملف GEDCOM 5.5.1 بترميز UTF-8 متوافق مع كافة برامج الأنساب العالمية.
                </p>
              </button>

              {/* Export Standalone HTML (GitHub Pages Ready) */}
              <button
                onClick={() => {
                  exportStandaloneHTML(members);
                  showNotification('success', 'تم تنزيل ملف index.html الجاهز للاستضافة على GitHub Pages بنجاح!');
                }}
                className="p-4 rounded-2xl border border-amber-300 hover:border-amber-400 bg-amber-50/50 text-right group transition-all shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 mb-2 group-hover:scale-105 transition-transform">
                  <Globe className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-amber-950 text-xs mb-1">صفحة GitHub Pages منفردة (index.html)</h4>
                <p className="text-[11px] text-slate-600 leading-normal">
                  ملف منفرد self-contained يحتوي على البيانات والتصميم للرفع المباشر.
                </p>
              </button>
            </div>
          </div>

          {/* Section 2: Import & Restore */}
          <div className="pt-2 border-t border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
              <Upload className="w-4 h-4 text-emerald-600" />
              <span>استيراد واستعادة البيانات:</span>
            </h3>

            {isAdmin ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Import JSON File */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs mb-1">استيراد ملف JSON احتياطي</h4>
                    <p className="text-[11px] text-slate-600 leading-normal mb-3">
                      ارفع ملف JSON محفوظاً مسبقاً لاستبدال أو تحديث قاعدة البيانات المحلية.
                    </p>
                  </div>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json"
                      onChange={handleFileUpload}
                      className="hidden"
                      id="jsonFileInput"
                    />
                    <label
                      htmlFor="jsonFileInput"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-emerald-800 cursor-pointer shadow-xs"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>اختيار ملف JSON من الجهاز</span>
                    </label>
                  </div>
                </div>

                {/* Reset to Seed Data */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs mb-1">استعادة الشجرة التراثية الأصلية</h4>
                    <p className="text-[11px] text-slate-600 leading-normal mb-3">
                      إعادة ضبط البيانات للأصل الموثق (5 أجيال كاملة من الجد المؤسس حسن بن محمد آل بوعينين).
                    </p>
                  </div>
                  <div>
                    {!confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 shadow-xs active:scale-95"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                        <span>إعادة ضبط للأصل التاريخي</span>
                      </button>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                        <p className="text-[11px] font-bold text-amber-950 leading-relaxed">
                          هل أنت متأكد من استعادة البيانات التراثية الأصلية لجميع الفروع؟
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleConfirmReset}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold active:scale-95"
                          >
                            نعم، تأكيد الاستعادة
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50/70 p-5 rounded-2xl border border-amber-300 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-amber-950 mb-0.5">
                      عمليات استيراد وتعديل قاعدة البيانات مقفلة
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      يقتصر استيراد الملفات واستعادة السجلات على مدير النظام (saad) فقط.
                    </p>
                  </div>
                </div>
                <button
                  onClick={onRequireLogin}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-amber-400 text-xs font-bold text-amber-900 shrink-0 shadow-xs"
                >
                  تسجيل الدخول لتفعيل الاستيراد
                </button>
              </div>
            )}
          </div>

          {/* Section 2.5: Multi-Device Sync & GitHub Export Clarification */}
          <div className="pt-2 border-t border-slate-200">
            <div className="bg-gradient-to-br from-amber-50/60 to-slate-50 p-5 rounded-2xl border border-amber-300 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs md:text-sm font-bold text-slate-900">
                    لماذا لا تنعكس الإضافات على GitHub بعد النشر من الإعدادات؟ وما هو الحل؟
                  </h3>
                  <span className="text-[11px] text-amber-800 font-bold">
                    توضيح تقني دقيق وطرق تثبيت البيانات في مستودع GitHub للأبد
                  </span>
                </div>
              </div>

              <div className="text-xs text-slate-700 space-y-3 leading-relaxed">
                <p>
                  عندما تضيف أو تعدل فرداً في واجهة الشجرة من متصفحك، فإن التطبيق يقوم بحفظه فوراً في <strong className="text-emerald-700">الذاكرة المحلية لمتصفحك فقط (Local Storage)</strong>. بينما ميزة <strong className="text-slate-900">نشر / تصدير المشروع إلى GitHub عبر الإعدادات</strong> تقوم برفع <strong className="text-amber-800">ملفات الكود المصدري للمشروع</strong> (الموجودة في الخادم)، وتحديداً الملف الرسمي: <code className="text-emerald-800 font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded">src/data/initialFamilyData.ts</code>.
                </p>

                <p className="text-slate-600">
                  ولأن المتصفح لا يستطيع الكتابة مباشرة في ملفات الكود المصدري لأسباب أمنية، فإن مستودع GitHub يظل محتفظاً بالبيانات الأصلية فقط ما لم يتم تحديث ذلك الملف.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* Action 1 */}
                  <div className="bg-white p-3.5 rounded-xl border border-emerald-300 space-y-2 shadow-xs">
                    <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>الحل الأسهل (التحديث عبر المساعد ثم النشر):</span>
                    </span>
                    <p className="text-[11px] text-slate-600">
                      1. اضغط على الزر الأخضر أعلاه <strong className="text-emerald-800 font-bold">"1. نسخ كود البيانات للمشروع"</strong>.<br />
                      2. الصق الكود هنا في المحادثة مع المساعد واطلب منه تثبيته.<br />
                      3. سيقوم المساعد بتحديث ملف <code className="text-emerald-800 font-mono text-[10px]">initialFamilyData.ts</code> فوراً.<br />
                      4. بعد ذلك، انشر المشروع لـ GitHub من الإعدادات وستجد جميع الإضافات معتمدة ودائمة لكل أفراد الأسرة!
                    </p>
                  </div>

                  {/* Action 2 */}
                  <div className="bg-white p-3.5 rounded-xl border border-teal-300 space-y-2 shadow-xs">
                    <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-teal-600" />
                      <span>الحل المباشر (تنزيل الملف ورفعه يدوياً لـ GitHub):</span>
                    </span>
                    <p className="text-[11px] text-slate-600">
                      1. اضغط على زر <strong className="text-teal-800 font-bold">"2. تحميل ملف initialFamilyData.ts"</strong> أعلاه.<br />
                      2. افتح مستودعك على GitHub، ثم ادخل المجلد <code className="text-teal-800 font-mono text-[10px]">src/data/</code>.<br />
                      3. اضغط <strong className="text-slate-900 font-bold">Add file ➔ Upload files</strong> واستبدل الملف بالملف الجديد الذي قمت بتنزيله.<br />
                      4. سيقوم GitHub Actions بنشر الموقع الجديد آلياً.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: GitHub Pages Deployment Quick Guide */}
          <div className="pt-2 border-t border-slate-200">
            <div className="bg-gradient-to-br from-emerald-50/60 to-slate-50 p-5 rounded-2xl border border-emerald-300 space-y-3">
              <h3 className="text-xs md:text-sm font-bold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-600" />
                <span>النشر التلقائي المباشر على GitHub Pages (CI/CD):</span>
              </h3>
              
              <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
                <p>
                  تم تجهيز المشروع بملف سير العمل التلقائي <code className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-emerald-800 font-mono">.github/workflows/deploy.yml</code> وضبط مسارات الحزم بنظام المسار النسبي <code className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-emerald-800 font-mono">base: './'</code>، بحيث يتم بناء ونشر أي تعديل تقوم به هنا تلقائياً فور مزامنتها مع مستودع GitHub الخاص بك.
                </p>

                <div className="bg-white p-3.5 rounded-xl border border-emerald-200 space-y-1.5 shadow-xs">
                  <span className="text-[11px] font-bold text-emerald-900 block">خطوة تفعيل النشر لمرة واحدة في مستودع GitHub:</span>
                  <ol className="list-decimal list-inside text-[11px] text-slate-600 space-y-1">
                    <li>افتح مستودع المشروع في حسابك على GitHub.</li>
                    <li>انتقل إلى التبويب: <code className="text-amber-800 font-mono">Settings</code> ➔ <code className="text-amber-800 font-mono">Pages</code>.</li>
                    <li>تحت قسم <code className="text-amber-800 font-mono">Build and deployment</code>، اختر في خانة <code className="text-emerald-800 font-mono">Source</code>: <strong className="text-slate-900 font-bold">GitHub Actions</strong>.</li>
                    <li>انتهى! ستتولى المنصة بناء ونشر الموقع تلقائياً عند كل مزامنة في غضون ثوانٍ.</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Footer Close */}
        <div className="pt-5 mt-6 pb-2 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[40px] px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors active:scale-95"
          >
            إغلاق النافذة
          </button>
        </div>
      </div>
    </div>
  );
};
