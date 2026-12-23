import { FamilyMember } from '../types/family';
import { generateQRMatrix, drawQRCodeOnCanvas, renderQRCodeSVG } from './qrCodeGenerator';
import {
  A3_PORTRAIT_PT,
  PdfCanvasTile,
  buildTiledAutoSizedPDFBlob,
  dataUrlToUint8Array,
} from './pdfExport';
import {
  toLatinDigits,
  getArabicIssueDateLatin,
  formatArabicMembers,
  formatArabicSpouses,
  formatArabicGenerations,
  isolateLTR,
  joinRTLSegments,
  ensureArabicFontsLoaded,
  drawFittedArabicText,
  preloadMemberAvatars,
  drawCircularAvatarCover,
  buildMemberOrderIndexMap,
  sortSiblingsOldestFirst,
} from './exportHelpers';
import {
  CLASSIC_A3_POSTER_TITLE,
  computeClassicA3Layout,
  drawClassicA3TreeCanvas,
  emitClassicA3TreeSVG,
} from './classicA3TreeRenderer';

export type ExportTheme = 'modern' | 'heritage' | 'radial' | 'classic_a3';
export type ExportResolution = '2x' | '3x' | '4x';

export const LIVE_SITE_URL = 'https://smhb.sa/BH';
export const LIVE_SITE_DISPLAY = 'smhb.sa/BH';
export const OFFICIAL_TREE_HEADER = 'مشجرة البوحسون التفاعلية';

export interface ExportTreeOptions {
  theme: ExportTheme;
  resolution: ExportResolution;
  rootMemberId: string; // 'all' or a specific member.id
  genderFilter: 'all' | 'male' | 'female';
  showDates: boolean;
  showSpouses?: boolean;
}

export interface ExportRenderStats {
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
  scale: number;
  requestedScale: number;
  wasClamped: boolean;
  rootDisplayName: string;
}

export interface SafeCanvasLimits {
  maxAxis: number;
  maxArea: number;
  isMobile: boolean;
}

/**
 * Returns the numeric render scale multiplier for a chosen export quality tier.
 */
export function getScaleForResolution(resolution: ExportResolution): number {
  if (resolution === '4x') return 4;
  if (resolution === '3x') return 3;
  return 2;
}

/**
 * Estimates device-safe HTML5 Canvas limits to prevent silent blank/black exports on mobile & large trees.
 */
export function getSafeCanvasLimits(): SafeCanvasLimits {
  if (typeof navigator === 'undefined') {
    return { maxAxis: 16000, maxArea: 120_000_000, isMobile: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isMobile = isIOS || /Android|Mobile|Silk/i.test(ua);

  if (isIOS) {
    // WebKit/iOS Safari hard backing-store limit is 16,777,216 pixels (4096x4096)
    return { maxAxis: 8192, maxArea: 16_000_000, isMobile: true };
  }
  if (isMobile) {
    return { maxAxis: 11500, maxArea: 48_000_000, isMobile: true };
  }
  // Modern desktop Chromium/Firefox/Safari safely handle up to 16000px axis & ~128MP backing buffers
  return { maxAxis: 16000, maxArea: 128_000_000, isMobile: false };
}

/**
 * Computes safe backing canvas dimensions & effective scale respecting both axis and total-area caps.
 */
export function computeSafeExportDimensions(
  logicalWidth: number,
  logicalHeight: number,
  requestedScale: number
): { width: number; height: number; scale: number; wasClamped: boolean } {
  const { maxAxis, maxArea } = getSafeCanvasLimits();
  let scale = requestedScale;

  if (logicalWidth * scale > maxAxis || logicalHeight * scale > maxAxis) {
    scale = Math.min(scale, maxAxis / logicalWidth, maxAxis / logicalHeight);
  }
  const areaAtScale = logicalWidth * scale * (logicalHeight * scale);
  if (areaAtScale > maxArea) {
    scale = Math.min(scale, Math.sqrt(maxArea / (logicalWidth * logicalHeight)));
  }

  scale = Math.max(0.5, Number(scale.toFixed(3)));
  const wasClamped = scale < requestedScale - 0.02;

  return {
    width: Math.max(1, Math.round(logicalWidth * scale)),
    height: Math.max(1, Math.round(logicalHeight * scale)),
    scale,
    wasClamped,
  };
}

export interface ExportablePatriarch {
  id: string;
  fullName: string;
  generation: number;
  descendantCount: number;
  directChildrenCount: number;
}

interface ExportNode {
  member: FamilyMember;
  spouses: string[];
  children: ExportNode[];
  depth: number;
  x: number;
  y: number;
  ownLeft: number;
  ownRight: number;
  ownWidth: number;
  blockHeight: number;
  subtreeWidth: number;
  leafWeight: number;
  // Radial coordinates (angles in radians, radii in logical px)
  startAngle: number;
  endAngle: number;
  innerR: number;
  outerR: number;
  branchIndex: number;
}

interface ThemePalette {
  bgTop: string;
  bgBottom: string;
  dotColor: string;
  outerBorder: string;
  innerBorder: string;
  accentPrimary: string;
  accentSecondary: string;
  titleColor: string;
  subtitleColor: string;
  metaText: string;
  connectorLine: string;
  maleBg: string;
  maleBorder: string;
  maleHeader: string;
  maleText: string;
  femaleBg: string;
  femaleBorder: string;
  femaleHeader: string;
  femaleText: string;
  deceasedBg: string;
  deceasedBorder: string;
  deceasedHeader: string;
  deceasedText: string;
  rootBg: string;
  rootBorder: string;
  rootHeader: string;
  rootText: string;
  marriageLine: string;
  marriageRing: string;
  marriageBadgeBg: string;
  spouseFemaleBgTop: string;
  spouseFemaleBgBottom: string;
  spouseFemaleBorder: string;
  spouseFemaleText: string;
  spouseFemaleKicker: string;
  spouseMaleBgTop: string;
  spouseMaleBgBottom: string;
  spouseMaleBorder: string;
  spouseMaleText: string;
  spouseMaleKicker: string;
  cardShadow: string;
  dateText: string;
  footerBg: string;
  footerBorder: string;
  qrDark: string;
  qrLight: string;
  fontDisplay: string;
  fontBody: string;
}

const THEME_PALETTES: Record<ExportTheme, ThemePalette> = {
  modern: {
    bgTop: '#ffffff',
    bgBottom: '#f8fafc',
    dotColor: 'rgba(14, 165, 233, 0.08)',
    outerBorder: '#cbd5e1',
    innerBorder: '#e2e8f0',
    accentPrimary: '#0284c7',
    accentSecondary: '#38bdf8',
    titleColor: '#0f172a',
    subtitleColor: '#0369a1',
    metaText: '#475569',
    connectorLine: '#94a3b8',
    maleBg: '#ffffff',
    maleBorder: '#38bdf8',
    maleHeader: '#0284c7',
    maleText: '#0f172a',
    femaleBg: '#fff5f7',
    femaleBorder: '#f43f5e',
    femaleHeader: '#e11d48',
    femaleText: '#881337',
    deceasedBg: '#f8fafc',
    deceasedBorder: '#94a3b8',
    deceasedHeader: '#64748b',
    deceasedText: '#334155',
    rootBg: '#f0f9ff',
    rootBorder: '#0284c7',
    rootHeader: '#0369a1',
    rootText: '#0c4a6e',
    marriageLine: '#c59b43',
    marriageRing: '#b5872a',
    marriageBadgeBg: '#fffdf7',
    spouseFemaleBgTop: '#fffafb',
    spouseFemaleBgBottom: '#fdf2f6',
    spouseFemaleBorder: '#e2a3b4',
    spouseFemaleText: '#7a2944',
    spouseFemaleKicker: '#b86880',
    spouseMaleBgTop: '#f9fcff',
    spouseMaleBgBottom: '#eef5fc',
    spouseMaleBorder: '#8fb9d9',
    spouseMaleText: '#1e4463',
    spouseMaleKicker: '#4e80a8',
    cardShadow: 'rgba(15, 23, 42, 0.07)',
    dateText: '#64748b',
    footerBg: '#f8fafc',
    footerBorder: '#e2e8f0',
    qrDark: '#0f172a',
    qrLight: '#ffffff',
    fontDisplay: '"Cairo", "Tajawal", "Segoe UI", Tahoma, sans-serif',
    fontBody: '"Cairo", "Tajawal", "Segoe UI", Tahoma, sans-serif',
  },
  heritage: {
    bgTop: '#fdf9ef',
    bgBottom: '#f4e8cd',
    dotColor: 'rgba(161, 114, 34, 0.09)',
    outerBorder: '#8b631a',
    innerBorder: '#c99e42',
    accentPrimary: '#8b631a',
    accentSecondary: '#c99e42',
    titleColor: '#3b2608',
    subtitleColor: '#7c5514',
    metaText: '#6b4f23',
    connectorLine: '#a47d34',
    maleBg: '#fffdf7',
    maleBorder: '#b3872e',
    maleHeader: '#8b631a',
    maleText: '#2c1c06',
    femaleBg: '#fdf2f4',
    femaleBorder: '#be6a7a',
    femaleHeader: '#9b3c50',
    femaleText: '#5e1a28',
    deceasedBg: '#f5ecd9',
    deceasedBorder: '#a89472',
    deceasedHeader: '#7a684a',
    deceasedText: '#473a25',
    rootBg: '#fbf1d7',
    rootBorder: '#8b631a',
    rootHeader: '#6f4c0e',
    rootText: '#2d1c04',
    marriageLine: '#b8892d',
    marriageRing: '#8f6416',
    marriageBadgeBg: '#fffdf5',
    spouseFemaleBgTop: '#fefaf7',
    spouseFemaleBgBottom: '#f8ebea',
    spouseFemaleBorder: '#c78c93',
    spouseFemaleText: '#5c2630',
    spouseFemaleKicker: '#995762',
    spouseMaleBgTop: '#fdfbf5',
    spouseMaleBgBottom: '#f3ead6',
    spouseMaleBorder: '#b3955c',
    spouseMaleText: '#3e2f16',
    spouseMaleKicker: '#826735',
    cardShadow: 'rgba(92, 62, 16, 0.12)',
    dateText: '#7a633b',
    footerBg: '#f7edd5',
    footerBorder: '#c99e42',
    qrDark: '#3b2608',
    qrLight: '#fffdf7',
    fontDisplay: '"Amiri", "Cairo", Georgia, serif',
    fontBody: '"Cairo", "Amiri", Tahoma, sans-serif',
  },
  radial: {
    bgTop: '#fcfaf4',
    bgBottom: '#f4efe2',
    dotColor: 'rgba(14, 116, 144, 0.06)',
    outerBorder: '#9c7834',
    innerBorder: '#d6bc84',
    accentPrimary: '#0369a1',
    accentSecondary: '#b4832c',
    titleColor: '#1e293b',
    subtitleColor: '#8c6218',
    metaText: '#475569',
    connectorLine: '#b89652',
    maleBg: '#f0f9ff',
    maleBorder: '#0284c7',
    maleHeader: '#0369a1',
    maleText: '#0f172a',
    femaleBg: '#fff1f2',
    femaleBorder: '#e11d48',
    femaleHeader: '#be123c',
    femaleText: '#881337',
    deceasedBg: '#f1f5f9',
    deceasedBorder: '#94a3b8',
    deceasedHeader: '#64748b',
    deceasedText: '#334155',
    rootBg: '#fef3c7',
    rootBorder: '#9a6d1f',
    rootHeader: '#785111',
    rootText: '#3b2406',
    marriageLine: '#b4832c',
    marriageRing: '#8c6218',
    marriageBadgeBg: '#fffdf7',
    spouseFemaleBgTop: '#fffafc',
    spouseFemaleBgBottom: '#fdf0f3',
    spouseFemaleBorder: '#d995a7',
    spouseFemaleText: '#7a2944',
    spouseFemaleKicker: '#ad5c74',
    spouseMaleBgTop: '#f8fbff',
    spouseMaleBgBottom: '#edf4fb',
    spouseMaleBorder: '#89b4d4',
    spouseMaleText: '#1e4463',
    spouseMaleKicker: '#4b7ea6',
    cardShadow: 'rgba(30, 41, 59, 0.10)',
    dateText: '#64748b',
    footerBg: '#f8f4ea',
    footerBorder: '#d6bc84',
    qrDark: '#1e293b',
    qrLight: '#ffffff',
    fontDisplay: '"Amiri", "Cairo", Tahoma, sans-serif',
    fontBody: '"Cairo", "Tajawal", Tahoma, sans-serif',
  },
  classic_a3: {
    bgTop: '#ffffff',
    bgBottom: '#ffffff',
    dotColor: 'transparent',
    outerBorder: '#7A6E62',
    innerBorder: '#7A6E62',
    accentPrimary: '#8BA396',
    accentSecondary: '#C99BA8',
    titleColor: '#1E3328',
    subtitleColor: '#7A6E62',
    metaText: '#7A6E62',
    connectorLine: '#7A6E62',
    maleBg: '#EBF1ED',
    maleBorder: '#8BA396',
    maleHeader: '#EBF1ED',
    maleText: '#1E3328',
    femaleBg: '#F7ECF0',
    femaleBorder: '#C99BA8',
    femaleHeader: '#F7ECF0',
    femaleText: '#5C2837',
    deceasedBg: '#EBF1ED',
    deceasedBorder: '#8BA396',
    deceasedHeader: '#EBF1ED',
    deceasedText: '#1E3328',
    rootBg: '#F5F2ED',
    rootBorder: '#7A6E62',
    rootHeader: '#F5F2ED',
    rootText: '#1E3328',
    marriageLine: '#7A6E62',
    marriageRing: '#7A6E62',
    marriageBadgeBg: '#ffffff',
    spouseFemaleBgTop: '#F7ECF0',
    spouseFemaleBgBottom: '#F7ECF0',
    spouseFemaleBorder: '#C99BA8',
    spouseFemaleText: '#5C2837',
    spouseFemaleKicker: '#7A4656',
    spouseMaleBgTop: '#EBF1ED',
    spouseMaleBgBottom: '#EBF1ED',
    spouseMaleBorder: '#8BA396',
    spouseMaleText: '#1E3328',
    spouseMaleKicker: '#3E594B',
    cardShadow: 'transparent',
    dateText: '#7A6E62',
    footerBg: '#ffffff',
    footerBorder: '#7A6E62',
    qrDark: '#1E3328',
    qrLight: '#ffffff',
    fontDisplay: '"Cairo", sans-serif',
    fontBody: '"Cairo", sans-serif',
  },
};

const RADIAL_BRANCH_TINTS = [
  { fill: '#eff8ff', stroke: '#7dd3fc', text: '#0c4a6e' },
  { fill: '#fef9eb', stroke: '#e5be67', text: '#5c3c09' },
  { fill: '#ecfdf5', stroke: '#6ee7b7', text: '#064e3b' },
  { fill: '#f5f3ff', stroke: '#c4b5fd', text: '#3b0764' },
  { fill: '#fff7ed', stroke: '#fdba74', text: '#7c2d12' },
  { fill: '#f0fdfa', stroke: '#5eead4', text: '#134e4a' },
];

const QR_MATRIX_CACHE = generateQRMatrix(LIVE_SITE_URL);

/**
 * Returns a sorted list of ancestors who have at least 1 descendant for the scope picker.
 */
export function getExportablePatriarchs(members: FamilyMember[]): ExportablePatriarch[] {
  const childrenMap = new Map<string, FamilyMember[]>();
  members.forEach((m) => {
    if (m.father_id) {
      const list = childrenMap.get(m.father_id) || [];
      list.push(m);
      childrenMap.set(m.father_id, list);
    }
  });

  const countMemo = new Map<string, number>();
  const countDesc = (id: string, visited = new Set<string>()): number => {
    if (countMemo.has(id)) return countMemo.get(id)!;
    if (visited.has(id)) return 0;
    visited.add(id);
    const kids = childrenMap.get(id) || [];
    let total = kids.length;
    for (const k of kids) {
      total += countDesc(k.id, visited);
    }
    countMemo.set(id, total);
    return total;
  };

  const result: ExportablePatriarch[] = [];
  for (const m of members) {
    const direct = (childrenMap.get(m.id) || []).length;
    if (direct > 0) {
      result.push({
        id: m.id,
        fullName: m.full_name,
        generation: m.generation || 1,
        descendantCount: countDesc(m.id),
        directChildrenCount: direct,
      });
    }
  }

  return result.sort((a, b) => {
    if (a.generation !== b.generation) return a.generation - b.generation;
    return b.descendantCount - a.descendantCount;
  });
}

function getCardDisplayName(member: FamilyMember, isScopedRoot: boolean): string {
  const trimmed = member.full_name.trim();
  if (!trimmed) return '';
  if (isScopedRoot) return trimmed;
  if (trimmed.startsWith('خلف بن جابر') || member.id === 'khalaf-jaber') {
    return trimmed;
  }
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2 && (parts[0] === 'عبد' || parts[0] === 'أبو' || parts[0] === 'أم' || parts[0] === 'آل')) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0] || trimmed;
}

