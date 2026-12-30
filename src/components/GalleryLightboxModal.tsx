import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GalleryItem } from '../types/family';
import {
  X,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Edit3,
  Trash2,
  FileImage,
  Calendar,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface GalleryLightboxModalProps {
  items: GalleryItem[];
  activeIndex: number;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  isAdmin: boolean;
  onEditItem?: (item: GalleryItem) => void;
  onRequestDeleteItem?: (item: GalleryItem) => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

function formatArabicDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const GalleryLightboxModal: React.FC<GalleryLightboxModalProps> = ({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
  isAdmin,
  onEditItem,
  onRequestDeleteItem
}) => {
  const item = items[activeIndex];
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [imgFailed, setImgFailed] = useState(false);
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const zoomLabelRef = useRef<HTMLButtonElement>(null);
  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const pendingTransformRef = useRef<{ scale: number; x: number; y: number } | null>(null);

  // Gesture tracking refs (smooth 60/120fps touch pan, pinch-to-zoom, swipe & double-tap with zero per-frame React re-renders)
  const isDraggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartOriginRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const pinchPrevMidRef = useRef<{ x: number; y: number } | null>(null);
  const hadPinchRef = useRef(false);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < items.length - 1;

  const clampOffset = useCallback((rawX: number, rawY: number, s: number) => {
    if (s <= 1.01) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const w = stage?.clientWidth || window.innerWidth;
    const h = stage?.clientHeight || window.innerHeight * 0.6;
    const maxX = ((s - 1) * w) / 2 + 40;
    const maxY = ((s - 1) * h) / 2 + 40;
    return {
      x: Math.min(maxX, Math.max(-maxX, rawX)),
      y: Math.min(maxY, Math.max(-maxY, rawY))
    };
  }, []);

  const writeDomTransform = useCallback((s: number, x: number, y: number, animate: boolean) => {
    if (imgRef.current) {
      imgRef.current.style.transition = animate
        ? 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)'
        : 'none';
      imgRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    }
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(s * 100)}%`;
    }
  }, []);

  const scheduleDirectTransform = useCallback(
    (nextScale: number, nextX: number, nextY: number) => {
      const clampedScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(nextScale.toFixed(3))));
      const clampedPos = clampOffset(nextX, nextY, clampedScale);
      scaleRef.current = clampedScale;
      offsetRef.current = clampedPos;
      pendingTransformRef.current = { scale: clampedScale, x: clampedPos.x, y: clampedPos.y };

      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const pending = pendingTransformRef.current;
          pendingTransformRef.current = null;
          if (!pending) return;
          writeDomTransform(pending.scale, pending.x, pending.y, false);
        });
      }
    },
    [clampOffset, writeDomTransform]
  );

  const flushAndSyncTransform = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const pending = pendingTransformRef.current;
    pendingTransformRef.current = null;
    if (pending) {
      writeDomTransform(pending.scale, pending.x, pending.y, false);
    }
    setScale(scaleRef.current);
    setOffset({ ...offsetRef.current });
  }, [writeDomTransform]);

  const applyTransform = useCallback(
    (nextScale: number, nextX: number, nextY: number) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        pendingTransformRef.current = null;
      }
      const clampedScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(nextScale.toFixed(3))));
      const clampedPos = clampOffset(nextX, nextY, clampedScale);
      scaleRef.current = clampedScale;
      offsetRef.current = clampedPos;
      writeDomTransform(clampedScale, clampedPos.x, clampedPos.y, true);
      setScale(clampedScale);
      setOffset(clampedPos);
    },
    [clampOffset, writeDomTransform]
  );

  const resetZoom = useCallback(() => {
    applyTransform(1, 0, 0);
  }, [applyTransform]);

  // Cleanup any pending RAF on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Reset zoom & image error state whenever switching item
  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      pendingTransformRef.current = null;
    }
    scaleRef.current = 1;
    offsetRef.current = { x: 0, y: 0 };
    writeDomTransform(1, 0, 0, false);
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setImgFailed(false);
  }, [activeIndex, item?.id, writeDomTransform]);

  // Keyboard navigation (RTL: ArrowRight -> previous, ArrowLeft -> next)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && hasPrev) {
        onChangeIndex(activeIndex - 1);
      } else if (e.key === 'ArrowLeft' && hasNext) {
        onChangeIndex(activeIndex + 1);
      } else if (e.key === '+' || e.key === '=') {
        applyTransform(scaleRef.current + 0.5, offsetRef.current.x, offsetRef.current.y);
      } else if (e.key === '-') {
        applyTransform(scaleRef.current - 0.5, offsetRef.current.x, offsetRef.current.y);
      } else if (e.key === '0') {
        resetZoom();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, hasPrev, hasNext, onClose, onChangeIndex, applyTransform, resetZoom]);

  // Prevent browser pinch / scroll hijacking inside the zoom stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      const next = scaleRef.current + delta;
      applyTransform(next, offsetRef.current.x, offsetRef.current.y);
    };

    const onTouchMoveNative = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    const onGesture = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMoveNative, { passive: false });
    el.addEventListener('gesturestart', onGesture, { passive: false });
    el.addEventListener('gesturechange', onGesture, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchmove', onTouchMoveNative);
      el.removeEventListener('gesturestart', onGesture);
      el.removeEventListener('gesturechange', onGesture);
    };
  }, [applyTransform]);

  if (!item) return null;

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || scaleRef.current <= 1.01) return;
    isDraggingRef.current = true;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !lastPointerRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    scheduleDirectTransform(scaleRef.current, offsetRef.current.x + dx, offsetRef.current.y + dy);
  };

  const handleMouseUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    lastPointerRef.current = null;
    flushAndSyncTransform();
  };

  const handleDoubleClick = () => {
    if (scaleRef.current > 1.15) {
      resetZoom();
    } else {
      applyTransform(2.25, 0, 0);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      hadPinchRef.current = true;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      pinchStartDistRef.current = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchStartScaleRef.current = scaleRef.current;
      pinchPrevMidRef.current = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2
      };
      lastPointerRef.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      hadPinchRef.current = false;
      touchStartOriginRef.current = { x: t.clientX, y: t.clientY };
      lastPointerRef.current = { x: t.clientX, y: t.clientY };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const mid = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };

      const ratio = dist / Math.max(pinchStartDistRef.current, 1);
      const nextScale = pinchStartScaleRef.current * ratio;

      let nextX = offsetRef.current.x;
      let nextY = offsetRef.current.y;
      if (pinchPrevMidRef.current) {
        nextX += mid.x - pinchPrevMidRef.current.x;
        nextY += mid.y - pinchPrevMidRef.current.y;
      }
      pinchPrevMidRef.current = mid;
      scheduleDirectTransform(nextScale, nextX, nextY);
      return;
    }

    if (e.touches.length === 1 && lastPointerRef.current && scaleRef.current > 1.02) {
      const t = e.touches[0];
      const dx = t.clientX - lastPointerRef.current.x;
      const dy = t.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: t.clientX, y: t.clientY };
      scheduleDirectTransform(scaleRef.current, offsetRef.current.x + dx, offsetRef.current.y + dy);
    }
  };

  const handleTouchCancel = () => {
    lastPointerRef.current = null;
    touchStartOriginRef.current = null;
    pinchStartDistRef.current = null;
    pinchPrevMidRef.current = null;
    hadPinchRef.current = false;
    flushAndSyncTransform();
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      lastPointerRef.current = { x: t.clientX, y: t.clientY };
      pinchStartDistRef.current = null;
      pinchPrevMidRef.current = null;
      return;
    }

    if (e.touches.length === 0) {
      const didPinch = hadPinchRef.current;
      // Detect double-tap or horizontal swipe at 1x zoom
      if (!didPinch && touchStartOriginRef.current && e.changedTouches.length > 0) {
        const endTouch = e.changedTouches[0];
        const dx = endTouch.clientX - touchStartOriginRef.current.x;
        const dy = endTouch.clientY - touchStartOriginRef.current.y;
        const moved = Math.hypot(dx, dy);

        if (scaleRef.current <= 1.05 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          // RTL swipe: swipe right -> next, swipe left -> prev (natural reading swipe)
          if (dx > 0 && hasNext) {
            onChangeIndex(activeIndex + 1);
          } else if (dx < 0 && hasPrev) {
            onChangeIndex(activeIndex - 1);
          }
        } else if (moved < 12) {
          const now = Date.now();
          const prevTap = lastTapRef.current;
          if (prevTap && now - prevTap.time < 300 && Math.hypot(endTouch.clientX - prevTap.x, endTouch.clientY - prevTap.y) < 36) {
            lastTapRef.current = null;
            handleDoubleClick();
          } else {
            lastTapRef.current = { x: endTouch.clientX, y: endTouch.clientY, time: now };
          }
        }
      }

      lastPointerRef.current = null;
      touchStartOriginRef.current = null;
      pinchStartDistRef.current = null;
      pinchPrevMidRef.current = null;
      hadPinchRef.current = false;
      flushAndSyncTransform();
    }
  };

  const formattedDate = formatArabicDate(item.createdAtMs);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col h-[100dvh] w-full overflow-hidden animate-in fade-in duration-150"
    >
      {/* Top Action Bar (Comfortable >= 44px Touch Targets) */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 pt-safe py-2.5 bg-slate-950/80 border-b border-white/10 text-white z-20">
        {/* Counter & Zoom Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-white/90 tabular-nums px-2 whitespace-nowrap">
            {activeIndex + 1} / {items.length}
          </span>

          <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1 border border-white/10">
            <button
              type="button"
              onClick={() => applyTransform(scaleRef.current + 0.5, offsetRef.current.x, offsetRef.current.y)}
              disabled={scale >= MAX_SCALE}
              aria-label="تكبير الصورة"
              title="تكبير"
              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg hover:bg-white/15 disabled:opacity-35 flex items-center justify-center transition-colors active:scale-95"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              ref={zoomLabelRef}
              type="button"
              onClick={resetZoom}
              aria-label="إعادة الحجم الطبيعي"
              title="إعادة ضبط التكبير"
              className="min-h-[40px] sm:min-h-[36px] px-2 rounded-lg hover:bg-white/15 text-xs font-bold tabular-nums flex items-center justify-center transition-colors"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => applyTransform(scaleRef.current - 0.5, offsetRef.current.x, offsetRef.current.y)}
              disabled={scale <= MIN_SCALE}
              aria-label="تصغير الصورة"
              title="تصغير"
              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg hover:bg-white/15 disabled:opacity-35 flex items-center justify-center transition-colors active:scale-95"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            {scale > 1.05 && (
              <button
                type="button"
                onClick={resetZoom}
                aria-label="إعادة التوسيط"
                title="إعادة التوسيط"
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg hover:bg-white/15 flex items-center justify-center transition-colors active:scale-95"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Admin Actions + Large Comfortable Close Button */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isAdmin && onEditItem && (
            <button
              type="button"
              onClick={() => onEditItem(item)}
              aria-label="تعديل الوثيقة"
              title="تعديل الوثيقة"
              className="min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-95"
            >
              <Edit3 className="w-4 h-4" />
              <span className="hidden sm:inline">تعديل</span>
            </button>
          )}

          {isAdmin && onRequestDeleteItem && (
            <button
              type="button"
              onClick={() => onRequestDeleteItem(item)}
              aria-label="حذف الوثيقة"
              title="حذف الوثيقة"
              className="min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3 rounded-xl bg-[#7D3C4E]/80 hover:bg-[#7D3C4E] border border-[#7D3C4E] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-95"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">حذف</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق عرض الوثيقة"
            title="إغلاق"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white text-slate-900 hover:bg-slate-100 flex items-center justify-center shadow-md transition-all active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Interactive Zoom/Pan Media Stage */}
      <div
        ref={stageRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        className={`relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden select-none touch-none ${
          scale > 1.05 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
        }`}
      >
        {!imgFailed && item.imageUrl ? (
          <img
            ref={imgRef}
            src={item.imageUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            decoding="async"
            draggable={false}
            onError={() => setImgFailed(true)}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            className="max-w-[96%] max-h-[94%] object-contain rounded-lg shadow-2xl will-change-transform select-none pointer-events-none"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-white/75 gap-3 p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
              <FileImage className="w-8 h-8 text-white/70" />
            </div>
            <p className="text-sm font-bold">{item.title}</p>
            <p className="text-xs text-white/60">تعذّر عرض الصورة حالياً</p>
          </div>
        )}

        {/* RTL Previous Button (Right edge) */}
        {items.length > 1 && (
          <button
            type="button"
            disabled={!hasPrev}
            onClick={(e) => {
              e.stopPropagation();
              if (hasPrev) onChangeIndex(activeIndex - 1);
            }}
            aria-label="الوثيقة السابقة"
            title="السابق"
            className="absolute right-2.5 sm:right-5 top-1/2 -translate-y-1/2 z-10 min-w-[46px] min-h-[46px] sm:min-w-[50px] sm:min-h-[50px] rounded-full bg-slate-900/75 hover:bg-slate-900 text-white border border-white/20 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center shadow-lg backdrop-blur-xs transition-all active:scale-95"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* RTL Next Button (Left edge) */}
        {items.length > 1 && (
          <button
            type="button"
            disabled={!hasNext}
            onClick={(e) => {
              e.stopPropagation();
              if (hasNext) onChangeIndex(activeIndex + 1);
            }}
            aria-label="الوثيقة التالية"
            title="التالي"
            className="absolute left-2.5 sm:left-5 top-1/2 -translate-y-1/2 z-10 min-w-[46px] min-h-[46px] sm:min-w-[50px] sm:min-h-[50px] rounded-full bg-slate-900/75 hover:bg-slate-900 text-white border border-white/20 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center shadow-lg backdrop-blur-xs transition-all active:scale-95"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Subtle Mobile Pinch Hint (Hidden once zoomed in) */}
        {scale <= 1.02 && (
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/55 text-white/80 text-[11px] font-medium whitespace-nowrap backdrop-blur-xs">
            انقر مرتين أو قرّب بأصبعين لتكبير تفاصيل الوثيقة
          </div>
        )}
      </div>

      {/* Pure White Details Footer Panel (Title + Full Description + Prev/Next) */}
      <section className="shrink-0 bg-white border-t border-slate-200 text-right pb-safe shadow-[0_-8px_30px_rgba(0,0,0,0.25)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-extrabold text-[#2D4739] leading-snug break-words">
                {item.title}
              </h2>
              {formattedDate && (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                  <Calendar className="w-3.5 h-3.5 text-[#7D3C4E] shrink-0" />
                  <span>أُضيفت بتاريخ {formattedDate}</span>
                </div>
              )}
            </div>

            {item.description && (
              <button
                type="button"
                onClick={() => setIsDetailsExpanded((v) => !v)}
                aria-label={isDetailsExpanded ? 'طي الشرح' : 'إظهار الشرح'}
                className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition-colors"
              >
                {isDetailsExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            )}
          </div>

          {isDetailsExpanded && item.description && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-100 max-h-[26dvh] overflow-y-auto app-scroll-area">
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {item.description}
              </p>
            </div>
          )}

          {!item.description && (
            <p className="mt-1.5 text-xs text-slate-400">
              لا يوجد شرح إضافي مسجّل لهذه الوثيقة.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
