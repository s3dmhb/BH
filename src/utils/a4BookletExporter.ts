/**
 * Multi-Page A4 Landscape Printable Official Family Tree Booklet Generator
 * «مشجرة البوحسون التفاعلية»
 *
 * Official URL: smhb.sa/BH
 *
 * Key Highlights:
 * - True 300 DPI A4 Landscape (297×210 mm = 3508×2480 px) on pure white ink-saving pages
 * - Official pure-white cover page with Thuluth calligraphy, centered QR code, and prominent issue date
 * - Uniform Cairo RTL running header with issue date, page numbers, and smhb.sa/BH
 * - Maximized vertical tree viewport (no bottom notes box) for smart multi-generation packing
 * - Dynamic per-card lifespan dates & age display (compact cards when no dates exist)
 * - Default-on spouses (الزوجات / الأزواج) with #2D4739 bloodline vs. #7D3C4E marriage distinction
 *
 * Read-only: strictly reads existing FamilyMember records without mutating Firestore or tree data.
 */

import { FamilyMember } from '../types/family';
import { OFFICIAL_CALLIGRAPHY_REL_PATH } from '../constants/brand';
import {
  LIVE_SITE_URL,
  LIVE_SITE_DISPLAY,
} from './treeImageGenerator';
import {
  getMemberMarriages,
  resolveMemberMother,
  normalizeMarriageName,
  MARRIAGE_STATUS_LABELS,
  ResolvedMarriage,
  getConciseArabicMotherName,
} from './marriageHelpers';
import {
  parseFlexibleDate,
  computeAgeBetween,
  formatArabicAge,
} from './lifespanFormat';
import {
  PdfPageImage,
  buildMultiPageA4LandscapePDFBlob,
  dataUrlToUint8Array,
} from './pdfExport';
import { generateQRMatrix, drawQRCodeOnCanvas } from './qrCodeGenerator';
import {
  toLatinDigits,
  getArabicIssueDateLatin,
  formatArabicPages,
  formatArabicMembers,
  formatArabicSpouses,
  isolateLTR,
  joinRTLSegments,
  ensureArabicFontsLoaded,
  drawFittedArabicText,
  preloadMemberAvatars,
  drawCircularAvatarCover,
  buildMemberOrderIndexMap,
  sortSiblingsOldestFirst,
  buildAscendingPatronymicLineage,
} from './exportHelpers';

export type A4BookletPackingMode = 'compact' | 'standard';

export interface A4BookletOptions {
  /** 'all' or a specific patriarch member.id */
  rootMemberId?: string;
  /** Optional gender filter */
  genderFilter?: 'all' | 'male' | 'female';
  /** Defaults strictly to true for A4 review booklet */
  showSpouses?: boolean;
  /** Smart page compaction mode: 'compact' (default) minimizes sparse pages; 'standard' gives wider spacing */
  packingMode?: A4BookletPackingMode;
  /** Optional progress callback (0..100) and Arabic status message */
  onProgress?: (percent: number, message: string) => void;
}

export interface A4BookletResult {
  blob: Blob;
  totalPages: number;
  totalMembers: number;
  totalSpouses: number;
  branchCount: number;
}

// ══════════════════════════════════════════════════════════════════════════════
// A4 LANDSCAPE PRINT GEOMETRY (297×210 mm @ 300 DPI = 3508×2480 px)
// Logical 1754×1240 rendered at scale 2.0 => exact 3508×2480 px (8.7 MP, safe on all browsers)
// ══════════════════════════════════════════════════════════════════════════════

const PAGE_W = 1754;
const PAGE_H = 1240;
const RENDER_SCALE = 2;

const FRAME_PAD = 40;
const INNER_X = 64;
const INNER_W = PAGE_W - INNER_X * 2; // 1626

// Branch page vertical zones (reclaimed full vertical space — zero bottom notes box!)
const HEADER_TOP = 54;
const HEADER_H = 82;
const TREE_AREA_TOP = 150;
const TREE_AREA_BOTTOM = 1152;
const TREE_AREA_H = TREE_AREA_BOTTOM - TREE_AREA_TOP; // 1002 (+134px reclaimed per page!)
const FOOTER_HINT_Y = PAGE_H - 64;

// Clean, well-spaced elder-readable card geometry (dynamic height keeps undated cards compact!)
const CARD_W = 198;
const CARD_H_COMPACT = 82;
const CARD_H_DATED = 100;
const CARD_H_DATED_NICK = 114;
const SPOUSE_W = 168;
const SPOUSE_GAP = 34;
const SPOUSE_H_MULTI = 52;
const SPOUSE_H_WITH_NOTES = 64;
const SPOUSE_STACK_GAP = 8;
const H_GAP = 30;
const MOTHER_GROUP_GAP_X = 48;
const MOTHER_GROUP_BANNER_H = 26;
const MOTHER_GROUP_EXTRA_V = 34;
const V_GAP = 54;
const FOREST_ROOT_GAP = 60;
const FOREST_VERTICAL_GAP = 64;
const WRAPPED_SPINE_GAP = 28;

// Elder-legibility & smart compaction configuration per packing mode
interface PackingConfig {
  mode: A4BookletPackingMode;
  /** Minimum scale for a single/multi-root page to remain comfortably legible */
  readableScale: number;
  /** Minimum scale when dynamically pulling extra vertical generations onto a page */
  verticalPackScale: number;
  /** Minimum scale when absorbing a small branch directly beneath its father to avoid sparse pages */
  smallSubtreeAbsorbScale: number;
  /** Maximum total members in a subtree considered "small" for priority absorption */
  smallSubtreeMaxMembers: number;
  /** Maximum vertical generations packed onto a single A4 landscape page */
  maxPackDepth: number;
  /** Whether consecutive compact deferred branches from different fathers may share one page */
  allowCrossParentMerge: boolean;
  /** Whether post-pass merges adjacent sparse single-page drafts when they fit cleanly */
  enableSparsePageMerge: boolean;
  /** Minimum scale required for post-pass sparse-page merging */
  sparseMergeScale: number;
  /** Maximum combined bloodline members when merging two adjacent sparse pages */
  sparseMergeMaxCombinedMembers: number;
}

function getPackingConfig(mode: A4BookletPackingMode = 'compact'): PackingConfig {
  if (mode === 'standard') {
    return {
      mode: 'standard',
      readableScale: 0.68,
      verticalPackScale: 0.74,
      smallSubtreeAbsorbScale: 0.72,
      smallSubtreeMaxMembers: 6,
      maxPackDepth: 4,
      allowCrossParentMerge: false,
      enableSparsePageMerge: false,
      sparseMergeScale: 0.72,
      sparseMergeMaxCombinedMembers: 10,
    };
  }
  return {
    mode: 'compact',
    readableScale: 0.62,
    verticalPackScale: 0.64,
    smallSubtreeAbsorbScale: 0.60,
    smallSubtreeMaxMembers: 9,
    maxPackDepth: 5,
    allowCrossParentMerge: true,
    enableSparsePageMerge: true,
    sparseMergeScale: 0.63,
    sparseMergeMaxCombinedMembers: 16,
  };
}

const FONT_FAMILY = '"Cairo", "Tajawal", "Arial", "Segoe UI", Tahoma, sans-serif';
const FONT_CAIRO = '"Cairo", sans-serif';
const QR_MATRIX = generateQRMatrix(LIVE_SITE_URL);
const COVER_CALLIGRAPHY_REL_PATH = OFFICIAL_CALLIGRAPHY_REL_PATH;
const COVER_ACCENT_BURGUNDY = '#7D3C4E';

// Pure-white ink-saving archival print palette (solid bloodline #2D4739, dashed marriage #7D3C4E)
const PRINT_COLORS = {
  pageBg: '#ffffff',
  frameOuter: '#1e293b',
  frameInner: '#cbd5e1',
  inkDark: '#0f172a',
  inkBody: '#1e293b',
  inkMuted: '#475569',
  inkLight: '#64748b',
  ruleLine: '#cbd5e1',
  connectorLine: '#64748b',
  // Bloodline cards (pure white fill saves ink; crisp #2D4739 brand borders)
  rootBg: '#f6f9f7',
  rootBorder: '#2D4739',
  rootAccent: '#2D4739',
  maleBg: '#ffffff',
  maleBorder: '#2D4739',
  maleAccent: '#2D4739',
  femaleBg: '#fffcfd',
  femaleBorder: '#7D3C4E',
  femaleAccent: '#7D3C4E',
  deceasedBg: '#f8fafc',
  deceasedBorder: '#64748b',
  deceasedAccent: '#475569',
  // Marriage / Spouse styling (dashed border + burgundy #7D3C4E double line & interlocking rings)
  marriageLine: '#7D3C4E',
  marriageRing: '#7D3C4E',
  marriageBadgeBg: '#ffffff',
  spouseFemaleBorder: '#7D3C4E',
  spouseMaleBorder: '#7D3C4E',
  spouseFill: '#ffffff',
  spouseKicker: '#7D3C4E',
  // Continuation cross-reference badge
  refBg: '#f3f7f4',
  refBorder: '#2D4739',
  refText: '#2D4739',
};

// ══════════════════════════════════════════════════════════════════════════════
// TREE DATA STRUCTURES & READ-ONLY HELPERS
// ══════════════════════════════════════════════════════════════════════════════

interface BookletNode {
  member: FamilyMember;
  spouses: string[];
  marriages: ResolvedMarriage[];
  children: BookletNode[];
  /** Concise BiDi-safe lifespan & age string for the booklet card, or null if no dates recorded */
  lifespanLine: string | null;
  /** Exact card height for this member (compact when undated, taller only when dates exist) */
  cardH: number;
  /** True ONLY when this male parent has > 1 recorded wife and children should be grouped visually by mother */
  hasMotherGroups?: boolean;
  /** Normalized mother grouping key (populated ONLY on children of a multi-wife father) */
  motherGroupKey?: string;
  /** Clean mother display name (populated ONLY on children of a multi-wife father) */
  motherGroupName?: string;
  continuationPageRange?: { start: number; end: number };
  /** Populated only when a wide terminal sibling list is wrapped into 2+ RTL rows on the same page */
  wrappedRows?: BookletNode[][];
  wrappedRowHeights?: number[];
  wrappedSpineX?: number;
  /** Exact bottom Y of this node's horizontal generation band (supports vertically stacked sibling roots) */
  levelBottomY?: number;
  depth: number;
  x: number;
  y: number;
  ownLeft: number;
  ownRight: number;
  ownWidth: number;
  blockHeight: number;
  subtreeWidth: number;
}

interface BranchPagePlan {
  pageNumber: number;
  branchTitle: string;
  partIndex?: number;
  partTotal?: number;
  lineageText: string;
  rootNodes: BookletNode[];
  memberCount: number;
  spouseCount: number;
}

interface TocEntry {
  branchId: string;
  title: string;
  startPage: number;
  endPage: number;
  memberCount: number;
  spouseCount: number;
}

function getArabicGivenName(fullName: string): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return '';
  const parts = trimmed.split(/\s+(?:بن|بنت|ابن)\s+/);
  if (parts[0] && parts[0].trim().length > 0) return parts[0].trim();
  return trimmed.split(/\s+/).slice(0, 2).join(' ');
}

function getConciseBranchName(fullName: string): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return '';
  const words = trimmed.split(/\s+/);
  if (words.length <= 3) return trimmed;
  if (words[1] === 'بن' || words[1] === 'بنت') {
    return words.slice(0, 3).join(' ');
  }
  if (
    (words[0] === 'عبد' || words[0] === 'أبو' || words[0] === 'آل' || words[0] === 'أبناء') &&
    (words[2] === 'بن' || words[2] === 'بنت')
  ) {
    return words.slice(0, 4).join(' ');
  }
  return words.slice(0, 3).join(' ');
}

function wrapArabicTwoLines(name: string, maxChars = 17): [string, string | null] {
  const clean = name.trim();
  if (clean.length <= maxChars) return [clean, null];
  const words = clean.split(/\s+/);
  if (words.length === 1) return [clean, null];

  let line1 = '';
  let idx = 0;
  while (idx < words.length) {
    const candidate = line1 ? `${line1} ${words[idx]}` : words[idx];
    if (candidate.length > maxChars && line1.length > 0) break;
    line1 = candidate;
    idx++;
  }
  const line2 = words.slice(idx).join(' ').trim();
  return [line1, line2.length > 0 ? line2 : null];
}

function getAscendingLineageText(
  member: FamilyMember,
  memberMap: Map<string, FamilyMember>
): string {
  return buildAscendingPatronymicLineage(member, memberMap);
}

/**
 * Formats a concise, print-ready, BiDi-safe lifespan & age line strictly from existing
 * birth_date / death_date fields:
 * - Both birth & death -> "1909 – 1985 م (76 عاماً)"
 * - Birth only -> "مواليد 1909" (or "مواليد 1345 هـ")
 * - Death only -> "توفي 1985" / "توفيت 1985"
 * - Neither -> null (so cards remain compact with zero empty line)
 */
function formatBookletLifespanLine(m: FamilyMember): string | null {
  const birth = parseFlexibleDate(m.birth_date);
  const death = m.is_living ? null : parseFlexibleDate(m.death_date);
  if (!birth && !death) return null;

  if (birth && death) {
    const age = computeAgeBetween(birth, death);
    const agePart = age !== null ? ` (${formatArabicAge(age)})` : '';
    const sameCalendar = birth.calendar === death.calendar && birth.calendar !== 'unknown';

    if (sameCalendar) {
      const suffix = birth.calendar === 'hijri' ? 'هـ' : 'م';
      const range = isolateLTR(`${birth.displayYear} – ${death.displayYear}`);
      return `${range} ${suffix}${agePart}`;
    }

    const bPart =
      birth.year !== null && birth.calendar !== 'unknown'
        ? `${birth.displayYear} ${birth.calendar === 'hijri' ? 'هـ' : 'م'}`
        : birth.displayYear;
    const dPart =
      death.year !== null && death.calendar !== 'unknown'
        ? `${death.displayYear} ${death.calendar === 'hijri' ? 'هـ' : 'م'}`
        : death.displayYear;
    return `${isolateLTR(`${bPart} – ${dPart}`)}${agePart}`;
  }

  if (birth) {
    const isDescriptive = birth.year === null;
    const prefix = isDescriptive ? '' : 'مواليد';
    const suffix = !isDescriptive && birth.calendar === 'hijri' ? 'هـ' : '';
    const core = isDescriptive ? toLatinDigits(birth.displayYear) : isolateLTR(birth.displayYear);
    return [prefix, core, suffix].filter(Boolean).join(' ');
  }

  if (death) {
    const prefix = m.gender === 'female' ? 'توفيت' : 'توفي';
    const isDescriptive = death.year === null;
    const suffix = !isDescriptive && death.calendar === 'hijri' ? 'هـ' : '';
    const core = isDescriptive ? toLatinDigits(death.displayYear) : isolateLTR(death.displayYear);
    return [prefix, core, suffix].filter(Boolean).join(' ');
  }

  return null;
}

function computeBookletCardHeight(member: FamilyMember, lifespanLine: string | null): number {
  if (!lifespanLine) return CARD_H_COMPACT;
  const hasNickname = Boolean((member.nickname || '').trim());
  return hasNickname ? CARD_H_DATED_NICK : CARD_H_DATED;
}

