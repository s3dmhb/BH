import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FamilyMember } from '../types/family';
import {
  X,
  Download,
  Image as ImageIcon,
  FileCode2,
  FileText,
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
} from 'lucide-react';
import {
  ExportTheme,
  ExportResolution,
  ExportRenderStats,
  ExportTreeOptions,
  getExportablePatriarchs,
  renderTreeToCanvas,
  generateTreeSVG,
  downloadSVGFile,
  downloadCanvasAsPNG,
} from '../utils/treeImageGenerator';
import { downloadCanvasAsAutoSizedPDF } from '../utils/pdfExport';
import { downloadGEDCOM } from '../utils/gedcomExporter';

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
    id: 'radial',
    title: 'مخطط مروحي دائري',
    subtitle: 'الجد في المركز والأجيال كأقواس دائرية',
    badge: 'Fan Chart',
    swatchClass: 'bg-gradient-to-br from-[#fcfaf4] via-sky-50 to-amber-50 border-amber-300',
    accentDot: 'bg-teal-700',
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
  const [resolution, setResolution] = useState<ExportResolution>('2x');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [showDates, setShowDates] = useState<boolean>(true);

  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const [activeExport, setActiveExport] = useState<'png' | 'svg' | 'pdf' | 'share' | null>(null);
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
    }),
    [theme, resolution, scopeMode, selectedPatriarchId, genderFilter, showDates]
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

  const baseFileSlug = `albuhasson_${theme}_${scopeMode === 'branch' ? 'branch' : 'full'}_${new Date()
    .toISOString()
    .slice(0, 10)}`;

  const handleDownloadPNG = async () => {
    setActiveExport('png');
    try {
      const offscreen = document.createElement('canvas');
      const res = await renderTreeToCanvas(offscreen, members, exportOptions);
      downloadCanvasAsPNG(offscreen, `${baseFileSlug}_${resolution}.png`);
      triggerToast(`تم تحميل صورة PNG بدقة ${resolution} (${res.width}×${res.height} بكسل)`);
    } catch (err) {
      console.error('PNG export failed:', err);
      triggerToast('تعذر توليد صورة PNG — حاول تقليل الدقة إلى 2x.');
    } finally {
      setActiveExport(null);
    }
  };

  const handleDownloadSVG = () => {
    setActiveExport('svg');
    try {
      const { svg, totalNodes } = generateTreeSVG(members, exportOptions);
      downloadSVGFile(svg, `${baseFileSlug}.svg`);
      triggerToast(`تم تحميل ملف المتجهات SVG (${totalNodes} فرداً) جاهز للطباعة الجدارية`);
    } catch (err) {
      console.error('SVG export failed:', err);
      triggerToast('تعذر توليد ملف SVG.');
    } finally {
      setActiveExport(null);
    }
  };

  const handleDownloadPDF = async () => {
    setActiveExport('pdf');
    try {
      const offscreen = document.createElement('canvas');
      // High clarity 2x render for print-ready auto-sized PDF
      await renderTreeToCanvas(offscreen, members, { ...exportOptions, resolution: '2x' }, 2);
      downloadCanvasAsAutoSizedPDF(offscreen, `${baseFileSlug}.pdf`);
      triggerToast('تم تحميل ملف PDF جاهز للطباعة بمقاس تلقائي مطابق للمشجرة');
    } catch (err) {
      console.error('PDF export failed:', err);
      triggerToast('تعذر توليد ملف PDF.');
    } finally {
      setActiveExport(null);
    }
  };

  const handleDownloadGEDCOM = () => {
    try {
      downloadGEDCOM(scopedMembersForGedcom, `${baseFileSlug}.ged`);
      triggerToast(
        `تم تصدير ملف GEDCOM 5.5.1 القياسي (${scopedMembersForGedcom.length} فرداً · UTF-8)`
      );
    } catch (err) {
      console.error('GEDCOM export failed:', err);
      triggerToast('تعذر تصدير ملف GEDCOM.');
    }
  };

  const handleShareImage = async () => {
    setActiveExport('share');
    try {
      const offscreen = document.createElement('canvas');
      await renderTreeToCanvas(offscreen, members, { ...exportOptions, resolution: '2x' }, 2);
      const blob = await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob((b) => resolve(b), 'image/png', 1.0)
      );
      if (!blob) throw new Error('Blob failed');

      const file = new File([blob], `${baseFileSlug}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'مشجرة البوحسون التفاعلية',
          text: 'مشجرة البوحسون التفاعلية · فخذ النواصر · آل جابر · قبيلة آل بوعينين',
          files: [file],
        });
        triggerToast('تم فتح قائمة المشاركة بنجاح');
      } else {
        downloadCanvasAsPNG(offscreen, `${baseFileSlug}_2x.png`);
        triggerToast('تم حفظ الصورة على جهازك لمشاركتها عبر واتساب أو التطبيقات');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        console.error('Share failed:', err);
        triggerToast('تم حفظ الصورة بدلاً من المشاركة المباشرة');
      }
    } finally {
      setActiveExport(null);
    }
  };

  const estimatedExportWidth = stats
    ? Math.round(stats.logicalWidth * (resolution === '3x' ? 3 : 2))
    : 0;
  const estimatedExportHeight = stats
    ? Math.round(stats.logicalHeight * (resolution === '3x' ? 3 : 2))
    : 0;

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
                معاينة حية · تصدير PNG و SVG و PDF وملف الأنساب القياسي GEDCOM مع رمز QR للتوثيق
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
                        الجيل {p.generation} · {p.fullName} ({p.descendantCount + 1} فرداً)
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

              {theme !== 'radial' && (
                <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-100">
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
                  يُضاف تلقائياً ترويسة النسب الكاملة وتاريخ الإصدار ورمز QR للموقع الحي
                </span>
              </div>
            </section>

            {/* 4. Download Formats */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">صيغ التحميل والتصدير</span>
                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5">
                  <button
                    type="button"
                    onClick={() => setResolution('2x')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors ${
                      resolution === '2x'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    PNG 2x
                  </button>
                  <button
                    type="button"
                    onClick={() => setResolution('3x')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors ${
                      resolution === '3x'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    PNG 3x
                  </button>
                </div>
              </div>

              {/* Primary PNG Download */}
              <button
                type="button"
                onClick={handleDownloadPNG}
                disabled={activeExport !== null || isRenderingPreview}
                className="w-full py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-sky-600/20 transition-all"
              >
                {activeExport === 'png' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
                <span>تحميل صورة عالية الدقة (PNG {resolution})</span>
              </button>

              {/* Secondary Formats: SVG + PDF */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSVG}
                  disabled={activeExport !== null}
                  className="py-2.5 px-3 rounded-2xl bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                >
                  {activeExport === 'svg' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileCode2 className="w-4 h-4 text-emerald-600" />
                  )}
                  <span>متجهي SVG</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  disabled={activeExport !== null}
                  className="py-2.5 px-3 rounded-2xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                >
                  {activeExport === 'pdf' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4 text-rose-600" />
                  )}
                  <span>طباعة PDF</span>
                </button>
              </div>

              {/* GEDCOM 5.5.1 Standard Genealogy File */}
              <button
                type="button"
                onClick={handleDownloadGEDCOM}
                className="w-full py-2.5 px-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100/90 border border-amber-300/80 text-amber-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Database className="w-4 h-4 text-amber-700 shrink-0" />
                <span>تصدير ملف أنساب قياسي (GEDCOM .ged)</span>
              </button>

              {/* Share Button */}
              <button
                type="button"
                onClick={handleShareImage}
                disabled={activeExport !== null}
                className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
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
                    {stats.totalNodes} فرداً · {stats.maxDepth + 1} أجيال · {estimatedExportWidth}×
                    {estimatedExportHeight}px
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

            {/* Loading Overlay */}
            {isRenderingPreview && (
              <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
                <div className="bg-white px-4 py-2.5 rounded-2xl shadow-lg border border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Loader2 className="w-4 h-4 text-sky-600 animate-spin" />
                  <span>جاري تحديث المعاينة...</span>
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
