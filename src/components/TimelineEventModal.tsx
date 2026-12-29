import React, { useEffect, useState } from 'react';
import {
  HistoricalEventCategory,
  HistoricalTimelineEvent,
  HistoricalTimelineEventInput,
  TimelineCalendarType
} from '../types/family';
import {
  X,
  Landmark,
  Compass,
  Star,
  Calendar,
  MapPin,
  FileText,
  Save,
  Loader2,
  AlertCircle
} from 'lucide-react';

interface TimelineEventModalProps {
  isOpen: boolean;
  editingEvent: HistoricalTimelineEvent | null;
  onClose: () => void;
  onSave: (input: HistoricalTimelineEventInput, editingId?: string) => Promise<void>;
}

const CATEGORY_OPTIONS: Array<{
  value: HistoricalEventCategory;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: 'historical',
    label: 'حدث تاريخي',
    hint: 'وقائع ومواقف',
    Icon: Landmark
  },
  {
    value: 'migration',
    label: 'هجرة وانتقال',
    hint: 'ترحال واستقرار',
    Icon: Compass
  },
  {
    value: 'milestone',
    label: 'محطة فارقة',
    hint: 'إنجاز أو تأسيس',
    Icon: Star
  }
];

export const TimelineEventModal: React.FC<TimelineEventModalProps> = ({
  isOpen,
  editingEvent,
  onClose,
  onSave
}) => {
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('');
  const [calendarType, setCalendarType] = useState<TimelineCalendarType>('hijri');
  const [dateLabel, setDateLabel] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<HistoricalEventCategory>('historical');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingEvent) {
      setTitle(editingEvent.title || '');
      setYear(String(editingEvent.year ?? ''));
      setCalendarType(editingEvent.calendarType === 'gregorian' ? 'gregorian' : 'hijri');
      setDateLabel(editingEvent.dateLabel || '');
      setLocation(editingEvent.location || '');
      setCategory(editingEvent.category || 'historical');
      setDescription(editingEvent.description || '');
    } else {
      setTitle('');
      setYear('');
      setCalendarType('hijri');
      setDateLabel('');
      setLocation('');
      setCategory('historical');
      setDescription('');
    }
    setErrorMsg(null);
    setIsSubmitting(false);
  }, [isOpen, editingEvent]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const isEditMode = Boolean(editingEvent);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedTitle = title.trim();
    const trimmedYear = year.trim();

    if (!trimmedTitle) {
      setErrorMsg('يرجى إدخال عنوان الحدث التاريخي.');
      return;
    }
    if (!trimmedYear) {
      setErrorMsg('يرجى إدخال سنة الحدث (مثل 1340 أو 1922).');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          title: trimmedTitle,
          year: trimmedYear,
          calendarType,
          dateLabel: dateLabel.trim(),
          location: location.trim(),
          category,
          description: description.trim()
        },
        editingEvent?.id
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ الحدث.';
      setErrorMsg(msg);
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="timeline-event-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] animate-in fade-in duration-150"
      />

      {/* Mobile Bottom Sheet / Desktop Centered Modal */}
      <div className="relative z-10 w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111c2e] border border-[#E6DFD1] dark:border-slate-700/80 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200">
        {/* Top Warm Gold Accent Hairline */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-l from-[#B5893D] via-[#D4AF6A] to-[#2D4739] shrink-0"
        />

        {/* Mobile Drag Handle */}
        <div aria-hidden="true" className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#EFECE4] dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#C5A467]/15 dark:bg-amber-500/15 border border-[#C5A467]/35 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-[#9A7434] dark:text-amber-300" />
            </span>
            <div className="min-w-0">
              <h2
                id="timeline-event-modal-title"
                className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate"
              >
                {isEditMode ? 'تعديل حدث تاريخي' : 'إضافة حدث تاريخي جديد'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                يُدمج تلقائياً في الخط الزمني للأجيال
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Event Title */}
          <div>
            <label
              htmlFor="timeline-event-title"
              className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              عنوان الحدث <span className="text-rose-600">*</span>
            </label>
            <input
              id="timeline-event-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: الهجرة إلى الجبيل، وقعة الغارية..."
              className="w-full min-h-[46px] rounded-xl bg-[#FAF9F5] dark:bg-slate-800/90 border border-[#DFD7C8] dark:border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#9A7434] focus:bg-white dark:focus:bg-slate-800 transition-colors"
            />
          </div>

          {/* Year & Calendar Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="timeline-event-year"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                السنة <span className="text-rose-600">*</span>
              </label>
              <div className="relative flex items-center">
                <Calendar
                  aria-hidden="true"
                  className="w-4 h-4 text-[#9A7434] dark:text-amber-300 absolute right-3.5 pointer-events-none"
                />
                <input
                  id="timeline-event-year"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={40}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder={calendarType === 'hijri' ? 'مثال: 1340' : 'مثال: 1922'}
                  className="w-full min-h-[46px] rounded-xl bg-[#FAF9F5] dark:bg-slate-800/90 border border-[#DFD7C8] dark:border-slate-700 pr-10 pl-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-slate-100 placeholder-slate-400 tabular-nums focus:outline-none focus:border-[#9A7434] focus:bg-white dark:focus:bg-slate-800 transition-colors"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                نوع التقويم <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F5F2EB] dark:bg-slate-800/90 border border-[#E6DFD1] dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setCalendarType('hijri')}
                  className={`min-h-[38px] rounded-lg text-xs font-bold transition-all ${
                    calendarType === 'hijri'
                      ? 'bg-[#9A7434] text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
                  }`}
                >
                  هجري (هـ)
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarType('gregorian')}
                  className={`min-h-[38px] rounded-lg text-xs font-bold transition-all ${
                    calendarType === 'gregorian'
                      ? 'bg-[#2D4739] text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
                  }`}
                >
                  ميلادي (م)
                </button>
              </div>
            </div>
          </div>

          {/* Category Selector */}
          <div>
            <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              تصنيف الحدث
            </span>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORY_OPTIONS.map(({ value, label, hint, Icon }) => {
                const isSelected = category === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCategory(value)}
                    className={`min-h-[64px] p-2 rounded-xl border text-center flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.98] ${
                      isSelected
                        ? 'bg-[#FAF3E3] dark:bg-amber-500/15 border-[#B5893D] text-[#7A5921] dark:text-amber-200 shadow-xs'
                        : 'bg-[#FAF9F5] dark:bg-slate-800/70 border-[#E6DFD1] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#C5A467]/60'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#9A7434] dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    />
                    <span className="text-[11px] sm:text-xs font-bold leading-tight whitespace-nowrap">
                      {label}
                    </span>
                    <span className="text-[9.5px] opacity-75 leading-none hidden sm:inline">
                      {hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Date Label & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="timeline-event-datelabel"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                تاريخ دقيق <span className="text-slate-400 font-medium">(اختياري)</span>
              </label>
              <input
                id="timeline-event-datelabel"
                type="text"
                maxLength={100}
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                placeholder="مثال: ربيع الأول 1350 هـ"
                className="w-full min-h-[44px] rounded-xl bg-[#FAF9F5] dark:bg-slate-800/90 border border-[#DFD7C8] dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#9A7434] focus:bg-white dark:focus:bg-slate-800 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="timeline-event-location"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                المكان <span className="text-slate-400 font-medium">(اختياري)</span>
              </label>
              <div className="relative flex items-center">
                <MapPin
                  aria-hidden="true"
                  className="w-4 h-4 text-[#9A7434] dark:text-amber-300 absolute right-3.5 pointer-events-none"
                />
                <input
                  id="timeline-event-location"
                  type="text"
                  maxLength={150}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="مثال: الجبيل، الغارية..."
                  className="w-full min-h-[44px] rounded-xl bg-[#FAF9F5] dark:bg-slate-800/90 border border-[#DFD7C8] dark:border-slate-700 pr-10 pl-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#9A7434] focus:bg-white dark:focus:bg-slate-800 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="timeline-event-desc"
              className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              وصف مختصر للحدث وعلاقته بالأسرة
            </label>
            <div className="relative">
              <FileText
                aria-hidden="true"
                className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none"
              />
              <textarea
                id="timeline-event-desc"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="نبذة تاريخية موجزة توثّق هذا الحدث وأثره على أسرة البوحسون..."
                className="w-full rounded-xl bg-[#FAF9F5] dark:bg-slate-800/90 border border-[#DFD7C8] dark:border-slate-700 pr-10 pl-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 leading-relaxed focus:outline-none focus:border-[#9A7434] focus:bg-white dark:focus:bg-slate-800 transition-colors resize-y"
              />
            </div>
          </div>

          {/* Sticky Footer Actions inside Form */}
          <div className="flex items-center gap-2.5 pt-2 pb-safe">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#2D4739] hover:bg-[#23392D] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>جارٍ الحفظ...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{isEditMode ? 'حفظ التعديلات' : 'إضافة للخط الزمني'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