const NON_SPOUSE_TOKENS = new Set([
  'اعزب',
  'أعزب',
  'عزباء',
  'غير متزوج',
  'غير متزوجة',
  'غير متزوجه',
  'متزوج',
  'متزوجة',
  'متزوجه',
  'لا يوجد',
  'لايوجد',
  'غير مدون',
  'غير معروف',
  'غير معروفة',
  'غير مسجل',
  'غير مسجلة',
  'طفل',
  'طفلة',
  'قاصر',
  '-',
  '—',
  '–',
  'none',
  'n/a',
]);

/**
 * Parses read-only `spouse_info` strings into clean individual spouse names,
 * ignoring marital-status placeholders like "أعزب" or "غير متزوجة".
 */
export function parseSpouseNames(spouseInfo?: string): string[] {
  if (!spouseInfo || !spouseInfo.trim()) return [];
  const rawParts = spouseInfo
    .split(/[،,؛;/|\n•+]+/)
    .map((part) => part.replace(/^[\d٠-٩]+\s*[-.)]\s*/, '').trim())
    .filter(Boolean);

  const unique: string[] = [];
  const seen = new Set<string>();

  for (const part of rawParts) {
    const normalized = part
      .replace(/[ً-ٟـ]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    if (!normalized || NON_SPOUSE_TOKENS.has(normalized) || NON_SPOUSE_TOKENS.has(part.trim().toLowerCase())) {
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      unique.push(part);
    }
  }

  return unique;
}

/**
 * Splits a longer Arabic spouse name into at most 2 balanced lines for sharp export legibility.
 */
function wrapArabicNameTwoLines(name: string, maxCharsPerLine = 18): string[] {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length <= maxCharsPerLine) return [clean];

  const words = clean.split(' ');
  if (words.length <= 1) return [clean];

  let bestSplit = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const first = words.slice(0, i).join(' ');
    const second = words.slice(i).join(' ');
    const diff = Math.abs(first.length - second.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }

  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getArabicIssueDate(): string {
  return getArabicIssueDateLatin();
}

/**
 * Builds the filtered, scoped hierarchy ready for tree or radial layout.
 */
function buildExportHierarchy(
  members: FamilyMember[],
  options: ExportTreeOptions
): {
  roots: ExportNode[];
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  rootDisplayName: string;
} {
  const memberMap = new Map<string, FamilyMember>();
  members.forEach((m) => memberMap.set(m.id, m));

  // Build full children index
  const allChildren = new Map<string, FamilyMember[]>();
  members.forEach((m) => {
    if (m.father_id && memberMap.has(m.father_id)) {
      const arr = allChildren.get(m.father_id) || [];
      arr.push(m);
      allChildren.set(m.father_id, arr);
    }
  });

  // Step 1: Scope to either full tree or selected ancestor + descendants
  let scopedMembers: FamilyMember[];
  const scopedRoot =
    options.rootMemberId && options.rootMemberId !== 'all'
      ? memberMap.get(options.rootMemberId) || null
      : null;

  if (scopedRoot) {
    const collected: FamilyMember[] = [];
    const seen = new Set<string>();
    const queue: FamilyMember[] = [scopedRoot];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (seen.has(curr.id)) continue;
      seen.add(curr.id);
      collected.push(curr);
      const kids = allChildren.get(curr.id) || [];
      kids.forEach((k) => queue.push(k));
    }
    scopedMembers = collected;
  } else {
    scopedMembers = members;
  }

  const scopedSet = new Set(scopedMembers.map((m) => m.id));

  // Step 2: Apply gender filter while keeping ancestors of matched descendants
  const matchesFilter = (m: FamilyMember): boolean => {
    if (options.genderFilter === 'all') return true;
    return m.gender === options.genderFilter;
  };

  const includedIds = new Set<string>();
  if (scopedRoot) includedIds.add(scopedRoot.id);

  scopedMembers.forEach((m) => {
    if (matchesFilter(m)) {
      includedIds.add(m.id);
      let curr: FamilyMember | undefined = m;
      const guard = new Set<string>();
      while (curr?.father_id && scopedSet.has(curr.father_id) && !guard.has(curr.father_id)) {
        guard.add(curr.father_id);
        includedIds.add(curr.father_id);
        curr = memberMap.get(curr.father_id);
      }
    }
  });

  const filteredChildren = new Map<string, FamilyMember[]>();
  const rawRoots: FamilyMember[] = [];

  scopedMembers.forEach((m) => {
    if (!includedIds.has(m.id)) return;
    const isTopRoot = scopedRoot
      ? m.id === scopedRoot.id
      : !m.father_id || !includedIds.has(m.father_id);

    if (isTopRoot) {
      rawRoots.push(m);
    } else if (m.father_id && includedIds.has(m.father_id)) {
      const list = filteredChildren.get(m.father_id) || [];
      list.push(m);
      filteredChildren.set(m.father_id, list);
    }
  });

  const orderIndexMap = buildMemberOrderIndexMap(members);
  const sortSiblings = (list: FamilyMember[]) =>
    sortSiblingsOldestFirst(list, orderIndexMap);

  const sortedRawRoots = sortSiblings(rawRoots);

  let totalNodes = 0;
  let totalSpouses = 0;
  let maxDepth = 0;
  const includeSpouses = Boolean(options.showSpouses);

  const buildNode = (m: FamilyMember, depth: number, branchIndex: number): ExportNode => {
    totalNodes++;
    if (depth > maxDepth) maxDepth = depth;
    const spouses = includeSpouses ? parseSpouseNames(m.spouse_info) : [];
    totalSpouses += spouses.length;

    const kids = sortSiblings(filteredChildren.get(m.id) || []);
    const childNodes = kids.map((child, idx) =>
      buildNode(child, depth + 1, depth === 0 ? idx : branchIndex)
    );
    const leafWeight =
      childNodes.length === 0
        ? 1
        : childNodes.reduce((sum, c) => sum + c.leafWeight, 0);

    return {
      member: m,
      spouses,
      children: childNodes,
      depth,
      x: 0,
      y: 0,
      ownLeft: 0,
      ownRight: 0,
      ownWidth: 0,
      blockHeight: 0,
      subtreeWidth: 0,
      leafWeight,
      startAngle: 0,
      endAngle: 0,
      innerR: 0,
      outerR: 0,
      branchIndex,
    };
  };

  const roots = sortedRawRoots.map((r, idx) => buildNode(r, 0, idx));
  const rootDisplayName = scopedRoot
    ? scopedRoot.full_name
    : roots[0]?.member.full_name || 'خلف بن جابر البوحسون';

  return { roots, totalNodes, totalSpouses, maxDepth, rootDisplayName };
}

// ══════════════════════════════════════════════════════════════════════════════
// LAYOUT COMPUTATION (Hierarchical Tree & Radial Fan Chart)
// ══════════════════════════════════════════════════════════════════════════════

const CARD_W = 166;
const CARD_H = 78;
const CARD_H_NO_DATE = 66;
const SPOUSE_W = 136;
const SPOUSE_GAP = 32;
const SPOUSE_H_MULTI = 42;
const SPOUSE_STACK_GAP = 7;
const H_GAP = 26;
const H_GAP_SPOUSES = 34;
const V_GAP = 66;
const HEADER_H = 190;
const FOOTER_H = 156;
const MARGIN_X = 96;
const MARGIN_TOP = 44;

interface HierarchicalLayout {
  roots: ExportNode[];
  logicalWidth: number;
  logicalHeight: number;
  cardW: number;
  cardH: number;
  levelHeights: number[];
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  rootDisplayName: string;
}

function getSpouseCardGeometry(node: ExportNode, cardH: number): {
  spouseCardH: number;
  stackHeight: number;
  stackTopOffset: number;
} {
  const count = node.spouses.length;
  if (count === 0) {
    return { spouseCardH: 0, stackHeight: 0, stackTopOffset: 0 };
  }
  if (count === 1) {
    const spouseCardH = Math.max(50, cardH - 10);
    return {
      spouseCardH,
      stackHeight: spouseCardH,
      stackTopOffset: (cardH - spouseCardH) / 2,
    };
  }
  const spouseCardH = SPOUSE_H_MULTI;
  const stackHeight = count * spouseCardH + (count - 1) * SPOUSE_STACK_GAP;
  return {
    spouseCardH,
    stackHeight,
    stackTopOffset: 0,
  };
}