function buildTreeStructure(
  members: FamilyMember[],
  options: A4BookletOptions
): {
  rootNode: BookletNode | null;
  memberMap: Map<string, FamilyMember>;
  totalMembers: number;
  totalSpouses: number;
} {
  const memberMap = new Map<string, FamilyMember>();
  const childrenByFather = new Map<string, FamilyMember[]>();
  const orderIndexMap = buildMemberOrderIndexMap(members);

  members.forEach((m) => {
    memberMap.set(m.id, m);
    if (m.father_id) {
      const arr = childrenByFather.get(m.father_id) || [];
      arr.push(m);
      childrenByFather.set(m.father_id, arr);
    }
  });

  const sortSiblings = (list: FamilyMember[]) =>
    sortSiblingsOldestFirst(list, orderIndexMap);

  const requestedRoot =
    options.rootMemberId && options.rootMemberId !== 'all'
      ? memberMap.get(options.rootMemberId) || null
      : null;

  let topMember: FamilyMember | null = requestedRoot;
  if (!topMember) {
    const roots = sortSiblings(
      members.filter((m) => !m.father_id || !memberMap.has(m.father_id))
    );
    topMember = roots[0] || members[0] || null;
  }
  if (!topMember) {
    return { rootNode: null, memberMap, totalMembers: 0, totalSpouses: 0 };
  }

  const scopedIds = new Set<string>();
  const queue: FamilyMember[] = [topMember];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (scopedIds.has(curr.id)) continue;
    scopedIds.add(curr.id);
    (childrenByFather.get(curr.id) || []).forEach((k) => queue.push(k));
  }

  const genderFilter = options.genderFilter || 'all';
  const includedIds = new Set<string>();
  scopedIds.forEach((id) => {
    const m = memberMap.get(id)!;
    if (genderFilter === 'all' || m.gender === genderFilter) {
      includedIds.add(id);
      let p: FamilyMember | undefined = m;
      const g = new Set<string>();
      while (p?.father_id && scopedIds.has(p.father_id) && !g.has(p.father_id)) {
        g.add(p.father_id);
        includedIds.add(p.father_id);
        p = memberMap.get(p.father_id);
      }
    }
  });
  includedIds.add(topMember.id);

  const includeSpouses = options.showSpouses !== false;
  let totalMembers = 0;
  let totalSpouses = 0;

  const buildNode = (
    m: FamilyMember,
    depth: number,
    visited: Set<string>,
    motherMeta?: { key: string; name: string }
  ): BookletNode => {
    visited.add(m.id);
    totalMembers++;
    const allMarriages = getMemberMarriages(m, memberMap);
    const marriages = includeSpouses ? allMarriages : [];
    const spouses = marriages.map((rec) => rec.spouseName);
    totalSpouses += spouses.length;

    const rawKids = sortSiblings(
      (childrenByFather.get(m.id) || []).filter((k) => includedIds.has(k.id) && !visited.has(k.id))
    );

    // When a male member has > 1 recorded wife, group direct children by resolved mother
    // while keeping strict oldest-to-youngest order within each mother group!
    const hasMultipleWives = m.gender === 'male' && allMarriages.length > 1 && rawKids.length > 0;
    let builtChildren: BookletNode[];

    if (hasMultipleWives) {
      interface WifeBucket {
        key: string;
        name: string;
        memberId: string | null;
        normName: string;
        kids: FamilyMember[];
      }

      const buckets: WifeBucket[] = allMarriages.map((wife, idx) => ({
        key: wife.spouseMemberId || normalizeMarriageName(wife.spouseName) || `wife-${idx}`,
        name: wife.spouseName,
        memberId: wife.spouseMemberId,
        normName: normalizeMarriageName(wife.spouseName),
        kids: [],
      }));

      for (const kid of rawKids) {
        const resolved = resolveMemberMother(kid, m, memberMap);
        let matchedBucket: WifeBucket | undefined;

        if (resolved) {
          const resolvedNorm = normalizeMarriageName(resolved.name);
          matchedBucket = buckets.find(
            (b) =>
              (resolved.memberId && b.memberId && b.memberId === resolved.memberId) ||
              (resolvedNorm && b.normName === resolvedNorm)
          );
          if (!matchedBucket && resolved.name) {
            matchedBucket = {
              key: resolved.memberId || resolvedNorm || `mother-${buckets.length}`,
              name: resolved.name,
              memberId: resolved.memberId,
              normName: resolvedNorm,
              kids: [],
            };
            buckets.push(matchedBucket);
          }
        }

        if (!matchedBucket) {
          matchedBucket = buckets[0];
        }
        matchedBucket.kids.push(kid);
      }

      builtChildren = [];
      for (const bucket of buckets) {
        for (const kid of bucket.kids) {
          builtChildren.push(
            buildNode(kid, depth + 1, visited, { key: bucket.key, name: bucket.name })
          );
        }
      }
    } else {
      builtChildren = rawKids.map((k) => buildNode(k, depth + 1, visited));
    }

    const lifespanLine = formatBookletLifespanLine(m);
    const cardH = computeBookletCardHeight(m, lifespanLine);

    return {
      member: m,
      spouses,
      marriages,
      children: builtChildren,
      lifespanLine,
      cardH,
      hasMotherGroups: hasMultipleWives,
      motherGroupKey: motherMeta?.key,
      motherGroupName: motherMeta?.name,
      depth,
      x: 0,
      y: 0,
      ownLeft: 0,
      ownRight: 0,
      ownWidth: 0,
      blockHeight: 0,
      subtreeWidth: 0,
    };
  };

  const rootNode = buildNode(topMember, 0, new Set<string>());
  return { rootNode, memberMap, totalMembers, totalSpouses };
}

function cloneNodeWithChildren(node: BookletNode, children: BookletNode[]): BookletNode {
  return { ...node, children };
}

function cloneNodeDeep(node: BookletNode): BookletNode {
  return { ...node, children: node.children.map(cloneNodeDeep) };
}

function countTreeStats(node: BookletNode): { members: number; spouses: number } {
  let members = 1;
  let spouses = node.spouses.length;
  for (const child of node.children) {
    const sub = countTreeStats(child);
    members += sub.members;
    spouses += sub.spouses;
  }
  return { members, spouses };
}

function countForestStats(nodes: BookletNode[]): { members: number; spouses: number } {
  let members = 0;
  let spouses = 0;
  for (const n of nodes) {
    const s = countTreeStats(n);
    members += s.members;
    spouses += s.spouses;
  }
  return { members, spouses };
}

function extractAncestralSpine(topRoot: BookletNode): {
  spineNodes: BookletNode[];
  branchOrigin: BookletNode;
} {
  const spineNodes: BookletNode[] = [topRoot];
  let curr = topRoot;
  while (curr.children.length === 1 && curr.children[0].children.length > 0) {
    curr = curr.children[0];
    spineNodes.push(curr);
  }
  return { spineNodes, branchOrigin: curr };
}

// ══════════════════════════════════════════════════════════════════════════════
// COLLISION-FREE MULTI-ROOT / MULTI-GENERATION LAYOUT ENGINE
// ══════════════════════════════════════════════════════════════════════════════

function getSpouseGeometry(node: BookletNode, cardH: number) {
  const count = node.marriages.length || node.spouses.length;
  if (count === 0) return { spouseCardH: 0, stackHeight: 0, stackTopOffset: 0 };
  const hasNotes = node.marriages.some((m) => Boolean(m.notes && m.notes.trim()));
  if (count === 1) {
    const spouseCardH = hasNotes ? Math.max(70, cardH - 6) : Math.max(60, cardH - 12);
    return {
      spouseCardH,
      stackHeight: spouseCardH,
      stackTopOffset: (cardH - spouseCardH) / 2,
    };
  }
  const spouseCardH = hasNotes ? SPOUSE_H_WITH_NOTES : SPOUSE_H_MULTI;
  const stackHeight = count * spouseCardH + (count - 1) * SPOUSE_STACK_GAP;
  return { spouseCardH, stackHeight, stackTopOffset: 0 };
}

interface MotherSiblingGroup {
  key: string;
  motherName: string;
  children: BookletNode[];
}

function getContiguousMotherGroups(children: BookletNode[]): MotherSiblingGroup[] {
  const groups: MotherSiblingGroup[] = [];
  for (const child of children) {
    const key = child.motherGroupKey || '__default__';
    const motherName = child.motherGroupName || '';
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.children.push(child);
    } else {
      groups.push({ key, motherName, children: [child] });
    }
  }
  return groups;
}

function getGapBetweenSiblings(a: BookletNode, b: BookletNode, hasMotherGroups?: boolean): number {
  if (hasMotherGroups && a.motherGroupKey !== b.motherGroupKey) {
    return MOTHER_GROUP_GAP_X;
  }
  return H_GAP;
}

interface MeasuredForestLayout {
  roots: BookletNode[];
  width: number;
  height: number;
  maxDepth: number;
  levelHeights: number[];
  fitScale: number;
  forestDirection: 'horizontal' | 'vertical';
  verticalDividerYs?: number[];
}

/**
 * Partitions an ordered sibling list (oldest -> youngest) into `numRows` contiguous slices
 * minimizing the widest row so multi-row sibling grids stay balanced and strictly in RTL order.
 */
