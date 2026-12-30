import React, { useState, useEffect, useRef } from 'react';
import { GalleryItem } from '../types/family';
import {
  CompressedGalleryImage,
  compressGalleryImageToWebP,
  formatFileSize
} from '../utils/galleryStorage';
import {
  X,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileImage,
  Sparkles
} from 'lucide-react';

interface GalleryFormModalProps {
  isOpen: boolean;
  editingItem: GalleryItem | null;
  onClose: () => void;
  onSaveNew: (
    params: {
      title: string;
      description: string;
      compressedImage: CompressedGalleryImage;
    },
    onProgress: (pct: number) => void
  ) => Promise<void>;
  onSaveEdit: (
    item: GalleryItem,
    params: {
      title: string;
      description: string;
      newCompressedImage?: CompressedGalleryImage | null;
    },
    onProgress: (pct: number) => void
  ) => Promise<void>;
}

export const GalleryFormModal: React.FC<GalleryFormModalProps> = ({
  isOpen,
  editingItem,
  onClose,
  onSaveNew,
  onSaveEdit
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [compressed, setCompressed] = useState<CompressedGalleryImage | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const isEditing = Boolean(editingItem);

  const revokePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setTitle(editingItem?.title || '');
    setDescription(editingItem?.description || '');
    setCompressed(null);
    setUploadProgress(0);
    setErrorMessage('');
    setIsCompressing(false);
    setIsSaving(false);
    revokePreview();
  }, [isOpen, editingItem]);

  useEffect(() => {
    return () => {
      revokePreview();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage('');
    setIsCompressing(true);
    try {
      const result = await compressGalleryImageToWebP(file, 1600, 0.80);
      revokePreview();
      previewUrlRef.current = result.previewUrl;
      setCompressed(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذّر معالجة الصورة المختارة.'
      );
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMessage('يرجى كتابة عنوان الوثيقة أو الصورة.');
      return;
    }

    if (!isEditing && !compressed) {
      setErrorMessage('يرجى اختيار صورة الوثيقة أولاً ليتم ضغطها ورفعها.');
      return;
    }

    setIsSaving(true);
    setUploadProgress(0);
    try {
      if (isEditing && editingItem) {
        await onSaveEdit(
          editingItem,
          {
            title: cleanTitle,
            description: description.trim(),
            newCompressedImage: compressed
          },
          (pct) => setUploadProgress(pct)
        );
      } else if (compressed) {
        await onSaveNew(
          {
            title: cleanTitle,
            description: description.trim(),
            compressedImage: compressed
          },
          (pct) => setUploadProgress(pct)
        );
      }
      revokePreview();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء الحفظ.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const activePreviewUrl = compressed?.previewUrl || editingItem?.imageUrl || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gallery-form-title"
        className="animate-apple-modal relative w-full max-w-xl max-h-[94dvh] overflow-y-auto overflow-x-hidden app-scroll-area bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe border border-slate-200 shadow-2xl text-right"
      >
        {/* Mobile Drag Handle */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Close Button */}
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          aria-label="إغلاق النافذة"
          className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 transition-colors disabled:opacity-40"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-[#2D4739]/10 border border-[#2D4739]/20 flex items-center justify-center text-[#2D4739] shrink-0">
            <FileImage className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 id="gallery-form-title" className="text-lg font-extrabold text-[#2D4739]">
              {isEditing ? 'تعديل وثيقة / صورة' : 'إضافة وثيقة أو صورة جديدة'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              يتم ضغط الصورة تلقائياً بصيغة WebP (حتى 1600px) للحفاظ على الوضوح وسرعة التصفح
            </p>
          </div>
        </div>

        {/* Error Alert (Shows real Firebase error.code & error.message) */}
        {errorMessage && (
          <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-xs sm:text-sm text-rose-800 font-semibold flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span dir="auto" className="break-words select-text leading-relaxed">
              {errorMessage}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* File Upload & Automatic Client-Side WebP Compression */}
          <div>
            <label className="block text-xs sm:text-sm font-bold text-slate-800 mb-1.5">
              {isEditing ? 'صورة الوثيقة (اختياري لاستبدال الصورة الحالية):' : 'صورة الوثيقة أو الصورة العائلية:'}
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelected}
              className="hidden"
            />

            {activePreviewUrl ? (
              <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
                <div className="relative aspect-[16/10] w-full bg-slate-100 flex items-center justify-center overflow-hidden">
                  <img
                    src={activePreviewUrl}
                    alt="معاينة الوثيقة"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                  {isCompressing && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-[#2D4739]">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <span className="text-xs font-bold">جاري ضغط الصورة إلى WebP...</span>
                    </div>
                  )}
                </div>

                {/* Before / After Compression Size Report for Admin */}
                {compressed && (
                  <div className="p-3 bg-[#2D4739]/[0.05] border-t border-[#2D4739]/15 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-[#2D4739] font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>تم الضغط بنجاح ({compressed.extension.toUpperCase()})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 font-semibold tabular-nums">
                      <span>
                        قبل: <strong className="text-slate-900">{formatFileSize(compressed.originalSizeBytes)}</strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-300">←</span>
                      <span>
                        بعد: <strong className="text-[#2D4739]">{formatFileSize(compressed.compressedSizeBytes)}</strong>
                      </span>
                      {compressed.savedPercent > 0 && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-[#7D3C4E] font-bold">
                            توفير {compressed.savedPercent}%
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500 font-mono text-[11px]">
                        {compressed.width}×{compressed.height}
                      </span>
                    </div>
                  </div>
                )}

                <div className="p-2.5 bg-white border-t border-slate-200 flex items-center justify-end">
                  <button
                    type="button"
                    disabled={isCompressing || isSaving}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] sm:min-h-[36px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors active:scale-95"
                  >
                    <Upload className="w-4 h-4 text-[#2D4739]" />
                    <span>تغيير الصورة</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isCompressing || isSaving}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[150px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#2D4739]/60 bg-slate-50/70 hover:bg-[#2D4739]/[0.03] p-6 flex flex-col items-center justify-center gap-2.5 text-center transition-all active:scale-[0.99]"
              >
                {isCompressing ? (
                  <>
                    <Loader2 className="w-7 h-7 text-[#2D4739] animate-spin" />
                    <span className="text-sm font-bold text-[#2D4739]">
                      جاري تحويل الصورة وضغطها تلقائياً إلى WebP...
                    </span>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-2xl bg-[#2D4739]/10 text-[#2D4739] flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="block text-sm font-extrabold text-slate-900">
                        اضغط لاختيار وثيقة أو صورة من جهازك
                      </span>
                      <span className="block text-xs text-slate-500 mt-1">
                        JPG · PNG · WebP — سيتم ضغطها تلقائياً قبل الرفع للحفاظ على الدقة وتقليل الحجم
                      </span>
                    </div>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Title Field */}
          <div>
            <label
              htmlFor="gallery-item-title"
              className="block text-xs sm:text-sm font-bold text-slate-800 mb-1.5"
            >
              عنوان الوثيقة أو الصورة <span className="text-[#7D3C4E]">*</span>
            </label>
            <input
              id="gallery-item-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: وثيقة مبايعة قديمة لعام 1354 هـ أو صورة جماعية للأسرة"
              className="w-full min-h-[46px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#2D4739] focus:ring-2 focus:ring-[#2D4739]/15 transition-all"
            />
          </div>

          {/* Description Field */}
          <div>
            <label
              htmlFor="gallery-item-description"
              className="block text-xs sm:text-sm font-bold text-slate-800 mb-1.5"
            >
              الشرح والتفاصيل الكاملة (تظهر عند فتح الصورة)
            </label>
            <textarea
              id="gallery-item-description"
              rows={4}
              maxLength={3000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اكتب نبذة تاريخية عن الوثيقة أو أسماء الحاضرين في الصورة وتاريخها ومكانها..."
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#2D4739] focus:ring-2 focus:ring-[#2D4739]/15 transition-all leading-relaxed resize-y"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#7D3C4E]" />
                <span>الوضوح الكامل للنصوص يظهر عند النقر للتكبير</span>
              </span>
              <span>{description.length} / 3000</span>
            </div>
          </div>

          {/* Upload Progress Bar */}
          {isSaving && (
            <div className="space-y-1.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between text-xs font-bold text-[#2D4739] tabular-nums">
                <span>{compressed ? 'جاري رفع الوثيقة المضغوطة وحفظها...' : 'جاري حفظ التعديلات...'}</span>
                <span>{compressed ? `${uploadProgress}%` : '...'}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#2D4739] transition-all duration-150 rounded-full"
                  style={{ width: `${compressed ? Math.max(8, uploadProgress) : 65}%` }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[46px] sm:min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition-colors active:scale-95 disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSaving || isCompressing}
              className="min-h-[46px] sm:min-h-[42px] px-6 py-2.5 rounded-xl bg-[#2D4739] hover:bg-[#23382d] text-white text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-55"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري الحفظ...</span>
                </>
              ) : (
                <span>{isEditing ? 'حفظ التعديلات' : 'رفع وحفظ الوثيقة'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