function computeHierarchicalLayout(
  members: FamilyMember[],
  options: ExportTreeOptions
): HierarchicalLayout {
  const { roots, totalNodes, totalSpouses, maxDepth, rootDisplayName } = buildExportHierarchy(
    members,
    options
  );
  const cardH = options.showDates ? CARD_H : CARD_H_NO_DATE;
  const hGap = options.showSpouses ? H_GAP_SPOUSES : H_GAP;
  const levelHeights: number[] = Array.from({ length: maxDepth + 1 }, () => cardH);

  // Pass 1: Compute per-node bounding extents (including spouse block on left) & row heights
  const computeSubtreeMetrics = (node: ExportNode): number => {
    const hasSpouses = node.spouses.length > 0;
    const { stackHeight } = getSpouseCardGeometry(node, cardH);

    node.ownRight = CARD_W / 2;
    node.ownLeft = hasSpouses ? CARD_W / 2 + SPOUSE_GAP + SPOUSE_W : CARD_W / 2;
    node.ownWidth = node.ownLeft + node.ownRight;
    node.blockHeight = Math.max(cardH, stackHeight);

    if (node.blockHeight > levelHeights[node.depth]) {
      levelHeights[node.depth] = node.blockHeight;
    }

    if (node.children.length === 0) {
      node.subtreeWidth = node.ownWidth;
      return node.subtreeWidth;
    }

    let childrenTotalW = 0;
    node.children.forEach((child, idx) => {
      childrenTotalW += computeSubtreeMetrics(child);
      if (idx < node.children.length - 1) childrenTotalW += hGap;
    });

    node.subtreeWidth = Math.max(node.ownWidth, childrenTotalW);
    return node.subtreeWidth;
  };

  let allRootsWidth = 0;
  roots.forEach((r, idx) => {
    allRootsWidth += computeSubtreeMetrics(r);
    if (idx < roots.length - 1) allRootsWidth += hGap * 2.5;
  });

  // Precompute top Y of each depth row using dynamic per-depth heights
  const levelY: number[] = [];
  let accY = MARGIN_TOP + HEADER_H + 24;
  for (let d = 0; d <= maxDepth; d++) {
    levelY[d] = accY;
    accY += levelHeights[d] + V_GAP;
  }

  const treeContentHeight =
    levelHeights.reduce((sum, h) => sum + h, 0) + maxDepth * V_GAP;

  const logicalWidth = Math.max(1220, Math.ceil(allRootsWidth + MARGIN_X * 2));
  const logicalHeight = Math.max(
    860,
    Math.ceil(MARGIN_TOP + HEADER_H + treeContentHeight + 68 + FOOTER_H + MARGIN_TOP)
  );

  // Pass 2: Assign collision-free RTL coordinates (children positioned first so parent centers cleanly above them)
  const assignPositions = (node: ExportNode, rightEdge: number) => {
    const leftEdge = rightEdge - node.subtreeWidth;
    node.y = levelY[node.depth];

    if (node.children.length === 0) {
      // Exact fit: primary card touches rightEdge, spouse card (if any) touches leftEdge
      node.x = rightEdge - node.ownRight;
      return;
    }

    const childrenTotalW =
      node.children.reduce((acc, c) => acc + c.subtreeWidth, 0) +
      (node.children.length - 1) * hGap;
    const centerOfSpan = (leftEdge + rightEdge) / 2;
    let cursorRight = centerOfSpan + childrenTotalW / 2;

    for (const child of node.children) {
      assignPositions(child, cursorRight);
      cursorRight -= child.subtreeWidth + hGap;
    }

    // Center parent nicely over its children's primary cards while strictly respecting subtree edges
    const firstChildX = node.children[0].x;
    const lastChildX = node.children[node.children.length - 1].x;
    const idealParentX = (firstChildX + lastChildX) / 2;
    const minValidX = leftEdge + node.ownLeft;
    const maxValidX = rightEdge - node.ownRight;
    node.x = Math.min(maxValidX, Math.max(minValidX, idealParentX));
  };

  let rootCursorRight = logicalWidth / 2 + allRootsWidth / 2;
  for (const r of roots) {
    assignPositions(r, rootCursorRight);
    rootCursorRight -= r.subtreeWidth + hGap * 2.5;
  }

  return {
    roots,
    logicalWidth,
    logicalHeight,
    cardW: CARD_W,
    cardH,
    levelHeights,
    totalNodes,
    totalSpouses,
    maxDepth,
    rootDisplayName,
  };
}

interface RadialLayout {
  roots: ExportNode[];
  centerX: number;
  centerY: number;
  centerRadius: number;
  ringThickness: number;
  maxOuterR: number;
  logicalWidth: number;
  logicalHeight: number;
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  rootDisplayName: string;
}

