import { FamilyMember } from '../types/family';
import { generateQRMatrix, drawQRCodeOnCanvas, renderQRCodeSVG } from './qrCodeGenerator';

export type ExportTheme = 'modern' | 'heritage' | 'radial';
export type ExportResolution = '2x' | '3x';

export const LIVE_SITE_URL = 'https://s3dmhb.github.io/BH/';
export const OFFICIAL_TREE_HEADER = 'شجرة عائلة البوحسون · فخذ النواصر · آل جابر · قبيلة آل بوعينين';

export interface ExportTreeOptions {
  theme: ExportTheme;
  resolution: ExportResolution;
  rootMemberId: string; // 'all' or a specific member.id
  genderFilter: 'all' | 'male' | 'female';
  showDates: boolean;
}

export interface ExportRenderStats {
  totalNodes: number;
  maxDepth: number;
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
  scale: number;
  rootDisplayName: string;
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
  children: ExportNode[];
  depth: number;
  x: number;
  y: number;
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
    cardShadow: 'rgba(30, 41, 59, 0.10)',
    dateText: '#64748b',
    footerBg: '#f8f4ea',
    footerBorder: '#d6bc84',
    qrDark: '#1e293b',
    qrLight: '#ffffff',
    fontDisplay: '"Amiri", "Cairo", Tahoma, sans-serif',
    fontBody: '"Cairo", "Tajawal", Tahoma, sans-serif',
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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getArabicIssueDate(): string {
  try {
    return new Date().toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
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

  const sortSiblings = (list: FamilyMember[]) =>
    list.sort((a, b) => {
      const ya = parseInt((a.birth_date || '').replace(/\D/g, ''), 10) || 9999;
      const yb = parseInt((b.birth_date || '').replace(/\D/g, ''), 10) || 9999;
      if (ya !== yb) return ya - yb;
      return a.full_name.localeCompare(b.full_name, 'ar');
    });

  sortSiblings(rawRoots);

  let totalNodes = 0;
  let maxDepth = 0;

  const buildNode = (m: FamilyMember, depth: number, branchIndex: number): ExportNode => {
    totalNodes++;
    if (depth > maxDepth) maxDepth = depth;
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
      children: childNodes,
      depth,
      x: 0,
      y: 0,
      subtreeWidth: 0,
      leafWeight,
      startAngle: 0,
      endAngle: 0,
      innerR: 0,
      outerR: 0,
      branchIndex,
    };
  };

  const roots = rawRoots.map((r, idx) => buildNode(r, 0, idx));
  const rootDisplayName = scopedRoot
    ? scopedRoot.full_name
    : roots[0]?.member.full_name || 'خلف بن جابر البوحسون';

  return { roots, totalNodes, maxDepth, rootDisplayName };
}

// ══════════════════════════════════════════════════════════════════════════════
// LAYOUT COMPUTATION (Hierarchical Tree & Radial Fan Chart)
// ══════════════════════════════════════════════════════════════════════════════

const CARD_W = 148;
const CARD_H = 74;
const CARD_H_NO_DATE = 62;
const H_GAP = 24;
const V_GAP = 64;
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
  totalNodes: number;
  maxDepth: number;
  rootDisplayName: string;
}