function partitionSiblingsIntoRows(
  children: BookletNode[],
  numRows: number
): BookletNode[][] {
  const n = children.length;
  const k = Math.max(1, Math.min(numRows, n));
  if (k === 1) return [children];

  const widths = children.map((c) => c.ownWidth);
  const rowWidthRange = (start: number, end: number): number => {
    let w = 0;
    for (let i = start; i < end; i++) {
      w += widths[i];
      if (i > start) w += H_GAP;
    }
    return w;
  };

  // DP: dp[r][i] = minimum possible max-row-width partitioning children[0..i-1] into r rows
  const INF = Number.POSITIVE_INFINITY;
  const dp: number[][] = Array.from({ length: k + 1 }, () => Array(n + 1).fill(INF));
  const splitIdx: number[][] = Array.from({ length: k + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    dp[1][i] = rowWidthRange(0, i);
    splitIdx[1][i] = 0;
  }

  for (let r = 2; r <= k; r++) {
    for (let i = r; i <= n; i++) {
      for (let prev = r - 1; prev < i; prev++) {
        const lastRowW = rowWidthRange(prev, i);
        const candidateMax = Math.max(dp[r - 1][prev], lastRowW);
        if (candidateMax < dp[r][i]) {
          dp[r][i] = candidateMax;
          splitIdx[r][i] = prev;
        }
      }
    }
  }

  const rows: BookletNode[][] = [];
  let end = n;
  for (let r = k; r >= 1; r--) {
    const start = splitIdx[r][end];
    rows.unshift(children.slice(start, end));
    end = start;
  }
  return rows;
}

function layoutSingleRootWrappedSiblings(
  root: BookletNode,
  numRows: number,
  viewportW: number,
  viewportH: number
): MeasuredForestLayout {
  const r = cloneNodeDeep(root);
  r.depth = 0;
  r.children.forEach((c) => {
    c.depth = 1;
  });

  const measureLeafBlock = (n: BookletNode) => {
    const hasSpouses = n.spouses.length > 0;
    const { stackHeight } = getSpouseGeometry(n, n.cardH);
    const extraBelow = n.continuationPageRange
      ? 30
      : n.member.children_summary && n.children.length === 0
        ? 22
        : 0;
    n.ownRight = CARD_W / 2;
    n.ownLeft = hasSpouses ? CARD_W / 2 + SPOUSE_GAP + SPOUSE_W : CARD_W / 2;
    n.ownWidth = n.ownLeft + n.ownRight;
    n.blockHeight = Math.max(n.cardH + extraBelow, stackHeight);
    n.subtreeWidth = n.ownWidth;
  };

  measureLeafBlock(r);
  r.children.forEach(measureLeafBlock);

  const rows = partitionSiblingsIntoRows(r.children, numRows);
  const useMotherHeaders = Boolean(r.hasMotherGroups && r.children.some((c) => c.motherGroupName));
  const rowGapY = useMotherHeaders ? V_GAP + MOTHER_GROUP_EXTRA_V : V_GAP;

  const rowWidths = rows.map((row) => {
    let w = 0;
    for (let i = 0; i < row.length; i++) {
      w += row[i].ownWidth;
      if (i < row.length - 1) {
        w += getGapBetweenSiblings(row[i], row[i + 1], useMotherHeaders);
      }
    }
    return w;
  });
  const rowHeights = rows.map((row) => Math.max(CARD_H_COMPACT, ...row.map((c) => c.blockHeight)));

  const maxRowW = Math.max(...rowWidths);
  const spinePadRight = WRAPPED_SPINE_GAP + 8;
  const totalW = Math.max(r.ownWidth + spinePadRight, maxRowW + spinePadRight);
  const rowsRightEdge = totalW - spinePadRight;
  const spineX = rowsRightEdge + WRAPPED_SPINE_GAP;

  // Position father centered above the wrapped sibling grid, strictly clear of the right feeder spine
  r.y = 0;
  const minValidRootX = r.ownLeft;
  const maxValidRootX = Math.max(minValidRootX, rowsRightEdge - r.ownRight);
  const desiredRootX = rowsRightEdge - maxRowW / 2;
  r.x = Math.min(maxValidRootX, Math.max(minValidRootX, desiredRootX));
  r.subtreeWidth = totalW;

  // Position each sibling row right-aligned to `rowsRightEdge` in strict RTL order (oldest far right)
  let accY = r.blockHeight + rowGapY;
  rows.forEach((row, rowIdx) => {
    let cursorRight = rowsRightEdge;
    row.forEach((child, cIdx) => {
      child.y = accY;
      child.x = cursorRight - child.ownRight;
      if (cIdx < row.length - 1) {
        cursorRight -= child.ownWidth + getGapBetweenSiblings(child, row[cIdx + 1], useMotherHeaders);
      }
    });
    accY += rowHeights[rowIdx] + rowGapY;
  });

  const totalH = Math.max(CARD_H_COMPACT, accY - rowGapY);
  r.wrappedRows = rows;
  r.wrappedRowHeights = rowHeights;
  r.wrappedSpineX = spineX;

  const fitScale = Math.min(
    1.0,
    (viewportW - 24) / Math.max(1, totalW),
    (viewportH - 24) / Math.max(1, totalH)
  );

  return {
    roots: [r],
    width: totalW,
    height: totalH,
    maxDepth: 1,
    levelHeights: [r.blockHeight, ...rowHeights],
    fitScale,
    forestDirection: 'horizontal',
  };
}

function shiftSubtreeCoords(node: BookletNode, dx: number, dy: number): void {
  node.x += dx;
  node.y += dy;
  if (typeof node.levelBottomY === 'number') {
    node.levelBottomY += dy;
  }
  if (typeof node.wrappedSpineX === 'number') {
    node.wrappedSpineX += dx;
  }
  node.children.forEach((c) => shiftSubtreeCoords(c, dx, dy));
}

function layoutForestVertically(
  inputRoots: BookletNode[],
  viewportW: number,
  viewportH: number
): MeasuredForestLayout {
  const subLayouts = inputRoots.map((r) => layoutForestForViewport([r], viewportW, viewportH));
  const totalW = Math.max(1, ...subLayouts.map((s) => s.width));
  const dividerYs: number[] = [];
  const combinedRoots: BookletNode[] = [];
  let maxDepth = 0;

  let accY = 0;
  subLayouts.forEach((sub, idx) => {
    const dx = (totalW - sub.width) / 2;
    const root = sub.roots[0];
    shiftSubtreeCoords(root, dx, accY);
    combinedRoots.push(root);
    if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;

    accY += sub.height;
    if (idx < subLayouts.length - 1) {
      dividerYs.push(accY + FOREST_VERTICAL_GAP / 2);
      accY += FOREST_VERTICAL_GAP;
    }
  });

  const totalH = Math.max(CARD_H_COMPACT, accY);
  const fitScale = Math.min(
    1.0,
    (viewportW - 24) / Math.max(1, totalW),
    (viewportH - 24) / Math.max(1, totalH)
  );

  return {
    roots: combinedRoots,
    width: totalW,
    height: totalH,
    maxDepth,
    levelHeights: [],
    fitScale,
    forestDirection: 'vertical',
    verticalDividerYs: dividerYs,
  };
}

function layoutForestForViewport(
  inputRoots: BookletNode[],
  viewportW: number,
  viewportH: number
): MeasuredForestLayout {
  const roots = inputRoots.map(cloneNodeDeep);
  let maxDepth = 0;

  const assignDepth = (n: BookletNode, d: number) => {
    n.depth = d;
    n.wrappedRows = undefined;
    n.wrappedRowHeights = undefined;
    n.wrappedSpineX = undefined;
    if (d > maxDepth) maxDepth = d;
    n.children.forEach((c) => assignDepth(c, d + 1));
  };
  roots.forEach((r) => assignDepth(r, 0));

  const levelHeights: number[] = Array.from({ length: maxDepth + 1 }, () => CARD_H_COMPACT);
  const levelExtraGapBelow: number[] = Array.from({ length: maxDepth + 1 }, () => 0);

  const measure = (n: BookletNode): number => {
    const hasSpouses = n.spouses.length > 0;
    const { stackHeight } = getSpouseGeometry(n, n.cardH);
    const extraBelow = n.continuationPageRange
      ? 30
      : n.member.children_summary && n.children.length === 0
        ? 22
        : 0;

    n.ownRight = CARD_W / 2;
    n.ownLeft = hasSpouses ? CARD_W / 2 + SPOUSE_GAP + SPOUSE_W : CARD_W / 2;
    n.ownWidth = n.ownLeft + n.ownRight;
    n.blockHeight = Math.max(n.cardH + extraBelow, stackHeight);

    if (n.blockHeight > levelHeights[n.depth]) {
      levelHeights[n.depth] = n.blockHeight;
    }

    if (n.children.length === 0) {
      n.subtreeWidth = n.ownWidth;
      return n.subtreeWidth;
    }

    const useMotherHeaders = Boolean(
      n.hasMotherGroups && n.children.some((c) => Boolean(c.motherGroupName))
    );
    if (useMotherHeaders) {
      levelExtraGapBelow[n.depth] = Math.max(levelExtraGapBelow[n.depth], MOTHER_GROUP_EXTRA_V);
    }

    let kidsW = 0;
    n.children.forEach((c, idx) => {
      kidsW += measure(c);
      if (idx < n.children.length - 1) {
        kidsW += getGapBetweenSiblings(c, n.children[idx + 1], useMotherHeaders);
      }
    });

    n.subtreeWidth = Math.max(n.ownWidth, kidsW);
    return n.subtreeWidth;
  };

  let totalW = 0;
  roots.forEach((r, idx) => {
    totalW += measure(r);
    if (idx < roots.length - 1) totalW += FOREST_ROOT_GAP;
  });

  const levelY: number[] = [];
  let accY = 0;
  for (let d = 0; d <= maxDepth; d++) {
    levelY[d] = accY;
    accY += levelHeights[d] + V_GAP + levelExtraGapBelow[d];
  }
  const totalH = Math.max(
    CARD_H_COMPACT,
    accY - V_GAP - (levelExtraGapBelow[maxDepth] || 0)
  );

  const position = (n: BookletNode, leftEdge: number) => {
    n.y = levelY[n.depth];
    n.levelBottomY = levelY[n.depth] + levelHeights[n.depth];
    const rightEdge = leftEdge + n.subtreeWidth;
    const minValidX = leftEdge + n.ownLeft;
    const maxValidX = rightEdge - n.ownRight;

    if (n.children.length === 0) {
      n.x = minValidX;
      return;
    }

    const useMotherHeaders = Boolean(
      n.hasMotherGroups && n.children.some((c) => Boolean(c.motherGroupName))
    );

    let kidsW = 0;
    n.children.forEach((c, idx) => {
      kidsW += c.subtreeWidth;
      if (idx < n.children.length - 1) {
        kidsW += getGapBetweenSiblings(c, n.children[idx + 1], useMotherHeaders);
      }
    });

    // Strict RTL sibling sequence: oldest sibling on the RIGHT, progressing sequentially to the LEFT
    let cursorX = leftEdge + (n.subtreeWidth - kidsW) / 2;
    const rtlOrderedChildren = [...n.children].reverse();
    rtlOrderedChildren.forEach((c, idx) => {
      position(c, cursorX);
      if (idx < rtlOrderedChildren.length - 1) {
        cursorX +=
          c.subtreeWidth +
          getGapBetweenSiblings(c, rtlOrderedChildren[idx + 1], useMotherHeaders);
      }
    });

    const firstX = rtlOrderedChildren[0].x;
    const lastX = rtlOrderedChildren[rtlOrderedChildren.length - 1].x;
    const desiredX = (firstX + lastX) / 2;
    n.x = Math.min(maxValidX, Math.max(minValidX, desiredX));
  };

  // Position packed sibling roots strictly Right-to-Left (first branch on right, second on left)
  let rootCursorX = 0;
  const rtlRoots = [...roots].reverse();
  rtlRoots.forEach((r) => {
    position(r, rootCursorX);
    rootCursorX += r.subtreeWidth + FOREST_ROOT_GAP;
  });

  const fitScale = Math.min(
    1.0,
    (viewportW - 24) / Math.max(1, totalW),
    (viewportH - 24) / Math.max(1, totalH)
  );

  const flatLayout: MeasuredForestLayout = {
    roots,
    width: totalW,
    height: totalH,
    maxDepth,
    levelHeights,
    fitScale,
    forestDirection: 'horizontal',
  };

  // Multi-root compact sibling pages: compare horizontal side-by-side vs. vertical top-to-bottom stacking
  // and choose whichever maximizes elder-readable card scale (Dynamic Vertical Packing!).
  if (inputRoots.length > 1) {
    const verticalLayout = layoutForestVertically(inputRoots, viewportW, viewportH);
    if (verticalLayout.fitScale > flatLayout.fitScale + 0.04) {
      return verticalLayout;
    }
    return flatLayout;
  }

  // Automatic Multi-Row RTL Sibling Wrapping (Keep Siblings Together on ONE Page!):
  // If a single root has 4+ direct terminal children on this page and 1 flat row would shrink cards,
  // evaluate 2..4 balanced RTL rows so ALL siblings + spouses stay together at large elder-readable scale.
  if (
    inputRoots.length === 1 &&
    inputRoots[0].children.length >= 4 &&
    inputRoots[0].children.every((c) => c.children.length === 0) &&
    flatLayout.fitScale < 0.78
  ) {
    let bestLayout = flatLayout;
    const maxCandidateRows = Math.min(4, Math.ceil(inputRoots[0].children.length / 2));
    for (let numRows = 2; numRows <= maxCandidateRows; numRows++) {
      const cand = layoutSingleRootWrappedSiblings(inputRoots[0], numRows, viewportW, viewportH);
      if (cand.fitScale > bestLayout.fitScale + 0.03) {
        bestLayout = cand;
      }
    }
    return bestLayout;
  }

  return flatLayout;
}

// ══════════════════════════════════════════════════════════════════════════════
// SMART DYNAMIC VERTICAL PACKING & KEEP-SIBLINGS-TOGETHER PAGINATION ENGINE
// ══════════════════════════════════════════════════════════════════════════════

interface RawBranchPageDraft {
  id: number;
  branchTitle: string;
  partIndex?: number;
  partTotal?: number;
  lineageText: string;
  rootNodes: BookletNode[];
  /** Whether this draft is a compact single-page draft eligible for neighbor sparse-page merging */
  canMergeWithNeighbor: boolean;
  /** Enclosing branch context label used when merging cross-parent sparse pages */
  contextBranchTitle?: string;
  /** Shared father ID when all rootNodes on this draft have the same father */
  sharedFatherId?: string | null;
  /** Earlier-page stub nodes whose continuation badge points directly to this single draft */
  directStubs: BookletNode[];
}

interface FrontierPair {
  orig: BookletNode;
  draft: BookletNode;
}

function indexBookletNodesById(root: BookletNode, out: Map<string, BookletNode>) {
  out.set(root.member.id, root);
  for (const child of root.children) {
    indexBookletNodesById(child, out);
  }
}

function collectDeferredStubsInOrder(
  node: BookletNode,
  origById: Map<string, BookletNode>,
  out: Array<{ fullChild: BookletNode; stubRef: BookletNode }>
) {
  if (node.continuationPageRange !== undefined) {
    const orig = origById.get(node.member.id);
    if (orig && orig.children.length > 0) {
      out.push({ fullChild: orig, stubRef: node });
    }
  }
  for (const child of node.children) {
    collectDeferredStubsInOrder(child, origById, out);
  }
}

function draftContainsAnyStub(draft: RawBranchPageDraft, stubs: BookletNode[]): boolean {
  if (stubs.length === 0) return false;
  const stubSet = new Set<BookletNode>(stubs);
  const stack: BookletNode[] = [...draft.rootNodes];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (stubSet.has(cur)) return true;
    for (const c of cur.children) {
      stack.push(c);
    }
  }
  return false;
}

/**
 * Builds a single optimally packed A4 page starting from `branchNode`:
 * - Rule 1 (Dynamic Vertical Packing): Automatically pulls 2..5 vertical generations onto the
 *   same page as long as cards stay comfortably legible, preventing sparse 2-3 member pages.
 * - Rule 2 (Smallest-First Small-Branch Absorption): Whenever full-level expansion is too wide,
 *   absorbs the smallest complete subtrees (e.g. a son with 2-3 children) directly underneath
 *   their father on this page and removes their continuation badge completely.
 * - Rule 3 (Strict Keep Siblings Together): Every father's direct sons & daughters (plus spouses)
 *   are ALWAYS expanded atomically as an undivided group on the same page.
 */
function buildDynamicallyPackedPage(
  branchNode: BookletNode,
  cfg: PackingConfig
): {
  pageRoot: BookletNode;
  deferredNodes: Array<{ fullChild: BookletNode; stubRef: BookletNode }>;
} {
  const origById = new Map<string, BookletNode>();
  indexBookletNodesById(branchNode, origById);

  // Base level (Depth 0 + ALL direct children of branchNode kept atomically together!)
  const initialFrontier: FrontierPair[] = [];
  const depth1Children: BookletNode[] = branchNode.children.map((child) => {
    const stub = cloneNodeWithChildren(child, []);
    if (child.children.length > 0) {
      // Reserve vertical space for continuation badge during layout measurement
      stub.continuationPageRange = { start: 0, end: 0 };
      initialFrontier.push({ orig: child, draft: stub });
    }
    return stub;
  });

  const pageRoot = cloneNodeWithChildren(branchNode, depth1Children);
  pageRoot.continuationPageRange = undefined;

  if (initialFrontier.length === 0) {
    return { pageRoot, deferredNodes: [] };
  }

  // Helper: selectively absorb smallest complete subtrees from a frontier onto `pageRoot`
  const absorbSmallCompleteSubtrees = (
    frontier: FrontierPair[],
    onlySmallSubtrees: boolean
  ): Set<string> => {
    const absorbedIds = new Set<string>();
    const prioritized = [...frontier].sort(
      (a, b) => countTreeStats(a.orig).members - countTreeStats(b.orig).members
    );

    for (const pair of prioritized) {
      const subStats = countTreeStats(pair.orig);
      if (onlySmallSubtrees && subStats.members > cfg.smallSubtreeMaxMembers) {
        continue;
      }

      const requiredScale =
        subStats.members <= cfg.smallSubtreeMaxMembers
          ? cfg.smallSubtreeAbsorbScale
          : cfg.verticalPackScale;

      const fullSubtreeClone = cloneNodeDeep(pair.orig);
      const prevChildren = pair.draft.children;
      const prevRef = pair.draft.continuationPageRange;

      pair.draft.children = fullSubtreeClone.children;
      pair.draft.continuationPageRange = undefined;

      const candMeasure = layoutForestForViewport([pageRoot], INNER_W, TREE_AREA_H);
      if (candMeasure.fitScale >= requiredScale && candMeasure.maxDepth <= cfg.maxPackDepth) {
        absorbedIds.add(pair.orig.member.id);
      } else {
        pair.draft.children = prevChildren;
        pair.draft.continuationPageRange = prevRef;
      }
    }

    return absorbedIds;
  };

  // Check if Depth 0 + Depth 1 already required multi-row sibling wrapping (wide direct family like 6+ kids).
  const baseLayout = layoutForestForViewport([pageRoot], INNER_W, TREE_AREA_H);
  const baseWrappedOrTight =
    (baseLayout.roots[0]?.wrappedRows && baseLayout.roots[0].wrappedRows.length > 1) ||
    baseLayout.fitScale < cfg.verticalPackScale;

  if (baseWrappedOrTight) {
    // In compact mode, before bailing out on a wide father row, check if any small child subtrees
    // (e.g. a son with 2-3 kids) can absorb cleanly right beneath their father without hurting legibility!
    if (cfg.mode === 'compact') {
      absorbSmallCompleteSubtrees(initialFrontier, true);
    }

    const deferredNodes: Array<{ fullChild: BookletNode; stubRef: BookletNode }> = [];
    collectDeferredStubsInOrder(pageRoot, origById, deferredNodes);
    return { pageRoot, deferredNodes };
  }

  let currentFrontier: FrontierPair[] = initialFrontier;

  // Greedily pull additional vertical generation levels as long as space permits comfortably
  for (let depth = 1; depth < cfg.maxPackDepth && currentFrontier.length > 0; depth++) {
    // Pass A: Attempt to expand ALL expandable nodes on this generation level atomically together
    const nextLevelFrontier: FrontierPair[] = [];
    const savedSnapshots: Array<{
      draft: BookletNode;
      prevChildren: BookletNode[];
      prevRef?: { start: number; end: number };
    }> = [];

    for (const pair of currentFrontier) {
      savedSnapshots.push({
        draft: pair.draft,
        prevChildren: pair.draft.children,
        prevRef: pair.draft.continuationPageRange,
      });

      const expandedKids = pair.orig.children.map((grandChild) => {
        const gStub = cloneNodeWithChildren(grandChild, []);
        if (grandChild.children.length > 0) {
          gStub.continuationPageRange = { start: 0, end: 0 };
          nextLevelFrontier.push({ orig: grandChild, draft: gStub });
        }
        return gStub;
      });
      pair.draft.children = expandedKids;
      pair.draft.continuationPageRange = undefined;
    }

    const wholeLevelMeasure = layoutForestForViewport([pageRoot], INNER_W, TREE_AREA_H);
    const fitsWholeLevel =
      wholeLevelMeasure.fitScale >= cfg.verticalPackScale &&
      wholeLevelMeasure.maxDepth <= cfg.maxPackDepth;

    if (fitsWholeLevel) {
      currentFrontier = nextLevelFrontier;
      continue;
    }

    // Revert whole-level expansion because at least one sibling has a large direct family
    for (const snap of savedSnapshots) {
      snap.draft.children = snap.prevChildren;
      snap.draft.continuationPageRange = snap.prevRef;
    }

    // Pass B: Smallest-First Selective Complete-Subtree Absorption!
    // Prioritizes absorbing small branches (2-3 kids) directly underneath their father
    // so they never spawn nearly-empty standalone pages or unnecessary continuation badges.
    const absorbedIds = absorbSmallCompleteSubtrees(currentFrontier, false);

    // Pass C (Compact Mode): For remaining small-width unabsorbed nodes (<= 4 direct kids),
    // try expanding 1 generation to utilize bottom whitespace cleanly before deferring deeper descendants.
    const nextPartialFrontier: FrontierPair[] = [];
    if (cfg.mode === 'compact' && depth + 1 < cfg.maxPackDepth) {
      const remainingPairs = currentFrontier
        .filter((p) => !absorbedIds.has(p.orig.member.id))
        .filter((p) => p.orig.children.length > 0 && p.orig.children.length <= 4)
        .sort((a, b) => a.orig.children.length - b.orig.children.length);

      for (const pair of remainingPairs) {
        const prevChildren = pair.draft.children;
        const prevRef = pair.draft.continuationPageRange;
        const childFrontier: FrontierPair[] = [];

        pair.draft.children = pair.orig.children.map((grandChild) => {
          const gStub = cloneNodeWithChildren(grandChild, []);
          if (grandChild.children.length > 0) {
            gStub.continuationPageRange = { start: 0, end: 0 };
            childFrontier.push({ orig: grandChild, draft: gStub });
          }
          return gStub;
        });
        pair.draft.continuationPageRange = undefined;

        const candMeasure = layoutForestForViewport([pageRoot], INNER_W, TREE_AREA_H);
        if (
          candMeasure.fitScale >= cfg.verticalPackScale &&
          candMeasure.maxDepth <= cfg.maxPackDepth
        ) {
          nextPartialFrontier.push(...childFrontier);
        } else {
          pair.draft.children = prevChildren;
          pair.draft.continuationPageRange = prevRef;
        }
      }
    }

    if (nextPartialFrontier.length > 0) {
      currentFrontier = nextPartialFrontier;
      continue;
    }

    currentFrontier = [];
    break;
  }

  // Collect all remaining unabsorbed continuation stubs in strict oldest-to-youngest DFS order
  const deferredNodes: Array<{ fullChild: BookletNode; stubRef: BookletNode }> = [];
  collectDeferredStubsInOrder(pageRoot, origById, deferredNodes);

  return {
    pageRoot,
    deferredNodes,
  };
}

