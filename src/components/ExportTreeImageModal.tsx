import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FamilyMember } from '../types/family';
import {
  X,
  Download,
  Image as ImageIcon,
  FileCode2,
  FileText,
  FileSpreadsheet,
  Database,
  Share2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Loader2,
  CheckCircle2,
  Sparkles,
  GitBranch,
  QrCode,
  Layers,
  Search,
  Gauge,
  BookOpen,
} from 'lucide-react';
import {
  ExportTheme,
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
import { downloadGEDCOM } from '../utils/gedcomExporter';
import { downloadFamilyExcel } from '../utils/excelExport';
import { generateA4ReviewBookletPDF } from '../utils/a4BookletExporter';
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

interface ThemeCardOption {
  id: ExportTheme;
  title: string;
  subtitle: string;
  badge: string;
  swatchClass: string;
  accentDot: string;
}

const THEME_OPTIONS: ThemeCardOption[] = [
  {
    id: 'modern',
    title: 'قالب عصري نظيف',
    subtitle: 'خلفية بيضاء وبطاقات هندسية واضحة',
    badge: 'الأكثر وضوحاً',
    swatchClass: 'bg-gradient-to-br from-white to-sky-50 border-sky-200',
    accentDot: 'bg-sky-600',
  },
  {
    id: 'heritage',
    title: 'قالب تراثي فاخر',
    subtitle: 'خلفية عاجية وإطار ذهبي للمجالس',
    badge: 'للطباعة والإهداء',
    swatchClass: 'bg-gradient-to-br from-[#fdf8ec] to-[#f1e2c1] border-amber-400/70',
    accentDot: 'bg-amber-700',
  },
  {
    id: 'classic_a3',
    title: 'شجرة نسب طولية (مناسبة لطباعة A3)',
    subtitle: 'ملصق عائلي هادئ بألوان باستيل مريحة للطباعة وتفرعات هندسية مرتبة ورمز QR',
    badge: 'فاخر · A3',
    swatchClass: 'bg-gradient-to-tr from-[#EBF1ED] via-white to-[#F7ECF0] border-[#8BA396]',
    accentDot: 'bg-[#8BA396]',
  },
  {
    id: 'radial',
    title: 'مخطط مروحي دائري',
    subtitle: 'الجد في المركز والأجيال كأقواس دائرية',
    badge: 'Fan Chart',
    swatchClass: 'bg-gradient-to-br from-[#fcfaf4] via-sky-50 to-amber-50 border-amber-300',
    accentDot: 'bg-teal-700',
  },
];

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
    hint: 'سريعة وخفيفة للجوال',
  },
  {
    id: '3x',
    title: 'عالية',
    badge: '3x',
    hint: 'واضحة للطباعة A4/A3',
  },
  {
    id: '4x',
    title: 'فائقة للطباعة',
    badge: '4x',
    hint: 'فائقة الوضوح A2/A1',
  },
];

