import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FamilyMember } from '../types/family';
import { OFFICIAL_CALLIGRAPHY_SRC, OFFICIAL_CALLIGRAPHY_ALT } from '../constants/brand';
import {
  X,
  Download,
  Image as ImageIcon,
  FileCode2,
  FileText,
  Share2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Loader2,
  CheckCircle2,
  GitBranch,
  Search,
  Gauge,
  BookOpen,
  ScrollText,
  Check,
} from 'lucide-react';
import {
  ExportResolution,
  ExportRenderStats,
  ExportTreeOptions,
  getExportablePatriarchs,
  getScaleForResolution,
  computeSafeExportDimensions,
  renderTreeToCanvas,
  renderTreeToSafePNGBlob,
  renderTreeToUltraHDAutoSizedPDF,
  generateTreeSVG,
  downloadSVGFile,
  downloadBlobFile,
} from '../utils/treeImageGenerator';
import { downloadPDFBlob } from '../utils/pdfExport';
import {
  A4BookletPackingMode,
  generateA4ReviewBookletPDF,
  planA4Booklet,
} from '../utils/a4BookletExporter';
import {
  formatArabicPages,
  formatArabicBranches,
  formatArabicMembers,
  formatArabicGenerations,
  formatArabicSpouses,
} from '../utils/exportHelpers';

interface ExportTreeImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: FamilyMember[];
}

type ApprovedExportMode = 'classic_a3' | 'a4_booklet';

interface QualityTierOption {
  id: ExportResolution;
  title: string;
  badge: string;
  hint: string;
}

const QUALITY_OPTIONS: QualityTierOption[] = [
  {
    id: '2x',
    title: 'عادية',
    badge: '2x',
    hint: 'سريعة للجوال',
  },
  {
    id: '3x',
    title: 'عالية',
    badge: '3x',
    hint: 'مناسبة لطباعة A3',
  },
  {
    id: '4x',
    title: 'فائقة',
    badge: '4x',
    hint: 'طباعة جدارية فائقة',
  },
];

