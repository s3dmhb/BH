import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { GalleryItem } from '../types/family';
import { useGalleryItems } from '../hooks/useGalleryItems';
import { GalleryLightboxModal } from './GalleryLightboxModal';
import { GalleryFormModal } from './GalleryFormModal';
import { matchesArabic } from '../utils/arabicUtils';
import {
  Images,
  Plus,
  Search,
  X,
  Edit3,
  Trash2,
  FileImage,
  AlertCircle,
  Loader2,
  ShieldAlert
} from 'lucide-react';

interface GalleryViewProps {
  isAdmin: boolean;
}

interface GalleryCardProps {
  item: GalleryItem;
  index: number;
  isAdmin: boolean;
  onOpen: (index: number) => void;
  onEdit: (item: GalleryItem) => void;
  onDelete: (item: GalleryItem) => void;
}

const GalleryCard: React.FC<GalleryCardProps> = React.memo(({
  item,
  index,
  isAdmin,
  onOpen,
  onEdit,
  onDelete
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="group relative bg-white rounded-2xl border border-slate-200/90 hover:border-[#2D4739]/35 shadow-xs hover:shadow-md overflow-hidden transition-all duration-200 flex flex-col">
      {/* Clickable Card Body: Thumbnail + Document Title ONLY */}
      <button
        type="button"
        onClick={() => onOpen(index)}
        className="w-full text-right flex flex-col flex-1 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
      >
        <div className="relative aspect-[4/3] w-full bg-slate-50 overflow-hidden border-b border-slate-100">
          {!imgError && item.imageUrl ? (
            <img
              src={item.imageUrl}
              alt={item.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-50 to-slate-100 text-slate-400 p-4">
              <FileImage className="w-8 h-8 text-[#2D4739]/40" />
              <span className="text-[11px] font-semibold text-slate-500 text-center line-clamp-1">
                {item.title}
              </span>
            </div>
          )}
        </div>

        {/* Clean Title-Only Footer in Cairo Font */}
        <div className="px-3 py-3 sm:px-3.5 sm:py-3.5 flex-1 flex items-center">
          <h3 className="text-sm sm:text-[15px] font-bold text-[#2D4739] group-hover:text-[#1e3127] leading-snug line-clamp-2 break-words">
            {item.title}
          </h3>
        </div>
      </button>

      {/* Admin-Only Quick Edit / Delete Controls (Strictly Hidden for Visitors) */}
      {isAdmin && (
        <div className="absolute top-2 left-2 flex items-center gap-1.5 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(item);
            }}
            aria-label={`تعديل ${item.title}`}
            title="تعديل الوثيقة"
            className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl bg-white/95 hover:bg-white text-[#2D4739] border border-slate-200 shadow-sm flex items-center justify-center transition-all active:scale-95"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item);
            }}
            aria-label={`حذف ${item.title}`}
            title="حذف الوثيقة"
            className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl bg-white/95 hover:bg-[#7D3C4E] text-[#7D3C4E] hover:text-white border border-[#7D3C4E]/25 shadow-sm flex items-center justify-center transition-all active:scale-95"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </article>
  );
});

GalleryCard.displayName = 'GalleryCard';

export const GalleryView: React.FC<GalleryViewProps> = React.memo(({ isAdmin }) => {
  const {
    items,
    isLoading,
    error,
    addGalleryItem,
    updateGalleryItem,
    deleteGalleryItem
  } = useGalleryItems(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<GalleryItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return items;
    return items.filter(
      (it) => matchesArabic(it.title, q) || matchesArabic(it.description, q)
    );
  }, [items, searchQuery]);

  // Immediately clear any open admin modals/dialogs when logging out (no reload needed)
  useEffect(() => {
    if (!isAdmin) {
      setIsFormOpen(false);
      setEditingItem(null);
      setDeletingItem(null);
      setDeleteError('');
    }
  }, [isAdmin]);

  // Close delete confirmation dialog on Escape key
  useEffect(() => {
    if (!deletingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        setDeletingItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deletingItem, isDeleting]);

  const handleOpenLightbox = useCallback((idx: number) => {
    setLightboxIndex(idx);
  }, []);

  const handleOpenAdd = useCallback(() => {
    if (!isAdmin) return;
    setEditingItem(null);
    setIsFormOpen(true);
  }, [isAdmin]);

  const handleOpenEdit = useCallback((item: GalleryItem) => {
    if (!isAdmin) return;
    setLightboxIndex(null);
    setEditingItem(item);
    setIsFormOpen(true);
  }, [isAdmin]);

  const handleRequestDelete = useCallback((item: GalleryItem) => {
    if (!isAdmin) return;
    setDeleteError('');
    setDeletingItem(item);
  }, [isAdmin]);

  const handleConfirmDelete = async () => {
    if (!isAdmin || !deletingItem) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteGalleryItem(deletingItem);
      setDeletingItem(null);
      setLightboxIndex(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'تعذّر حذف الوثيقة حالياً.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div dir="rtl" className="w-full bg-white min-h-full">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-10 sm:pb-12 space-y-6">
        {/* Clean Editorial Page Header */}
        <header
          className={`pb-5 border-b border-slate-200/90 ${
            isAdmin
              ? 'flex flex-col sm:flex-row sm:items-end justify-between gap-4'
              : 'block'
          }`}
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#2D4739]/10 border border-[#2D4739]/15 flex items-center justify-center text-[#2D4739] shrink-0">
                <Images className="w-5 h-5" />
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold text-[#2D4739] tracking-tight">
                معرض الوثائق والصور
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              أرشيف الوثائق التاريخية والصور التراثية لعائلة البوحسون
              {!isLoading && items.length > 0 && (
                <>
                  <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
                  <span className="font-bold text-[#7D3C4E] tabular-nums">
                    {items.length} {items.length === 1 ? 'وثيقة' : items.length === 2 ? 'وثيقتان' : items.length <= 10 ? 'وثائق' : 'وثيقة'}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Admin-Only Add Document Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="min-h-[46px] sm:min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2D4739] hover:bg-[#23382d] text-white text-sm font-bold shadow-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>إضافة وثيقة / صورة</span>
            </button>
          )}
        </header>

        {/* Quiet Search Bar (Shown when gallery has multiple items) */}
        {!isLoading && items.length > 1 && (
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#2D4739] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في عناوين وتفاصيل الوثائق..."
              className="w-full min-h-[46px] sm:min-h-[42px] bg-slate-50/80 focus:bg-white border border-slate-200 focus:border-[#2D4739] rounded-xl pr-10 pl-10 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2D4739]/15 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setSearchQuery('')}
                className="absolute left-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Loading Skeleton State */}
        {isLoading && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-3.5 space-y-2">
                  <div className="h-4 bg-slate-100 rounded-md w-4/5" />
                  <div className="h-3.5 bg-slate-100 rounded-md w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!isLoading && error && (
          <div className="max-w-lg mx-auto py-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">تعذّر تحميل المعرض</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{error}</p>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && items.length === 0 && (
          <div className="max-w-md mx-auto py-16 px-4 text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-[#2D4739]/[0.07] border border-[#2D4739]/15 text-[#2D4739] flex items-center justify-center mx-auto">
              <Images className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#2D4739]">
                معرض الوثائق والصور قيد الإثراء
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isAdmin
                  ? 'لم تُضف أي وثائق أو صور بعد. ابدأ برفع أول وثيقة تاريخية أو صورة عائلية الآن.'
                  : 'سيتم عرض الوثائق التاريخية والصور التراثية لعائلة البوحسون هنا فور إضافتها من قِبل إدارة المشجرة.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#2D4739] hover:bg-[#23382d] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة أول وثيقة / صورة</span>
              </button>
            )}
          </div>
        )}

        {/* No Search Match State */}
        {!isLoading && !error && items.length > 0 && filteredItems.length === 0 && (
          <div className="max-w-md mx-auto py-12 text-center space-y-3">
            <p className="text-sm font-bold text-slate-700">
              لا توجد وثائق مطابقة لعبارة البحث «{searchQuery}»
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
            >
              عرض جميع الوثائق
            </button>
          </div>
        )}

        {/* Responsive Gallery Grid (2 columns mobile, 3 tablet, 4 desktop) */}
        {!isLoading && !error && filteredItems.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {filteredItems.map((item, idx) => (
              <GalleryCard
                key={item.id}
                item={item}
                index={idx}
                isAdmin={isAdmin}
                onOpen={handleOpenLightbox}
                onEdit={handleOpenEdit}
                onDelete={handleRequestDelete}
              />
            ))}
          </div>
        )}
      </div>

      {/* Fullscreen Interactive Zoom / Pinch-to-Zoom Lightbox */}
      {lightboxIndex !== null && filteredItems[lightboxIndex] && (
        <GalleryLightboxModal
          items={filteredItems}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChangeIndex={(nextIdx) => setLightboxIndex(nextIdx)}
          isAdmin={isAdmin}
          onEditItem={isAdmin ? handleOpenEdit : undefined}
          onRequestDeleteItem={isAdmin ? handleRequestDelete : undefined}
        />
      )}

      {/* Admin-Only Add / Edit Document Modal with Automatic WebP Compression */}
      {isAdmin && (
        <GalleryFormModal
          isOpen={isFormOpen}
          editingItem={editingItem}
          onClose={() => {
            setIsFormOpen(false);
            setEditingItem(null);
          }}
          onSaveNew={addGalleryItem}
          onSaveEdit={updateGalleryItem}
        />
      )}

      {/* Admin-Only Delete Confirmation Dialog (Deletes both Storage file & Firestore document) */}
      {isAdmin && deletingItem && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) {
              setDeletingItem(null);
            }
          }}
        >
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            className="animate-apple-modal w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe border border-slate-200 shadow-2xl text-right space-y-4"
          >
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />

            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#7D3C4E]/10 border border-[#7D3C4E]/20 text-[#7D3C4E] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">
                  تأكيد حذف الوثيقة نهائياً
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  هل أنت متأكد من حذف <strong className="text-slate-900">«{deletingItem.title}»</strong>؟ سيتم حذف ملف الصورة من التخزين السحابي وحذف السجل من قاعدة البيانات نهائياً.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingItem(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition-colors disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#7D3C4E] hover:bg-[#693141] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-55"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>نعم، حذف الوثيقة</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

GalleryView.displayName = 'GalleryView';