function computeHierarchicalLayout(
  members: FamilyMember[],
  options: ExportTreeOptions
): HierarchicalLayout {
  const { roots, totalNodes, maxDepth, rootDisplayName } = buildExportHierarchy(members, options);
  const cardH = options.showDates ? CARD_H : CARD_H_NO_DATE;

  const computeSubtreeWidth = (node: ExportNode): number => {
    if (node.children.length === 0) {
      node.subtreeWidth = CARD_W;
      return CARD_W;
    }
    let total = 0;
    node.children.forEach((child, idx) => {
      total += computeSubtreeWidth(child);
      if (idx < node.children.length - 1) total += H_GAP;
    });
    node.subtreeWidth = Math.max(CARD_W, total);
    return node.subtreeWidth;
  };

  let allRootsWidth = 0;
  roots.forEach((r, idx) => {
    allRootsWidth += computeSubtreeWidth(r);
    if (idx < roots.length - 1) allRootsWidth += H_GAP * 2.5;
  });

  const logicalWidth = Math.max(1180, Math.ceil(allRootsWidth + MARGIN_X * 2));
  const treeContentHeight = (maxDepth + 1) * cardH + maxDepth * V_GAP;
  const logicalHeight = Math.max(
    860,
    Math.ceil(MARGIN_TOP + HEADER_H + treeContentHeight + 68 + FOOTER_H + MARGIN_TOP)
  );

  // Position nodes right-to-left (RTL natural lineage order)
  const assignPositions = (node: ExportNode, rightEdge: number, y: number) => {
    node.x = rightEdge - node.subtreeWidth / 2;
    node.y = y;

    if (node.children.length > 0) {
      const childrenTotalW =
        node.children.reduce((acc, c) => acc + c.subtreeWidth, 0) +
        (node.children.length - 1) * H_GAP;
      let cursorRight = node.x + childrenTotalW / 2;
      const nextY = y + cardH + V_GAP;

      for (const child of node.children) {
        assignPositions(child, cursorRight, nextY);
        cursorRight -= child.subtreeWidth + H_GAP;
      }
    }
  };

  let rootCursorRight = logicalWidth / 2 + allRootsWidth / 2;
  const startY = MARGIN_TOP + HEADER_H + 24;
  for (const r of roots) {
    assignPositions(r, rootCursorRight, startY);
    rootCursorRight -= r.subtreeWidth + H_GAP * 2.5;
  }

  return {
    roots,
    logicalWidth,
    logicalHeight,
    cardW: CARD_W,
    cardH,
    totalNodes,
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
  maxDepth: number;
  rootDisplayName: string;
}

function computeRadialLayout(
  members: FamilyMember[],
  options: ExportTreeOptions
): RadialLayout {
  const { roots, totalNodes, maxDepth, rootDisplayName } = buildExportHierarchy(members, options);

  const rings = Math.max(1, maxDepth);
  // Dynamically size rings so dense outer rings still have generous arc space
  const totalLeaves = Math.max(1, roots.reduce((s, r) => s + r.leafWeight, 0));
  const centerRadius = 112;
  const baseRingThickness = rings <= 3 ? 132 : rings <= 5 ? 116 : 104;
  const minOuterRadiusForLeaves = Math.min(1180, Math.max(430, (totalLeaves * 34) / (2 * Math.PI)));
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

  // Official Title
  ctx.fillStyle = palette.titleColor;
  ctx.font = `800 32px ${palette.fontDisplay}`;
  ctx.fillText(OFFICIAL_TREE_HEADER, cx, MARGIN_TOP + 76, logicalWidth - 140);

  // Scoped subtitle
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

  ctx.fillStyle = palette.subtitleColor;
  ctx.font = `700 20px ${palette.fontBody}`;
  ctx.fillText(`${scopeLabel}${genderSuffix}${themeBadge}`, cx, MARGIN_TOP + 118, logicalWidth - 160);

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

function drawFooterCanvas(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  palette: ThemePalette,
  totalNodes: number,
  maxDepth: number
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

  // QR label beside QR code
  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.titleColor;
  ctx.font = `700 15px ${palette.fontBody}`;
  ctx.fillText('تصفّح الشجرة التفاعلية', qrX + qrSize + qrPad + 8, qrY + 34);
  ctx.fillStyle = palette.subtitleColor;
  ctx.font = `600 13px monospace`;
  ctx.fillText('s3dmhb.github.io/BH', qrX + qrSize + qrPad + 8, qrY + 60);
  ctx.fillStyle = palette.metaText;
  ctx.font = `500 12px ${palette.fontBody}`;
  ctx.fillText('امسح الرمز للوصول المباشر', qrX + qrSize + qrPad + 8, qrY + 84);

  // Right side (RTL): Documentation stats & date & legend
  const rightX = footerX + footerW - 24;
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.titleColor;
  ctx.font = `800 17px ${palette.fontBody}`;
  ctx.fillText(`تاريخ الإصدار: ${getArabicIssueDate()}`, rightX, footerY + 38);

  ctx.fillStyle = palette.subtitleColor;
  ctx.font = `700 15px ${palette.fontBody}`;
  ctx.fillText(
    `عدد الأفراد في المشجرة: ${totalNodes} فرداً  ·  عدد الأجيال: ${maxDepth + 1}`,
    rightX,
    footerY + 68
  );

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
    cursorX -= textW + 40;
  }

  ctx.restore();
}

function drawHierarchicalNodesCanvas(
  ctx: CanvasRenderingContext2D,
  layout: HierarchicalLayout,
  palette: ThemePalette,
  options: ExportTreeOptions
) {
  const { roots, cardW, cardH } = layout;

  // Pass 1: Smooth orthogonal lineage connectors
  const drawConnectors = (node: ExportNode) => {
    if (node.children.length === 0) return;
    const parentBottomY = node.y + cardH;
    const midY = parentBottomY + V_GAP / 2;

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

    // Horizontal rail spanning children
    if (node.children.length > 1) {
      const firstX = node.children[0].x;
      const lastX = node.children[node.children.length - 1].x;
      ctx.beginPath();
      ctx.moveTo(firstX, midY);
      ctx.lineTo(lastX, midY);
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

  // Pass 2: Member cards
  const drawCard = (node: ExportNode) => {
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

    // Name text
    const displayName = getCardDisplayName(m, isRoot);
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = textColor;
    ctx.font = `${isRoot ? '800 15px' : '700 15px'} ${palette.fontBody}`;
    const nameY = options.showDates ? y + 34 : y + 38;
    ctx.fillText(displayName, node.x, nameY, cardW - 18);

    // Optional generation / dates subtitle
    if (options.showDates) {
      const dateStr = m.birth_date
        ? m.death_date
          ? `${m.birth_date} – ${m.death_date}`
          : m.birth_date
        : !m.is_living
        ? 'رحمه الله'
        : `الجيل ${m.generation || node.depth + 1}`;
      ctx.fillStyle = palette.dateText;
      ctx.font = `600 11px ${palette.fontBody}`;
      ctx.fillText(dateStr, node.x, y + 56, cardW - 18);
    }

    ctx.restore();

    node.children.forEach(drawCard);
  };

  roots.forEach(drawCard);
}

function drawRadialFanCanvas(
  ctx: CanvasRenderingContext2D,
  layout: RadialLayout,
  palette: ThemePalette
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

      if (arcLen >= 13) {
        ctx.font = `700 ${fontSize}px ${palette.fontBody}`;
        const maxLabelW = useTangential ? Math.max(40, arcLen - 14) : Math.max(36, radialLen);
        ctx.fillText(displayName, 0, 0, maxLabelW);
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

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.subtitleColor;
  ctx.font = `700 13px ${palette.fontBody}`;
  ctx.fillText('الجد المختار', centerX, centerY - 26);

  ctx.fillStyle = palette.rootText;
  ctx.font = `800 18px ${palette.fontDisplay}`;
  ctx.fillText(layout.rootDisplayName, centerX, centerY + 4, centerRadius * 1.65);

  ctx.fillStyle = palette.metaText;
  ctx.font = `600 12px ${palette.fontBody}`;
  ctx.fillText(`${layout.totalNodes} فرداً · ${layout.maxDepth + 1} أجيال`, centerX, centerY + 34);
  ctx.restore();
}

/**
 * Renders the selected family tree chart onto an HTML5 Canvas (for live preview, PNG 2x/3x, or PDF).
 */
export async function renderTreeToCanvas(
  canvas: HTMLCanvasElement,
  members: FamilyMember[],
  options: ExportTreeOptions,
  overrideScale?: number
): Promise<ExportRenderStats> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if fonts readiness rejects
    }
  }

  const palette = THEME_PALETTES[options.theme];
  const requestedScale = overrideScale ?? (options.resolution === '3x' ? 3 : 2);

  let logicalWidth: number;
  let logicalHeight: number;
  let totalNodes: number;
  let maxDepth: number;
  let rootDisplayName: string;

  const radialLayout =
    options.theme === 'radial' ? computeRadialLayout(members, options) : null;
  const treeLayout =
    options.theme !== 'radial' ? computeHierarchicalLayout(members, options) : null;

  if (radialLayout) {
    logicalWidth = radialLayout.logicalWidth;
    logicalHeight = radialLayout.logicalHeight;
    totalNodes = radialLayout.totalNodes;
    maxDepth = radialLayout.maxDepth;
    rootDisplayName = radialLayout.rootDisplayName;
  } else {
    logicalWidth = treeLayout!.logicalWidth;
    logicalHeight = treeLayout!.logicalHeight;
    totalNodes = treeLayout!.totalNodes;
    maxDepth = treeLayout!.maxDepth;
    rootDisplayName = treeLayout!.rootDisplayName;
  }

  // Clamp backing pixel dimensions to safe browser canvas limits (~13500px per axis)
  const MAX_CANVAS_PX = 13500;
  let scale = requestedScale;
  if (logicalWidth * scale > MAX_CANVAS_PX || logicalHeight * scale > MAX_CANVAS_PX) {
    scale = Math.min(MAX_CANVAS_PX / logicalWidth, MAX_CANVAS_PX / logicalHeight);
  }
  scale = Math.max(0.5, scale);

  const pixelW = Math.round(logicalWidth * scale);
  const pixelH = Math.round(logicalHeight * scale);

  canvas.width = pixelW;
  canvas.height = pixelH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة سياق الرسم (Canvas 2D)');
  }

  ctx.save();
  ctx.scale(scale, scale);

  drawOrnamentalFrameCanvas(ctx, logicalWidth, logicalHeight, palette, options.theme);
  drawHeaderCanvas(ctx, logicalWidth, palette, options, rootDisplayName);

  if (radialLayout) {
    drawRadialFanCanvas(ctx, radialLayout, palette);
  } else if (treeLayout) {
    drawHierarchicalNodesCanvas(ctx, treeLayout, palette, options);
  }

  drawFooterCanvas(ctx, logicalWidth, logicalHeight, palette, totalNodes, maxDepth);
  ctx.restore();

  return {
    totalNodes,
    maxDepth,
    width: pixelW,
    height: pixelH,
    logicalWidth,
    logicalHeight,
    scale,
    rootDisplayName,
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

/**
 * Generates a standalone, infinitely scalable vector SVG matching the selected theme, scope, and QR footer.
 */
export function generateTreeSVG(
  members: FamilyMember[],
  options: ExportTreeOptions
): { svg: string; logicalWidth: number; logicalHeight: number; totalNodes: number } {
  const palette = THEME_PALETTES[options.theme];
  const radialLayout =
    options.theme === 'radial' ? computeRadialLayout(members, options) : null;
  const treeLayout =
    options.theme !== 'radial' ? computeHierarchicalLayout(members, options) : null;

  const logicalWidth = radialLayout ? radialLayout.logicalWidth : treeLayout!.logicalWidth;
  const logicalHeight = radialLayout ? radialLayout.logicalHeight : treeLayout!.logicalHeight;
  const totalNodes = radialLayout ? radialLayout.totalNodes : treeLayout!.totalNodes;
  const maxDepth = radialLayout ? radialLayout.maxDepth : treeLayout!.maxDepth;
  const rootDisplayName = radialLayout ? radialLayout.rootDisplayName : treeLayout!.rootDisplayName;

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

  const chunks: string[] = [];

  chunks.push(
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${logicalWidth}" height="${logicalHeight}" viewBox="0 0 ${logicalWidth} ${logicalHeight}" direction="rtl">`,
    `<defs>`,
    `  <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">`,
    `    <stop offset="0%" stop-color="${palette.bgTop}" />`,
    `    <stop offset="100%" stop-color="${palette.bgBottom}" />`,
    `  </linearGradient>`,
    `  <pattern id="dotGrid" width="36" height="36" patternUnits="userSpaceOnUse">`,
    `    <circle cx="18" cy="18" r="1.3" fill="${palette.dotColor}" />`,
    `  </pattern>`,
    `  <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="130%">`,
    `    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="${palette.cardShadow}" />`,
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
    `  <text x="${cx}" y="${MARGIN_TOP + 118}" text-anchor="middle" fill="${palette.subtitleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="19" font-weight="700">${escapeXml(`${scopeLabel}${genderSuffix}${themeBadge}`)}</text>`,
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

        if (arcLen >= 13) {
          chunks.push(
            `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-family="${escapeXml(palette.fontBody)}" font-size="${fontSize}" font-weight="700" transform="rotate(${deg.toFixed(1)} ${lx.toFixed(2)} ${ly.toFixed(2)})">${escapeXml(getCardDisplayName(m, false))}</text>`
          );
        }
      }
      node.children.forEach(emitSector);
    };

    roots.forEach(emitSector);

    // Center Medallion
    chunks.push(
      `<g filter="url(#cardShadow)">`,
      `  <circle cx="${centerX}" cy="${centerY}" r="${centerRadius}" fill="${palette.rootBg}" stroke="${palette.rootBorder}" stroke-width="4" />`,
      `  <circle cx="${centerX}" cy="${centerY}" r="${centerRadius - 9}" fill="none" stroke="${palette.accentSecondary}" stroke-width="1.4" />`,
      `  <text x="${centerX}" y="${centerY - 26}" text-anchor="middle" fill="${palette.subtitleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="700">الجد المختار</text>`,
      `  <text x="${centerX}" y="${centerY + 6}" text-anchor="middle" fill="${palette.rootText}" font-family="${escapeXml(palette.fontDisplay)}" font-size="18" font-weight="800">${escapeXml(rootDisplayName)}</text>`,
      `  <text x="${centerX}" y="${centerY + 36}" text-anchor="middle" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="12" font-weight="600">${escapeXml(`${totalNodes} فرداً · ${maxDepth + 1} أجيال`)}</text>`,
      `</g>`
    );
  } else if (treeLayout) {
    const { roots, cardW, cardH } = treeLayout;
    const connectorPaths: string[] = [];

    const collectConnectors = (node: ExportNode) => {
      if (node.children.length === 0) return;
      const parentBottomY = node.y + cardH;
      const midY = parentBottomY + V_GAP / 2;
      connectorPaths.push(`M ${node.x.toFixed(1)} ${parentBottomY.toFixed(1)} L ${node.x.toFixed(1)} ${midY.toFixed(1)}`);
      if (node.children.length > 1) {
        const firstX = node.children[0].x;
        const lastX = node.children[node.children.length - 1].x;
        connectorPaths.push(`M ${firstX.toFixed(1)} ${midY.toFixed(1)} L ${lastX.toFixed(1)} ${midY.toFixed(1)}`);
      }
      for (const child of node.children) {
        connectorPaths.push(`M ${child.x.toFixed(1)} ${midY.toFixed(1)} L ${child.x.toFixed(1)} ${child.y.toFixed(1)}`);
        collectConnectors(child);
      }
    };

    roots.forEach(collectConnectors);
    chunks.push(
      `<path d="${connectorPaths.join(' ')}" fill="none" stroke="${palette.connectorLine}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`
    );

    const emitCard = (node: ExportNode) => {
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
          ? `${m.birth_date} – ${m.death_date}`
          : m.birth_date
        : !m.is_living
        ? 'رحمه الله'
        : `الجيل ${m.generation || node.depth + 1}`;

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

  chunks.push(
    `<g>`,
    `  <rect x="${footerX}" y="${footerY}" width="${footerW}" height="${footerH}" rx="16" fill="${palette.footerBg}" stroke="${palette.footerBorder}" stroke-width="1.5" />`,
    `  <rect x="${qrX - 4}" y="${qrY - 4}" width="${qrSize + 8}" height="${qrSize + 8}" rx="10" fill="${palette.qrLight}" stroke="${palette.footerBorder}" stroke-width="1" />`,
    renderQRCodeSVG(QR_MATRIX_CACHE, qrX, qrY, qrSize, palette.qrDark, palette.qrLight),
    `  <text x="${qrX + qrSize + 18}" y="${qrY + 34}" text-anchor="end" direction="rtl" fill="${palette.titleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="15" font-weight="700">تصفّح الشجرة التفاعلية</text>`,
    `  <text x="${qrX + qrSize + 18}" y="${qrY + 60}" text-anchor="start" direction="ltr" fill="${palette.subtitleColor}" font-family="monospace" font-size="13" font-weight="600">s3dmhb.github.io/BH</text>`,
    `  <text x="${qrX + qrSize + 18}" y="${qrY + 84}" text-anchor="end" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="12">امسح الرمز للوصول المباشر</text>`,
    `  <text x="${rightX}" y="${footerY + 38}" text-anchor="start" direction="rtl" fill="${palette.titleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="17" font-weight="800">${escapeXml(`تاريخ الإصدار: ${getArabicIssueDate()}`)}</text>`,
    `  <text x="${rightX}" y="${footerY + 68}" text-anchor="start" direction="rtl" fill="${palette.subtitleColor}" font-family="${escapeXml(palette.fontBody)}" font-size="15" font-weight="700">${escapeXml(`عدد الأفراد في المشجرة: ${totalNodes} فرداً  ·  عدد الأجيال: ${maxDepth + 1}`)}</text>`,
    `  <circle cx="${rightX - 6}" cy="${footerY + 98}" r="5.5" fill="${palette.maleHeader}" />`,
    `  <text x="${rightX - 18}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">الأبناء والآباء</text>`,
    `  <circle cx="${rightX - 130}" cy="${footerY + 98}" r="5.5" fill="${palette.femaleHeader}" />`,
    `  <text x="${rightX - 142}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">البنات</text>`,
    `  <circle cx="${rightX - 216}" cy="${footerY + 98}" r="5.5" fill="${palette.deceasedHeader}" />`,
    `  <text x="${rightX - 228}" y="${footerY + 102}" text-anchor="start" direction="rtl" fill="${palette.metaText}" font-family="${escapeXml(palette.fontBody)}" font-size="13" font-weight="600">رحمهم الله</text>`,
    `</g>`,
    `</svg>`
  );

  return {
    svg: chunks.filter(Boolean).join('\n'),
    logicalWidth,
    logicalHeight,
    totalNodes,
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
 * Downloads a rendered HTML5 Canvas as a crisp PNG image.
 */
export function downloadCanvasAsPNG(
  canvas: HTMLCanvasElement,
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.png`
): void {
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