export const ExportTreeImageModal: React.FC<ExportTreeImageModalProps> = ({
  isOpen,
  onClose,
  members,
}) => {
  const [scopeMode, setScopeMode] = useState<'all' | 'branch'>('all');
  const [selectedPatriarchId, setSelectedPatriarchId] = useState<string>('');
  const [patriarchQuery, setPatriarchQuery] = useState('');
  const [theme, setTheme] = useState<ExportTheme>('modern');
  const [resolution, setResolution] = useState<ExportResolution>('3x');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [showDates, setShowDates] = useState<boolean>(true);
  const [showSpouses, setShowSpouses] = useState<boolean>(false);

  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const [activeExport, setActiveExport] = useState<
    'png' | 'svg' | 'pdf' | 'a4_booklet' | 'excel' | 'share' | null
  >(null);
  const [exportStatusMessage, setExportStatusMessage] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [stats, setStats] = useState<ExportRenderStats | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const patriarchs = useMemo(() => getExportablePatriarchs(members), [members]);

  const filteredPatriarchs = useMemo(() => {
    const q = patriarchQuery.trim().toLowerCase();
    if (!q) return patriarchs;
    return patriarchs.filter((p) => p.fullName.toLowerCase().includes(q));
  }, [patriarchs, patriarchQuery]);

  // Ensure a valid patriarch is pre-selected when switching to branch scope
  useEffect(() => {
    if (scopeMode === 'branch' && !selectedPatriarchId && patriarchs.length > 0) {
      // Pick first generation-2 patriarch if available, else the root
      const gen2 = patriarchs.find((p) => p.generation === 2);
      setSelectedPatriarchId((gen2 || patriarchs[0]).id);
    }
  }, [scopeMode, selectedPatriarchId, patriarchs]);

  const exportOptions: ExportTreeOptions = useMemo(
    () => ({
      theme,
      resolution,
      rootMemberId: scopeMode === 'branch' && selectedPatriarchId ? selectedPatriarchId : 'all',
      genderFilter,
      showDates,
      showSpouses,
    }),
    [theme, resolution, scopeMode, selectedPatriarchId, genderFilter, showDates, showSpouses]
  );

  // Scoped members subset for GEDCOM export when a branch is selected
  const scopedMembersForGedcom = useMemo(() => {
    if (exportOptions.rootMemberId === 'all') return members;
    const byFather = new Map<string, FamilyMember[]>();
    members.forEach((m) => {
      if (m.father_id) {
        const arr = byFather.get(m.father_id) || [];
        arr.push(m);
        byFather.set(m.father_id, arr);
      }
    });
    const root = members.find((m) => m.id === exportOptions.rootMemberId);
    if (!root) return members;
    const collected: FamilyMember[] = [];
    const seen = new Set<string>();
    const queue = [root];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (seen.has(curr.id)) continue;
      seen.add(curr.id);
      collected.push(curr);
      (byFather.get(curr.id) || []).forEach((k) => queue.push(k));
    }
    return collected;
  }, [members, exportOptions.rootMemberId]);

  const triggerToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3400);
  };

  // Live preview render whenever modal opens or any option changes
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const renderPreview = async () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      setIsRenderingPreview(true);
      try {
        // Render crisp 1.15x preview quickly without blocking main thread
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
  }, [isOpen, members, exportOptions]);

  // Reset zoom when theme or scope changes
  useEffect(() => {
    setPreviewZoom(1);
  }, [theme, scopeMode, selectedPatriarchId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const baseFileSlug = `albuhasson_${theme}_${scopeMode === 'branch' ? 'branch' : 'full'}${
    showSpouses ? '_spouses' : ''
  }_${new Date().toISOString().slice(0, 10)}`;

  const qualityLabel =
    resolution === '4x' ? 'فائقة (4x)' : resolution === '3x' ? 'عالية (3x)' : 'عادية (2x)';

  const yieldForPaint = () => new Promise<void>((res) => window.setTimeout(res, 45));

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
          `تم تحميل PNG بأقصى دقة آمنة للجهاز (${res.width}×${res.height} بكسل) — لدقة 4x الكاملة اختر PDF أو SVG`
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
          : 'تعذر توليد صورة PNG — جرب خفض الجودة أو استخدم طباعة PDF فائقة الدقة.';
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
        `تم تحميل ملف المتجهات SVG (${formatArabicMembers(totalNodes)}) جاهز للطباعة الجدارية بدون حدود`
      );
    } catch (err) {
      console.error('SVG export failed:', err);
      triggerToast('تعذر توليد ملف SVG.');
    } finally {
      setActiveExport(null);
    }
  };

  const handleDownloadPDF = async () => {
    setActiveExport('pdf');
    setExportProgress(5);
    setExportStatusMessage(`جاري تجهيز ملف PDF بدقة ${qualityLabel} للطباعة...`);
    try {
      await yieldForPaint();
      const { blob, stats: res } = await renderTreeToUltraHDAutoSizedPDF(
        members,
        exportOptions,
        (pct) => {
          setExportProgress(pct);
          setExportStatusMessage(`جاري تجهيز ملف PDF بدقة ${qualityLabel} (${pct}%)...`);
        }
      );
      downloadPDFBlob(blob, `${baseFileSlug}_${resolution}.pdf`);
      triggerToast(
        theme === 'classic_a3'
          ? `تم تحميل لوحة A3 طولية جاهزة للطباعة (297×420 مم · ${res.width}×${res.height} بكسل)`
          : `تم تحميل PDF فائق الوضوح (${res.width}×${res.height} بكسل) جاهز لطباعة A3/A2/A1`
      );
    } catch (err) {
      console.error('PDF export failed:', err);
      const fallbackMsg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر توليد ملف PDF — حاول اختيار جودة عالية أو عادية.';
      triggerToast(fallbackMsg);
    } finally {
      setActiveExport(null);
      setExportStatusMessage(null);
      setExportProgress(null);
    }
  };

  const handleDownloadA4Booklet = async () => {
    setActiveExport('a4_booklet');
    setExportProgress(5);
    setExportStatusMessage('جاري تجهيز كتيّب طباعة A4 بالعرض (300 DPI) مع الفهرس والزوجات...');
    try {
      await yieldForPaint();
      const result = await generateA4ReviewBookletPDF(members, {
        rootMemberId: exportOptions.rootMemberId,
        genderFilter: exportOptions.genderFilter,
        showSpouses: true,
        onProgress: (pct, msg) => {
          setExportProgress(pct);
          setExportStatusMessage(msg);
        },
      });
      const filename = `albuhasson_review_booklet_A4_${scopeMode === 'branch' ? 'branch' : 'full'}_${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`;
      downloadPDFBlob(result.blob, filename);
      triggerToast(
        `تم تحميل كتيّب A4 للمراجعة (${formatArabicPages(result.totalPages)} · ${formatArabicBranches(
          result.branchCount
        )} · بدقة 300 DPI مع الزوجات وخانة الملاحظات)`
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

  const handleDownloadExcel = async () => {
    setActiveExport('excel');
    setExportProgress(25);
    setExportStatusMessage('جاري تجهيز ملف Excel العربي المنظّم للمراجعة والطباعة...');
    try {
      await yieldForPaint();
      const selectedPatriarch = patriarchs.find((p) => p.id === selectedPatriarchId);
      const { totalRows } = downloadFamilyExcel(
        members,
        {
          rootMemberId: exportOptions.rootMemberId,
          genderFilter: exportOptions.genderFilter,
          scopeLabel:
            scopeMode === 'branch' && selectedPatriarch
              ? `فرع ${selectedPatriarch.fullName}`
              : 'الشجرة كاملة',
        },
        `albuhasson_register_${scopeMode === 'branch' ? 'branch' : 'full'}_${new Date()
          .toISOString()
          .slice(0, 10)}.xlsx`
      );
      setExportProgress(100);
      triggerToast(
        `تم تحميل ملف Excel (${formatArabicMembers(totalRows)} · ورقتان مرتبتان للطباعة A4 بالعرض)`
      );
    } catch (err) {
      console.error('Excel export failed:', err);
      triggerToast('تعذر توليد ملف Excel.');
    } finally {
      setActiveExport(null);
      setExportStatusMessage(null);
      setExportProgress(null);
    }
  };

  const handleDownloadGEDCOM = () => {
    try {
      downloadGEDCOM(scopedMembersForGedcom, `${baseFileSlug}.ged`);
      triggerToast(
        `تم تصدير ملف GEDCOM 5.5.1 القياسي (${formatArabicMembers(scopedMembersForGedcom.length)} · UTF-8)`
      );
    } catch (err) {
      console.error('GEDCOM export failed:', err);
      triggerToast('تعذر تصدير ملف GEDCOM.');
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

  const requestedScaleNum = getScaleForResolution(resolution);
  const safePngEstimate = stats
    ? computeSafeExportDimensions(stats.logicalWidth, stats.logicalHeight, requestedScaleNum)
    : null;
  const estimatedExportWidth = safePngEstimate ? safePngEstimate.width : 0;
  const estimatedExportHeight = safePngEstimate ? safePngEstimate.height : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        className="animate-apple-modal relative w-full max-w-6xl max-h-[92dvh] sm:max-h-[94dvh] bg-white/95 backdrop-blur-xl rounded-t-3xl sm:rounded-3xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        {/* Mobile Drag Handle */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200/80 bg-gradient-to-l from-sky-50/70 via-white to-amber-50/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                استوديو تصدير مشجرة البوحسون التفاعلية
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                معاينة حية · تصدير PNG و PDF فائق الوضوح و SVG و Excel للمراجعة والطباعة و GEDCOM
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التصدير"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors active:scale-95 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Workspace: Controls + Live Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Controls Column */}
          <aside className="w-full lg:w-[390px] xl:w-[410px] shrink-0 border-b lg:border-b-0 lg:border-l border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-5 lg:overflow-y-auto">
            {/* 1. Export Scope */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                <GitBranch className="w-4 h-4 text-sky-600" />
                <span>نطاق التصدير (Scope)</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-2xl border border-slate-200 shadow-xs">
                <button
                  type="button"
                  onClick={() => setScopeMode('all')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    scopeMode === 'all'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  الشجرة كاملة ({members.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeMode('branch')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    scopeMode === 'branch'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  جد / فرع محدد
                </button>
              </div>

              {scopeMode === 'branch' && (
                <div className="space-y-2 bg-white p-3 rounded-2xl border border-sky-200/80 shadow-xs">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={patriarchQuery}
                      onChange={(e) => setPatriarchQuery(e.target.value)}
                      placeholder="ابحث عن اسم الجد أو الفرع..."
                      className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500 text-slate-800"
                    />
                  </div>
                  <select
                    value={selectedPatriarchId}
                    onChange={(e) => setSelectedPatriarchId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-sky-500"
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

            {/* 2. Visual Themes */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                <Layers className="w-4 h-4 text-amber-600" />
                <span>قالب التصميم (Visual Theme)</span>
              </div>

              <div className="space-y-2">
                {THEME_OPTIONS.map((item) => {
                  const active = theme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTheme(item.id)}
                      className={`w-full text-right p-3 rounded-2xl border transition-all flex items-center gap-3 ${
                        active
                          ? 'bg-white border-sky-500 ring-2 ring-sky-500/20 shadow-sm'
                          : 'bg-white/80 border-slate-200/90 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl border shrink-0 flex items-center justify-center ${item.swatchClass}`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full ${item.accentDot}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {item.title}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              active
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Quick Display Options */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">تصفية الأفراد:</span>
                <div className="flex gap-1 bg-slate-100 p-0.5 rounded-xl">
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
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        genderFilter === val
                          ? 'bg-white text-sky-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Show Spouses / Marriage Connections Toggle */}
              <div className="pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  role="switch"
                  aria-checked={showSpouses}
                  onClick={() => setShowSpouses((v) => !v)}
                  className={`w-full min-h-[48px] px-3 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 text-right ${
                    showSpouses
                      ? 'bg-amber-50/80 border-amber-300/90 shadow-xs'
                      : 'bg-slate-50/70 border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                        showSpouses
                          ? 'bg-amber-100/90 border-amber-300 text-amber-800'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                      aria-hidden="true"
                    >
                      <svg
                        width="18"
                        height="14"
                        viewBox="0 0 22 14"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <circle
                          cx="8"
                          cy="7"
                          r="4.5"
                          stroke="currentColor"
                          strokeWidth="1.7"
                        />
                        <circle
                          cx="14"
                          cy="7"
                          r="4.5"
                          stroke="currentColor"
                          strokeWidth="1.7"
                        />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <span className="block text-xs font-extrabold text-slate-800">
                        إظهار الزوجات / الأزواج
                      </span>
                      <span className="block text-[10.5px] text-slate-500 leading-snug">
                        عرض بطاقات المصاهرة المتصلة مع إعادة ضبط المسافات تلقائياً
                      </span>
                    </div>
                  </div>
                  <span
                    dir="ltr"
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      showSpouses ? 'bg-amber-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform ${
                        showSpouses ? 'translate-x-[23px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </span>
                </button>
              </div>

              {theme !== 'radial' && theme !== 'classic_a3' && (
                <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-100 min-h-[36px]">
                  <span className="text-xs font-bold text-slate-700">
                    إظهار التواريخ وأرقام الأجيال
                  </span>
                  <input
                    type="checkbox"
                    checked={showDates}
                    onChange={(e) => setShowDates(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 rounded"
                  />
                </label>
              )}

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                <QrCode className="w-4 h-4 text-sky-600 shrink-0" />
                <span>
                  {theme === 'classic_a3'
                    ? 'تصميم A3 طولي صافٍ بدون شروحات جانبية — فقط العنوان بالأعلى والشجرة والرابط smhb.sa/BH بالأسفل'
                    : 'يُضاف تلقائياً ترويسة النسب الكاملة وتاريخ الإصدار ورمز QR للموقع الحي'}
                </span>
              </div>
            </section>

            {/* 4. Quality Selector + Download Formats */}
            <section className="space-y-3">
              {/* Ultra-HD Export Quality Tier Selector */}
              <div className="space-y-2 bg-white rounded-2xl border border-slate-200/80 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <Gauge className="w-4 h-4 text-sky-600" />
                    <span>جودة ودقة التصدير (PNG / PDF)</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70">
                    {qualityLabel}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {QUALITY_OPTIONS.map((q) => {
                    const isSelected = resolution === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setResolution(q.id)}
                        className={`min-h-[54px] px-2 py-2 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                          isSelected
                            ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                            : 'bg-slate-50/80 border-slate-200/90 text-slate-700 hover:bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-extrabold leading-none">{q.title}</span>
                          <span
                            className={`text-[9.5px] font-bold px-1 py-0.5 rounded ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {q.badge}
                          </span>
                        </div>
                        <span
                          className={`text-[9.5px] leading-tight ${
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
                  <p className="text-[10.5px] text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-xl px-2.5 py-1.5 leading-relaxed">
                    ملاحظة: يتم ضبط دقة PNG تلقائياً لتناسب حدود ذاكرة جهازك دون خروج صورة فارغة، بينما يدعم <strong>PDF فائق الدقة</strong> و<strong>SVG</strong> التصدير بكامل الوضوح للطباعة الكبيرة.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <span className="text-xs font-extrabold text-slate-800">صيغ التحميل والتصدير</span>
              </div>

              {exportStatusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-3 py-2.5 rounded-xl bg-sky-50 border border-sky-200/90 text-sky-900 text-[11.5px] font-bold space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
                      <span className="truncate">{exportStatusMessage}</span>
                    </div>
                    {exportProgress !== null && (
                      <span className="text-[11px] font-extrabold text-sky-700 shrink-0 tabular-nums">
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

              {/* Primary PNG Download */}
              <button
                type="button"
                onClick={handleDownloadPNG}
                disabled={activeExport !== null || isRenderingPreview}
                className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-sky-600/20 transition-all"
              >
                {activeExport === 'png' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
                <span>تحميل صورة فائقة الوضوح (PNG {resolution})</span>
              </button>

              {/* Secondary Formats: PDF Ultra-HD + SVG */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  disabled={activeExport !== null}
                  className="min-h-[44px] py-2.5 px-3 rounded-2xl bg-white hover:bg-rose-50 disabled:opacity-60 border border-rose-200 text-rose-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                >
                  {activeExport === 'pdf' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4 text-rose-600" />
                  )}
                  <span>{theme === 'classic_a3' ? `طباعة A3 PDF (${resolution})` : `طباعة PDF (${resolution})`}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadSVG}
                  disabled={activeExport !== null}
                  className="min-h-[44px] py-2.5 px-3 rounded-2xl bg-white hover:bg-sky-50 disabled:opacity-60 border border-sky-200 text-sky-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                >
                  {activeExport === 'svg' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileCode2 className="w-4 h-4 text-sky-600" />
                  )}
                  <span>متجهي SVG</span>
                </button>
              </div>

              {/* Multi-Page A4 Landscape Printable Review Booklet for Elders */}
              <button
                type="button"
                onClick={handleDownloadA4Booklet}
                disabled={activeExport !== null}
                className="w-full min-h-[54px] py-2.5 px-3.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100/90 disabled:opacity-60 border border-indigo-300/90 text-indigo-950 transition-colors flex items-center gap-2.5 text-right shadow-xs"
              >
                <span className="w-9 h-9 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                  {activeExport === 'a4_booklet' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <BookOpen className="w-4.5 h-4.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold text-indigo-950 leading-tight">
                    تصدير كتيّب طباعة A4 (للمراجعة والتصحيح)
                  </span>
                  <span className="block text-[10.5px] text-indigo-900/80 mt-0.5 leading-tight">
                    صفحات A4 بالعرض 300 DPI موفرة للحبر · مقسّمة بالفروع مع الزوجات ومساحة للكتابة بالقلم
                  </span>
                </div>
              </button>

              {/* Excel Register for Elders & A4 Landscape Print Review */}
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={activeExport !== null}
                className="w-full min-h-[50px] py-2.5 px-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/90 disabled:opacity-60 border border-emerald-300/90 text-emerald-950 transition-colors flex items-center gap-2.5 text-right shadow-xs"
              >
                <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  {activeExport === 'excel' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4.5 h-4.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold text-emerald-950 leading-tight">
                    تصدير كملف Excel (للمراجعة والطباعة)
                  </span>
                  <span className="block text-[10.5px] text-emerald-800/80 mt-0.5 leading-tight">
                    جدول عربي RTL منسق بالأجيال والأبناء · جاهز لطباعة A4 بالعرض لكبار السن
                  </span>
                </div>
              </button>

              {/* GEDCOM 5.5.1 Standard Genealogy File */}
              <button
                type="button"
                onClick={handleDownloadGEDCOM}
                disabled={activeExport !== null}
                className="w-full min-h-[42px] py-2.5 px-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100/90 disabled:opacity-60 border border-amber-300/80 text-amber-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Database className="w-4 h-4 text-amber-700 shrink-0" />
                <span>تصدير ملف أنساب قياسي (GEDCOM .ged)</span>
              </button>

              {/* Share Button */}
              <button
                type="button"
                onClick={handleShareImage}
                disabled={activeExport !== null}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 disabled:opacity-60 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                {activeExport === 'share' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>مشاركة الصورة مباشرة</span>
              </button>
            </section>
          </aside>

          {/* Live Preview Stage */}
          <div className="flex-1 min-h-[360px] lg:min-h-0 flex flex-col bg-slate-100/80 relative overflow-hidden">
            {/* Preview Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white/90 border-b border-slate-200/80 shrink-0">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>معاينة حية للمشجرة</span>
                {stats && (
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                    {formatArabicMembers(stats.totalNodes)}
                    {showSpouses && stats.totalSpouses > 0
                      ? ` · ${formatArabicSpouses(stats.totalSpouses)}`
                      : ''}
                    {' · '}
                    {formatArabicGenerations(stats.maxDepth + 1)} · {estimatedExportWidth}×{estimatedExportHeight}px
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
                  aria-label="تصغير المعاينة"
                  className="p-1.5 rounded-lg hover:bg-white text-slate-700 transition-colors"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-bold text-slate-600 min-w-[44px] text-center">
                  {Math.round(previewZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
                  aria-label="تكبير المعاينة"
                  className="p-1.5 rounded-lg hover:bg-white text-slate-700 transition-colors"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoom(1)}
                  aria-label="إعادة ضبط المعاينة"
                  className="p-1.5 rounded-lg hover:bg-white text-slate-700 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Scrollable Preview Viewport */}
            <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-start justify-center">
              <div
                className="transition-transform duration-200 origin-top bg-white rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden"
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

            {/* Loading Overlay (Preview Refresh or Ultra-HD Export Progress) */}
            {(isRenderingPreview || exportStatusMessage) && (
              <div className="absolute inset-0 bg-white/75 backdrop-blur-[2px] flex items-center justify-center z-10 p-4">
                <div className="bg-white px-5 py-4 rounded-2xl shadow-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-800 w-full max-w-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Loader2 className="w-5 h-5 text-sky-600 animate-spin shrink-0" />
                      <span className="truncate">{exportStatusMessage || 'جاري تحديث المعاينة...'}</span>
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
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/95 text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-bold max-w-[92%] text-center">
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