function computeRadialLayout(
  members: FamilyMember[],
  options: ExportTreeOptions
): RadialLayout {
  const { roots, totalNodes, totalSpouses, maxDepth, rootDisplayName } = buildExportHierarchy(
    members,
    options
  );

  const rings = Math.max(1, maxDepth);
  // Dynamically size rings so dense outer rings still have generous arc space
  const totalLeaves = Math.max(1, roots.reduce((s, r) => s + r.leafWeight, 0));
  const centerRadius = options.showSpouses ? 124 : 112;
  const spouseBonus = options.showSpouses ? 18 : 0;
  const baseRingThickness = (rings <= 3 ? 132 : rings <= 5 ? 116 : 104) + spouseBonus;
  const minOuterRadiusForLeaves = Math.min(
    1220,
    Math.max(430 + spouseBonus * 2, (totalLeaves * (options.showSpouses ? 38 : 34)) / (2 * Math.PI))
  );
  const ringThickness = Math.max(
    baseRingThickness,
    Math.ceil((minOuterRadiusForLeaves - centerRadius) / rings)
  );
  const maxOuterR = centerRadius + rings * ringThickness;

  const diameter = maxOuterR * 2;
  const logicalWidth = Math.max(1320, Math.ceil(diameter + 220));
  const logicalHeight = Math.ceil(MARGIN_TOP + HEADER_H + diameter + 90 + FOOTER_H + MARGIN_TOP);
  const centerX = logicalWidth / 2;
  const centerY = MARGIN_TOP + HEADER_H + maxOuterR + 40;

  // Assign concentric polar spans (clockwise starting at -PI/2 top)
  const assignAngles = (node: ExportNode, startA: number, endA: number) => {
    node.startAngle = startA;
    node.endAngle = endA;

    if (node.depth === 0) {
      node.innerR = 0;
      node.outerR = centerRadius;
    } else {
      node.innerR = centerRadius + (node.depth - 1) * ringThickness;
      node.outerR = node.innerR + ringThickness;
    }

    if (node.children.length > 0) {
      const totalWeight = node.children.reduce((s, c) => s + c.leafWeight, 0);
      const span = endA - startA;
      let cursor = startA;
      for (const child of node.children) {
        const childSpan = (child.leafWeight / totalWeight) * span;
        assignAngles(child, cursor, cursor + childSpan);
        cursor += childSpan;
      }
    }
  };

  if (roots.length === 1) {
    assignAngles(roots[0], -Math.PI / 2, Math.PI * 1.5);
  } else if (roots.length > 1) {
    const totalWeight = roots.reduce((s, r) => s + r.leafWeight, 0);
    let cursor = -Math.PI / 2;
    for (const root of roots) {
      const span = (root.leafWeight / totalWeight) * Math.PI * 2;
      assignAngles(root, cursor, cursor + span);
      cursor += span;
    }
  }

  return {
    roots,
    centerX,
    centerY,
    centerRadius,
    ringThickness,
    maxOuterR,
    logicalWidth,
    logicalHeight,
    totalNodes,
    totalSpouses,
    maxDepth,
    rootDisplayName,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// CANVAS 2D RENDERER (Live Preview, 2x/3x PNG, Auto-Sized PDF)
// ══════════════════════════════════════════════════════════════════════════════

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawOrnamentalFrameCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: ThemePalette,
  theme: ExportTheme
) {
  // Gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid dots
  ctx.fillStyle = palette.dotColor;
  const step = 36;
  for (let gx = 40; gx < w - 40; gx += step) {
    for (let gy = 40; gy < h - 40; gy += step) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer border
  ctx.strokeStyle = palette.outerBorder;
  ctx.lineWidth = theme === 'heritage' ? 3.5 : 2;
  drawRoundedRectPath(ctx, 20, 20, w - 40, h - 40, theme === 'heritage' ? 18 : 22);
  ctx.stroke();

  // Inner ornamental border for heritage & radial
  if (theme === 'heritage' || theme === 'radial') {
    ctx.strokeStyle = palette.innerBorder;
    ctx.lineWidth = 1.4;
    drawRoundedRectPath(ctx, 30, 30, w - 60, h - 60, 12);
    ctx.stroke();

    // Corner ornamental diamonds
    const corners = [
      [30, 30],
      [w - 30, 30],
      [30, h - 30],
      [w - 30, h - 30],
    ];
    ctx.fillStyle = palette.accentPrimary;
    for (const [cx, cy] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    }
  }
}

function drawHeaderCanvas(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  palette: ThemePalette,
  options: ExportTreeOptions,
  rootDisplayName: string
) {
  const cx = logicalWidth / 2;

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';

  // Top decorative emblem
  ctx.fillStyle = palette.accentPrimary;
  ctx.beginPath();
  ctx.arc(cx, MARGIN_TOP + 22, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette.accentSecondary;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 120, MARGIN_TOP + 22);
  ctx.lineTo(cx - 16, MARGIN_TOP + 22);
  ctx.moveTo(cx + 16, MARGIN_TOP + 22);
  ctx.lineTo(cx + 120, MARGIN_TOP + 22);
  ctx.stroke();

  // Official Title (fit smoothly without horizontal squashing)
  ctx.fillStyle = palette.titleColor;
  drawFittedArabicText(ctx, OFFICIAL_TREE_HEADER, cx, MARGIN_TOP + 76, logicalWidth - 140, {
    weight: 800,
    maxSize: 32,
    minSize: 20,
    fontFamily: palette.fontDisplay,
    align: 'center',
  });

  // Scoped subtitle
  const subtitleParts: string[] = [
    options.rootMemberId === 'all'
      ? 'المشجرة العائلية الكاملة الموثّقة'
      : `فرع وذرية: ${rootDisplayName}`,
  ];
  if (options.genderFilter === 'male') subtitleParts.push('الذكور فقط');
  else if (options.genderFilter === 'female') subtitleParts.push('الإناث فقط');
  if (options.theme === 'radial') subtitleParts.push('مخطط مروحي دائري');
  else if (options.theme === 'heritage') subtitleParts.push('إصدار المجالس التراثي');
  if (options.showSpouses) subtitleParts.push('شامل الزوجات والأزواج');

  ctx.fillStyle = palette.subtitleColor;
  drawFittedArabicText(
    ctx,
    joinRTLSegments(subtitleParts),
    cx,
    MARGIN_TOP + 118,
    logicalWidth - 160,
    {
      weight: 700,
      maxSize: 20,
      minSize: 13,
      fontFamily: palette.fontBody,
      align: 'center',
    }
  );

  // Subtle divider bar under header
  const grad = ctx.createLinearGradient(cx - 280, 0, cx + 280, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.5, palette.accentSecondary);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 280, MARGIN_TOP + 148);
  ctx.lineTo(cx + 280, MARGIN_TOP + 148);
  ctx.stroke();

  ctx.restore();
}

function drawInterlockingRingsCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  palette: ThemePalette,
  badgeRadius = 8.5
) {
  ctx.save();
  // Delicate medallion backing
  ctx.fillStyle = palette.marriageBadgeBg;
  ctx.strokeStyle = palette.marriageLine;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(cx, cy, badgeRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const ringR = badgeRadius * 0.4;
  const offset = badgeRadius * 0.27;

  // Left ring
  ctx.strokeStyle = palette.marriageRing;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx - offset, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Right ring
  ctx.strokeStyle = palette.marriageLine;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx + offset, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Top interlocking overlap arc from left ring over right ring
  ctx.strokeStyle = palette.marriageRing;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx - offset, cy, ringR, -0.75, 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawFooterCanvas(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  palette: ThemePalette,
  totalNodes: number,
  maxDepth: number,
  showSpouses = false,
  totalSpouses = 0
) {
  const footerX = 48;
  const footerW = logicalWidth - 96;
  const footerY = logicalHeight - MARGIN_TOP - FOOTER_H + 8;
  const footerH = FOOTER_H - 22;

  ctx.save();
  // Footer card container
  ctx.fillStyle = palette.footerBg;
  ctx.strokeStyle = palette.footerBorder;
  ctx.lineWidth = 1.5;
  drawRoundedRectPath(ctx, footerX, footerY, footerW, footerH, 16);
  ctx.fill();
  ctx.stroke();

  // Left side: QR Code box linking to live site
  const qrSize = 96;
  const qrPad = 10;
  const qrX = footerX + 20;
  const qrY = footerY + (footerH - qrSize) / 2;

  ctx.fillStyle = palette.qrLight;
  ctx.strokeStyle = palette.footerBorder;
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 10);
  ctx.fill();
  ctx.stroke();

  drawQRCodeOnCanvas(ctx, QR_MATRIX_CACHE, qrX, qrY, qrSize, palette.qrDark, palette.qrLight);

  // QR label beside QR code (separate LTR direction for URL to avoid BiDi scrambling)
  const qrTextX = qrX + qrSize + qrPad + 8;
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.titleColor;
  ctx.font = `700 15px ${palette.fontBody}`;
  ctx.fillText('تصفّح المشجرة التفاعلية', qrTextX, qrY + 34);
  ctx.fillStyle = palette.metaText;
  ctx.font = `500 12px ${palette.fontBody}`;
  ctx.fillText('امسح الرمز للوصول المباشر', qrTextX, qrY + 84);
  ctx.restore();

  ctx.save();
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.subtitleColor;
  ctx.font = `700 14px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(LIVE_SITE_DISPLAY, qrTextX, qrY + 60);
  ctx.restore();

  // Right side (RTL): Documentation stats & date & legend
  const rightX = footerX + footerW - 24;
  const maxRightInfoW = Math.max(260, footerW - (qrSize + 250));
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.titleColor;
  drawFittedArabicText(ctx, `تاريخ الإصدار: ${getArabicIssueDate()}`, rightX, footerY + 38, maxRightInfoW, {
    weight: 800,
    maxSize: 17,
    minSize: 12,
    fontFamily: palette.fontBody,
    align: 'right',
  });

  ctx.fillStyle = palette.subtitleColor;
  const statsSegments =
    showSpouses && totalSpouses > 0
      ? [
          `عدد الأفراد: ${formatArabicMembers(totalNodes)}`,
          `المصاهرات: ${formatArabicSpouses(totalSpouses)}`,
          `عدد الأجيال: ${formatArabicGenerations(maxDepth + 1)}`,
        ]
      : [
          `عدد الأفراد في المشجرة: ${formatArabicMembers(totalNodes)}`,
          `عدد الأجيال: ${formatArabicGenerations(maxDepth + 1)}`,
        ];
  drawFittedArabicText(ctx, joinRTLSegments(statsSegments), rightX, footerY + 68, maxRightInfoW, {
    weight: 700,
    maxSize: 15,
    minSize: 11,
    fontFamily: palette.fontBody,
    align: 'right',
  });

  // Compact Legend row
  const legendY = footerY + 102;
  const legendItems = [
    { label: 'الأبناء والآباء (أحياء)', color: palette.maleHeader },
    { label: 'البنات (أحياء)', color: palette.femaleHeader },
    { label: 'رحمهم الله', color: palette.deceasedHeader },
  ];

  let cursorX = rightX;
  ctx.font = `600 13px ${palette.fontBody}`;
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(cursorX - 6, legendY - 4, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.metaText;
    ctx.fillText(item.label, cursorX - 18, legendY);
    const textW = ctx.measureText(item.label).width;
    cursorX -= textW + 36;
  }

  // Dynamic Spouse / Marriage legend entry when enabled
  if (showSpouses) {
    // Miniature dashed spouse card swatch + tiny interlocking rings
    ctx.save();
    ctx.fillStyle = palette.spouseFemaleBgBottom;
    ctx.strokeStyle = palette.marriageLine;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([3, 2]);
    drawRoundedRectPath(ctx, cursorX - 16, legendY - 10, 16, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawInterlockingRingsCanvas(ctx, cursorX - 24, legendY - 4.5, palette, 5.8);

    const spouseLegendLabel = 'الزوج / الزوجة (مصاهرة)';
    ctx.fillStyle = palette.metaText;
    ctx.font = `600 13px ${palette.fontBody}`;
    ctx.fillText(spouseLegendLabel, cursorX - 35, legendY);
  }

  ctx.restore();
}

function drawSpouseGroupCanvas(
  ctx: CanvasRenderingContext2D,
  node: ExportNode,
  cardW: number,
  cardH: number,
  palette: ThemePalette
) {
  if (node.spouses.length === 0) return;

  const { spouseCardH, stackTopOffset } = getSpouseCardGeometry(node, cardH);
  const memberLeftX = node.x - cardW / 2;
  const spouseRightX = memberLeftX - SPOUSE_GAP;
  const spouseLeftX = spouseRightX - SPOUSE_W;
  const anchorY = node.y + cardH / 2;
  const spouseIsFemale = node.member.gender === 'male';

  const bgTop = spouseIsFemale ? palette.spouseFemaleBgTop : palette.spouseMaleBgTop;
  const bgBottom = spouseIsFemale ? palette.spouseFemaleBgBottom : palette.spouseMaleBgBottom;
  const borderColor = spouseIsFemale ? palette.spouseFemaleBorder : palette.spouseMaleBorder;
  const textColor = spouseIsFemale ? palette.spouseFemaleText : palette.spouseMaleText;
  const kickerColor = spouseIsFemale ? palette.spouseFemaleKicker : palette.spouseMaleKicker;
  const roleLabel = spouseIsFemale ? 'الزوجة' : 'الزوج';

  // 1. Royal marriage connector(s)
  ctx.save();
  ctx.strokeStyle = palette.marriageLine;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (node.spouses.length === 1) {
    const sy = node.y + stackTopOffset;
    const midY = sy + spouseCardH / 2;
    // Delicate parallel double hairline
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(memberLeftX, midY - 1.5);
    ctx.lineTo(spouseRightX, midY - 1.5);
    ctx.moveTo(memberLeftX, midY + 1.5);
    ctx.lineTo(spouseRightX, midY + 1.5);
    ctx.stroke();

    drawInterlockingRingsCanvas(ctx, (memberLeftX + spouseRightX) / 2, midY, palette, 8.2);
  } else {
    const branchX = spouseRightX + 9;
    const firstCenterY = node.y + stackTopOffset + spouseCardH / 2;
    const lastCenterY =
      node.y +
      stackTopOffset +
      (node.spouses.length - 1) * (spouseCardH + SPOUSE_STACK_GAP) +
      spouseCardH / 2;
    const spineTop = Math.min(anchorY, firstCenterY);
    const spineBottom = Math.max(anchorY, lastCenterY);

    // Double lead-in from member card to vertical marriage spine
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(memberLeftX, anchorY - 1.4);
    ctx.lineTo(branchX, anchorY - 1.4);
    ctx.moveTo(memberLeftX, anchorY + 1.4);
    ctx.lineTo(branchX, anchorY + 1.4);
    ctx.stroke();

    // Vertical bracket spine + horizontal ticks into each spouse card
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(branchX, spineTop);
    ctx.lineTo(branchX, spineBottom);
    for (let i = 0; i < node.spouses.length; i++) {
      const cy = node.y + stackTopOffset + i * (spouseCardH + SPOUSE_STACK_GAP) + spouseCardH / 2;
      ctx.moveTo(branchX, cy);
      ctx.lineTo(spouseRightX, cy);
    }
    ctx.stroke();

    drawInterlockingRingsCanvas(ctx, (memberLeftX + branchX) / 2, anchorY, palette, 7.6);
  }
  ctx.restore();

  // 2. Soft, refined spouse mini-cards (dashed border + pastel gradient)
  node.spouses.forEach((spouseName, idx) => {
    const sy = node.y + stackTopOffset + idx * (spouseCardH + SPOUSE_STACK_GAP);
    const cx = spouseLeftX + SPOUSE_W / 2;

    ctx.save();
    ctx.shadowColor = palette.cardShadow;
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;

    const grad = ctx.createLinearGradient(spouseLeftX, sy, spouseLeftX, sy + spouseCardH);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBottom);
    ctx.fillStyle = grad;
    drawRoundedRectPath(ctx, spouseLeftX, sy, SPOUSE_W, spouseCardH, 10);
    ctx.fill();

    // Soft dashed outline to visually distinguish in-law from primary bloodline
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4.5, 3]);
    drawRoundedRectPath(ctx, spouseLeftX, sy, SPOUSE_W, spouseCardH, 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Subtle delicate top ornament bar
    ctx.fillStyle = borderColor;
    ctx.globalAlpha = 0.45;
    drawRoundedRectPath(ctx, cx - 22, sy + 4, 44, 2, 1);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    const lines = wrapArabicNameTwoLines(spouseName, 18);
    const maxSpouseTextW = SPOUSE_W - 16;

    if (node.spouses.length === 1) {
      // Single spouse card: role kicker + crisp 1-or-2 line name
      ctx.fillStyle = kickerColor;
      drawFittedArabicText(ctx, roleLabel, cx, sy + 18, maxSpouseTextW, {
        weight: 600,
        maxSize: 9.5,
        minSize: 8.5,
        fontFamily: palette.fontBody,
        align: 'center',
      });

      ctx.fillStyle = textColor;
      if (lines.length === 1) {
        drawFittedArabicText(ctx, lines[0], cx, sy + spouseCardH * 0.66, maxSpouseTextW, {
          weight: 700,
          maxSize: 12.5,
          minSize: 9.5,
          fontFamily: palette.fontBody,
          align: 'center',
        });
      } else {
        drawFittedArabicText(ctx, lines[0], cx, sy + 35, maxSpouseTextW, {
          weight: 700,
          maxSize: 11.5,
          minSize: 9,
          fontFamily: palette.fontBody,
          align: 'center',
        });
        drawFittedArabicText(ctx, lines[1], cx, sy + 50, maxSpouseTextW, {
          weight: 700,
          maxSize: 11.5,
          minSize: 9,
          fontFamily: palette.fontBody,
          align: 'center',
        });
      }
    } else {
      // Compact stacked multi-spouse card
      if (lines.length === 1) {
        ctx.fillStyle = kickerColor;
        drawFittedArabicText(ctx, `${roleLabel} ${idx + 1}`, cx, sy + 15.5, maxSpouseTextW, {
          weight: 600,
          maxSize: 8.8,
          minSize: 8,
          fontFamily: palette.fontBody,
          align: 'center',
        });

        ctx.fillStyle = textColor;
        drawFittedArabicText(ctx, lines[0], cx, sy + 32, maxSpouseTextW, {
          weight: 700,
          maxSize: 11.5,
          minSize: 9,
          fontFamily: palette.fontBody,
          align: 'center',
        });
      } else {
        ctx.fillStyle = textColor;
        drawFittedArabicText(ctx, lines[0], cx, sy + 20, maxSpouseTextW, {
          weight: 700,
          maxSize: 10.8,
          minSize: 8.5,
          fontFamily: palette.fontBody,
          align: 'center',
        });
        drawFittedArabicText(ctx, lines[1], cx, sy + 34.5, maxSpouseTextW, {
          weight: 700,
          maxSize: 10.8,
          minSize: 8.5,
          fontFamily: palette.fontBody,
          align: 'center',
        });
      }
    }

    ctx.restore();
  });
}

function drawHierarchicalNodesCanvas(
  ctx: CanvasRenderingContext2D,
  layout: HierarchicalLayout,
  palette: ThemePalette,
  options: ExportTreeOptions,
  avatarMap: Map<string, HTMLImageElement> = new Map()
) {
  const { roots, cardW, cardH, levelHeights } = layout;

  // Pass 1: Smooth orthogonal lineage connectors (respecting dynamic row heights)
  const drawConnectors = (node: ExportNode) => {
    if (node.children.length === 0) return;
    const parentBottomY = node.y + cardH;
    const rowBottomY = node.y + (levelHeights[node.depth] || cardH);
    const midY = rowBottomY + V_GAP / 2;

    ctx.save();
    ctx.strokeStyle = palette.connectorLine;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Stem down from parent
    ctx.beginPath();
    ctx.moveTo(node.x, parentBottomY);
    ctx.lineTo(node.x, midY);
    ctx.stroke();

    // Horizontal rail connecting parent stem and all children stems (handles 1 or more children safely)
    const railPointsX = [node.x, ...node.children.map((c) => c.x)];
    const minRailX = Math.min(...railPointsX);
    const maxRailX = Math.max(...railPointsX);
    if (maxRailX - minRailX > 0.5) {
      ctx.beginPath();
      ctx.moveTo(minRailX, midY);
      ctx.lineTo(maxRailX, midY);
      ctx.stroke();
    }

    // Stems down to each child
    for (const child of node.children) {
      ctx.beginPath();
      ctx.moveTo(child.x, midY);
      ctx.lineTo(child.x, child.y);
      ctx.stroke();
      drawConnectors(child);
    }
    ctx.restore();
  };

  roots.forEach(drawConnectors);

  // Pass 2: Member cards + optional linked spouse groups
  const drawCard = (node: ExportNode) => {
    // Draw spouse cards & marriage link first so primary card sits cleanly on top
    if (options.showSpouses && node.spouses.length > 0) {
      drawSpouseGroupCanvas(ctx, node, cardW, cardH, palette);
    }

    const m = node.member;
    const isRoot = node.depth === 0;
    const isFemale = m.gender === 'female';
    const isDeceased = !m.is_living;

    const bg = isRoot
      ? palette.rootBg
      : isDeceased
      ? palette.deceasedBg
      : isFemale
      ? palette.femaleBg
      : palette.maleBg;
    const border = isRoot
      ? palette.rootBorder
      : isDeceased
      ? palette.deceasedBorder
      : isFemale
      ? palette.femaleBorder
      : palette.maleBorder;
    const header = isRoot
      ? palette.rootHeader
      : isDeceased
      ? palette.deceasedHeader
      : isFemale
      ? palette.femaleHeader
      : palette.maleHeader;
    const textColor = isRoot
      ? palette.rootText
      : isDeceased
      ? palette.deceasedText
      : isFemale
      ? palette.femaleText
      : palette.maleText;

    const x = node.x - cardW / 2;
    const y = node.y;

    ctx.save();
    ctx.shadowColor = palette.cardShadow;
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    ctx.fillStyle = bg;
    drawRoundedRectPath(ctx, x, y, cardW, cardH, 12);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = border;
    ctx.lineWidth = isRoot ? 2.4 : 1.6;
    drawRoundedRectPath(ctx, x, y, cardW, cardH, 12);
    ctx.stroke();

    // Top accent bar clipped inside card
    ctx.save();
    drawRoundedRectPath(ctx, x, y, cardW, cardH, 12);
    ctx.clip();
    ctx.fillStyle = header;
    ctx.fillRect(x, y, cardW, isRoot ? 7 : 5);
    ctx.restore();

    // Optional male-only circular avatar on the right side of the card
    const avatarImg = m.gender === 'male' ? avatarMap.get(m.id) : undefined;
    let textCenterX = node.x;
    let textMaxW = cardW - 20;

    if (avatarImg) {
      const avatarR = options.showDates ? 20 : 18;
      const avatarCx = x + cardW - 10 - avatarR;
      const avatarCy = y + (isRoot ? 7 : 5) + (cardH - (isRoot ? 7 : 5)) / 2;
      drawCircularAvatarCover(ctx, avatarImg, avatarCx, avatarCy, avatarR, border, '#ffffff');
      const textLeft = x + 10;
      const textRight = avatarCx - avatarR - 8;
      textCenterX = (textLeft + textRight) / 2;
      textMaxW = Math.max(54, textRight - textLeft);
    }

    // Name text (fitted via font-step-down, never squashed)
    const displayName = getCardDisplayName(m, isRoot);
    ctx.fillStyle = textColor;
    const nameY = options.showDates ? y + 36 : y + 40;
    drawFittedArabicText(ctx, displayName, textCenterX, nameY, textMaxW, {
      weight: isRoot ? 800 : 700,
      maxSize: 15,
      minSize: 10.5,
      fontFamily: palette.fontBody,
      align: 'center',
    });

    // Optional generation / dates subtitle
    if (options.showDates) {
      const dateStr = m.birth_date
        ? m.death_date
          ? isolateLTR(`${toLatinDigits(m.birth_date)} – ${toLatinDigits(m.death_date)}`)
          : isolateLTR(toLatinDigits(m.birth_date))
        : !m.is_living
        ? m.gender === 'female'
          ? 'رحمها الله'
          : 'رحمه الله'
        : `الجيل ${toLatinDigits(String(m.generation || node.depth + 1))}`;
      ctx.fillStyle = palette.dateText;
      drawFittedArabicText(ctx, dateStr, textCenterX, y + 59, textMaxW, {
        weight: 600,
        maxSize: 11,
        minSize: 8.5,
        fontFamily: palette.fontBody,
        align: 'center',
      });
    }

    ctx.restore();

    node.children.forEach(drawCard);
  };

  roots.forEach(drawCard);
}

function drawRadialFanCanvas(
  ctx: CanvasRenderingContext2D,
  layout: RadialLayout,
  palette: ThemePalette,
  showSpouses = false
) {
  const { roots, centerX, centerY, centerRadius } = layout;

  // Draw outer generations first (or ring by ring)
  const drawSector = (node: ExportNode) => {
    if (node.depth > 0) {
      const m = node.member;
      const isFemale = m.gender === 'female';
      const isDeceased = !m.is_living;
      const branchTint = RADIAL_BRANCH_TINTS[node.branchIndex % RADIAL_BRANCH_TINTS.length];

      const fill = isDeceased
        ? palette.deceasedBg
        : isFemale
        ? palette.femaleBg
        : branchTint.fill;
      const stroke = isDeceased
        ? palette.deceasedBorder
        : isFemale
        ? palette.femaleBorder
        : branchTint.stroke;
      const textColor = isDeceased
        ? palette.deceasedText
        : isFemale
        ? palette.femaleText
        : branchTint.text;

      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, centerY, node.outerR, node.startAngle, node.endAngle, false);
      ctx.arc(centerX, centerY, node.innerR, node.endAngle, node.startAngle, true);
      ctx.closePath();

      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Label placement inside sector
      const midAngle = (node.startAngle + node.endAngle) / 2;
      const midR = (node.innerR + node.outerR) / 2;
      const arcLen = (node.endAngle - node.startAngle) * midR;
      const radialLen = node.outerR - node.innerR - 14;
      const displayName = getCardDisplayName(m, false);

      const lx = centerX + Math.cos(midAngle) * midR;
      const ly = centerY + Math.sin(midAngle) * midR;

      ctx.translate(lx, ly);

      // If arc is wider than radial thickness, write tangentially; else write radially
      const useTangential = arcLen >= 72;
      let rot = useTangential ? midAngle + Math.PI / 2 : midAngle;
      // Keep text right-side-up
      const norm = ((rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (norm > Math.PI / 2 && norm < (Math.PI * 3) / 2) {
        rot += Math.PI;
      }

      ctx.rotate(rot);
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textColor;

      const fontSize = useTangential
        ? Math.min(16, Math.max(11, Math.floor(arcLen / 6)))
        : Math.min(14, Math.max(9.5, Math.floor(arcLen * 0.45)));

      const canShowSpouseSubline =
        showSpouses &&
        node.spouses.length > 0 &&
        ((useTangential && arcLen >= 84 && radialLen >= 60) ||
          (!useTangential && arcLen >= 30 && radialLen >= 88));

      if (arcLen >= 13) {
        const maxLabelW = useTangential ? Math.max(40, arcLen - 14) : Math.max(36, radialLen);
        drawFittedArabicText(ctx, displayName, 0, canShowSpouseSubline ? -8 : 0, maxLabelW, {
          weight: 700,
          maxSize: fontSize,
          minSize: 8,
          fontFamily: palette.fontBody,
          align: 'center',
          baseline: 'middle',
        });

        if (canShowSpouseSubline) {
          const spouseSummary =
            node.spouses.length === 1
              ? `⚭ ${node.spouses[0]}`
              : `⚭ ${node.spouses[0]} (+${node.spouses.length - 1})`;
          ctx.fillStyle =
            m.gender === 'male' ? palette.spouseFemaleKicker : palette.spouseMaleKicker;
          drawFittedArabicText(ctx, spouseSummary, 0, 10, maxLabelW, {
            weight: 600,
            maxSize: Math.max(8.5, fontSize - 3.5),
            minSize: 7.5,
            fontFamily: palette.fontBody,
            align: 'center',
            baseline: 'middle',
          });
        }
      }
      ctx.restore();
    }

    node.children.forEach(drawSector);
  };

  roots.forEach(drawSector);

  // Draw ornate center medallion for patriarch
  ctx.save();
  ctx.shadowColor = palette.cardShadow;
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;

  const medGrad = ctx.createRadialGradient(
    centerX,
    centerY - 24,
    12,
    centerX,
    centerY,
    centerRadius
  );
  medGrad.addColorStop(0, '#fffdf5');
  medGrad.addColorStop(1, palette.rootBg);

  ctx.beginPath();
  ctx.arc(centerX, centerY, centerRadius, 0, Math.PI * 2);
  ctx.fillStyle = medGrad;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.lineWidth = 4;
  ctx.strokeStyle = palette.rootBorder;
  ctx.stroke();

  // Inner golden ring
  ctx.beginPath();
  ctx.arc(centerX, centerY, centerRadius - 9, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.accentSecondary;
  ctx.stroke();

  const rootSpouses = showSpouses && roots[0]?.spouses.length ? roots[0].spouses : [];

  ctx.fillStyle = palette.subtitleColor;
  drawFittedArabicText(
    ctx,
    'الجد المختار',
    centerX,
    centerY - (rootSpouses.length > 0 ? 36 : 26),
    centerRadius * 1.4,
    {
      weight: 700,
      maxSize: 13,
      minSize: 10,
      fontFamily: palette.fontBody,
      align: 'center',
      baseline: 'middle',
    }
  );

  ctx.fillStyle = palette.rootText;
  drawFittedArabicText(
    ctx,
    layout.rootDisplayName,
    centerX,
    centerY - (rootSpouses.length > 0 ? 8 : -4),
    centerRadius * 1.65,
    {
      weight: 800,
      maxSize: 18,
      minSize: 12,
      fontFamily: palette.fontDisplay,
      align: 'center',
      baseline: 'middle',
    }
  );

  if (rootSpouses.length > 0) {
    const spouseLabel =
      rootSpouses.length === 1
        ? `⚭ ${rootSpouses[0]}`
        : `⚭ ${joinRTLSegments(rootSpouses)}`;
    ctx.fillStyle = palette.marriageRing;
    drawFittedArabicText(ctx, spouseLabel, centerX, centerY + 18, centerRadius * 1.55, {
      weight: 600,
      maxSize: 11,
      minSize: 8.5,
      fontFamily: palette.fontBody,
      align: 'center',
      baseline: 'middle',
    });
  }

  ctx.fillStyle = palette.metaText;
  drawFittedArabicText(
    ctx,
    joinRTLSegments([
      formatArabicMembers(layout.totalNodes),
      formatArabicGenerations(layout.maxDepth + 1),
    ]),
    centerX,
    centerY + (rootSpouses.length > 0 ? 44 : 34),
    centerRadius * 1.5,
    {
      weight: 600,
      maxSize: 12,
      minSize: 9.5,
      fontFamily: palette.fontBody,
      align: 'center',
      baseline: 'middle',
    }
  );
  ctx.restore();
}

interface PreparedTreeScene {
  palette: ThemePalette;
  logicalWidth: number;
  logicalHeight: number;
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  rootDisplayName: string;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

function prepareTreeScene(
  members: FamilyMember[],
  options: ExportTreeOptions,
  avatarMap: Map<string, HTMLImageElement> = new Map()
): PreparedTreeScene {
  const palette = THEME_PALETTES[options.theme];

  if (options.theme === 'classic_a3') {
    const memberMap = new Map<string, FamilyMember>();
    members.forEach((m) => memberMap.set(m.id, m));
    const { roots, totalNodes, totalSpouses, maxDepth, rootDisplayName } = buildExportHierarchy(
      members,
      options
    );
    const classicLayout = computeClassicA3Layout(
      roots,
      totalNodes,
      totalSpouses,
      maxDepth,
      rootDisplayName,
      options.rootMemberId !== 'all',
      memberMap,
      Boolean(options.showSpouses)
    );

    return {
      palette,
      logicalWidth: classicLayout.logicalWidth,
      logicalHeight: classicLayout.logicalHeight,
      totalNodes: classicLayout.totalNodes,
      totalSpouses: classicLayout.totalSpouses,
      maxDepth: classicLayout.maxDepth,
      rootDisplayName: classicLayout.rootDisplayName,
      draw: (ctx: CanvasRenderingContext2D) => {
        drawClassicA3TreeCanvas(
          ctx,
          classicLayout,
          CLASSIC_A3_POSTER_TITLE,
          LIVE_SITE_DISPLAY,
          Boolean(options.showSpouses)
        );
      },
    };
  }

  const radialLayout =
    options.theme === 'radial' ? computeRadialLayout(members, options) : null;
  const treeLayout =
    options.theme !== 'radial' ? computeHierarchicalLayout(members, options) : null;

  const logicalWidth = radialLayout ? radialLayout.logicalWidth : treeLayout!.logicalWidth;
  const logicalHeight = radialLayout ? radialLayout.logicalHeight : treeLayout!.logicalHeight;
  const totalNodes = radialLayout ? radialLayout.totalNodes : treeLayout!.totalNodes;
  const totalSpouses = radialLayout ? radialLayout.totalSpouses : treeLayout!.totalSpouses;
  const maxDepth = radialLayout ? radialLayout.maxDepth : treeLayout!.maxDepth;
  const rootDisplayName = radialLayout ? radialLayout.rootDisplayName : treeLayout!.rootDisplayName;

  const draw = (ctx: CanvasRenderingContext2D) => {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    drawOrnamentalFrameCanvas(ctx, logicalWidth, logicalHeight, palette, options.theme);
    drawHeaderCanvas(ctx, logicalWidth, palette, options, rootDisplayName);

    if (radialLayout) {
      drawRadialFanCanvas(ctx, radialLayout, palette, Boolean(options.showSpouses));
    } else if (treeLayout) {
      drawHierarchicalNodesCanvas(ctx, treeLayout, palette, options, avatarMap);
    }

    drawFooterCanvas(
      ctx,
      logicalWidth,
      logicalHeight,
      palette,
      totalNodes,
      maxDepth,
      Boolean(options.showSpouses),
      totalSpouses
    );
  };

  return {
    palette,
    logicalWidth,
    logicalHeight,
    totalNodes,
    totalSpouses,
    maxDepth,
    rootDisplayName,
    draw,
  };
}

/**
 * Samples a grid of pixels across the canvas to confirm the browser did not silently
 * drop the GPU backing buffer (which produces an all-transparent or all-black image).
 */
function isCanvasEffectivelyBlank(canvas: HTMLCanvasElement): boolean {
  if (canvas.width === 0 || canvas.height === 0) return true;
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;

  try {
    const steps = 4;
    let nonZeroAlphaCount = 0;
    let nonBlackCount = 0;
    for (let gy = 1; gy <= steps; gy++) {
      for (let gx = 1; gx <= steps; gx++) {
        const px = Math.min(canvas.width - 1, Math.floor((canvas.width * gx) / (steps + 1)));
        const py = Math.min(canvas.height - 1, Math.floor((canvas.height * gy) / (steps + 1)));
        const data = ctx.getImageData(px, py, 1, 1).data;
        if (data[3] > 0) nonZeroAlphaCount++;
        if (data[0] > 8 || data[1] > 8 || data[2] > 8) nonBlackCount++;
      }
    }
    return nonZeroAlphaCount === 0 || nonBlackCount === 0;
  } catch {
    // If pixel readback is restricted, assume rendered content is valid
    return false;
  }
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Renders the selected family tree chart onto an HTML5 Canvas (for live preview, PNG 2x/3x/4x, or Share).
 */
export async function renderTreeToCanvas(
  canvas: HTMLCanvasElement,
  members: FamilyMember[],
  options: ExportTreeOptions,
  overrideScale?: number
): Promise<ExportRenderStats> {
  const [, avatarMap] = await Promise.all([
    ensureArabicFontsLoaded(),
    options.theme !== 'radial' && options.theme !== 'classic_a3'
      ? preloadMemberAvatars(members)
      : Promise.resolve(new Map<string, HTMLImageElement>()),
  ]);

  const requestedScale = overrideScale ?? getScaleForResolution(options.resolution);
  const scene = prepareTreeScene(members, options, avatarMap);
  const safe = computeSafeExportDimensions(scene.logicalWidth, scene.logicalHeight, requestedScale);

  canvas.dir = 'rtl';
  canvas.width = safe.width;
  canvas.height = safe.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة سياق الرسم (Canvas 2D)');
  }

  ctx.save();
  ctx.scale(safe.scale, safe.scale);
  scene.draw(ctx);
  ctx.restore();

  return {
    totalNodes: scene.totalNodes,
    totalSpouses: scene.totalSpouses,
    maxDepth: scene.maxDepth,
    width: safe.width,
    height: safe.height,
    logicalWidth: scene.logicalWidth,
    logicalHeight: scene.logicalHeight,
    scale: safe.scale,
    requestedScale,
    wasClamped: safe.wasClamped,
    rootDisplayName: scene.rootDisplayName,
  };
}

/**
 * Safely exports a high-resolution PNG Blob with automatic blank-canvas verification
 * and graceful scale step-down if the browser rejects huge GPU allocations.
 */
export async function renderTreeToSafePNGBlob(
  members: FamilyMember[],
  options: ExportTreeOptions,
  overrideScale?: number,
  onProgress?: (percent: number, message?: string) => void
): Promise<{ blob: Blob; stats: ExportRenderStats }> {
  onProgress?.(10, 'جاري تحميل الخطوط العربية وصور الأفراد...');
  const [, avatarMap] = await Promise.all([
    ensureArabicFontsLoaded(),
    options.theme !== 'radial' && options.theme !== 'classic_a3'
      ? preloadMemberAvatars(members)
      : Promise.resolve(new Map<string, HTMLImageElement>()),
  ]);

  onProgress?.(32, 'جاري حساب تخطيط المشجرة بدقة عالية...');
  const requestedScale = overrideScale ?? getScaleForResolution(options.resolution);
  const scene = prepareTreeScene(members, options, avatarMap);
  const initialSafe = computeSafeExportDimensions(
    scene.logicalWidth,
    scene.logicalHeight,
    requestedScale
  );

  const attemptScales = [
    initialSafe.scale,
    Math.max(1, Number((initialSafe.scale * 0.75).toFixed(2))),
    Math.max(1, Number((initialSafe.scale * 0.55).toFixed(2))),
  ];

  for (let i = 0; i < attemptScales.length; i++) {
    const attemptScale = attemptScales[i];
    const pixelW = Math.max(1, Math.round(scene.logicalWidth * attemptScale));
    const pixelH = Math.max(1, Math.round(scene.logicalHeight * attemptScale));

    onProgress?.(
      i === 0 ? 52 : 60,
      i === 0
        ? 'جاري رسم بطاقات المشجرة بدقة فائقة...'
        : 'جاري إعادة ضبط الدقة لتناسب ذاكرة الجهاز...'
    );

    const offscreen = document.createElement('canvas');
    offscreen.dir = 'rtl';
    offscreen.width = pixelW;
    offscreen.height = pixelH;

    const ctx = offscreen.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.scale(attemptScale, attemptScale);
      scene.draw(ctx);
      ctx.restore();

      if (!isCanvasEffectivelyBlank(offscreen)) {
        onProgress?.(82, 'جاري حفظ ملف الصورة PNG...');
        const blob = await canvasToBlobAsync(offscreen, 'image/png', 1.0);
        // Release GPU backing buffer immediately
        offscreen.width = 0;
        offscreen.height = 0;

        if (blob && blob.size > 1500) {
          onProgress?.(100, 'تم تجهيز الصورة بنجاح');
          return {
            blob,
            stats: {
              totalNodes: scene.totalNodes,
              totalSpouses: scene.totalSpouses,
              maxDepth: scene.maxDepth,
              width: pixelW,
              height: pixelH,
              logicalWidth: scene.logicalWidth,
              logicalHeight: scene.logicalHeight,
              scale: attemptScale,
              requestedScale,
              wasClamped: attemptScale < requestedScale - 0.02,
              rootDisplayName: scene.rootDisplayName,
            },
          };
        }
      }
    }

    offscreen.width = 0;
    offscreen.height = 0;
  }

  throw new Error('تعذر إنشاء صورة PNG بسبب قيود الذاكرة في المتصفح — يُنصح بتجربة صيغة PDF أو SVG.');
}

/**
 * Generates an ultra-high-resolution print-ready PDF Blob using safe seamless Canvas tiling.
 * Even huge trees at 4x (300 DPI) export sharply on desktop and mobile without blank canvases.
 */
export async function renderTreeToUltraHDAutoSizedPDF(
  members: FamilyMember[],
  options: ExportTreeOptions,
  onProgress?: (percent: number) => void
): Promise<{ blob: Blob; stats: ExportRenderStats; tileCount: number }> {
  onProgress?.(6);
  const [, avatarMap] = await Promise.all([
    ensureArabicFontsLoaded(),
    options.theme !== 'radial' && options.theme !== 'classic_a3'
      ? preloadMemberAvatars(members)
      : Promise.resolve(new Map<string, HTMLImageElement>()),
  ]);
  onProgress?.(14);

  const requestedScale = getScaleForResolution(options.resolution);
  const scene = prepareTreeScene(members, options, avatarMap);

  // Full target dimensions at requested scale (tiled cleanly so individual canvases stay tiny & safe)
  // Cap total logical*scale at 28,000px per axis to prevent excessive memory / PDF file bloat
  const MAX_TILED_AXIS = 28000;
  let effectiveScale = requestedScale;
  if (
    scene.logicalWidth * effectiveScale > MAX_TILED_AXIS ||
    scene.logicalHeight * effectiveScale > MAX_TILED_AXIS
  ) {
    effectiveScale = Math.min(
      MAX_TILED_AXIS / scene.logicalWidth,
      MAX_TILED_AXIS / scene.logicalHeight
    );
  }
  effectiveScale = Math.max(1, Number(effectiveScale.toFixed(3)));

  const totalPixelW = Math.max(1, Math.round(scene.logicalWidth * effectiveScale));
  const totalPixelH = Math.max(1, Math.round(scene.logicalHeight * effectiveScale));

  const limits = getSafeCanvasLimits();
  // Safe tile dimensions well below iOS Safari 16M pixel cap & desktop GPU cap
  const maxTilePx = limits.isMobile ? 2800 : 4000;
  const jpegQuality = options.resolution === '4x' ? 0.97 : options.resolution === '3x' ? 0.95 : 0.92;

  const cols = Math.max(1, Math.ceil(totalPixelW / maxTilePx));
  const rows = Math.max(1, Math.ceil(totalPixelH / maxTilePx));
  const totalTiles = cols * rows;

  const tiles: PdfCanvasTile[] = [];
  const tileCanvas = document.createElement('canvas');
  tileCanvas.dir = 'rtl';

  let completed = 0;
  for (let r = 0; r < rows; r++) {
    const yPx = r * maxTilePx;
    const heightPx = Math.min(maxTilePx, totalPixelH - yPx);

    for (let c = 0; c < cols; c++) {
      const xPx = c * maxTilePx;
      const widthPx = Math.min(maxTilePx, totalPixelW - xPx);

      tileCanvas.width = widthPx;
      tileCanvas.height = heightPx;

      const ctx = tileCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('تعذر تهيئة سياق الرسم لتوليد ملف PDF.');
      }

      // Fill background first so JPEG has zero black transparency artifacts
      ctx.fillStyle = scene.palette.bgTop;
      ctx.fillRect(0, 0, widthPx, heightPx);

      ctx.save();
      ctx.translate(-xPx, -yPx);
      ctx.scale(effectiveScale, effectiveScale);
      scene.draw(ctx);
      ctx.restore();

      let dataUrl = '';
      try {
        dataUrl = tileCanvas.toDataURL('image/jpeg', jpegQuality);
      } catch {
        tileCanvas.width = 0;
        tileCanvas.height = 0;
        throw new Error('تعذر حفظ مقطع من ملف PDF بسبب قيود ذاكرة المتصفح — جرب اختيار جودة عالية (3x) أو عادية (2x).');
      }
      const jpegBytes = dataUrlToUint8Array(dataUrl);

      tiles.push({
        xPx,
        yPx,
        widthPx,
        heightPx,
        jpegBytes,
      });

      completed++;
      onProgress?.(14 + Math.round((completed / totalTiles) * 78));

      // Yield briefly between tiles on multi-tile renders so the UI loading indicator stays smooth
      if (totalTiles > 1) {
        await new Promise((res) => window.setTimeout(res, 12));
      }
    }
  }

  tileCanvas.width = 0;
  tileCanvas.height = 0;

  onProgress?.(95);
  const blob = buildTiledAutoSizedPDFBlob(
    tiles,
    totalPixelW,
    totalPixelH,
    effectiveScale,
    options.theme === 'classic_a3' ? A3_PORTRAIT_PT : undefined
  );
  onProgress?.(100);

  return {
    blob,
    tileCount: totalTiles,
    stats: {
      totalNodes: scene.totalNodes,
      totalSpouses: scene.totalSpouses,
      maxDepth: scene.maxDepth,
      width: totalPixelW,
      height: totalPixelH,
      logicalWidth: scene.logicalWidth,
      logicalHeight: scene.logicalHeight,
      scale: effectiveScale,
      requestedScale,
      wasClamped: effectiveScale < requestedScale - 0.02,
      rootDisplayName: scene.rootDisplayName,
    },
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// STANDALONE VECTOR SVG GENERATOR (Infinitely Scalable Wall Print)
// ══════════════════════════════════════════════════════════════════════════════

function describeAnnularSectorSVG(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
): string {
  // Handle full 360-degree ring safely by splitting slightly
  const safeEnd = endAngle - startAngle >= Math.PI * 2 - 0.0001 ? startAngle + Math.PI * 1.999 : endAngle;
  const largeArc = safeEnd - startAngle > Math.PI ? 1 : 0;

  const ox1 = cx + outerR * Math.cos(startAngle);
  const oy1 = cy + outerR * Math.sin(startAngle);
  const ox2 = cx + outerR * Math.cos(safeEnd);
  const oy2 = cy + outerR * Math.sin(safeEnd);

  const ix2 = cx + innerR * Math.cos(safeEnd);
  const iy2 = cy + innerR * Math.sin(safeEnd);
  const ix1 = cx + innerR * Math.cos(startAngle);
  const iy1 = cy + innerR * Math.sin(startAngle);

  return [
    `M ${ox1.toFixed(2)} ${oy1.toFixed(2)}`,
    `A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${ox2.toFixed(2)} ${oy2.toFixed(2)}`,
    `L ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
    `A ${innerR.toFixed(2)} ${innerR.toFixed(2)} 0 ${largeArc} 0 ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function emitInterlockingRingsSVG(
  cx: number,
  cy: number,
  palette: ThemePalette,
  badgeRadius = 8.2
): string {
  const ringR = badgeRadius * 0.4;
  const offset = badgeRadius * 0.27;
  return [
    `<g>`,
    `  <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${badgeRadius.toFixed(1)}" fill="${palette.marriageBadgeBg}" stroke="${palette.marriageLine}" stroke-width="0.9" />`,
    `  <circle cx="${(cx - offset).toFixed(1)}" cy="${cy.toFixed(1)}" r="${ringR.toFixed(1)}" fill="none" stroke="${palette.marriageRing}" stroke-width="1.25" />`,
    `  <circle cx="${(cx + offset).toFixed(1)}" cy="${cy.toFixed(1)}" r="${ringR.toFixed(1)}" fill="none" stroke="${palette.marriageLine}" stroke-width="1.25" />`,
    `</g>`,
  ].join('\n');
}

