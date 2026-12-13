import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'toolbar' | 'menu-item';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'toolbar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop native install prompt
  if (isInstallable) {
    if (variant === 'menu-item') {
      return (
        <button
          type="button"
          role="menuitem"
          onClick={install}
          className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors text-right"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Download className="w-4 h-4 text-sky-600 shrink-0" />
            <span className="truncate">تثبيت التطبيق على الجهاز</span>
          </span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white text-sky-700 border border-sky-200 shrink-0">
            PWA
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        title="تثبيت تطبيق شجرة عائلة البوحسون على جهازك للعمل السريع وبدون إنترنت"
        className="p-2 sm:px-2.5 sm:py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-xl flex items-center gap-1.5 transition-all active:scale-95"
      >
        <Download className="w-4 h-4 text-sky-600 shrink-0" />
        <span className="hidden 2xl:inline whitespace-nowrap">تثبيت التطبيق</span>
      </button>
    );
  }

  // iOS Safari guided install instructions (WebKit doesn't fire beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        {variant === 'menu-item' ? (
          <button
            type="button"
            role="menuitem"
            onClick={() => setShowIOSGuide(true)}
            className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors text-right"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="truncate">تثبيت التطبيق على آيفون</span>
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white text-sky-700 border border-sky-200 shrink-0">
              iOS
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            title="إضافة التطبيق للشاشة الرئيسية على آيفون / آيباد"
            className="p-2 sm:px-2.5 sm:py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-xl flex items-center gap-1.5 transition-all active:scale-95"
          >
            <Smartphone className="w-4 h-4 text-sky-600 shrink-0" />
            <span className="hidden 2xl:inline whitespace-nowrap">تثبيت على iOS</span>
          </button>
        )}

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="animate-apple-modal relative w-full max-w-sm rounded-3xl bg-white/95 backdrop-blur-2xl border border-slate-200 shadow-2xl p-6 text-right">
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="إغلاق"
                className="absolute top-4 left-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2.5 mb-3">
                <span className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    تثبيت التطبيق على آيفون / آيباد
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    ليعمل كتطبيق مستقل وبسرعة فائقة
                  </p>
                </div>
              </div>

              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed my-4">
                <li className="flex items-start gap-2.5 bg-slate-50/90 p-3 rounded-2xl border border-slate-200/80">
                  <Share className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <span>
                    ١. اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح Safari بالأسفل.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 bg-slate-50/90 p-3 rounded-2xl border border-slate-200/80">
                  <PlusSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    ٢. مرّر للأسفل واختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
              >
                حسناً، فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