function buildSmartBookletPagination(
  topRoot: BookletNode,
  branchOrigin: BookletNode,
  memberMap: Map<string, FamilyMember>,
  packingMode: A4BookletPackingMode = 'compact'
): {
  pages: BranchPagePlan[];
  tocEntries: TocEntry[];
  coverBranchRefs: Map<string, { start: number; end: number }>;
} {
  const cfg = getPackingConfig(packingMode);
  const drafts: RawBranchPageDraft[] = [];
  let nextDraftId = 1;

  const stubRangeBindings: Array<{ stub: BookletNode; draftRefs: RawBranchPageDraft[] }> = [];
  const tocBindings: Array<{
    branchId: string;
    title: string;
    memberCount: number;
    spouseCount: number;
    draftRefs: RawBranchPageDraft[];
    setCoverRef: boolean;
  }> = [];

  const createDraft = (
    params: Omit<RawBranchPageDraft, 'id' | 'directStubs'> & { directStubs?: BookletNode[] }
  ): RawBranchPageDraft => {
    const draft: RawBranchPageDraft = {
      id: nextDraftId++,
      branchTitle: params.branchTitle,
      partIndex: params.partIndex,
      partTotal: params.partTotal,
      lineageText: params.lineageText,
      rootNodes: params.rootNodes,
      canMergeWithNeighbor: params.canMergeWithNeighbor,
      contextBranchTitle: params.contextBranchTitle,
      sharedFatherId: params.sharedFatherId,
      directStubs: params.directStubs ? [...params.directStubs] : [],
    };
    drafts.push(draft);
    return draft;
  };

  const buildCombinedLineageText = (
    parentMember: FamilyMember,
    siblings: BookletNode[]
  ): string => {
    if (siblings.length === 1) {
      return getAscendingLineageText(siblings[0].member, memberMap);
    }
    const siblingNames = siblings.map((s) => getArabicGivenName(s.member.full_name)).join(' و ');
    const parentLineage = getAscendingLineageText(parentMember, memberMap);
    return `${siblingNames} — أبناء ${parentLineage}`;
  };

  const buildHeaderForRoots = (
    nodes: BookletNode[],
    sharedFatherId: string | null | undefined,
    contextBranchTitle?: string
  ): { branchTitle: string; lineageText: string } => {
    if (nodes.length === 1) {
      return {
        branchTitle: `فرع ${getConciseBranchName(nodes[0].member.full_name)}`,
        lineageText: getAscendingLineageText(nodes[0].member, memberMap),
      };
    }

    const parentMember = sharedFatherId ? memberMap.get(sharedFatherId) : undefined;
    if (parentMember) {
      const givenNames = nodes.map((b) => getArabicGivenName(b.member.full_name));
      return {
        branchTitle: `فروع ${givenNames.join(' و ')}`,
        lineageText: buildCombinedLineageText(parentMember, nodes),
      };
    }

    const conciseNames = nodes.map((b) => getConciseBranchName(b.member.full_name));
    return {
      branchTitle: `فروع ${conciseNames.join(' و ')}`,
      lineageText: contextBranchTitle
        ? `فروع متابعة ضمن ${contextBranchTitle}`
        : conciseNames.join(' · '),
    };
  };

  /**
   * Smart Dynamic Vertical Packing + Keep-Siblings-Together Branch Paginator:
   * 1. If the entire branch subtree fits comfortably on 1 readable A4 page, emit 1 page.
   * 2. Otherwise, dynamically pack complete vertical generations & absorb small child subtrees
   *    onto `branchNode`'s page (never splitting any father's direct children across 2 pages!).
   * 3. Paginate deferred descendant branches strictly oldest-to-youngest, combining consecutive
   *    compact branches side-by-side or stacked vertically onto shared pages.
   */
  const paginateSingleBranch = (
    branchNode: BookletNode,
    contextBranchTitle?: string
  ): RawBranchPageDraft[] => {
    const branchTitle = `فرع ${getConciseBranchName(branchNode.member.full_name)}`;
    const lineageText = getAscendingLineageText(branchNode.member, memberMap);
    const activeContext = contextBranchTitle || branchTitle;
    const branchFatherId = branchNode.member.father_id || null;

    // 1. If full multi-generation branch fits comfortably on 1 page -> emit 1 crisp page
    const fullMeasure = layoutForestForViewport([branchNode], INNER_W, TREE_AREA_H);
    if (fullMeasure.fitScale >= cfg.readableScale || branchNode.children.length === 0) {
      const singleDraft = createDraft({
        branchTitle,
        lineageText,
        rootNodes: [cloneNodeDeep(branchNode)],
        canMergeWithNeighbor: true,
        contextBranchTitle: activeContext,
        sharedFatherId: branchFatherId,
      });
      return [singleDraft];
    }

    // 2. Dynamically pack multiple vertical generations & absorb small subtrees onto this page
    const { pageRoot, deferredNodes } = buildDynamicallyPackedPage(branchNode, cfg);

    const createdDrafts: RawBranchPageDraft[] = [];
    const headerDraft = createDraft({
      branchTitle,
      lineageText,
      rootNodes: [pageRoot],
      // Only allow merging if this page ended up with NO deferred stubs (self-contained single page)
      canMergeWithNeighbor: deferredNodes.length === 0,
      contextBranchTitle: activeContext,
      sharedFatherId: branchFatherId,
    });
    createdDrafts.push(headerDraft);

    // 3. Paginate deferred descendant branches strictly in oldest-to-youngest order,
    //    packing consecutive compact branches onto shared pages to minimize total pages.
    let pendingCompact: Array<{
      fullChild: BookletNode;
      stubRef: BookletNode;
      parentId: string;
    }> = [];

    const flushPendingCompact = () => {
      if (pendingCompact.length === 0) return;
      const nodes = pendingCompact.map((item) => item.fullChild);
      const uniqueParentIds = new Set(pendingCompact.map((item) => item.parentId));
      const sharedFatherId =
        uniqueParentIds.size === 1 ? pendingCompact[0].parentId : null;
      const header = buildHeaderForRoots(nodes, sharedFatherId, activeContext);

      const compactDraft = createDraft({
        branchTitle: header.branchTitle,
        lineageText: header.lineageText,
        rootNodes: nodes.map(cloneNodeDeep),
        canMergeWithNeighbor: true,
        contextBranchTitle: activeContext,
        sharedFatherId,
        directStubs: pendingCompact.map((item) => item.stubRef),
      });
      createdDrafts.push(compactDraft);
      pendingCompact = [];
    };

    for (const item of deferredNodes) {
      const itemParentId = item.fullChild.member.father_id || branchNode.member.id;
      const singleMeasure = layoutForestForViewport([item.fullChild], INNER_W, TREE_AREA_H);

      if (singleMeasure.fitScale < cfg.readableScale) {
        flushPendingCompact();
        const subDrafts = paginateSingleBranch(item.fullChild, activeContext);
        createdDrafts.push(...subDrafts);
        stubRangeBindings.push({
          stub: item.stubRef,
          draftRefs: [...subDrafts],
        });
      } else {
        const pendingHasDifferentParent =
          pendingCompact.length > 0 && pendingCompact[0].parentId !== itemParentId;

        if (!cfg.allowCrossParentMerge && pendingHasDifferentParent) {
          flushPendingCompact();
        }

        const candidateForest = [...pendingCompact.map((p) => p.fullChild), item.fullChild];
        const combinedMeasure = layoutForestForViewport(candidateForest, INNER_W, TREE_AREA_H);
        if (pendingCompact.length > 0 && combinedMeasure.fitScale < cfg.readableScale) {
          flushPendingCompact();
          pendingCompact = [{ ...item, parentId: itemParentId }];
        } else {
          pendingCompact.push({ ...item, parentId: itemParentId });
        }
      }
    }
    flushPendingCompact();

    return createdDrafts;
  };

  const wholeOriginMeasure = layoutForestForViewport([branchOrigin], INNER_W, TREE_AREA_H);
  const mainBranchesWithKids = branchOrigin.children.filter((c) => c.children.length > 0);

  if (wholeOriginMeasure.fitScale >= cfg.readableScale || mainBranchesWithKids.length === 0) {
    const title = `مشجرة ${getConciseBranchName(branchOrigin.member.full_name)} الكاملة`;
    const soleDraft = createDraft({
      branchTitle: title,
      lineageText: getAscendingLineageText(branchOrigin.member, memberMap),
      rootNodes: [cloneNodeDeep(branchOrigin)],
      canMergeWithNeighbor: false,
      sharedFatherId: branchOrigin.member.father_id || null,
    });

    if (mainBranchesWithKids.length > 0) {
      mainBranchesWithKids.forEach((b) => {
        const s = countTreeStats(b);
        tocBindings.push({
          branchId: b.member.id,
          title: `فرع ${getConciseBranchName(b.member.full_name)}`,
          memberCount: s.members,
          spouseCount: s.spouses,
          draftRefs: [soleDraft],
          setCoverRef: true,
        });
      });
    } else {
      const s = countTreeStats(topRoot);
      tocBindings.push({
        branchId: branchOrigin.member.id,
        title,
        memberCount: s.members,
        spouseCount: s.spouses,
        draftRefs: [soleDraft],
        setCoverRef: true,
      });
    }
  } else {
    // Pack consecutive compact main branches side-by-side or stacked vertically (oldest -> youngest)
    let pendingSmallBranches: BookletNode[] = [];

    const flushPendingSmallBranches = () => {
      if (pendingSmallBranches.length === 0) return;

      const header = buildHeaderForRoots(
        pendingSmallBranches,
        branchOrigin.member.id,
        undefined
      );
      const smallDraft = createDraft({
        branchTitle: header.branchTitle,
        lineageText: header.lineageText,
        rootNodes: pendingSmallBranches.map(cloneNodeDeep),
        canMergeWithNeighbor: true,
        sharedFatherId: branchOrigin.member.id,
      });

      pendingSmallBranches.forEach((b) => {
        const s = countTreeStats(b);
        tocBindings.push({
          branchId: b.member.id,
          title: `فرع ${getConciseBranchName(b.member.full_name)}`,
          memberCount: s.members,
          spouseCount: s.spouses,
          draftRefs: [smallDraft],
          setCoverRef: true,
        });
      });

      pendingSmallBranches = [];
    };

    for (const branch of mainBranchesWithKids) {
      const singleMeasure = layoutForestForViewport([branch], INNER_W, TREE_AREA_H);

      if (singleMeasure.fitScale < cfg.readableScale) {
        flushPendingSmallBranches();
        const stats = countTreeStats(branch);
        const branchTitle = `فرع ${getConciseBranchName(branch.member.full_name)}`;
        const branchDrafts = paginateSingleBranch(branch, branchTitle);
        tocBindings.push({
          branchId: branch.member.id,
          title: branchTitle,
          memberCount: stats.members,
          spouseCount: stats.spouses,
          draftRefs: [...branchDrafts],
          setCoverRef: true,
        });
      } else {
        const candidateForest = [...pendingSmallBranches, branch];
        const combinedMeasure = layoutForestForViewport(candidateForest, INNER_W, TREE_AREA_H);

        if (pendingSmallBranches.length > 0 && combinedMeasure.fitScale < cfg.readableScale) {
          flushPendingSmallBranches();
          pendingSmallBranches = [branch];
        } else {
          pendingSmallBranches = candidateForest;
        }
      }
    }

    flushPendingSmallBranches();
  }

  // ── Post-Pass Sparse Page Merger (Compact Mode Only) ───────────────────────
  // Merges consecutive sparse single-page drafts (side-by-side or vertically stacked)
  // when their combined forest stays comfortably legible, eliminating half-empty pages!
  if (cfg.enableSparsePageMerge && drafts.length > 1) {
    let i = 0;
    while (i < drafts.length - 1) {
      const d1 = drafts[i];
      const d2 = drafts[i + 1];

      if (!d1.canMergeWithNeighbor || !d2.canMergeWithNeighbor) {
        i++;
        continue;
      }

      // Never merge a page with a page whose continuation stub lives on d1
      if (draftContainsAnyStub(d1, d2.directStubs)) {
        i++;
        continue;
      }

      const s1 = countForestStats(d1.rootNodes);
      const s2 = countForestStats(d2.rootNodes);
      if (s1.members + s2.members > cfg.sparseMergeMaxCombinedMembers) {
        i++;
        continue;
      }

      const candidateForest = [...d1.rootNodes, ...d2.rootNodes];
      const combinedMeasure = layoutForestForViewport(candidateForest, INNER_W, TREE_AREA_H);
      if (combinedMeasure.fitScale < cfg.sparseMergeScale) {
        i++;
        continue;
      }

      // Merge d2 into d1!
      d1.rootNodes = candidateForest;
      d1.directStubs.push(...d2.directStubs);
      d1.sharedFatherId =
        d1.sharedFatherId && d1.sharedFatherId === d2.sharedFatherId ? d1.sharedFatherId : null;
      d1.contextBranchTitle =
        d1.contextBranchTitle && d1.contextBranchTitle === d2.contextBranchTitle
          ? d1.contextBranchTitle
          : undefined;

      const updatedHeader = buildHeaderForRoots(
        d1.rootNodes,
        d1.sharedFatherId,
        d1.contextBranchTitle
      );
      d1.branchTitle = updatedHeader.branchTitle;
      d1.lineageText = updatedHeader.lineageText;

      // Redirect all stubRangeBindings & tocBindings pointing to d2 -> d1
      for (const binding of stubRangeBindings) {
        let changed = false;
        for (let k = 0; k < binding.draftRefs.length; k++) {
          if (binding.draftRefs[k] === d2) {
            binding.draftRefs[k] = d1;
            changed = true;
          }
        }
        if (changed) {
          binding.draftRefs = Array.from(new Set(binding.draftRefs));
        }
      }

      for (const binding of tocBindings) {
        let changed = false;
        for (let k = 0; k < binding.draftRefs.length; k++) {
          if (binding.draftRefs[k] === d2) {
            binding.draftRefs[k] = d1;
            changed = true;
          }
        }
        if (changed) {
          binding.draftRefs = Array.from(new Set(binding.draftRefs));
        }
      }

      drafts.splice(i + 1, 1);
      // Stay at index `i` so a 3rd adjacent sparse page can also merge if space still allows
    }
  }

  // ── Deterministic Page Number & Cross-Reference Finalization ───────────────
  // Guarantees 100% synchronization across all "تتمة الذرية" badges, TOC rows,
  // cover branch cards, and running "صفحة X من Y" headers!
  const draftPageNumberMap = new Map<RawBranchPageDraft, number>();
  drafts.forEach((d, idx) => {
    draftPageNumberMap.set(d, 2 + idx);
  });

  for (const d of drafts) {
    const pageNum = draftPageNumberMap.get(d)!;
    for (const stub of d.directStubs) {
      stub.continuationPageRange = { start: pageNum, end: pageNum };
    }
  }

  for (const binding of stubRangeBindings) {
    const pageNums = binding.draftRefs
      .map((dr) => draftPageNumberMap.get(dr))
      .filter((n): n is number => n !== undefined);
    if (pageNums.length > 0) {
      binding.stub.continuationPageRange = {
        start: Math.min(...pageNums),
        end: Math.max(...pageNums),
      };
    }
  }

  const tocEntries: TocEntry[] = [];
  const coverBranchRefs = new Map<string, { start: number; end: number }>();

  for (const binding of tocBindings) {
    const pageNums = binding.draftRefs
      .map((dr) => draftPageNumberMap.get(dr))
      .filter((n): n is number => n !== undefined);
    const startPage = pageNums.length > 0 ? Math.min(...pageNums) : 2;
    const endPage = pageNums.length > 0 ? Math.max(...pageNums) : startPage;

    tocEntries.push({
      branchId: binding.branchId,
      title: binding.title,
      startPage,
      endPage,
      memberCount: binding.memberCount,
      spouseCount: binding.spouseCount,
    });
    if (binding.setCoverRef) {
      coverBranchRefs.set(binding.branchId, { start: startPage, end: endPage });
    }
  }

  const pages: BranchPagePlan[] = drafts.map((d, idx) => {
    const s = countForestStats(d.rootNodes);
    return {
      pageNumber: 2 + idx,
      branchTitle: d.branchTitle,
      partIndex: d.partIndex,
      partTotal: d.partTotal,
      lineageText: d.lineageText,
      rootNodes: d.rootNodes,
      memberCount: s.members,
      spouseCount: s.spouses,
    };
  });

  return { pages, tocEntries, coverBranchRefs };
}