/**
 * Generates a standalone, infinitely scalable vector SVG matching the selected theme, scope, and QR footer.
 */
export function generateTreeSVG(
  members: FamilyMember[],
  options: ExportTreeOptions
): { svg: string; logicalWidth: number; logicalHeight: number; totalNodes: number; totalSpouses: number } {
  if (options.theme === 'classic_a3') {
    const memberMap = new Map<string, FamilyMember>();
    members.forEach((m) => memberMap.set(m.id, m));
    const { roots, totalNodes, totalSpouses, maxDepth, rootDisplayName } = buildExportHierarchy(
      members,
      options
    );
    const classicLayout = computeClassicA3Layout(
      roots,
      totalNodes,
      totalSpouses,
      maxDepth,
      rootDisplayName,
      options.rootMemberId !== 'all',
      memberMap,
      Boolean(options.showSpouses)
    );
    const svg = emitClassicA3TreeSVG(
      classicLayout,
      CLASSIC_A3_POSTER_TITLE,
      LIVE_SITE_DISPLAY,
      Boolean(options.showSpouses)
    );
    return {
      svg,
      logicalWidth: classicLayout.logicalWidth,
      logicalHeight: classicLayout.logicalHeight,
      totalNodes: classicLayout.totalNodes,
      totalSpouses: classicLayout.totalSpouses,
    };
  }

  const palette = THEME_PALETTES[options.theme];
  const radialLayout =
    options.theme === 'radial' ? computeRadialLayout(members, options) : null;
  const treeLayout =
    options.theme !== 'radial' ? computeHierarchicalLayout(members, options) : null;

  const logicalWidth = radialLayout ? radialLayout.logicalWidth : treeLayout!.logicalWidth;
  const logicalHeight = radialLayout ? radialLayout.logicalHeight : treeLayout!.logicalHeight;
  const totalNodes = radialLayout ? radialLayout.totalNodes : treeLayout!.totalNodes;
  const totalSpouses = radialLayout ? radialLayout.totalSpouses : treeLayout!.totalSpouses;
  const maxDepth = radialLayout ? radialLayout.maxDepth : treeLayout!.maxDepth;
  const rootDisplayName = radialLayout ? radialLayout.rootDisplayName : treeLayout!.rootDisplayName;
  const showSpouses = Boolean(options.showSpouses);

  const cx = logicalWidth / 2;
  const scopeLabel =
    options.rootMemberId === 'all'
      ? 'المشجرة العائلية الكاملة الموثّقة'
      : `فرع وذرية: ${rootDisplayName}`;
  const genderSuffix =
    options.genderFilter === 'male'
      ? ' · الذكور فقط'
      : options.genderFilter === 'female'
      ? ' · الإناث فقط'
      : '';
  const themeBadge =
    options.theme === 'radial'
      ? ' · مخطط مروحي دائري'
      : options.theme === 'heritage'
      ? ' · إصدار المجالس التراثي'
      : '';
  const spouseBadge = showSpouses ? ' · شامل الزوجات والأزواج' : '';

  const chunks: string[] = [];

  chunks.push(
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${logicalWidth}" height="${logicalHeight}" viewBox="0 0 ${logicalWidth} ${logicalHeight}" direction="rtl">`,
    `<defs>`,
    `  <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">`,
    `    <stop offset="0%" stop-color="${palette.bgTop}" />`,
    `    <stop offset="100%" stop-color="${palette.bgBottom}" />`,
    `  </linearGradient>`,
    `  <linearGradient id="spouseFemaleGrad" x1="0" y1="0" x2="0" y2="1">`,
    `    <stop offset="0%" stop-color="${palette.spouseFemaleBgTop}" />`,
    `    <stop offset="100%" stop-color="${palette.spouseFemaleBgBottom}" />`,
    `  </linearGradient>`,
    `  <linearGradient id="spouseMaleGrad" x1="0" y1="0" x2="0" y2="1">`,
    `    <stop offset="0%" stop-color="${palette.spouseMaleBgTop}" />`,
    `    <stop offset="100%" stop-color="${palette.spouseMaleBgBottom}" />`,
    `  </linearGradient>`,
    `  <pattern id="dotGrid" width="36" height="36" patternUnits="userSpaceOnUse">`,
    `    <circle cx="18" cy="18" r="1.3" fill="${palette.dotColor}" />`,
    `  </pattern>`,
    `  <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="130%">`,
    `    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="${palette.cardShadow}" />`,
    `  </filter>`,
    `  <filter id="spouseShadow" x="-10%" y="-10%" width="120%" height="130%">`,
    `    <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="${palette.cardShadow}" />`,
    `  </filter>`,
    `</defs>`,
    `<rect width="${logicalWidth}" height="${logicalHeight}" fill="url(#bgGrad)" />`,
    `<rect x="20" y="20" width="${logicalWidth - 40}" height="${logicalHeight - 40}" rx="${
      options.theme === 'heritage' ? 18 : 22
    }" fill="url(#dotGrid)" stroke="${palette.outerBorder}" stroke-width="${
      options.theme === 'heritage' ? 3.5 : 2
    }" />`
  );

  if (options.theme === 'heritage' || options.theme === 'radial') {
    chunks.push(
      `<rect x="30" y="30" width="${logicalWidth - 60}" height="${logicalHeight - 60}" rx="12" fill="none" stroke="${palette.innerBorder}" stroke-width="1.4" />`
    );
    const corners = [
      [30, 30],
      [logicalWidth - 30, 30],
      [30, logicalHeight - 30],
      [logicalWidth - 30, logicalHeight - 30],
    ];
    for (const [qx, qy] of corners) {
      chunks.push(
        `<rect x="${qx - 6}" y="${qy - 6}" width="12" height="12" fill="${palette.accentPrimary}" transform="rotate(45 ${qx} ${qy})" />`
      );
    }
  }

  // Header
  chunks.push(
    `<g>`,
    `  <circle cx="${cx}" cy="${MARGIN_TOP + 22}" r="5" fill="${palette.accentPrimary}" />`,
    `  <line x1="${cx - 120}" y1="${MARGIN_TOP + 22}" x2="${cx - 16}" y2="${MARGIN_TOP + 22}" stroke="${palette.accentSecondary}" stroke-width="1.6" />`,
    `  <line x1="${cx + 16}" y1="${MARGIN_TOP + 22}" x2="${cx + 120}" y2="${MARGIN_TOP + 22}" stroke="${palette.accentSecondary}" stroke-width="1.6" />`,
    `  <text x="${cx}" y="${MARGIN_TOP + 76}" text-anchor="middle" fill="${palette.titleColor}" font-family="${escapeXml(palette.fontDisplay)}" font-size="31" font-weight="800">${escapeXml(OFFICIAL_TREE_HEADER)}</text>`,
    `  <text x="${cx}" y="${MARGIN_TOP + 118}" text-anchor="middle" fill="${palette.subtitleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="19" font-weight="700">${escapeXml(`${scopeLabel}${genderSuffix}${themeBadge}${spouseBadge}`)}</text>`,
    `  <line x1="${cx - 260}" y1="${MARGIN_TOP + 148}" x2="${cx + 260}" y2="${MARGIN_TOP + 148}" stroke="${palette.accentSecondary}" stroke-width="1.8" stroke-opacity="0.7" />`,
    `</g>`
  );

  // Body
  if (radialLayout) {
    const { roots, centerX, centerY, centerRadius } = radialLayout;
    const emitSector = (node: ExportNode) => {
      if (node.depth > 0) {
        const m = node.member;
        const isFemale = m.gender === 'female';
        const isDeceased = !m.is_living;
        const branchTint = RADIAL_BRANCH_TINTS[node.branchIndex % RADIAL_BRANCH_TINTS.length];

        const fill = isDeceased
          ? palette.deceasedBg
          : isFemale
          ? palette.femaleBg
          : branchTint.fill;
        const stroke = isDeceased
          ? palette.deceasedBorder
          : isFemale
          ? palette.femaleBorder
          : branchTint.stroke;
        const textColor = isDeceased
          ? palette.deceasedText
          : isFemale
          ? palette.femaleText
          : branchTint.text;

        const d = describeAnnularSectorSVG(
          centerX,
          centerY,
          node.innerR,
          node.outerR,
          node.startAngle,
          node.endAngle
        );
        chunks.push(`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />`);

        const midAngle = (node.startAngle + node.endAngle) / 2;
        const midR = (node.innerR + node.outerR) / 2;
        const arcLen = (node.endAngle - node.startAngle) * midR;
        const radialLen = node.outerR - node.innerR - 14;
        const lx = centerX + Math.cos(midAngle) * midR;
        const ly = centerY + Math.sin(midAngle) * midR;
        const useTangential = arcLen >= 72;
        let rot = useTangential ? midAngle + Math.PI / 2 : midAngle;
        const norm = ((rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (norm > Math.PI / 2 && norm < (Math.PI * 3) / 2) rot += Math.PI;
        const deg = (rot * 180) / Math.PI;
        const fontSize = useTangential
          ? Math.min(16, Math.max(11, Math.floor(arcLen / 6)))
          : Math.min(14, Math.max(9.5, Math.floor(arcLen * 0.45)));

        const canShowSpouseSubline =
          showSpouses &&
          node.spouses.length > 0 &&
          ((useTangential && arcLen >= 84 && radialLen >= 60) ||
            (!useTangential && arcLen >= 30 && radialLen >= 88));

        if (arcLen >= 13) {
          if (canShowSpouseSubline) {
            const spouseSummary =
              node.spouses.length === 1
                ? `⚭ ${node.spouses[0]}`
                : `⚭ ${node.spouses[0]} (+${node.spouses.length - 1})`;
            const spouseColor =
              m.gender === 'male' ? palette.spouseFemaleKicker : palette.spouseMaleKicker;
            chunks.push(
              `<g transform="translate(${lx.toFixed(2)} ${ly.toFixed(2)}) rotate(${deg.toFixed(1)})">`,
              `  <text x="0" y="-8" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="${fontSize}" font-weight="700">${escapeXml(getCardDisplayName(m, false))}</text>`,
              `  <text x="0" y="10" text-anchor="middle" dominant-baseline="central" fill="${spouseColor}" font-family="${escapeXml(palette.fontBody)}" font-size="${Math.max(8.5, fontSize - 3.5)}" font-weight="600">${escapeXml(spouseSummary)}</text>`,
              `</g>`
            );
          } else {
            chunks.push(
              `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="${fontSize}" font-weight="700" transform="rotate(${deg.toFixed(1)} ${lx.toFixed(2)} ${ly.toFixed(2)})">${escapeXml(getCardDisplayName(m, false))}</text>`
            );
          }
        }
      }
      node.children.forEach(emitSector);
    };

    roots.forEach(emitSector);

    const rootSpouses = showSpouses && roots[0]?.spouses.length ? roots[0].spouses : [];
    const rootSpouseText =
      rootSpouses.length === 1 ? `⚭ ${rootSpouses[0]}` : `⚭ ${rootSpouses.join(' · ')}`;

    // Center Medallion
    chunks.push(
      `<g filter="url(#cardShadow)">`,
      `  <circle cx="${centerX}" cy="${centerY}" r="${centerRadius}" fill="${palette.rootBg}" stroke="${palette.rootBorder}" stroke-width="4" />`,
      `  <circle cx="${centerX}" cy="${centerY}" r="${centerRadius - 9}" fill="none" stroke="${palette.accentSecondary}" stroke-width="1.4" />`,
      `  <text x="${centerX}" y="${centerY - (rootSpouses.length > 0 ? 36 : 26)}" text-anchor="middle" fill="${palette.subtitleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="700">الجد المختار</text>`,
      `  <text x="${centerX}" y="${centerY - (rootSpouses.length > 0 ? 6 : -6)}" text-anchor="middle" fill="${palette.rootText}" font-family="${escapeXml(palette.fontDisplay)}" font-size="18" font-weight="800">${escapeXml(rootDisplayName)}</text>`,
      rootSpouses.length > 0
        ? `  <text x="${centerX}" y="${centerY + 20}" text-anchor="middle" fill="${palette.marriageRing}" font-family="${escapeXml(palette.fontBody)}" font-size="11" font-weight="600">${escapeXml(rootSpouseText)}</text>`
        : '',
      `  <text x="${centerX}" y="${centerY + (rootSpouses.length > 0 ? 44 : 36)}" text-anchor="middle" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="12" font-weight="600">${escapeXml(joinRTLSegments([formatArabicMembers(totalNodes), formatArabicGenerations(maxDepth + 1)]))}</text>`,
      `</g>`
    );
  } else if (treeLayout) {
    const { roots, cardW, cardH, levelHeights } = treeLayout;
    const connectorPaths: string[] = [];

    const collectConnectors = (node: ExportNode) => {
      if (node.children.length === 0) return;
      const parentBottomY = node.y + cardH;
      const rowBottomY = node.y + (levelHeights[node.depth] || cardH);
      const midY = rowBottomY + V_GAP / 2;
      connectorPaths.push(
        `M ${node.x.toFixed(1)} ${parentBottomY.toFixed(1)} L ${node.x.toFixed(1)} ${midY.toFixed(1)}`
      );
      const railPointsX = [node.x, ...node.children.map((c) => c.x)];
      const minRailX = Math.min(...railPointsX);
      const maxRailX = Math.max(...railPointsX);
      if (maxRailX - minRailX > 0.5) {
        connectorPaths.push(
          `M ${minRailX.toFixed(1)} ${midY.toFixed(1)} L ${maxRailX.toFixed(1)} ${midY.toFixed(1)}`
        );
      }
      for (const child of node.children) {
        connectorPaths.push(
          `M ${child.x.toFixed(1)} ${midY.toFixed(1)} L ${child.x.toFixed(1)} ${child.y.toFixed(1)}`
        );
        collectConnectors(child);
      }
    };

    roots.forEach(collectConnectors);
    chunks.push(
      `<path d="${connectorPaths.join(' ')}" fill="none" stroke="${palette.connectorLine}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`
    );

    const emitSpouseGroupSVG = (node: ExportNode) => {
      if (node.spouses.length === 0) return;
      const { spouseCardH, stackTopOffset } = getSpouseCardGeometry(node, cardH);
      const memberLeftX = node.x - cardW / 2;
      const spouseRightX = memberLeftX - SPOUSE_GAP;
      const spouseLeftX = spouseRightX - SPOUSE_W;
      const anchorY = node.y + cardH / 2;
      const spouseIsFemale = node.member.gender === 'male';

      const gradId = spouseIsFemale ? 'url(#spouseFemaleGrad)' : 'url(#spouseMaleGrad)';
      const borderColor = spouseIsFemale ? palette.spouseFemaleBorder : palette.spouseMaleBorder;
      const textColor = spouseIsFemale ? palette.spouseFemaleText : palette.spouseMaleText;
      const kickerColor = spouseIsFemale ? palette.spouseFemaleKicker : palette.spouseMaleKicker;
      const roleLabel = spouseIsFemale ? 'الزوجة' : 'الزوج';

      // Royal marriage connector
      if (node.spouses.length === 1) {
        const sy = node.y + stackTopOffset;
        const midY = sy + spouseCardH / 2;
        chunks.push(
          `<g>`,
          `  <line x1="${memberLeftX.toFixed(1)}" y1="${(midY - 1.5).toFixed(1)}" x2="${spouseRightX.toFixed(1)}" y2="${(midY - 1.5).toFixed(1)}" stroke="${palette.marriageLine}" stroke-width="1.05" stroke-linecap="round" />`,
          `  <line x1="${memberLeftX.toFixed(1)}" y1="${(midY + 1.5).toFixed(1)}" x2="${spouseRightX.toFixed(1)}" y2="${(midY + 1.5).toFixed(1)}" stroke="${palette.marriageLine}" stroke-width="1.05" stroke-linecap="round" />`,
          emitInterlockingRingsSVG((memberLeftX + spouseRightX) / 2, midY, palette, 8.2),
          `</g>`
        );
      } else {
        const branchX = spouseRightX + 9;
        const firstCenterY = node.y + stackTopOffset + spouseCardH / 2;
        const lastCenterY =
          node.y +
          stackTopOffset +
          (node.spouses.length - 1) * (spouseCardH + SPOUSE_STACK_GAP) +
          spouseCardH / 2;
        const spineTop = Math.min(anchorY, firstCenterY);
        const spineBottom = Math.max(anchorY, lastCenterY);

        const ticks = node.spouses
          .map((_, i) => {
            const cy =
              node.y + stackTopOffset + i * (spouseCardH + SPOUSE_STACK_GAP) + spouseCardH / 2;
            return `M ${branchX.toFixed(1)} ${cy.toFixed(1)} L ${spouseRightX.toFixed(1)} ${cy.toFixed(1)}`;
          })
          .join(' ');

        chunks.push(
          `<g>`,
          `  <line x1="${memberLeftX.toFixed(1)}" y1="${(anchorY - 1.4).toFixed(1)}" x2="${branchX.toFixed(1)}" y2="${(anchorY - 1.4).toFixed(1)}" stroke="${palette.marriageLine}" stroke-width="1.05" stroke-linecap="round" />`,
          `  <line x1="${memberLeftX.toFixed(1)}" y1="${(anchorY + 1.4).toFixed(1)}" x2="${branchX.toFixed(1)}" y2="${(anchorY + 1.4).toFixed(1)}" stroke="${palette.marriageLine}" stroke-width="1.05" stroke-linecap="round" />`,
          `  <path d="M ${branchX.toFixed(1)} ${spineTop.toFixed(1)} L ${branchX.toFixed(1)} ${spineBottom.toFixed(1)} ${ticks}" fill="none" stroke="${palette.marriageLine}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />`,
          emitInterlockingRingsSVG((memberLeftX + branchX) / 2, anchorY, palette, 7.6),
          `</g>`
        );
      }

      // Soft dashed spouse mini-cards
      node.spouses.forEach((spouseName, idx) => {
        const sy = node.y + stackTopOffset + idx * (spouseCardH + SPOUSE_STACK_GAP);
        const scx = spouseLeftX + SPOUSE_W / 2;
        const lines = wrapArabicNameTwoLines(spouseName, 18);

        const textChunks: string[] = [];
        if (node.spouses.length === 1) {
          textChunks.push(
            `  <text x="${scx.toFixed(1)}" y="${(sy + 18).toFixed(1)}" text-anchor="middle" fill="${kickerColor}" font-family="${escapeXml(palette.fontBody)}" font-size="9.5" font-weight="600">${escapeXml(roleLabel)}</text>`
          );
          if (lines.length === 1) {
            textChunks.push(
              `  <text x="${scx.toFixed(1)}" y="${(sy + spouseCardH * 0.66).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="12" font-weight="700">${escapeXml(lines[0])}</text>`
            );
          } else {
            textChunks.push(
              `  <text x="${scx.toFixed(1)}" y="${(sy + 35).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="11" font-weight="700">${escapeXml(lines[0])}</text>`,
              `  <text x="${scx.toFixed(1)}" y="${(sy + 50).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="11" font-weight="700">${escapeXml(lines[1])}</text>`
            );
          }
        } else if (lines.length === 1) {
          textChunks.push(
            `  <text x="${scx.toFixed(1)}" y="${(sy + 15.5).toFixed(1)}" text-anchor="middle" fill="${kickerColor}" font-family="${escapeXml(palette.fontBody)}" font-size="8.8" font-weight="600">${escapeXml(`${roleLabel} ${idx + 1}`)}</text>`,
            `  <text x="${scx.toFixed(1)}" y="${(sy + 32).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="11.2" font-weight="700">${escapeXml(lines[0])}</text>`
          );
        } else {
          textChunks.push(
            `  <text x="${scx.toFixed(1)}" y="${(sy + 20).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="10.5" font-weight="700">${escapeXml(lines[0])}</text>`,
            `  <text x="${scx.toFixed(1)}" y="${(sy + 34.5).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="10.5" font-weight="700">${escapeXml(lines[1])}</text>`
          );
        }

        chunks.push(
          `<g filter="url(#spouseShadow)">`,
          `  <rect x="${spouseLeftX.toFixed(1)}" y="${sy.toFixed(1)}" width="${SPOUSE_W}" height="${spouseCardH}" rx="10" fill="${gradId}" stroke="${borderColor}" stroke-width="1.25" stroke-dasharray="4.5 3" />`,
          `  <rect x="${(scx - 22).toFixed(1)}" y="${(sy + 4).toFixed(1)}" width="44" height="2" rx="1" fill="${borderColor}" fill-opacity="0.45" />`,
          ...textChunks,
          `</g>`
        );
      });
    };

    const emitCard = (node: ExportNode) => {
      if (showSpouses && node.spouses.length > 0) {
        emitSpouseGroupSVG(node);
      }

      const m = node.member;
      const isRoot = node.depth === 0;
      const isFemale = m.gender === 'female';
      const isDeceased = !m.is_living;

      const bg = isRoot
        ? palette.rootBg
        : isDeceased
        ? palette.deceasedBg
        : isFemale
        ? palette.femaleBg
        : palette.maleBg;
      const border = isRoot
        ? palette.rootBorder
        : isDeceased
        ? palette.deceasedBorder
        : isFemale
        ? palette.femaleBorder
        : palette.maleBorder;
      const header = isRoot
        ? palette.rootHeader
        : isDeceased
        ? palette.deceasedHeader
        : isFemale
        ? palette.femaleHeader
        : palette.maleHeader;
      const textColor = isRoot
        ? palette.rootText
        : isDeceased
        ? palette.deceasedText
        : isFemale
        ? palette.femaleText
        : palette.maleText;

      const x = node.x - cardW / 2;
      const y = node.y;
      const displayName = getCardDisplayName(m, isRoot);
      const nameY = options.showDates ? y + 34 : y + 38;
      const dateStr = m.birth_date
        ? m.death_date
          ? `${toLatinDigits(m.birth_date)} – ${toLatinDigits(m.death_date)}`
          : toLatinDigits(m.birth_date)
        : !m.is_living
        ? m.gender === 'female'
          ? 'رحمها الله'
          : 'رحمه الله'
        : `الجيل ${toLatinDigits(String(m.generation || node.depth + 1))}`;

      chunks.push(
        `<g filter="url(#cardShadow)">`,
        `  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cardW}" height="${cardH}" rx="12" fill="${bg}" stroke="${border}" stroke-width="${isRoot ? 2.4 : 1.6}" />`,
        `  <rect x="${(x + 1).toFixed(1)}" y="${(y + 1).toFixed(1)}" width="${cardW - 2}" height="${isRoot ? 6 : 4.5}" rx="3" fill="${header}" />`,
        `  <text x="${node.x.toFixed(1)}" y="${nameY.toFixed(1)}" text-anchor="middle" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="14.5" font-weight="${isRoot ? 800 : 700}">${escapeXml(displayName)}</text>`,
        options.showDates
          ? `  <text x="${node.x.toFixed(1)}" y="${(y + 56).toFixed(1)}" text-anchor="middle" fill="${palette.dateText}" font-family="${escapeXml(palette.fontBody)}" font-size="11" font-weight="600">${escapeXml(dateStr)}</text>`
          : '',
        `</g>`
      );

      node.children.forEach(emitCard);
    };

    roots.forEach(emitCard);
  }

  // Footer with Documentation & Vector QR Code
  const footerX = 48;
  const footerW = logicalWidth - 96;
  const footerY = logicalHeight - MARGIN_TOP - FOOTER_H + 8;
  const footerH = FOOTER_H - 22;
  const qrSize = 96;
  const qrX = footerX + 20;
  const qrY = footerY + (footerH - qrSize) / 2;
  const rightX = footerX + footerW - 24;
  const statsLine =
    showSpouses && totalSpouses > 0
      ? joinRTLSegments([
          `عدد الأفراد: ${formatArabicMembers(totalNodes)}`,
          `المصاهرات: ${formatArabicSpouses(totalSpouses)}`,
          `عدد الأجيال: ${formatArabicGenerations(maxDepth + 1)}`,
        ])
      : joinRTLSegments([
          `عدد الأفراد في المشجرة: ${formatArabicMembers(totalNodes)}`,
          `عدد الأجيال: ${formatArabicGenerations(maxDepth + 1)}`,
        ]);

  const spouseLegendSVG = showSpouses
    ? [
        `  <rect x="${rightX - 332}" y="${footerY + 92}" width="16" height="11" rx="3" fill="${palette.spouseFemaleBgBottom}" stroke="${palette.marriageLine}" stroke-width="1.25" stroke-dasharray="3 2" />`,
        emitInterlockingRingsSVG(rightX - 340, footerY + 97.5, palette, 5.8),
        `  <text x="${rightX - 352}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">الزوج / الزوجة (مصاهرة)</text>`,
      ].join('\n')
    : '';

  chunks.push(
    `<g>`,
    `  <rect x="${footerX}" y="${footerY}" width="${footerW}" height="${footerH}" rx="16" fill="${palette.footerBg}" stroke="${palette.footerBorder}" stroke-width="1.5" />`,
    `  <rect x="${qrX - 4}" y="${qrY - 4}" width="${qrSize + 8}" height="${qrSize + 8}" rx="10" fill="${palette.qrLight}" stroke="${palette.footerBorder}" stroke-width="1" />`,
    renderQRCodeSVG(QR_MATRIX_CACHE, qrX, qrY, qrSize, palette.qrDark, palette.qrLight),
    `  <text x="${qrX + qrSize + 18}" y="${qrY + 34}" text-anchor="end" direction="rtl" fill="${palette.titleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="15" font-weight="700">تصفّح المشجرة التفاعلية</text>`,
    `  <text x="${qrX + qrSize + 18}" y="${qrY + 60}" text-anchor="start" direction="ltr" fill="${palette.subtitleColor}" font-family="monospace" font-size="13" font-weight="600">${LIVE_SITE_DISPLAY}</text>`,
    `  <text x="${qrX + qrSize + 18}" y="${qrY + 84}" text-anchor="end" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="12">امسح الرمز للوصول المباشر</text>`,
    `  <text x="${rightX}" y="${footerY + 38}" text-anchor="start" direction="rtl" fill="${palette.titleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="17" font-weight="800">${escapeXml(`تاريخ الإصدار: ${getArabicIssueDate()}`)}</text>`,
    `  <text x="${rightX}" y="${footerY + 68}" text-anchor="start" direction="rtl" fill="${palette.subtitleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="15" font-weight="700">${escapeXml(statsLine)}</text>`,
    `  <circle cx="${rightX - 6}" cy="${footerY + 98}" r="5.5" fill="${palette.maleHeader}" />`,
    `  <text x="${rightX - 18}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">الأبناء والآباء</text>`,
    `  <circle cx="${rightX - 130}" cy="${footerY + 98}" r="5.5" fill="${palette.femaleHeader}" />`,
    `  <text x="${rightX - 142}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">البنات</text>`,
    `  <circle cx="${rightX - 216}" cy="${footerY + 98}" r="5.5" fill="${palette.deceasedHeader}" />`,
    `  <text x="${rightX - 228}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">رحمهم الله</text>`,
    spouseLegendSVG,
    `</g>`,
    `</svg>`
  );

  return {
    svg: chunks.filter(Boolean).join('\n'),
    logicalWidth,
    logicalHeight,
    totalNodes,
    totalSpouses,
  };
}

/**
 * Downloads the generated vector SVG as a standalone `.svg` file.
 */
export function downloadSVGFile(
  svgContent: string,
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.svg`
): void {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Downloads any Blob cleanly with delayed object URL cleanup (safe on iOS Safari & desktop).
 */
export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Downloads a rendered HTML5 Canvas as a crisp PNG image using Blob streaming.
 */
export function downloadCanvasAsPNG(
  canvas: HTMLCanvasElement,
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.png`
): void {
  canvas.toBlob(
    (blob) => {
      if (blob) {
        downloadBlobFile(blob, filename);
      } else {
        const dataUrl = canvas.toDataURL('image/png', 1.0);
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    },
    'image/png',
    1.0
  );
}
