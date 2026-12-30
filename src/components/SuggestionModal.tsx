import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FamilyMember } from '../types/family';
import {
  X,
  MessageSquarePlus,
  Baby,
  Edit3,
  BookOpen,
  Send,
  Copy,
  Check,
  User,
  Hash
} from 'lucide-react';

export type SuggestionType = 'add_child' | 'edit_info' | 'add_bio';

interface SuggestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetMember?: FamilyMember | null;
}

const REQUEST_TYPES: {
  id: SuggestionType;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'add_child',
    label: 'إضافة مولود / ابن جديد',
    desc: 'إدراج ابن أو ابنة جديدة في الشجرة',
    icon: Baby
  },
  {
    id: 'edit_info',
    label: 'تعديل اسم أو بيانات',
    desc: 'تصحيح اسم، تاريخ، أو حالة',
    icon: Edit3
  },
  {
    id: 'add_bio',
    label: 'إضافة نبذة أو سيرة',
    desc: 'إثراء السجل بسيرة أو ملاحظات',
    icon: BookOpen
  }
];

export const SuggestionModal: React.FC<SuggestionModalProps> = ({
  isOpen,
  onClose,
  targetMember
}) => {
  const [requestType, setRequestType] = useState<SuggestionType>('add_child');
  const [subjectName, setSubjectName] = useState('');
  const [submitterName, setSubmitterName] = useState('');
  const [details, setDetails] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSubjectName(targetMember?.full_name || '');
      setDetails('');
      setCopied(false);
      setRequestType(targetMember ? 'edit_info' : 'add_child');
    } else if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [isOpen, targetMember]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const requestTypeLabel =
    REQUEST_TYPES.find((t) => t.id === requestType)?.label || 'طلب تحديث بيانات';

  const formattedMessage = useMemo(() => {
    const lines: string[] = [
      '🌿 *طلب تحديث بيانات - مشجرة البوحسون التفاعلية*',
      '─────────────────────',
      `📌 *نوع الطلب:* ${requestTypeLabel}`,
    ];

    if (subjectName.trim()) {
      lines.push(`👤 *الفرد المعني / الأب:* ${subjectName.trim()}`);
    }
    if (targetMember?.id) {
      lines.push(`🆔 *المعرّف (ID):* ${targetMember.id}`);
      if (typeof window !== 'undefined') {
        const directLink = `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(
          targetMember.id
        )}`;
        lines.push(`🔗 *رابط السجل:* ${directLink}`);
      }
    }
    if (submitterName.trim()) {
      lines.push(`✍️ *مقدم الطلب:* ${submitterName.trim()}`);
    }
    lines.push(
      `📝 *التفاصيل المطلوبة:*\n${details.trim() || '(يرجى كتابة التفاصيل هنا)'}`
    );
    lines.push('─────────────────────');
    lines.push('مرسل من تطبيق مشجرة البوحسون التفاعلية');
    return lines.join('\n');
  }, [requestTypeLabel, subjectName, targetMember, submitterName, details]);

  if (!isOpen) return null;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(formattedMessage)}`;

  const scheduleResetCopied = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 2600);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedMessage);
      setCopied(true);
      scheduleResetCopied();
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = formattedMessage;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      scheduleResetCopied();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        className="animate-apple-modal relative w-full max-w-xl max-h-[92dvh] overflow-y-auto overflow-x-hidden app-scroll-area bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 md:p-7 pb-safe border border-slate-200 shadow-2xl text-right"
      >
        {/* Mobile Drag Handle */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق النافذة"
          className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-200">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <MessageSquarePlus className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              طلب إضافة أو تعديل بيانات
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
              جهّز طلبك وأرسله مباشرة عبر واتساب لمشرف الشجرة لاعتماده وتوثيقه
            </p>
          </div>
        </div>

        {/* Auto-filled Member Context Banner */}
        {targetMember && (
          <div className="mb-4 p-3 rounded-2xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-sky-900">
              <User className="w-4 h-4 text-sky-600 shrink-0" />
              <span>السجل المختار: {targetMember.full_name}</span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white border border-sky-200 text-slate-600">
              <Hash className="w-3 h-3 text-sky-600" />
              <span>{targetMember.id}</span>
            </span>
          </div>
        )}

        <div className="space-y-4">
          {/* 1. Request Type */}
          <div>
            <label className="block text-xs font-extrabold text-slate-800 mb-2">
              1. نوع الطلب:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {REQUEST_TYPES.map((type) => {
                const Icon = type.icon;
                const active = requestType === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setRequestType(type.id)}
                    className={`p-3 rounded-2xl border text-right transition-all flex sm:flex-col items-center sm:items-start gap-2.5 sm:gap-1.5 ${
                      active
                        ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">
                        {type.label}
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-0.5">
                        {type.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Target Person / Parent Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {requestType === 'add_child' ? 'اسم الأب / الفرع:' : 'اسم الفرد المعني:'}
              </label>
              <input
                type="text"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="مثال: سعد بن محمد البوحسون"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                اسمك (مقدم الطلب):
              </label>
              <input
                type="text"
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
                placeholder="اختياري — للتواصل عند الحاجة"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>

          {/* 3. Details */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              تفاصيل الإضافة أو التعديل المطلوب:
            </label>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={
                requestType === 'add_child'
                  ? 'اكتب اسم المولود/الابن، الجنس، سنة الميلاد، واسم والده الكامل...'
                  : requestType === 'edit_info'
                  ? 'وضح التعديل المطلوب بدقة (تصحيح الاسم، تاريخ الميلاد أو الوفاة، الفرع)...'
                  : 'اكتب النبذة التاريخية أو السيرة الذاتية المراد إضافتها...'
              }
              className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white resize-none leading-relaxed"
            />
          </div>

          {/* 4. Live Structured Message Preview */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5">
            <span className="block text-[11px] font-bold text-slate-500 mb-1.5">
              معاينة الرسالة المنسقة للإدارة:
            </span>
            <pre className="text-[11px] sm:text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-y-auto">
              {formattedMessage}
            </pre>
          </div>

          {/* 5. Actions: WhatsApp Direct Send + Copy */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all active:scale-[0.99]"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>إرسال عبر واتساب للإدارة</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className={`min-h-[46px] px-4 py-2.5 rounded-2xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                copied
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'تم نسخ الرسالة ✓' : 'نسخ الرسالة'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