// ══════════════════════════════════════════════════════════════════════════════
// CANVAS PRIMITIVES (INK-SAVING PURE WHITE ARCHIVAL AESTHETICS)
// ══════════════════════════════════════════════════════════════════════════════

function roundedRect(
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

function drawPageFrame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = PRINT_COLORS.pageBg;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  ctx.save();
  ctx.strokeStyle = PRINT_COLORS.frameOuter;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, FRAME_PAD, FRAME_PAD, PAGE_W - FRAME_PAD * 2, PAGE_H - FRAME_PAD * 2, 10);
  ctx.stroke();

  ctx.strokeStyle = PRINT_COLORS.frameInner;
  ctx.lineWidth = 0.8;
  roundedRect(
    ctx,
    FRAME_PAD + 5,
    FRAME_PAD + 5,
    PAGE_W - (FRAME_PAD + 5) * 2,
    PAGE_H - (FRAME_PAD + 5) * 2,
    7
  );
  ctx.stroke();
  ctx.restore();
}

function drawInterlockingRingsPrint(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  badgeR = 9
) {
  ctx.save();
  ctx.fillStyle = PRINT_COLORS.marriageBadgeBg;
  ctx.strokeStyle = PRINT_COLORS.marriageLine;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const ringR = badgeR * 0.42;
  const offset = badgeR * 0.27;

  ctx.strokeStyle = PRINT_COLORS.marriageRing;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.arc(cx - offset, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = PRINT_COLORS.marriageLine;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.arc(cx + offset, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = PRINT_COLORS.marriageRing;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.arc(cx - offset, cy, ringR, -0.75, 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawSpouseStackPrint(ctx: CanvasRenderingContext2D, node: BookletNode) {
  const marriages: ResolvedMarriage[] =
    node.marriages && node.marriages.length > 0
      ? node.marriages
      : node.spouses.map((sp, idx) => ({
          id: `sp-${idx}`,
          spouseName: sp,
          spouseMemberId: null,
          linkedMember: null,
          status: 'unspecified',
          label:
            node.member.gender === 'male'
              ? node.spouses.length > 1
                ? `الزوجة ${idx + 1}`
                : 'الزوجة'
              : node.spouses.length > 1
                ? `الزوج ${idx + 1}`
                : 'الزوج',
          source: 'legacy',
        }));

  if (marriages.length === 0) return;

  const { spouseCardH, stackTopOffset } = getSpouseGeometry(node, node.cardH);
  const memberLeftX = node.x - CARD_W / 2;
  const spouseRightX = memberLeftX - SPOUSE_GAP;
  const spouseLeftX = spouseRightX - SPOUSE_W;
  const anchorY = node.y + node.cardH / 2;
  const spouseIsFemale = node.member.gender === 'male';

  const borderColor = spouseIsFemale
    ? PRINT_COLORS.spouseFemaleBorder
    : PRINT_COLORS.spouseMaleBorder;

  // 1. Marriage connector lines (delicate double gold hairline + interlocking rings)
  ctx.save();
  ctx.strokeStyle = PRINT_COLORS.marriageLine;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (marriages.length === 1) {
    const sy = node.y + stackTopOffset;
    const midY = sy + spouseCardH / 2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(memberLeftX, midY - 1.7);
    ctx.lineTo(spouseRightX, midY - 1.7);
    ctx.moveTo(memberLeftX, midY + 1.7);
    ctx.lineTo(spouseRightX, midY + 1.7);
    ctx.stroke();

    drawInterlockingRingsPrint(ctx, (memberLeftX + spouseRightX) / 2, midY, 8.8);
  } else {
    const branchX = spouseRightX + 10;
    const firstMidY = node.y + stackTopOffset + spouseCardH / 2;
    const lastMidY =
      node.y +
      stackTopOffset +
      (marriages.length - 1) * (spouseCardH + SPOUSE_STACK_GAP) +
      spouseCardH / 2;
    const spineTop = Math.min(anchorY, firstMidY);
    const spineBottom = Math.max(anchorY, lastMidY);

    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(memberLeftX, anchorY - 1.7);
    ctx.lineTo(branchX, anchorY - 1.7);
    ctx.moveTo(memberLeftX, anchorY + 1.7);
    ctx.lineTo(branchX, anchorY + 1.7);
    ctx.stroke();

    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(branchX, spineTop);
    ctx.lineTo(branchX, spineBottom);
    marriages.forEach((_, idx) => {
      const sy = node.y + stackTopOffset + idx * (spouseCardH + SPOUSE_STACK_GAP);
      const midY = sy + spouseCardH / 2;
      ctx.moveTo(branchX, midY);
      ctx.lineTo(spouseRightX, midY);
    });
    ctx.stroke();

    drawInterlockingRingsPrint(ctx, (memberLeftX + branchX) / 2, anchorY, 8.4);
  }
  ctx.restore();

  // 2. Ink-saving dashed spouse mini-cards with ordinal label, marriage status, and optional notes
  marriages.forEach((mar, idx) => {
    const sy = node.y + stackTopOffset + idx * (spouseCardH + SPOUSE_STACK_GAP);
    const centerX = spouseLeftX + SPOUSE_W / 2;
    const textMaxW = SPOUSE_W - 14;
    const isPast = mar.status === 'divorced' || mar.status === 'widowed';
    const noteText = (mar.notes || '').trim();

    ctx.save();
    ctx.fillStyle = isPast ? '#fafafa' : PRINT_COLORS.spouseFill;
    roundedRect(ctx, spouseLeftX, sy, SPOUSE_W, spouseCardH, 9);
    ctx.fill();

    ctx.strokeStyle = isPast ? '#94a3b8' : borderColor;
    ctx.lineWidth = 1.35;
    ctx.setLineDash([5.5, 3.5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const [line1, line2] = wrapArabicTwoLines(mar.spouseName, 18);
    const statusText = mar.status !== 'unspecified' ? MARRIAGE_STATUS_LABELS[mar.status] : '';
    const kicker =
      marriages.length === 1
        ? statusText
          ? `${mar.label} · ${statusText}`
          : mar.label
        : statusText
          ? `${mar.label} · ${statusText}`
          : mar.label;

    const kickerColor = isPast ? '#64748b' : PRINT_COLORS.spouseKicker;

    if (marriages.length === 1) {
      ctx.fillStyle = kickerColor;
      drawFittedArabicText(ctx, kicker, centerX, sy + 14, textMaxW, 700, 11, 8.5, FONT_FAMILY);

      ctx.fillStyle = PRINT_COLORS.inkDark;
      if (noteText) {
        if (line2) {
          drawFittedArabicText(ctx, line1, centerX, sy + 30, textMaxW, 700, 13.5, 10, FONT_FAMILY);
          drawFittedArabicText(ctx, line2, centerX, sy + 44, textMaxW, 700, 13.5, 10, FONT_FAMILY);
        } else {
          drawFittedArabicText(ctx, line1, centerX, sy + 36, textMaxW, 700, 15, 11, FONT_FAMILY);
        }
        ctx.fillStyle = PRINT_COLORS.inkMuted;
        drawFittedArabicText(ctx, noteText, centerX, sy + spouseCardH - 11, textMaxW, 600, 10, 8, FONT_FAMILY);
      } else if (line2) {
        drawFittedArabicText(ctx, line1, centerX, sy + 35, textMaxW, 700, 14.5, 11, FONT_FAMILY);
        drawFittedArabicText(ctx, line2, centerX, sy + 52, textMaxW, 700, 14.5, 11, FONT_FAMILY);
      } else {
        drawFittedArabicText(ctx, line1, centerX, sy + 43, textMaxW, 700, 15.5, 11.5, FONT_FAMILY);
      }
    } else {
      ctx.fillStyle = kickerColor;
      drawFittedArabicText(ctx, kicker, centerX, sy + 11.5, textMaxW, 700, 10, 8, FONT_FAMILY);

      ctx.fillStyle = PRINT_COLORS.inkDark;
      if (noteText) {
        if (line2) {
          drawFittedArabicText(ctx, line1, centerX, sy + 24.5, textMaxW, 700, 12, 9.2, FONT_FAMILY);
          drawFittedArabicText(ctx, line2, centerX, sy + 37, textMaxW, 700, 12, 9.2, FONT_FAMILY);
        } else {
          drawFittedArabicText(ctx, line1, centerX, sy + 30.5, textMaxW, 700, 13.5, 10, FONT_FAMILY);
        }
        ctx.fillStyle = PRINT_COLORS.inkMuted;
        drawFittedArabicText(ctx, noteText, centerX, sy + spouseCardH - 10, textMaxW, 600, 9.5, 7.8, FONT_FAMILY);
      } else if (line2) {
        drawFittedArabicText(ctx, line1, centerX, sy + 26.5, textMaxW, 700, 12.5, 9.5, FONT_FAMILY);
        drawFittedArabicText(ctx, line2, centerX, sy + 40.5, textMaxW, 700, 12.5, 9.5, FONT_FAMILY);
      } else {
        drawFittedArabicText(ctx, line1, centerX, sy + 33, textMaxW, 700, 14, 10.5, FONT_FAMILY);
      }
    }
    ctx.restore();
  });
}

function drawMotherGroupBannerPrint(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  width: number,
  motherName: string
) {
  const label = `أبناءه من (${getConciseArabicMotherName(motherName, 26)})`;
  const h = MOTHER_GROUP_BANNER_H;
  const x = centerX - width / 2;

  ctx.save();
  ctx.fillStyle = '#fffcfd';
  roundedRect(ctx, x, topY, width, h, 8);
  ctx.fill();

  ctx.strokeStyle = PRINT_COLORS.marriageLine;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#5B2333';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawFittedArabicText(ctx, label, centerX, topY + h / 2 + 0.5, width - 14, 700, 12, 8.8, FONT_FAMILY);
  ctx.restore();
}

function drawForestOnPrintCanvas(
  ctx: CanvasRenderingContext2D,
  layout: MeasuredForestLayout,
  avatarMap: Map<string, HTMLImageElement>,
  viewportX: number,
  viewportY: number,
  viewportW: number,
  viewportH: number
) {
  const scale = layout.fitScale;
  const renderedW = layout.width * scale;
  const renderedH = layout.height * scale;
  const offsetX = viewportX + (viewportW - renderedW) / 2;
  const offsetY = viewportY + Math.max(8, (viewportH - renderedH) / 2);

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // Subtle dashed hairline divider between sibling branches sharing a page (vertical OR horizontal)
  if (layout.roots.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    if (layout.forestDirection === 'vertical' && layout.verticalDividerYs) {
      for (const divY of layout.verticalDividerYs) {
        ctx.beginPath();
        ctx.moveTo(-6, divY);
        ctx.lineTo(layout.width + 6, divY);
        ctx.stroke();
      }
    } else {
      const rtlRoots = [...layout.roots].reverse();
      let edge = 0;
      for (let i = 0; i < rtlRoots.length - 1; i++) {
        edge += rtlRoots[i].subtreeWidth;
        const dividerX = edge + FOREST_ROOT_GAP / 2;
        ctx.beginPath();
        ctx.moveTo(dividerX, -6);
        ctx.lineTo(dividerX, layout.height + 6);
        ctx.stroke();
        edge += FOREST_ROOT_GAP;
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 1. Clean orthogonal bloodline connectors + Mother-Group Banners (zero crossing with spouse cards)
  const pendingMotherBanners: Array<{
    centerX: number;
    topY: number;
    width: number;
    motherName: string;
  }> = [];

  ctx.save();
  ctx.strokeStyle = PRINT_COLORS.connectorLine;
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawMotherGroupedRowConnectors = (
    rowChildren: BookletNode[],
    upperBusY: number,
    bannerTopY: number,
    childTopY: number
  ): number[] => {
    const groups = getContiguousMotherGroups(rowChildren);
    const bannerBottomY = bannerTopY + MOTHER_GROUP_BANNER_H;
    const childBusY = (bannerBottomY + childTopY) / 2;
    const groupCenters: number[] = [];

    for (const grp of groups) {
      const childXs = grp.children.map((c) => c.x);
      const minChildX = Math.min(...childXs);
      const maxChildX = Math.max(...childXs);
      const centerX = (minChildX + maxChildX) / 2;

      // Visual safe bounds so neighboring mother banners can NEVER overlap
      const gLeft = Math.min(...grp.children.map((c) => c.x - c.ownLeft));
      const gRight = Math.max(...grp.children.map((c) => c.x + c.ownRight));
      const safeSpan = Math.max(150, gRight - gLeft - 8);
      const bannerW = Math.min(safeSpan, Math.max(176, maxChildX - minChildX + 120, 220));
      const clampedCenterX = Math.min(
        gRight - bannerW / 2 - 2,
        Math.max(gLeft + bannerW / 2 + 2, centerX)
      );
      groupCenters.push(clampedCenterX);

      // Drop from upper horizontal distribution rail into mother banner top
      ctx.beginPath();
      ctx.moveTo(clampedCenterX, upperBusY);
      ctx.lineTo(clampedCenterX, bannerTopY);
      ctx.stroke();

      // Drop from mother banner bottom to this group's sibling bus
      ctx.beginPath();
      ctx.moveTo(clampedCenterX, bannerBottomY);
      ctx.lineTo(clampedCenterX, childBusY);
      ctx.stroke();

      const railMinX = Math.min(clampedCenterX, minChildX);
      const railMaxX = Math.max(clampedCenterX, maxChildX);
      if (railMaxX > railMinX) {
        ctx.beginPath();
        ctx.moveTo(railMinX, childBusY);
        ctx.lineTo(railMaxX, childBusY);
        ctx.stroke();
      }

      grp.children.forEach((child) => {
        ctx.beginPath();
        ctx.moveTo(child.x, childBusY);
        ctx.lineTo(child.x, child.y);
        ctx.stroke();
      });

      if (grp.motherName) {
        pendingMotherBanners.push({
          centerX: clampedCenterX,
          topY: bannerTopY,
          width: bannerW,
          motherName: grp.motherName,
        });
      }
    }

    return groupCenters;
  };

  const drawConnectors = (node: BookletNode) => {
    if (node.children.length === 0) return;

    const useMotherHeaders = Boolean(
      node.hasMotherGroups && node.children.some((c) => Boolean(c.motherGroupName))
    );

    // Multi-row RTL wrapped sibling layout: clean outer-right vertical feeder spine (zero card/spouse crossings!)
    if (
      node.wrappedRows &&
      node.wrappedRows.length > 1 &&
      node.wrappedRowHeights &&
      typeof node.wrappedSpineX === 'number'
    ) {
      const rows = node.wrappedRows;
      const rowHeights = node.wrappedRowHeights;
      const spineX = node.wrappedSpineX;
      const parentBottomY = node.y + node.cardH;
      const parentRowBottomY = node.y + Math.max(node.cardH, node.blockHeight);
      const firstRowTopY = rows[0][0].y;
      const bus0Y = useMotherHeaders
        ? parentRowBottomY + 16
        : Math.max(parentRowBottomY + 14, (parentBottomY + firstRowTopY) / 2);

      // 1. Vertical stem from father down to Row 0 bus
      ctx.beginPath();
      ctx.moveTo(node.x, parentBottomY);
      ctx.lineTo(node.x, bus0Y);
      ctx.stroke();

      // 2. Row 0 horizontal bus connecting father, all Row 0 children (or mother groups), and outer-right feeder spine
      if (useMotherHeaders) {
        const banner0TopY = bus0Y + 12;
        const gCenters0 = drawMotherGroupedRowConnectors(rows[0], bus0Y, banner0TopY, firstRowTopY);
        const bus0MinX = Math.min(node.x, ...gCenters0);
        const bus0MaxX = Math.max(node.x, spineX, ...gCenters0);
        ctx.beginPath();
        ctx.moveTo(bus0MinX, bus0Y);
        ctx.lineTo(bus0MaxX, bus0Y);
        ctx.stroke();
      } else {
        const row0Xs = rows[0].map((c) => c.x);
        const bus0MinX = Math.min(node.x, ...row0Xs);
        const bus0MaxX = Math.max(node.x, spineX, ...row0Xs);
        ctx.beginPath();
        ctx.moveTo(bus0MinX, bus0Y);
        ctx.lineTo(bus0MaxX, bus0Y);
        ctx.stroke();

        rows[0].forEach((child) => {
          ctx.beginPath();
          ctx.moveTo(child.x, bus0Y);
          ctx.lineTo(child.x, child.y);
          ctx.stroke();
        });
      }

      // 3. Subsequent rows fed cleanly from the outer-right vertical spine (Right -> Left)
      let lastBusY = bus0Y;
      for (let rIdx = 1; rIdx < rows.length; rIdx++) {
        const prevRow = rows[rIdx - 1];
        const currRow = rows[rIdx];
        const prevBottomY = prevRow[0].y + rowHeights[rIdx - 1];
        const currTopY = currRow[0].y;
        const busY = useMotherHeaders ? prevBottomY + 16 : (prevBottomY + currTopY) / 2;
        lastBusY = busY;

        if (useMotherHeaders) {
          const bannerTopY = busY + 12;
          const gCenters = drawMotherGroupedRowConnectors(currRow, busY, bannerTopY, currTopY);
          const currMinX = Math.min(...gCenters);
          ctx.beginPath();
          ctx.moveTo(spineX, busY);
          ctx.lineTo(currMinX, busY);
          ctx.stroke();
        } else {
          const currMinX = Math.min(...currRow.map((c) => c.x));
          ctx.beginPath();
          ctx.moveTo(spineX, busY);
          ctx.lineTo(currMinX, busY);
          ctx.stroke();

          currRow.forEach((child) => {
            ctx.beginPath();
            ctx.moveTo(child.x, busY);
            ctx.lineTo(child.x, child.y);
            ctx.stroke();
          });
        }
      }

      // 4. Outer-right vertical feeder spine connecting bus0Y down to lastBusY
      ctx.beginPath();
      ctx.moveTo(spineX, bus0Y);
      ctx.lineTo(spineX, lastBusY);
      ctx.stroke();
      return;
    }

    const parentBottomY = node.y + node.cardH;
    const childTopY = node.children[0].y;
    const rowBottomY =
      typeof node.levelBottomY === 'number'
        ? node.levelBottomY
        : node.y + (layout.levelHeights[node.depth] || node.cardH);

    if (useMotherHeaders) {
      const upperBusY = rowBottomY + 14;
      const bannerTopY = upperBusY + 12;

      ctx.beginPath();
      ctx.moveTo(node.x, parentBottomY);
      ctx.lineTo(node.x, upperBusY);
      ctx.stroke();

      const groupCenters = drawMotherGroupedRowConnectors(
        node.children,
        upperBusY,
        bannerTopY,
        childTopY
      );

      const minRailX = Math.min(node.x, ...groupCenters);
      const maxRailX = Math.max(node.x, ...groupCenters);
      if (maxRailX > minRailX) {
        ctx.beginPath();
        ctx.moveTo(minRailX, upperBusY);
        ctx.lineTo(maxRailX, upperBusY);
        ctx.stroke();
      }

      node.children.forEach((child) => drawConnectors(child));
      return;
    }

    const midY = Math.max(rowBottomY + 14, (parentBottomY + childTopY) / 2);

    ctx.beginPath();
    ctx.moveTo(node.x, parentBottomY);
    ctx.lineTo(node.x, midY);
    ctx.stroke();

    const childXs = node.children.map((c) => c.x);
    const minX = Math.min(node.x, ...childXs);
    const maxX = Math.max(node.x, ...childXs);
    if (maxX > minX) {
      ctx.beginPath();
      ctx.moveTo(minX, midY);
      ctx.lineTo(maxX, midY);
      ctx.stroke();
    }

    node.children.forEach((child) => {
      ctx.beginPath();
      ctx.moveTo(child.x, midY);
      ctx.lineTo(child.x, child.y);
      ctx.stroke();
      drawConnectors(child);
    });
  };
  layout.roots.forEach(drawConnectors);
  ctx.restore();

  // Draw Mother-Group Banner Pills cleanly on top of connector endpoints (zero line overlap!)
  for (const b of pendingMotherBanners) {
    drawMotherGroupBannerPrint(ctx, b.centerX, b.topY, b.width, b.motherName);
  }

  // 2. Spouse groups & primary bloodline cards (with circular male portraits when present)
  const drawNodes = (node: BookletNode) => {
    if (node.spouses.length > 0) {
      drawSpouseStackPrint(ctx, node);
    }

    const m = node.member;
    const isRoot = node.depth === 0;
    const isMale = m.gender === 'male';
    const isDeceased = !m.is_living;
    const avatarImg = isMale ? avatarMap.get(m.id) : undefined;

    const x = node.x - CARD_W / 2;
    const y = node.y;

    let bg = isMale ? PRINT_COLORS.maleBg : PRINT_COLORS.femaleBg;
    let border = isMale ? PRINT_COLORS.maleBorder : PRINT_COLORS.femaleBorder;
    let accent = isMale ? PRINT_COLORS.maleAccent : PRINT_COLORS.femaleAccent;

    if (isRoot) {
      bg = PRINT_COLORS.rootBg;
      border = PRINT_COLORS.rootBorder;
      accent = PRINT_COLORS.rootAccent;
    } else if (isDeceased) {
      bg = PRINT_COLORS.deceasedBg;
      border = PRINT_COLORS.deceasedBorder;
      accent = PRINT_COLORS.deceasedAccent;
    }

    const cardH = node.cardH;
    const hasLifespan = Boolean(node.lifespanLine);
    const lifespanBandH = hasLifespan ? 22 : 0;
    const bodyH = cardH - lifespanBandH;

    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = isRoot ? 2.5 : 1.85;
    roundedRect(ctx, x, y, CARD_W, cardH, 11);
    ctx.fill();
    ctx.stroke();

    // Subtle top accent hairline inside card
    ctx.fillStyle = accent;
    roundedRect(ctx, x + 10, y + 4, CARD_W - 20, 3.8, 2);
    ctx.fill();

    // Optional circular portrait avatar on the right inside male cards (strictly never for females)
    let textCenterX = node.x;
    let textMaxW = CARD_W - 18;
    if (avatarImg) {
      const avatarR = 21;
      const avatarCx = x + CARD_W - avatarR - 10;
      const avatarCy = y + bodyH / 2 + 2;
      drawCircularAvatarCover(ctx, avatarImg, avatarCx, avatarCy, avatarR, border, '#ffffff');
      const leftPad = 10;
      const rightLimit = avatarCx - avatarR - 7;
      textMaxW = Math.max(88, rightLimit - (x + leftPad));
      textCenterX = x + leftPad + textMaxW / 2;
    }

    const displayName =
      node.depth === 0 ? getConciseBranchName(m.full_name) : getArabicGivenName(m.full_name);
    const [nameL1, nameL2] = wrapArabicTwoLines(displayName, avatarImg ? 13 : 17);
    const nicknameText = (m.nickname || '').trim();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRINT_COLORS.inkDark;

    if (nicknameText) {
      // Balanced 3-tier vertical rhythm when nickname is present: Name -> Nickname -> Status
      if (nameL2) {
        drawFittedArabicText(ctx, nameL1, textCenterX, y + 20, textMaxW, 800, 15, 10.5, FONT_FAMILY);
        drawFittedArabicText(ctx, nameL2, textCenterX, y + 35, textMaxW, 800, 15, 10.5, FONT_FAMILY);
        ctx.fillStyle = '#7c5618';
        drawFittedArabicText(ctx, nicknameText, textCenterX, y + 51.5, textMaxW, 700, 11.2, 8.5, FONT_FAMILY);
      } else {
        drawFittedArabicText(
          ctx,
          nameL1,
          textCenterX,
          y + 25,
          textMaxW,
          800,
          isRoot ? 18.5 : 17.5,
          12,
          FONT_FAMILY
        );
        ctx.fillStyle = '#7c5618';
        drawFittedArabicText(ctx, nicknameText, textCenterX, y + 46, textMaxW, 700, 12, 9, FONT_FAMILY);
      }
    } else if (nameL2) {
      // No nickname: preserve clean centered 2-line layout with zero wasted blank space
      drawFittedArabicText(ctx, nameL1, textCenterX, y + 27, textMaxW, 800, 16.5, 11.5, FONT_FAMILY);
      drawFittedArabicText(ctx, nameL2, textCenterX, y + 46, textMaxW, 800, 16.5, 11.5, FONT_FAMILY);
    } else {
      drawFittedArabicText(
        ctx,
        nameL1,
        textCenterX,
        y + 34,
        textMaxW,
        800,
        isRoot ? 19.5 : 18.5,
        12.5,
        FONT_FAMILY
      );
    }

    // Secondary status / generation line (directly above optional lifespan strip)
    const metaParts: string[] = [];
    if (m.generation) metaParts.push(`ج${toLatinDigits(String(m.generation))}`);
    if (isRoot && node.motherGroupName) {
      metaParts.push(
        `${isMale ? 'أمه' : 'أمها'}: ${getConciseArabicMotherName(node.motherGroupName, 16)}`
      );
    }
    if (isDeceased) {
      metaParts.push(isMale ? 'رحمه الله' : 'رحمها الله');
    } else {
      metaParts.push(isMale ? 'حفظه الله' : 'حفظها الله');
    }
    if (metaParts.length > 0) {
      ctx.fillStyle = PRINT_COLORS.inkMuted;
      const metaY = hasLifespan
        ? y + bodyH - (nicknameText ? 11 : 13)
        : y + cardH - (nicknameText ? 12.5 : 14);
      drawFittedArabicText(
        ctx,
        joinRTLSegments(metaParts, ' · '),
        textCenterX,
        metaY,
        textMaxW,
        600,
        nicknameText ? 10.8 : 11.5,
        8.8,
        FONT_FAMILY
      );
    }

    // Optional Lifespan & Age strip — rendered ONLY when birth_date or death_date exists!
    if (node.lifespanLine) {
      const stripTopY = y + bodyH - 1;
      const stripCenterY = stripTopY + lifespanBandH / 2 + 0.5;

      // Subtle hairline divider separating status from lifespan dates
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(x + 12, stripTopY);
      ctx.lineTo(x + CARD_W - 12, stripTopY);
      ctx.stroke();

      ctx.fillStyle = PRINT_COLORS.inkBody;
      drawFittedArabicText(
        ctx,
        node.lifespanLine,
        node.x,
        stripCenterY,
        CARD_W - 16,
        700,
        11.8,
        8.8,
        FONT_CAIRO
      );
    }

    // Continuation page badge strictly confined within CARD_W (zero horizontal overlap!)
    if (node.continuationPageRange) {
      const { start, end } = node.continuationPageRange;
      const refLabel =
        start === end ? `تتمة الذرية: صفحة ${start}` : `تتمة الذرية: صفحات ${start}–${end}`;
      const badgeW = CARD_W - 8;
      const badgeH = 23;
      const bx = node.x - badgeW / 2;
      const by = y + cardH + 5;

      ctx.fillStyle = PRINT_COLORS.refBg;
      ctx.strokeStyle = PRINT_COLORS.refBorder;
      ctx.lineWidth = 1.2;
      roundedRect(ctx, bx, by, badgeW, badgeH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PRINT_COLORS.refText;
      drawFittedArabicText(ctx, refLabel, node.x, by + badgeH / 2 + 0.5, badgeW - 10, 800, 12, 9.5, FONT_FAMILY);
    } else if (m.children_summary && node.children.length === 0) {
      // Confine strictly to CARD_W so neighbor cards never collide
      ctx.fillStyle = PRINT_COLORS.inkMuted;
      drawFittedArabicText(
        ctx,
        `الأبناء: ${m.children_summary}`,
        node.x,
        y + cardH + 13,
        CARD_W - 4,
        600,
        11.5,
        9,
        FONT_FAMILY
      );
    }

    ctx.restore();

    node.children.forEach(drawNodes);
  };

  layout.roots.forEach(drawNodes);
  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// PAGE 1: CLEAN HEADER + CONNECTED LINEAGE CHAIN + MAIN BRANCHES + TOC
// ══════════════════════════════════════════════════════════════════════════════

function drawConnectedLineageChainRibbon(
  ctx: CanvasRenderingContext2D,
  spineNodes: BookletNode[],
  topY: number,
  height: number
) {
  const rightEdge = PAGE_W - INNER_X;

  interface ChainStep {
    title: string;
    subtitle?: string;
    isHighlight?: boolean;
  }

  // 9 separate sleek rectangles strictly Right-to-Left separated by ← arrows:
  // [محمد] ← [ناصر] ← [محمد] ← [حسن] ← [محمد] ← [خلف] ← [عبدالله] ← [خلف] ← [جابر]
  const FULL_LINEAGE_CHAIN: ChainStep[] = [
    { title: 'محمد', isHighlight: true },
    { title: 'ناصر' },
    { title: 'محمد' },
    { title: 'حسن' },
    { title: 'محمد' },
    { title: 'خلف' },
    { title: 'عبدالله' },
    { title: 'خلف' },
    { title: 'جابر', isHighlight: true },
  ];

  const steps: ChainStep[] = FULL_LINEAGE_CHAIN.map((s) => ({ ...s }));
  const firstSpine = spineNodes[0]?.member;
  const firstSpineName = (firstSpine?.full_name || '').trim();
  const isRootKhalafBinJaber =
    firstSpine?.id === 'khalaf-jaber' || firstSpineName.includes('خلف بن جابر');

  // Preserve the crisp 9-box chain for the full family tree; only prepend sub-branch label if exporting a nested branch
  const extraSpineNodes = isRootKhalafBinJaber ? spineNodes.slice(1) : spineNodes;
  if (extraSpineNodes.length > 0 && !isRootKhalafBinJaber) {
    steps[0].isHighlight = false;
    const scopedNode = extraSpineNodes[0];
    steps.unshift({
      title: getArabicGivenName(scopedNode.member.full_name),
      subtitle: scopedNode.member.generation
        ? `الجيل ${toLatinDigits(String(scopedNode.member.generation))}`
        : undefined,
      isHighlight: true,
    });
  }

  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = PRINT_COLORS.rootBorder;
  ctx.lineWidth = 1.35;
  roundedRect(ctx, INNER_X, topY, INNER_W, height, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PRINT_COLORS.rootAccent;
  drawFittedArabicText(
    ctx,
    'سلسلة النسب المتصلة:',
    rightEdge - 16,
    topY + 22,
    INNER_W - 32,
    800,
    15.5,
    12,
    FONT_FAMILY
  );

  const count = steps.length;
  const padX = 18;
  const arrowGap = count <= 9 ? 24 : 20;
  const usableW = INNER_W - padX * 2;
  const boxW = Math.min(168, Math.floor((usableW - arrowGap * Math.max(0, count - 1)) / Math.max(1, count)));
  const totalChainW = count * boxW + Math.max(0, count - 1) * arrowGap;
  const startRightX = INNER_X + (INNER_W + totalChainW) / 2;
  const boxY = topY + 42;
  const boxH = height - 54;

  steps.forEach((step, idx) => {
    const bxRight = startRightX - idx * (boxW + arrowGap);
    const bx = bxRight - boxW;
    const centerX = bx + boxW / 2;
    const midY = boxY + boxH / 2;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = step.isHighlight ? PRINT_COLORS.rootBorder : PRINT_COLORS.maleBorder;
    ctx.lineWidth = step.isHighlight ? 2.1 : 1.45;
    roundedRect(ctx, bx, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = step.isHighlight ? PRINT_COLORS.rootAccent : PRINT_COLORS.inkDark;
    drawFittedArabicText(
      ctx,
      step.title,
      centerX,
      step.subtitle ? boxY + boxH * 0.37 : midY,
      boxW - 14,
      800,
      count <= 9 ? 18 : 15,
      11.5,
      FONT_FAMILY
    );

    if (step.subtitle) {
      ctx.fillStyle = PRINT_COLORS.inkMuted;
      drawFittedArabicText(
        ctx,
        step.subtitle,
        centerX,
        boxY + boxH * 0.73,
        boxW - 14,
        600,
        11,
        9.5,
        FONT_FAMILY
      );
    }

    if (idx < count - 1) {
      const arrowStartX = bx - 4;
      const arrowEndX = bx - arrowGap + 4;
      ctx.strokeStyle = PRINT_COLORS.rootAccent;
      ctx.fillStyle = PRINT_COLORS.rootAccent;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(arrowStartX, midY);
      ctx.lineTo(arrowEndX + 6, midY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(arrowEndX, midY);
      ctx.lineTo(arrowEndX + 9, midY - 5);
      ctx.lineTo(arrowEndX + 9, midY + 5);
      ctx.closePath();
      ctx.fill();
    }
  });

  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// COVER PAGE (PDF SHEET 1 — UNNUMBERED PURE-WHITE CALLIGRAPHY COVER)
// ══════════════════════════════════════════════════════════════════════════════

function resolveCoverCalligraphyUrls(): string[] {
  const urls: string[] = [];
  const base =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  urls.push(`${normalizedBase}${COVER_CALLIGRAPHY_REL_PATH}`);
  urls.push(`/${COVER_CALLIGRAPHY_REL_PATH}`);
  return Array.from(new Set(urls));
}

async function loadCoverCalligraphyImage(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null;
  const candidateUrls = resolveCoverCalligraphyUrls();

  for (const url of candidateUrls) {
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 6000);

      img.onload = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
        }
      };
      img.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      };
      img.src = url;
    });

    if (loaded) return loaded;
  }

  return null;
}

/**
 * Detects the normalized ink bounding box of the calligraphy artwork (pure black ink on pure white)
 * so the visible calligraphy can be centered accurately (center/center) with original aspect ratio
 * and the "مراجعة" caption sits gracefully right above the calligraphy crown without excessive gap.
 */
function measureCalligraphyInkBounds(img: HTMLImageElement): {
  topFrac: number;
  bottomFrac: number;
  leftFrac: number;
  rightFrac: number;
} {
  const fallback = { topFrac: 0.16, bottomFrac: 0.89, leftFrac: 0.08, rightFrac: 0.92 };
  try {
    const sampleW = 180;
    const sampleH = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * sampleW));
    const probe = document.createElement('canvas');
    probe.width = sampleW;
    probe.height = sampleH;
    const pCtx = probe.getContext('2d', { willReadFrequently: true });
    if (!pCtx) return fallback;
    pCtx.drawImage(img, 0, 0, sampleW, sampleH);
    const data = pCtx.getImageData(0, 0, sampleW, sampleH).data;

    let minX = sampleW;
    let maxX = -1;
    let minY = sampleH;
    let maxY = -1;

    for (let y = 0; y < sampleH; y++) {
      for (let x = 0; x < sampleW; x++) {
        const idx = (y * sampleW + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        if (a > 20 && (r < 235 || g < 235 || b < 235)) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    probe.width = 0;
    probe.height = 0;

    if (maxX <= minX || maxY <= minY) return fallback;
    return {
      topFrac: Math.max(0, minY / sampleH),
      bottomFrac: Math.min(1, (maxY + 1) / sampleH),
      leftFrac: Math.max(0, minX / sampleW),
      rightFrac: Math.min(1, (maxX + 1) / sampleW),
    };
  } catch {
    return fallback;
  }
}

/**
 * Renders the standalone unnumbered Official Cover Page (PDF Sheet 1):
 * - Pure white archival background (#FFFFFF), NO draft/review label, NO page number
 * - Centered Thuluth calligraphy artwork ("مشجرة البوحسون النواصر") preserving exact aspect ratio
 * - Centered official QR code (smhb.sa/BH) beneath the calligraphy
 * - Prominent, clearly readable Issue Date in Cairo Bold balanced harmoniously below the QR code
 */
function renderTitleCoverPageCanvas(
  canvas: HTMLCanvasElement,
  calligraphyImg: HTMLImageElement | null
) {
  canvas.dir = 'rtl';
  canvas.width = PAGE_W * RENDER_SCALE;
  canvas.height = PAGE_H * RENDER_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Pure Crisp White Archival Background (#FFFFFF)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const centerX = PAGE_W / 2;
  const calligraphyCenterY = 392;

  // 2. Centered Thuluth Calligraphy ("مشجرة البوحسون النواصر") with strict object-contain aspect preservation
  if (calligraphyImg) {
    const ink = measureCalligraphyInkBounds(calligraphyImg);
    const natW = calligraphyImg.naturalWidth;
    const natH = calligraphyImg.naturalHeight;

    // Generous safe padding around detected ink so no calligraphic letter or diacritic is ever touched
    const padX = 0.032;
    const padY = 0.032;
    const srcX = Math.max(0, (ink.leftFrac - padX) * natW);
    const srcY = Math.max(0, (ink.topFrac - padY) * natH);
    const srcR = Math.min(natW, (ink.rightFrac + padX) * natW);
    const srcB = Math.min(natH, (ink.bottomFrac + padY) * natH);
    const srcW = Math.max(1, srcR - srcX);
    const srcH = Math.max(1, srcB - srcY);

    // Balanced stately object-contain fit in the upper-middle focal area
    const maxDrawW = 820;
    const maxDrawH = 540;
    const scale = Math.min(maxDrawW / srcW, maxDrawH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const drawX = centerX - drawW / 2;
    const drawY = calligraphyCenterY - drawH / 2;

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(calligraphyImg, srcX, srcY, srcW, srcH, drawX, drawY, drawW, drawH);
    ctx.restore();
  } else {
    // Graceful typographic fallback if image asset could not be loaded
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    drawFittedArabicText(ctx, 'مشجرة البوحسون النواصر', centerX, calligraphyCenterY, 1100, {
      weight: 800,
      maxSize: 78,
      minSize: 50,
      fontFamily: FONT_CAIRO,
      align: 'center',
      baseline: 'middle',
    });
    ctx.restore();
  }

  // 3. Subtle Archival Divider Line between Calligraphy and QR Code
  const dividerY = 702;
  ctx.save();
  ctx.strokeStyle = 'rgba(45, 71, 57, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(centerX - 160, dividerY);
  ctx.lineTo(centerX + 160, dividerY);
  ctx.stroke();
  ctx.restore();

  // 4. Centered Official QR Code (smhb.sa/BH) — crisp print-ready quiet zone & border
  const qrSize = 140;
  const qrX = centerX - qrSize / 2;
  const qrY = 738;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(45, 71, 57, 0.26)';
  ctx.lineWidth = 1.4;
  roundedRect(ctx, qrX - 12, qrY - 12, qrSize + 24, qrSize + 24, 14);
  ctx.fill();
  ctx.stroke();
  drawQRCodeOnCanvas(ctx, QR_MATRIX, qrX, qrY, qrSize, '#0f172a', '#ffffff');

  // Official site URL directly beneath the QR code
  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COVER_ACCENT_BURGUNDY;
  ctx.font = `700 22px ${FONT_CAIRO}`;
  ctx.fillText(LIVE_SITE_DISPLAY, centerX, qrY + qrSize + 36);
  ctx.restore();

  // 5. Enlarged, Prominent Issue Date balanced cleanly beneath the QR block
  ctx.save();
  const issueDateText = `تاريخ الإصدار: ${getArabicIssueDateLatin()}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PRINT_COLORS.inkBody;
  drawFittedArabicText(ctx, issueDateText, centerX, 1004, 900, {
    weight: 700,
    maxSize: 30,
    minSize: 22,
    fontFamily: FONT_CAIRO,
    align: 'center',
    baseline: 'middle',
  });
  ctx.restore();

  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// PAGE 1 (INTERIOR): CLEAN HEADER + CONNECTED LINEAGE CHAIN + MAIN BRANCHES + TOC
// ══════════════════════════════════════════════════════════════════════════════

function renderCoverPageCanvas(
  canvas: HTMLCanvasElement,
  spineNodes: BookletNode[],
  branchOrigin: BookletNode,
  tocEntries: TocEntry[],
  coverBranchRefs: Map<string, { start: number; end: number }>,
  avatarMap: Map<string, HTMLImageElement>,
  totalPages: number,
  totalMembers: number,
  totalSpouses: number
) {
  canvas.dir = 'rtl';
  canvas.width = PAGE_W * RENDER_SCALE;
  canvas.height = PAGE_H * RENDER_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawPageFrame(ctx);

  const rightEdge = PAGE_W - INNER_X;

  // 1. Balanced Institutional Cover Header (QR + smhb.sa/BH on left; Title + Clean RTL Metadata on right)
  const headerTopY = 58;
  const qrSize = 82;
  const qrX = INNER_X + 6;
  const qrY = headerTopY;

  ctx.strokeStyle = PRINT_COLORS.ruleLine;
  ctx.lineWidth = 1.1;
  roundedRect(ctx, qrX - 5, qrY - 5, qrSize + 10, qrSize + 10, 8);
  ctx.stroke();
  drawQRCodeOnCanvas(ctx, QR_MATRIX, qrX, qrY, qrSize, '#0f172a', '#ffffff');

  // Text block neatly vertically centered beside QR code (explicit LTR for URL, RTL for Arabic!)
  const qrTextX = qrX + qrSize + 18;
  ctx.textBaseline = 'middle';

  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_COLORS.inkDark;
  ctx.font = `700 13px ${FONT_FAMILY}`;
  ctx.fillText('المشجرة الرقمية', qrTextX, qrY + 18);

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_COLORS.rootAccent;
  ctx.font = `700 14.5px ${FONT_CAIRO}`;
  ctx.fillText(LIVE_SITE_DISPLAY, qrTextX, qrY + 42);

  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_COLORS.inkMuted;
  ctx.font = `700 12.5px ${FONT_FAMILY}`;
  ctx.fillText(`صفحة 1 من ${totalPages}`, qrTextX, qrY + 66);

  // Right side: Main Title + Clean Grammar-Checked Unified-Numeral Metadata Line
  const titleMaxW = rightEdge - (qrTextX + 165);
  ctx.textAlign = 'right';
  ctx.fillStyle = PRINT_COLORS.rootAccent;
  drawFittedArabicText(
    ctx,
    'مشجرة البوحسون التفاعلية',
    rightEdge,
    headerTopY + 25,
    titleMaxW,
    800,
    31,
    22,
    FONT_FAMILY
  );

  const metaSegments = [
    `تاريخ الإصدار: ${getArabicIssueDateLatin()}`,
    `إجمالي الأفراد: ${formatArabicMembers(totalMembers)}`,
    ...(totalSpouses > 0 ? [`المصاهرات: ${formatArabicSpouses(totalSpouses)}`] : []),
    `عدد الصفحات: ${formatArabicPages(totalPages)}`,
    `مقاس الورق: ${isolateLTR('A4')} بالعرض`,
  ];

  ctx.fillStyle = PRINT_COLORS.inkMuted;
  drawFittedArabicText(
    ctx,
    joinRTLSegments(metaSegments, '  ·  '),
    rightEdge,
    headerTopY + 64,
    titleMaxW,
    600,
    14.5,
    11.5,
    FONT_FAMILY
  );

  // Crisp divider bar below header
  ctx.strokeStyle = PRINT_COLORS.frameOuter;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(INNER_X, 156);
  ctx.lineTo(rightEdge, 156);
  ctx.stroke();

  // 2. Connected Lineage Chain Ribbon
  const ribbonTop = 168;
  const ribbonH = 114;
  drawConnectedLineageChainRibbon(ctx, spineNodes, ribbonTop, ribbonH);

  // 3. Main Branches Overview Diagram (branchOrigin + direct branches + spouses + exact page links)
  const diagramTitleY = ribbonTop + ribbonH + 22;
  ctx.textAlign = 'right';
  ctx.fillStyle = PRINT_COLORS.inkDark;
  drawFittedArabicText(
    ctx,
    'تفرّع الأسر والفروع الرئيسية (مربوطة بأرقام صفحات الكتيّب):',
    rightEdge,
    diagramTitleY,
    INNER_W,
    800,
    17.5,
    14,
    FONT_FAMILY
  );

  const shallowChildren: BookletNode[] = branchOrigin.children.map((child) => {
    const ref = coverBranchRefs.get(child.member.id);
    const stub = cloneNodeWithChildren(child, []);
    if (ref) stub.continuationPageRange = ref;
    return stub;
  });
  const coverOverviewRoot = cloneNodeWithChildren(branchOrigin, shallowChildren);

  const tocBoxTop = 730;
  const diagramTop = diagramTitleY + 18;
  const diagramH = tocBoxTop - diagramTop - 18;

  ctx.save();
  ctx.strokeStyle = PRINT_COLORS.ruleLine;
  ctx.lineWidth = 1.1;
  roundedRect(ctx, INNER_X, diagramTop, INNER_W, diagramH, 10);
  ctx.stroke();
  ctx.restore();

  const overviewLayout = layoutForestForViewport([coverOverviewRoot], INNER_W - 20, diagramH - 16);
  drawForestOnPrintCanvas(
    ctx,
    overviewLayout,
    avatarMap,
    INNER_X + 10,
    diagramTop + 8,
    INNER_W - 20,
    diagramH - 16
  );

  // 4. Compact Branch Directory / TOC (clean official directory without review checkboxes)
  const tocTitleY = tocBoxTop + 12;
  ctx.textAlign = 'right';
  ctx.fillStyle = PRINT_COLORS.inkDark;
  drawFittedArabicText(
    ctx,
    'فهرس الفروع وأرقام الصفحات:',
    rightEdge,
    tocTitleY,
    INNER_W,
    800,
    17.5,
    14,
    FONT_FAMILY
  );

  const tableTop = tocBoxTop + 30;
  const footerLegendY = PAGE_H - 92;
  const availableTableH = footerLegendY - tableTop - 14;

  const useTwoCols = tocEntries.length > 5;
  const colGap = 28;
  const colW = useTwoCols ? (INNER_W - colGap) / 2 : INNER_W;
  const rowsPerCol = useTwoCols ? Math.ceil(tocEntries.length / 2) : tocEntries.length;
  const headerRowH = 32;
  const rowH = Math.min(42, Math.max(26, Math.floor((availableTableH - headerRowH) / Math.max(1, rowsPerCol))));

  const drawTocColumn = (items: TocEntry[], startIdx: number, colX: number, width: number) => {
    ctx.save();
    ctx.fillStyle = '#f3f7f4';
    ctx.strokeStyle = PRINT_COLORS.ruleLine;
    ctx.lineWidth = 1.1;
    roundedRect(ctx, colX, tableTop, width, headerRowH, 6);
    ctx.fill();
    ctx.stroke();

    const colRight = colX + width;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRINT_COLORS.inkDark;

    ctx.textAlign = 'right';
    drawFittedArabicText(ctx, 'الفرع / العائلة', colRight - 14, tableTop + headerRowH / 2, 240, 800, 13, 11, FONT_FAMILY);
    ctx.textAlign = 'center';
    drawFittedArabicText(ctx, 'الأفراد والمصاهرات', colX + 218, tableTop + headerRowH / 2, 165, 800, 13, 11, FONT_FAMILY);
    drawFittedArabicText(ctx, 'الصفحة', colX + 68, tableTop + headerRowH / 2, 105, 800, 13, 11, FONT_FAMILY);

    items.forEach((item, idx) => {
      const ry = tableTop + headerRowH + idx * rowH;
      const midY = ry + rowH / 2;

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(colX, ry + rowH);
      ctx.lineTo(colRight, ry + rowH);
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = PRINT_COLORS.inkDark;
      drawFittedArabicText(
        ctx,
        `${startIdx + idx + 1}. ${item.title}`,
        colRight - 14,
        midY,
        width - 320,
        700,
        14,
        11,
        FONT_FAMILY
      );

      ctx.textAlign = 'center';
      ctx.fillStyle = PRINT_COLORS.inkMuted;
      const countText =
        item.spouseCount > 0
          ? joinRTLSegments([formatArabicMembers(item.memberCount), formatArabicSpouses(item.spouseCount)], ' · ')
          : formatArabicMembers(item.memberCount);
      drawFittedArabicText(ctx, countText, colX + 218, midY, 170, 600, 12.5, 10, FONT_FAMILY);

      ctx.fillStyle = PRINT_COLORS.rootAccent;
      const pageStr =
        item.startPage === item.endPage
          ? `صفحة ${item.startPage}`
          : `صفحات ${isolateLTR(`${item.startPage}–${item.endPage}`)}`;
      drawFittedArabicText(ctx, pageStr, colX + 68, midY, 108, 800, 13.5, 11, FONT_FAMILY);
    });
    ctx.restore();
  };

  if (useTwoCols) {
    const rightColItems = tocEntries.slice(0, rowsPerCol);
    const leftColItems = tocEntries.slice(rowsPerCol);
    drawTocColumn(rightColItems, 0, INNER_X + colW + colGap, colW);
    if (leftColItems.length > 0) {
      drawTocColumn(leftColItems, rowsPerCol, INNER_X, colW);
    }
  } else {
    drawTocColumn(tocEntries, 0, INNER_X, INNER_W);
  }

  // 5. Bottom Legend Bar (clean RTL segments with official #2D4739 / #7D3C4E key)
  ctx.save();
  ctx.strokeStyle = PRINT_COLORS.ruleLine;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(INNER_X, footerLegendY - 8);
  ctx.lineTo(rightEdge, footerLegendY - 8);
  ctx.stroke();

  const keyY = footerLegendY + 16;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';

  let cx = rightEdge;
  ctx.strokeStyle = PRINT_COLORS.maleBorder;
  ctx.lineWidth = 2;
  roundedRect(ctx, cx - 20, keyY - 7, 20, 14, 4);
  ctx.stroke();
  ctx.fillStyle = PRINT_COLORS.inkBody;
  drawFittedArabicText(ctx, 'إطار متصل: فرد من النسب', cx - 28, keyY, 210, 700, 13, 11, FONT_FAMILY);
  cx -= 235;

  ctx.strokeStyle = PRINT_COLORS.spouseFemaleBorder;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 2.5]);
  roundedRect(ctx, cx - 20, keyY - 7, 20, 14, 4);
  ctx.stroke();
  ctx.setLineDash([]);
  drawInterlockingRingsPrint(ctx, cx - 30, keyY, 6);
  ctx.fillStyle = PRINT_COLORS.inkBody;
  drawFittedArabicText(ctx, 'إطار متقطع وحلقتان: الزوج / الزوجة (مصاهرة)', cx - 42, keyY, 320, 700, 13, 11, FONT_FAMILY);
  cx -= 350;

  ctx.fillStyle = PRINT_COLORS.deceasedBg;
  ctx.strokeStyle = PRINT_COLORS.deceasedBorder;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, cx - 20, keyY - 7, 20, 14, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PRINT_COLORS.inkBody;
  drawFittedArabicText(ctx, 'إطار رمادي: رحمه الله', cx - 28, keyY, 180, 700, 13, 11, FONT_FAMILY);

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_COLORS.rootAccent;
  ctx.font = `700 13px ${FONT_CAIRO}`;
  ctx.fillText(LIVE_SITE_DISPLAY, INNER_X, keyY);
  ctx.restore();

  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// BRANCH PAGE (UNIFORM CAIRO RUNNING HEADER + MAXIMIZED TREE + SUBTLE BOTTOM KEY)
// ══════════════════════════════════════════════════════════════════════════════

function renderBranchPageCanvas(
  canvas: HTMLCanvasElement,
  plan: BranchPagePlan,
  avatarMap: Map<string, HTMLImageElement>,
  totalPages: number
) {
  canvas.dir = 'rtl';
  canvas.width = PAGE_W * RENDER_SCALE;
  canvas.height = PAGE_H * RENDER_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawPageFrame(ctx);

  const rightEdge = PAGE_W - INNER_X;

  // 1. Balanced Running Top Header Strip (Branch Name + Lineage | Page X of Y + Issue Date + smhb.sa/BH)
  ctx.save();
  ctx.textBaseline = 'middle';

  const partSuffix =
    plan.partIndex && plan.partTotal
      ? ` — الجزء ${plan.partIndex} من ${plan.partTotal}`
      : '';

  // Right zone: Branch title + BiDi-safe Lineage Breadcrumb
  ctx.textAlign = 'right';
  ctx.fillStyle = PRINT_COLORS.rootAccent;
  drawFittedArabicText(
    ctx,
    `${plan.branchTitle}${partSuffix}`,
    rightEdge,
    HEADER_TOP + 24,
    1020,
    800,
    23.5,
    17,
    FONT_CAIRO
  );

  ctx.fillStyle = PRINT_COLORS.inkMuted;
  drawFittedArabicText(
    ctx,
    `النسب: ${plan.lineageText}`,
    rightEdge,
    HEADER_TOP + 56,
    1020,
    600,
    14.5,
    11,
    FONT_CAIRO
  );

  // Left zone row 1: Page X of Y · Issue Date (uniform Cairo RTL typography)
  const pageAndDateText = joinRTLSegments(
    [`صفحة ${plan.pageNumber} من ${totalPages}`, `تاريخ الإصدار: ${getArabicIssueDateLatin()}`],
    '  ·  '
  );
  ctx.fillStyle = PRINT_COLORS.inkDark;
  drawFittedArabicText(ctx, pageAndDateText, INNER_X, HEADER_TOP + 24, 560, {
    weight: 700,
    maxSize: 16.5,
    minSize: 12.5,
    fontFamily: FONT_CAIRO,
    align: 'left',
    baseline: 'middle',
  });

  // Left zone row 2: smhb.sa/BH (strict LTR Cairo) + member/spouse counts (strict RTL Cairo)
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_COLORS.rootAccent;
  ctx.font = `700 13.5px ${FONT_CAIRO}`;
  ctx.fillText(LIVE_SITE_DISPLAY, INNER_X, HEADER_TOP + 56);
  const urlW = ctx.measureText(LIVE_SITE_DISPLAY).width;

  const countParts = [
    formatArabicMembers(plan.memberCount),
    ...(plan.spouseCount > 0 ? [formatArabicSpouses(plan.spouseCount)] : []),
  ];
  ctx.fillStyle = PRINT_COLORS.inkLight;
  drawFittedArabicText(
    ctx,
    `  ·  ${joinRTLSegments(countParts, ' · ')}`,
    INNER_X + urlW + 4,
    HEADER_TOP + 56,
    430,
    {
      weight: 600,
      maxSize: 13,
      minSize: 10.5,
      fontFamily: FONT_CAIRO,
      align: 'left',
      baseline: 'middle',
    }
  );

  ctx.strokeStyle = PRINT_COLORS.frameOuter;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(INNER_X, HEADER_TOP + HEADER_H);
  ctx.lineTo(rightEdge, HEADER_TOP + HEADER_H);
  ctx.stroke();
  ctx.restore();

  // 2. Maximized Multi-Generation Tree Area (Reclaimed full height — no bottom notes box!)
  const layout = layoutForestForViewport(plan.rootNodes, INNER_W, TREE_AREA_H);
  drawForestOnPrintCanvas(ctx, layout, avatarMap, INNER_X, TREE_AREA_TOP, INNER_W, TREE_AREA_H);

  // 3. Subtle unobtrusive bottom-left visual key hint (zero box, zero wasted vertical space)
  ctx.save();
  ctx.fillStyle = PRINT_COLORS.inkLight;
  drawFittedArabicText(
    ctx,
    'إطار متصل: نسب  ·  إطار متقطع وحلقتان: مصاهرة',
    INNER_X,
    FOOTER_HINT_Y,
    460,
    {
      weight: 600,
      maxSize: 11,
      minSize: 9.5,
      fontFamily: FONT_CAIRO,
      align: 'left',
      baseline: 'middle',
    }
  );
  ctx.restore();

  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// PUBLIC API: GENERATE MULTI-PAGE A4 LANDSCAPE PRINT REVIEW BOOKLET
// ══════════════════════════════════════════════════════════════════════════════

export function planA4Booklet(
  members: FamilyMember[],
  options: A4BookletOptions = {}
) {
  const { rootNode, memberMap, totalMembers, totalSpouses } = buildTreeStructure(members, {
    ...options,
    showSpouses: options.showSpouses !== false,
  });

  if (!rootNode) {
    return null;
  }

  const { spineNodes, branchOrigin } = extractAncestralSpine(rootNode);
  const { pages: branchPlans, tocEntries, coverBranchRefs } = buildSmartBookletPagination(
    rootNode,
    branchOrigin,
    memberMap,
    options.packingMode ?? 'compact'
  );
  // Numbered interior pages (1 = Lineage & Directory, 2..contentPages = Branches).
  // The standalone Cover Page (PDF Sheet 1) is intentionally unnumbered so all interior
  // headers, TOC rows, and "تتمة الذرية" cross-references match printed page numbers 1..N!
  const contentPages = 1 + branchPlans.length;
  const totalPages = 1 + contentPages; // total PDF sheets including unnumbered cover page

  return {
    rootNode,
    memberMap,
    totalMembers,
    totalSpouses,
    spineNodes,
    branchOrigin,
    branchPlans,
    tocEntries,
    coverBranchRefs,
    contentPages,
    totalPages,
    measurePageLayout: (rootNodes: BookletNode[]) =>
      layoutForestForViewport(rootNodes, INNER_W, TREE_AREA_H),
  };
}

export async function generateA4ReviewBookletPDF(
  members: FamilyMember[],
  options: A4BookletOptions = {}
): Promise<A4BookletResult> {
  options.onProgress?.(4, 'جاري تحميل الخطوط العربية ومخطوطة الغلاف والصور الشخصية...');
  const [, avatarMap, coverCalligraphyImg] = await Promise.all([
    ensureArabicFontsLoaded(),
    preloadMemberAvatars(members),
    loadCoverCalligraphyImage(),
  ]);

  const planned = planA4Booklet(members, options);
  if (!planned) {
    throw new Error('لا توجد بيانات كافية لتوليد كتيّب الطباعة.');
  }

  const {
    totalMembers,
    totalSpouses,
    spineNodes,
    branchOrigin,
    branchPlans,
    tocEntries,
    coverBranchRefs,
    contentPages,
    totalPages,
  } = planned;

  const pageImages: PdfPageImage[] = [];
  const offscreen = document.createElement('canvas');
  offscreen.dir = 'rtl';

  // PDF Sheet 1: Standalone Unnumbered Cover Page (Calligraphy + "مراجعة" + quiet bottom margin)
  options.onProgress?.(8, 'جاري تجهيز صفحة الغلاف...');
  renderTitleCoverPageCanvas(offscreen, coverCalligraphyImg);
  pageImages.push({
    jpegBytes: dataUrlToUint8Array(offscreen.toDataURL('image/jpeg', 0.95)),
    widthPx: offscreen.width,
    heightPx: offscreen.height,
  });

  await new Promise((res) => window.setTimeout(res, 20));

  // PDF Sheet 2 — Content Page 1 of N (Connected Lineage Chain + Branches Overview + Compact TOC)
  options.onProgress?.(
    Math.round(10 + (1 / (contentPages + 1)) * 82),
    `جاري تجهيز سلسلة النسب والفهرس (صفحة 1 من ${contentPages})...`
  );

  renderCoverPageCanvas(
    offscreen,
    spineNodes,
    branchOrigin,
    tocEntries,
    coverBranchRefs,
    avatarMap,
    contentPages,
    totalMembers,
    totalSpouses
  );
  pageImages.push({
    jpegBytes: dataUrlToUint8Array(offscreen.toDataURL('image/jpeg', 0.94)),
    widthPx: offscreen.width,
    heightPx: offscreen.height,
  });

  await new Promise((res) => window.setTimeout(res, 20));

  // PDF Sheets 3..(N+1) — Content Pages 2..N of N (Family Branch Review Pages)
  for (let i = 0; i < branchPlans.length; i++) {
    const plan = branchPlans[i];
    options.onProgress?.(
      Math.round(10 + ((i + 2) / (contentPages + 1)) * 82),
      `جاري تجهيز ${plan.branchTitle} (صفحة ${plan.pageNumber} من ${contentPages})...`
    );

    renderBranchPageCanvas(offscreen, plan, avatarMap, contentPages);
    pageImages.push({
      jpegBytes: dataUrlToUint8Array(offscreen.toDataURL('image/jpeg', 0.94)),
      widthPx: offscreen.width,
      heightPx: offscreen.height,
    });

    await new Promise((res) => window.setTimeout(res, 15));
  }

  // Release GPU backing store immediately
  offscreen.width = 0;
  offscreen.height = 0;

  options.onProgress?.(96, 'جاري تجميع صفحات كتيّب A4 في ملف PDF واحد...');
  const blob = buildMultiPageA4LandscapePDFBlob(pageImages);
  options.onProgress?.(100, 'تم تجهيز كتيّب الطباعة بنجاح');

  return {
    blob,
    totalPages,
    totalMembers,
    totalSpouses,
    branchCount: tocEntries.length,
  };
}