export const ExportTreeImageModal: React.FC<ExportTreeImageModalProps> = ({
  isOpen,
  onClose,
  members,
}) => {
  const [exportMode, setExportMode] = useState<ApprovedExportMode>('classic_a3');
  const [scopeMode, setScopeMode] = useState<'all' | 'branch'>('all');
  const [selectedPatriarchId, setSelectedPatriarchId] = useState<string>('');
  const [patriarchQuery, setPatriarchQuery] = useState('');
  const [resolution, setResolution] = useState<ExportResolution>('3x');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [showSpouses, setShowSpouses] = useState<boolean>(false);
  const [bookletPackingMode, setBookletPackingMode] = useState<A4BookletPackingMode>('compact');

  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const [activeExport, setActiveExport] = useState<
    'png' | 'svg' | 'pdf' | 'a4_booklet' | 'share' | null
  >(null);
  const [exportStatusMessage, setExportStatusMessage] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [stats, setStats] = useState<ExportRenderStats | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeExport) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, activeExport, onClose]);

  const patriarchs = useMemo(() => getExportablePatriarchs(members), [members]);

  const filteredPatriarchs = useMemo(() => {
    const q = patriarchQuery.trim().toLowerCase();
    if (!q) return patriarchs;
    return patriarchs.filter((p) => p.fullName.toLowerCase().includes(q));
  }, [patriarchs, patriarchQuery]);

  // Pre-select a sensible branch root when switching to branch scope
  useEffect(() => {
    if (scopeMode === 'branch' && !selectedPatriarchId && patriarchs.length > 0) {
      const gen2 = patriarchs.find((p) => p.generation === 2);
      setSelectedPatriarchId((gen2 || patriarchs[0]).id);
    }
  }, [scopeMode, selectedPatriarchId, patriarchs]);

  const rootMemberId = scopeMode === 'branch' && selectedPatriarchId ? selectedPatriarchId : 'all';

  const exportOptions: ExportTreeOptions = useMemo(
    () => ({
      theme: 'classic_a3',
      resolution,
      rootMemberId,
      genderFilter,
      showDates: false,
      showSpouses,
    }),
    [resolution, rootMemberId, genderFilter, showSpouses]
  );

  // Live A4 booklet plan summary when A4 booklet mode is active
  const a4PlanSummary = useMemo(() => {
    if (!isOpen || exportMode !== 'a4_booklet' || members.length === 0) return null;
    try {
      return planA4Booklet(members, {
        rootMemberId,
        genderFilter,
        showSpouses: true,
        packingMode: bookletPackingMode,
      });
    } catch {
      return null;
    }
  }, [isOpen, exportMode, members, rootMemberId, genderFilter, bookletPackingMode]);

  const triggerToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((prev) => (prev === message ? null : prev));
    }, 3600);
  };

  // Live preview render for A3 vertical poster
  useEffect(() => {
    if (!isOpen || exportMode !== 'classic_a3') return;
    let cancelled = false;

    const renderPreview = async () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      setIsRenderingPreview(true);
      try {
        const res = await renderTreeToCanvas(canvas, members, exportOptions, 1.15);
        if (!cancelled) {
          setStats(res);
        }
      } catch (err) {
        console.error('Preview render failed:', err);
      } finally {
        if (!cancelled) {
          setIsRenderingPreview(false);
        }
      }
    };

    const timer = window.setTimeout(renderPreview, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, exportMode, members, exportOptions]);

  // Reset zoom when scope or mode changes
  useEffect(() => {
    setPreviewZoom(1);
  }, [exportMode, scopeMode, selectedPatriarchId]);

  if (!isOpen) return null;

  const baseFileSlug = `albuhasson_classic_a3_${scopeMode === 'branch' ? 'branch' : 'full'}${
    showSpouses ? '_spouses' : ''
  }_${new Date().toISOString().slice(0, 10)}`;

  const qualityLabel =
    resolution === '4x' ? 'فائقة (4x)' : resolution === '3x' ? 'عالية (3x)' : 'عادية (2x)';

  const yieldForPaint = () => new Promise<void>((res) => window.setTimeout(res, 45));

  const handleDownloadPDF = async () => {
    setActiveExport('pdf');
    setExportProgress(5);
    setExportStatusMessage(`جاري تجهيز لوحة A3 بدقة ${qualityLabel} للطباعة...`);
    try {
      await yieldForPaint();
      const { blob, stats: res } = await renderTreeToUltraHDAutoSizedPDF(
        members,
        exportOptions,
        (pct) => {
          setExportProgress(pct);
          setExportStatusMessage(`جاري تجهيز لوحة A3 للطباعة (${pct}%)...`);
        }
      );
      downloadPDFBlob(blob, `${baseFileSlug}_${resolution}.pdf`);
      triggerToast(
        `تم تحميل لوحة A3 طولية جاهزة للطباعة (297×420 مم · ${res.width}×${res.height} بكسل)`
      );
    } catch (err) {
      console.error('PDF export failed:', err);
      const fallbackMsg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر توليد ملف PDF — جرّب اختيار جودة عالية أو عادية.';
      triggerToast(fallbackMsg);
    } finally {
      setActiveExport(null);
      setExportStatusMessage(null);
      setExportProgress(null);
    }
  };

  const handleDownloadPNG = async () => {
    setActiveExport('png');
    setExportProgress(6);
    setExportStatusMessage(`جاري تجهيز صورة PNG بدقة ${qualityLabel}...`);
    try {
      await yieldForPaint();
      const { blob, stats: res } = await renderTreeToSafePNGBlob(
        members,
        exportOptions,
        undefined,
        (pct, msg) => {
          setExportProgress(pct);
          if (msg) setExportStatusMessage(`${msg} (${pct}%)`);
        }
      );
      downloadBlobFile(blob, `${baseFileSlug}_${resolution}.png`);
      if (res.wasClamped) {
        triggerToast(
          `تم تحميل PNG بأقصى دقة آمنة للجهاز (${res.width}×${res.height} بكسل) — لدقة الطباعة الكاملة اختر PDF أو SVG`
        );
      } else {
        triggerToast(
          `تم تحميل صورة PNG بدقة ${qualityLabel} (${res.width}×${res.height} بكسل)`
        );
      }
    } catch (err) {
      console.error('PNG export failed:', err);
      const fallbackMsg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر توليد صورة PNG — جرّب خفض الجودة أو اختر ملف PDF.';
      triggerToast(fallbackMsg);
    } finally {
      setActiveExport(null);
      setExportStatusMessage(null);
      setExportProgress(null);
    }
  };

  const handleDownloadSVG = () => {
    setActiveExport('svg');
    try {
      const { svg, totalNodes } = generateTreeSVG(members, exportOptions);
      downloadSVGFile(svg, `${baseFileSlug}.svg`);
      triggerToast(
        `تم تحميل ملف المتجهات SVG (${formatArabicMembers(totalNodes)}) جاهز للطباعة بدون حدود`
      );
    } catch (err) {
      console.error('SVG export failed:', err);
      triggerToast('تعذر توليد ملف SVG.');
    } finally {
      setActiveExport(null);
    }
  };

  const handleShareImage = async () => {
    setActiveExport('share');
    setExportProgress(10);
    setExportStatusMessage('جاري تجهيز الصورة عالية الدقة للمشاركة...');
    try {
      await yieldForPaint();
      const shareScale = resolution === '2x' ? 2 : 3;
      const { blob } = await renderTreeToSafePNGBlob(
        members,
        exportOptions,
        shareScale,
        (pct, msg) => {
          setExportProgress(pct);
          if (msg) setExportStatusMessage(`${msg} (${pct}%)`);
        }
      );

      const file = new File([blob], `${baseFileSlug}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'مشجرة البوحسون التفاعلية',
          text: 'مشجرة البوحسون التفاعلية · https://smhb.sa/BH',
          files: [file],
        });
        triggerToast('تم فتح قائمة المشاركة بنجاح');
      } else {
        downloadBlobFile(blob, `${baseFileSlug}_${shareScale}x.png`);
        triggerToast('تم حفظ الصورة على جهازك لمشاركتها عبر واتساب أو التطبيقات');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        console.error('Share failed:', err);
        triggerToast('تعذرت المشاركة المباشرة — استخدم زر تحميل PNG أو PDF.');
      }
    } finally {
      setActiveExport(null);
      setExportStatusMessage(null);
      setExportProgress(null);
    }
  };

  const handleDownloadA4Booklet = async () => {
    setActiveExport('a4_booklet');
    setExportProgress(5);
    setExportStatusMessage('جاري تجهيز كتيّب طباعة A4 العرضي (300 DPI) مع الغلاف والفهرس...');
    try {
      await yieldForPaint();
      const result = await generateA4ReviewBookletPDF(members, {
        rootMemberId,
        genderFilter,
        showSpouses: true,
        packingMode: bookletPackingMode,
        onProgress: (pct, msg) => {
          setExportProgress(pct);
          setExportStatusMessage(msg);
        },
      });
      const filename = `albuhasson_official_booklet_A4_${scopeMode === 'branch' ? 'branch' : 'full'}_${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`;
      downloadPDFBlob(result.blob, filename);
      triggerToast(
        `تم تحميل كتيّب الطباعة A4 (${formatArabicPages(result.totalPages)} · ${formatArabicBranches(
          result.branchCount
        )} · بدقة 300 DPI)`
      );
    } catch (err) {
      console.error('A4 booklet export failed:', err);
      const fallbackMsg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر توليد كتيّب الطباعة A4 — يرجى المحاولة مرة أخرى.';
      triggerToast(fallbackMsg);
    } finally {
      setActiveExport(null);
      setExportStatusMessage(null);
      setExportProgress(null);
    }
  };

  const requestedScaleNum = getScaleForResolution(resolution);
  const safePngEstimate = stats
    ? computeSafeExportDimensions(stats.logicalWidth, stats.logicalHeight, requestedScaleNum)
    : null;
  const estimatedExportWidth = safePngEstimate ? safePngEstimate.width : 0;
  const estimatedExportHeight = safePngEstimate ? safePngEstimate.height : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/55 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        className="animate-apple-modal relative w-full max-w-6xl max-h-[94dvh] bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        {/* Mobile Drag Handle */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/85 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-700 text-white flex items-center justify-center shadow-xs shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="export-modal-title"
                className="text-base sm:text-lg font-extrabold text-slate-900 truncate"
              >
                تصدير وطباعة المشجرة
              </h2>
              <p className="text-xs text-slate-500 truncate">
                اختر الصيغة المعتمدة للطباعة أو المشاركة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التصدير"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors active:scale-95 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Workspace: Controls + Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto overflow-x-hidden lg:overflow-hidden app-scroll-area">
          {/* Controls Column */}
          <aside className="w-full lg:w-[400px] xl:w-[420px] shrink-0 border-b lg:border-b-0 lg:border-l border-slate-200/85 bg-slate-50/50 p-4 sm:p-5 space-y-5 lg:overflow-y-auto app-scroll-area">
            {/* 1. Approved Export Options (Strictly Classic A3 + Landscape A4 Booklet) */}
            <section className="space-y-2.5">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-800">
                1. نوع الإصدار المعتمد
              </h3>

              <div className="grid grid-cols-1 gap-2.5">
                {/* Option A: Classic A3 Vertical Family Tree */}
                <button
                  type="button"
                  onClick={() => setExportMode('classic_a3')}
                  aria-pressed={exportMode === 'classic_a3'}
                  className={`w-full min-h-[72px] text-right p-3.5 rounded-2xl border transition-all flex items-start gap-3 active:scale-[0.99] ${
                    exportMode === 'classic_a3'
                      ? 'bg-white border-sky-600 ring-2 ring-sky-500/20 shadow-sm'
                      : 'bg-white/90 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`w-11 h-11 rounded-xl border shrink-0 flex items-center justify-center transition-colors ${
                      exportMode === 'classic_a3'
                        ? 'bg-sky-50 border-sky-200 text-sky-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <ScrollText className="w-5 h-5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900 leading-snug">
                        شجرة النسب الطولية (A3)
                      </span>
                      {exportMode === 'classic_a3' && (
                        <span className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      لوحة طولية هادئة جاهزة لطباعة A3 والمشاركة (PDF · PNG · SVG)
                    </p>
                  </div>
                </button>

                {/* Option B: A4 Landscape Printable Review Booklet */}
                <button
                  type="button"
                  onClick={() => setExportMode('a4_booklet')}
                  aria-pressed={exportMode === 'a4_booklet'}
                  className={`w-full min-h-[72px] text-right p-3.5 rounded-2xl border transition-all flex items-start gap-3 active:scale-[0.99] ${
                    exportMode === 'a4_booklet'
                      ? 'bg-white border-sky-600 ring-2 ring-sky-500/20 shadow-sm'
                      : 'bg-white/90 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`w-11 h-11 rounded-xl border shrink-0 flex items-center justify-center transition-colors ${
                      exportMode === 'a4_booklet'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <BookOpen className="w-5 h-5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900 leading-snug">
                        كتيّب الطباعة A4 العرضي (PDF)
                      </span>
                      {exportMode === 'a4_booklet' && (
                        <span className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      كتيّب رسمي متعدد الصفحات بغلاف مخطوطة وباركود وفهرس وتواريخ الميلاد والوفاة
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {/* 2. Export Scope */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-800">
                <GitBranch className="w-4 h-4 text-sky-600 shrink-0" />
                <span>2. نطاق التصدير</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setScopeMode('all')}
                  className={`min-h-[44px] py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                    scopeMode === 'all'
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  الشجرة كاملة ({members.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeMode('branch')}
                  className={`min-h-[44px] py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                    scopeMode === 'branch'
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  جد / فرع محدد
                </button>
              </div>

              {scopeMode === 'branch' && (
                <div className="space-y-2.5 bg-white p-3.5 rounded-2xl border border-sky-200/80">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={patriarchQuery}
                      onChange={(e) => setPatriarchQuery(e.target.value)}
                      placeholder="ابحث عن اسم الجد أو الفرع..."
                      className="w-full min-h-[44px] pr-9 pl-3 py-2 text-base sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500 text-slate-800"
                    />
                  </div>
                  <select
                    value={selectedPatriarchId}
                    onChange={(e) => setSelectedPatriarchId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-semibold bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-sky-500"
                  >
                    {filteredPatriarchs.map((p) => (
                      <option key={p.id} value={p.id}>
                        الجيل {p.generation} · {p.fullName} ({formatArabicMembers(p.descendantCount + 1)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>

            {/* 3. Display & Filtering Options */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-3.5 space-y-3.5">
              <div className="space-y-2">
                <span className="block text-xs sm:text-sm font-bold text-slate-800">
                  تصفية الأفراد:
                </span>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      ['all', 'الكل'],
                      ['male', 'الذكور'],
                      ['female', 'الإناث'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGenderFilter(val)}
                      className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                        genderFilter === val
                          ? 'bg-white text-sky-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {exportMode === 'classic_a3' && (
                <div className="pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showSpouses}
                    onClick={() => setShowSpouses((v) => !v)}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 text-right ${
                      showSpouses
                        ? 'bg-amber-50/80 border-amber-300'
                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block text-xs sm:text-sm font-extrabold text-slate-900">
                        إظهار الزوجات / الأزواج
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5 leading-snug">
                        تضمين بطاقات المصاهرة داخل شجرة A3
                      </span>
                    </div>
                    <span
                      dir="ltr"
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                        showSpouses ? 'bg-amber-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                          showSpouses ? 'translate-x-[24px]' : 'translate-x-[4px]'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              )}

              {exportMode === 'classic_a3' && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-slate-800">
                      <Gauge className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>دقة التصدير</span>
                    </div>
                    <span className="text-xs font-bold text-sky-700">{qualityLabel}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {QUALITY_OPTIONS.map((q) => {
                      const isSelected = resolution === q.id;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setResolution(q.id)}
                          className={`min-h-[56px] px-2 py-2 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                            isSelected
                              ? 'bg-sky-700 border-sky-700 text-white shadow-xs'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className="text-xs font-extrabold leading-none">
                            {q.title} ({q.badge})
                          </span>
                          <span
                            className={`text-[10.5px] leading-tight mt-0.5 ${
                              isSelected ? 'text-sky-100' : 'text-slate-500'
                            }`}
                          >
                            {q.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {safePngEstimate?.wasClamped && (
                    <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                      يتم ضبط دقة PNG تلقائياً لحماية ذاكرة الجوال، بينما يدعم <strong>PDF A3</strong> و<strong>SVG</strong> كامل الدقة للطباعة.
                    </p>
                  )}
                </div>
              )}

              {exportMode === 'a4_booklet' && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-800">
                      توزيع صفحات الكتيّب:
                    </span>
                    <span className="text-xs font-bold text-indigo-700">
                      {bookletPackingMode === 'compact' ? 'مضغوط ذكي' : 'موسّع'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setBookletPackingMode('compact')}
                      aria-pressed={bookletPackingMode === 'compact'}
                      className={`min-h-[44px] sm:min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                        bookletPackingMode === 'compact'
                          ? 'bg-indigo-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      توزيع مضغوط ذكي
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookletPackingMode('standard')}
                      aria-pressed={bookletPackingMode === 'standard'}
                      className={`min-h-[44px] sm:min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                        bookletPackingMode === 'standard'
                          ? 'bg-indigo-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      توزيع موسّع
                    </button>
                  </div>

                  <p className="text-[11.5px] text-slate-500 leading-relaxed">
                    {bookletPackingMode === 'compact'
                      ? 'يدمج الفروع الصغيرة تلقائياً داخل صفحة الأب ويجمع الفروع المتجاورة لتقليل الصفحات الفارغة.'
                      : 'يمنح الفروع مسافات أوسع وصفحات أكثر استقلالية مع حجم بطاقات أكبر.'}
                  </p>
                </div>
              )}
            </section>

            {/* 4. Progress Banner & Action Buttons */}
            <section className="space-y-2.5">
              {exportStatusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-3.5 py-3 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
                      <span className="truncate">{exportStatusMessage}</span>
                    </div>
                    {exportProgress !== null && (
                      <span className="text-xs font-extrabold text-sky-700 shrink-0 tabular-nums">
                        {exportProgress}%
                      </span>
                    )}
                  </div>
                  {exportProgress !== null && (
                    <div className="w-full h-1.5 rounded-full bg-sky-200/70 overflow-hidden">
                      <div
                        className="h-full bg-sky-600 rounded-full transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(4, exportProgress))}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {exportMode === 'classic_a3' ? (
                <>
                  {/* Primary CTA: Printable A3 PDF */}
                  <button
                    type="button"
                    onClick={handleDownloadPDF}
                    disabled={activeExport !== null || isRenderingPreview}
                    className="w-full min-h-[50px] py-3 px-4 rounded-2xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
                  >
                    {activeExport === 'pdf' ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 shrink-0" />
                    )}
                    <span>تحميل لوحة A3 للطباعة (PDF)</span>
                  </button>

                  {/* Secondary Formats: PNG + SVG */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadPNG}
                      disabled={activeExport !== null || isRenderingPreview}
                      className="min-h-[46px] py-2.5 px-3 rounded-2xl bg-white hover:bg-sky-50 disabled:opacity-60 border border-slate-300 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors active:scale-[0.99]"
                    >
                      {activeExport === 'png' ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />
                      )}
                      <span>صورة PNG ({resolution})</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadSVG}
                      disabled={activeExport !== null}
                      className="min-h-[46px] py-2.5 px-3 rounded-2xl bg-white hover:bg-sky-50 disabled:opacity-60 border border-slate-300 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors active:scale-[0.99]"
                    >
                      {activeExport === 'svg' ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <FileCode2 className="w-4 h-4 text-sky-600 shrink-0" />
                      )}
                      <span>ملف متجهي SVG</span>
                    </button>
                  </div>

                  {/* Direct Share Button */}
                  <button
                    type="button"
                    onClick={handleShareImage}
                    disabled={activeExport !== null || isRenderingPreview}
                    className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200/80 disabled:opacity-60 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
                  >
                    {activeExport === 'share' ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Share2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>مشاركة الصورة مباشرة</span>
                  </button>
                </>
              ) : (
                /* Primary CTA: Landscape A4 Review Booklet PDF */
                <button
                  type="button"
                  onClick={handleDownloadA4Booklet}
                  disabled={activeExport !== null}
                  className="w-full min-h-[52px] py-3.5 px-4 rounded-2xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
                >
                  {activeExport === 'a4_booklet' ? (
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                  ) : (
                    <BookOpen className="w-5 h-5 shrink-0" />
                  )}
                  <span>تحميل كتيّب الطباعة A4 العرضي (PDF)</span>
                </button>
              )}
            </section>
          </aside>

          {/* Right/Bottom Stage: Live Canvas Preview (A3) OR Structured Booklet Overview (A4) */}
          <div className="flex-1 min-h-[300px] lg:min-h-0 flex flex-col bg-slate-100/80 relative overflow-hidden">
            {exportMode === 'classic_a3' ? (
              <>
                {/* Preview Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white/95 border-b border-slate-200/80 shrink-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-slate-700 min-w-0">
                    <span>معاينة شجرة النسب الطولية (A3)</span>
                    {stats && (
                      <span className="text-xs font-medium text-slate-500 tabular-nums">
                        · {formatArabicMembers(stats.totalNodes)}
                        {showSpouses && stats.totalSpouses > 0
                          ? ` · ${formatArabicSpouses(stats.totalSpouses)}`
                          : ''}
                        {' · '}
                        {formatArabicGenerations(stats.maxDepth + 1)}
                        <span className="hidden sm:inline">
                          {' · '}
                          {estimatedExportWidth}×{estimatedExportHeight}px
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))
                      }
                      aria-label="تصغير المعاينة"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg hover:bg-white text-slate-700 flex items-center justify-center transition-colors"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-bold text-slate-700 min-w-[44px] text-center tabular-nums">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))
                      }
                      aria-label="تكبير المعاينة"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg hover:bg-white text-slate-700 flex items-center justify-center transition-colors"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(1)}
                      aria-label="إعادة ضبط المعاينة"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg hover:bg-white text-slate-700 flex items-center justify-center transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Scrollable Preview Viewport */}
                <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-start justify-center">
                  <div
                    className="transition-transform duration-200 origin-top bg-white rounded-2xl shadow-lg border border-slate-200/90 overflow-hidden"
                    style={{
                      transform: `scale(${previewZoom})`,
                      maxWidth: previewZoom <= 1 ? '100%' : 'none',
                    }}
                  >
                    <canvas
                      ref={previewCanvasRef}
                      className="block max-w-full h-auto"
                    />
                  </div>
                </div>
              </>
            ) : (
              /* Structured A4 Landscape Booklet Preview Stage */
              <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex items-center justify-center">
                <div className="w-full max-w-xl bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-7 space-y-5 text-right">
                  <div className="flex items-center gap-3.5 pb-4 border-b border-slate-200/80">
                    <div className="w-14 h-16 rounded-2xl bg-white dark:bg-slate-800 border border-[#E6DFD1] dark:border-slate-700 p-1 flex items-center justify-center shrink-0 shadow-xs">
                      <img
                        src={OFFICIAL_CALLIGRAPHY_SRC}
                        alt={OFFICIAL_CALLIGRAPHY_ALT}
                        referrerPolicy="no-referrer"
                        decoding="async"
                        className="w-full h-full object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        كتيّب طباعة A4 العرضي الرسمي
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                        ملف PDF رسمي جاهز للطباعة بدقة 300 DPI وموفّر للحبر مع عرض كامل للمشجرة
                      </p>
                    </div>
                  </div>

                  {a4PlanSummary && (
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-3 text-center">
                        <span className="block text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
                          {a4PlanSummary.totalPages}
                        </span>
                        <span className="block text-xs text-slate-600 mt-0.5">
                          إجمالي الأوراق
                        </span>
                      </div>
                      <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-3 text-center">
                        <span className="block text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
                          {a4PlanSummary.branchPlans.length}
                        </span>
                        <span className="block text-xs text-slate-600 mt-0.5">
                          صفحات الفروع
                        </span>
                      </div>
                      <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-3 text-center">
                        <span className="block text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
                          {a4PlanSummary.totalMembers}
                        </span>
                        <span className="block text-xs text-slate-600 mt-0.5">
                          الأفراد المشمولون
                        </span>
                      </div>
                    </div>
                  )}

                  <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span>
                        <strong>صفحة غلاف رسمية مستقلة</strong> تتوسطها مخطوطة «مشجرة البوحسون النواصر» وباركود الموقع وتاريخ الإصدار بوضوح.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span>
                        <strong>صفحة الدليل والفهرس</strong> متضمنة سلسلة النسب المتصلة وأرقام صفحات كل فرع وتاريخ الإصدار في ترويسة كل صفحة.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span>
                        <strong>استغلال كامل لمساحة الصفحة</strong> مع توزيع ذكي للفروع وإظهار الزيجات وتواريخ الميلاد والوفاة والعمر داخل البطاقات.
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {/* Loading Overlay */}
            {((exportMode === 'classic_a3' && isRenderingPreview) || exportStatusMessage) && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-[2px] flex items-center justify-center z-10 p-4">
                <div className="bg-white px-5 py-4 rounded-2xl shadow-xl border border-slate-200 text-sm font-bold text-slate-800 w-full max-w-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Loader2 className="w-5 h-5 text-sky-600 animate-spin shrink-0" />
                      <span className="truncate">
                        {exportStatusMessage || 'جاري تحديث المعاينة...'}
                      </span>
                    </div>
                    {exportProgress !== null && (
                      <span className="text-xs font-extrabold text-sky-700 shrink-0 tabular-nums">
                        {exportProgress}%
                      </span>
                    )}
                  </div>
                  {exportProgress !== null && (
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-sky-600 rounded-full transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(4, exportProgress))}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Toast Notification */}
            {toast && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/95 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-xs sm:text-sm font-bold max-w-[92%] text-center">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{toast}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
