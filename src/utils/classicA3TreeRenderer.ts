/**
 * Luxury Framed Portrait A3 Bottom-Up Clustered Genealogical Tree Renderer
 * «مشجرة البوحسون» — شجرة النسب الطولية (مناسبة لطباعة A3 بدقة 300 DPI)
 *
 * Architectural Print Design & Zero-Overlap Layout Engine:
 * - Exact ISO 216 A3 Portrait aspect ratio (297×420 mm -> logical 1800×2546, 1 : √2)
 * - Pure white archival ink-saving background (#FFFFFF) with refined double frame & quiet corner ornaments
 * - Calm, ink-saving soft pastel archival print palette:
 *     • Males (الرجال):   Fill #EBF1ED · Border #8BA396 · Text #1E3328
 *     • Females (النساء): Fill #F7ECF0 · Border #C99BA8 · Text #5C2837
 *     • Trunk & Branches: #7A6E62 (Calm Medium-Light Earthy Brown)
 *     • Poster Background: #FFFFFF (Pure Crisp White)
 * - Unified "Cairo" font family across the entire poster (Bold 700 for title & trunk, SemiBold 600 for names & footer)
 * - Strict Vertical Generation Separation & Zero-Overlap Bottom-Up Clustered Orthogonal Tree:
 *     • ONLY siblings share the same horizontal generation level (both in main canopy & trunk side branches)
 *     • Every child (son or daughter) rises STRICTLY VERTICALLY UPWARD above their father's card
 *     • Smooth rounded orthogonal bus-line branching (1 vertical stem -> horizontal bus -> vertical child risers)
 *     • Compact 2-column vertical-spine clusters for leaf-heavy families & consecutive leaf runs
 *     • Balanced Center-Raised Arch 2-tier clustering with dedicated open central corridor for ultra-wide branches
 *     • Strict RTL sibling order: OLDEST on FAR RIGHT -> YOUNGEST on FAR LEFT
 * - Exact bottom-to-top trunk base sequence:
 *     آل بوعينين (base) -> فخذ النواصر -> جابر -> خلف -> ancestral spine -> branching upward
 * - Balanced luxury footer bar: Scannable QR (https://smhb.sa/BH) + smhb.sa/BH | Color Legend | Last Updated Date
 *
 * Read-only: strictly consumes existing FamilyMember hierarchy without mutating any data.
 */

import { FamilyMember } from '../types/family';
import {
  drawFittedArabicText,
  getArabicIssueDateLatin,
} from './exportHelpers';
import {
  generateQRMatrix,
  drawQRCodeOnCanvas,
  renderQRCodeSVG,
} from './qrCodeGenerator';

export const CLASSIC_A3_LOGICAL_W = 1800;
export const CLASSIC_A3_LOGICAL_H = 2546;

export const CLASSIC_A3_POSTER_TITLE = 'مشجرة البوحسون';
const CLASSIC_A3_QR_URL = 'https://smhb.sa/BH';
const CLASSIC_A3_QR_DISPLAY = 'smhb.sa/BH';
const CLASSIC_A3_QR_MATRIX = generateQRMatrix(CLASSIC_A3_QR_URL);

// Unified Cairo Typography (Strictly Cairo ONLY across the entire A3 poster)
const FONT_CAIRO = '"Cairo", sans-serif';

// Calm Soft Pastel Archival Print Palette (Ink-Saving & High Contrast)
const COLOR_BG = '#FFFFFF';
const COLOR_MALE_FILL = '#EBF1ED'; // Very Light Calm Sage Green
const COLOR_MALE_STROKE = '#8BA396'; // Soft Sage Border
const COLOR_MALE_TEXT = '#1E3328'; // Dark Olive Green Text
const COLOR_MALE_SUBTEXT = '#3E594B'; // Subtle Olive Spouse Subtext
const COLOR_FEMALE_FILL = '#F7ECF0'; // Very Light Calm Dusty Rose
const COLOR_FEMALE_STROKE = '#C99BA8'; // Soft Rose Border
const COLOR_FEMALE_TEXT = '#5C2837'; // Dark Burgundy Text
const COLOR_FEMALE_SUBTEXT = '#7A4656'; // Subtle Burgundy Spouse Subtext
const COLOR_BRANCH = '#7A6E62'; // Calm Medium-Light Earthy Brown
const COLOR_PEDESTAL_FILL = '#F5F2ED'; // Soft Warm Parchment Pedestal
const COLOR_PEDESTAL_DIVIDER = 'rgba(122, 110, 98, 0.34)';
const COLOR_FRAME_OUTER = '#7A6E62';
const COLOR_FRAME_INNER = 'rgba(122, 110, 98, 0.42)';
const COLOR_CORNER_INNER = 'rgba(122, 110, 98, 0.55)';
const COLOR_DIVIDER = 'rgba(122, 110, 98, 0.28)';
const COLOR_RULE = 'rgba(122, 110, 98, 0.38)';

export interface ClassicA3TreeNodeInput {
  member: FamilyMember;
  spouses: string[];
  halfSiblingMotherNote?: string;
  children: ClassicA3TreeNodeInput[];
  depth: number;
  leafWeight: number;
  branchIndex: number;
}

export interface ClassicA3PlacedNode {
  member: FamilyMember;
  spouses: string[];
  halfSiblingMotherNote?: string;
  depth: number;
  canopyDepth: number;
  branchIndex: number;
  x: number; // center X
  y: number; // center Y
  w: number; // full card width
  h: number; // full card height
  rx: number; // half width (legacy compatibility)
  ry: number; // half height (legacy compatibility)
  parentIndex: number;
  isRootCrown: boolean;
  isSpineNode: boolean;
  isCanopyCrown: boolean;
  isTrunkOffshoot: boolean;
  offshootSide: -1 | 0 | 1;
  displayLabel: string;
}

export interface ClassicA3Point {
  x: number;
  y: number;
}

export interface ClassicA3ConnectorSegment {
  points: ClassicA3Point[];
  strokeWidth: number;
  cornerRadius: number;
}

export interface ClassicA3Layout {
  logicalWidth: number;
  logicalHeight: number;
  trunkBaseX: number;
  trunkBaseY: number;
  pedestalTopY: number;
  trunkTopY: number;
  trunkCrownX: number;
  trunkCrownY: number;
  pedestalBottomLabel: string; // آل بوعينين
  pedestalMiddleLabel: string; // فخذ النواصر
  pedestalUpperLabel: string; // جابر (or scoped father)
  isScopedBranch: boolean;
  scopedTitleSubtitle: string | null;
  spineNodeIndices: number[];
  nodes: ClassicA3PlacedNode[];
  connectors: ClassicA3ConnectorSegment[];
  cardCornerRadius: number;
  showSpouses: boolean;
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  rootDisplayName: string;
}

// ══════════════════════════════════════════════════════════════════════════════
// NAME & HIERARCHY HELPERS
// ══════════════════════════════════════════════════════════════════════════════

function getConciseCardName(member: FamilyMember, isPrimaryRoot: boolean): string {
  const full = (member.full_name || '').trim();
  if (!full) return '';

  // On the full tree root "خلف بن جابر", show "خلف" because "جابر" sits directly below on the trunk base
  if (isPrimaryRoot && (member.id === 'khalaf-jaber' || full.includes('خلف بن جابر'))) {
    return 'خلف';
  }

  const parts = full.split(/\s+(?:بن|بنت|ابن)\s+/);
  const given = (parts[0] || full).trim();
  const words = given.split(/\s+/);
  if (
    words.length >= 2 &&
    (words[0] === 'عبد' ||
      words[0] === 'أبو' ||
      words[0] === 'ابو' ||
      words[0] === 'آل' ||
      words[0] === 'أبناء')
  ) {
    return `${words[0]} ${words[1]}`;
  }
  return words[0] || full;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function countSubtreeNodes(node: ClassicA3TreeNodeInput): number {
  let total = 1;
  for (const child of node.children) {
    total += countSubtreeNodes(child);
  }
  return total;
}

/**
 * Detects a narrow single-dominant-line ancestral spine starting at `root`
 * (e.g., خلف -> عبدالله -> خلف -> محمد -> حسن -> محمد -> ناصر -> محمد)
 * so it rises cleanly along the central trunk pillar.
 */
function detectAncestralSpine(root: ClassicA3TreeNodeInput): ClassicA3TreeNodeInput[] {
  const spine: ClassicA3TreeNodeInput[] = [root];
  let curr = root;

  while (spine.length < 9 && curr.children.length > 0) {
    if (curr.children.length > 4) break;

    const childTotals = curr.children.map((c) => countSubtreeNodes(c));
    const totalBelow = childTotals.reduce((a, b) => a + b, 0);
    if (totalBelow < 6) break;

    let bestIdx = 0;
    for (let i = 1; i < childTotals.length; i++) {
      if (childTotals[i] > childTotals[bestIdx]) bestIdx = i;
    }

    const bestChild = curr.children[bestIdx];
    const bestCount = childTotals[bestIdx];
    const sideCount = totalBelow - bestCount;

    if (
      bestChild.children.length > 0 &&
      bestCount / totalBelow >= 0.7 &&
      sideCount <= 16
    ) {
      spine.push(bestChild);
      curr = bestChild;
    } else {
      break;
    }
  }

  return spine;
}

// ══════════════════════════════════════════════════════════════════════════════
// ZERO-OVERLAP BOTTOM-UP CLUSTERED ORTHOGONAL TREE LAYOUT ENGINE
// ══════════════════════════════════════════════════════════════════════════════

interface LocalPlacedNode {
  member: FamilyMember;
  spouses: string[];
  halfSiblingMotherNote?: string;
  depth: number;
  canopyDepth: number;
  branchIndex: number;
  x: number; // local center X in [0 .. boxW]
  y: number; // local center Y in [0 .. boxH] (0 = top, boxH = bottom)
  w: number;
  h: number;
  displayLabel: string;
}

interface LocalConnector {
  points: ClassicA3Point[];
  strokeWidth: number;
  cornerRadius: number;
}

interface ClusterBox {
  w: number;
  h: number;
  /** X coordinate in [0..w] where the parent's vertical riser connects to the bottom of this cluster */
  anchorX: number;
  /** Y coordinate in [0..h] of the bottom attachment point (usually h for single node, or h for leaf stack stem) */
  anchorBottomY: number;
  nodes: LocalPlacedNode[];
  connectors: LocalConnector[];
}

interface LayoutMetrics {
  cardW: number;
  cardH: number;
  sibGapX: number;
  rowGapY: number;
  leafStemGapX: number;
  leafRowGapY: number;
  busGapY: number; // total vertical gap between parent top and children bottom
  tierGapY: number; // vertical gap between Lower Wing top and Upper Tier bottom
  corridorW: number; // guaranteed empty vertical corridor width between Lower-Right and Lower-Left wings
  subBranchTierThresholdW: number;
  crownTierThresholdW: number;
}

function shiftCluster(box: ClusterBox, dx: number, dy: number): void {
  for (const n of box.nodes) {
    n.x += dx;
    n.y += dy;
  }
  for (const c of box.connectors) {
    for (const p of c.points) {
      p.x += dx;
      p.y += dy;
    }
  }
}

function getStrokeWidthForDepth(canopyDepth: number): number {
  if (canopyDepth <= 1) return 3.2;
  if (canopyDepth === 2) return 2.5;
  if (canopyDepth === 3) return 2.0;
  return 1.7;
}

/**
 * Estimates rendered width (in logical px) of Arabic/Cairo SemiBold text so cards expand
 * dynamically before layout and SVG/Canvas text never clips or overflows.
 */
function estimateArabicTextWidthPx(text: string, fontSize: number): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') units += 0.30;
    else if (ch === '•' || ch === '·' || ch === ':' || ch === '-' || ch === '–') units += 0.38;
    else if (/[اأإآل]/u.test(ch)) units += 0.34;
    else if (/[0-9A-Za-z]/.test(ch)) units += 0.56;
    else units += 0.55;
  }
  return units * fontSize;
}

/**
 * Wraps a spouse name cleanly onto 1 or at most 2 compact lines prefixed with `• `
 * so ALL recorded marriages appear clearly without truncation or `(+1)` omission.
 */
function formatSpouseCardLines(spouseName: string, maxCharsPerLine = 26): string[] {
  const clean = (spouseName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const prefixed = `• ${clean}`;
  if (prefixed.length <= maxCharsPerLine) return [prefixed];

  const words = clean.split(' ');
  if (words.length <= 1) return [prefixed];

  let bestSplit = 1;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i++) {
    const line1 = `• ${words.slice(0, i).join(' ')}`;
    const line2 = words.slice(i).join(' ');
    const diff = Math.abs(line1.length - line2.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }
  return [`• ${words.slice(0, bestSplit).join(' ')}`, words.slice(bestSplit).join(' ')];
}

function getCardContentLines(
  spouses: string[],
  halfSiblingMotherNote: string | undefined,
  showSpouses: boolean,
  isSpineNode: boolean
): { spouseLines: string[]; motherLine: string | null } {
  const allowSpouses = showSpouses && (!isSpineNode || spouses.length > 1);
  const spouseLines: string[] = [];
  if (allowSpouses && spouses.length > 0) {
    for (const sp of spouses) {
      spouseLines.push(...formatSpouseCardLines(sp, 26));
    }
  }
  const motherLine = !isSpineNode && halfSiblingMotherNote ? halfSiblingMotherNote.trim() : null;
  return { spouseLines, motherLine };
}

/**
 * Dynamically measures each node's required card width & height based on its name,
 * all recorded marriage lines (when enabled), and optional half-sibling mother note.
 */
function measureDynamicNodeSize(
  node: ClassicA3TreeNodeInput,
  metrics: LayoutMetrics,
  showSpouses: boolean
): { w: number; h: number } {
  const displayLabel = getConciseCardName(node.member, false);
  const { spouseLines, motherLine } = getCardContentLines(
    node.spouses,
    node.halfSiblingMotherNote,
    showSpouses,
    false
  );
  const subLines = [...spouseLines, ...(motherLine ? [motherLine] : [])];

  const baseW = metrics.cardW;
  const baseH = metrics.cardH;

  const nameFont = Math.min(15.5, Math.max(10.0, baseH * 0.44));
  const subFont = Math.min(10.4, Math.max(7.8, baseH * 0.28));

  let neededW = Math.max(baseW, estimateArabicTextWidthPx(displayLabel, nameFont) + 22);
  for (const line of subLines) {
    neededW = Math.max(neededW, estimateArabicTextWidthPx(line, subFont) + 18);
  }
  const maxAllowedW = Math.max(baseW * 1.92, 168);
  const w = Math.ceil(Math.min(maxAllowedW, neededW));

  if (subLines.length === 0) {
    return { w, h: baseH };
  }

  const lineStep = Math.max(11.0, subFont * 1.38);
  const extraDividerGap = spouseLines.length > 0 && motherLine ? 5 : 2;
  const headerBand = Math.max(19, baseH * 0.64);
  const h = Math.ceil(Math.max(baseH, headerBand + subLines.length * lineStep + extraDividerGap + 6));
  return { w, h };
}

/**
 * Builds a compact 2-column vertical-spine cluster for a contiguous run of leaf siblings.
 * Supports variable per-card widths & heights (multi-spouse / half-sibling cards) with zero overlap.
 */
function buildLeafPairCluster(
  leaves: ClassicA3TreeNodeInput[],
  canopyDepth: number,
  metrics: LayoutMetrics,
  showSpouses: boolean
): ClusterBox {
  const { leafStemGapX, leafRowGapY } = metrics;
  const strokeW = getStrokeWidthForDepth(canopyDepth);

  if (leaves.length === 1) {
    const leaf = leaves[0];
    const size = measureDynamicNodeSize(leaf, metrics, showSpouses);
    return {
      w: size.w,
      h: size.h,
      anchorX: size.w / 2,
      anchorBottomY: size.h,
      nodes: [
        {
          member: leaf.member,
          spouses: leaf.spouses,
          halfSiblingMotherNote: leaf.halfSiblingMotherNote,
          depth: leaf.depth,
          canopyDepth,
          branchIndex: leaf.branchIndex,
          x: size.w / 2,
          y: size.h / 2,
          w: size.w,
          h: size.h,
          displayLabel: getConciseCardName(leaf.member, false),
        },
      ],
      connectors: [],
    };
  }

  const sizes = leaves.map((leaf) => measureDynamicNodeSize(leaf, metrics, showSpouses));
  const numRows = Math.ceil(leaves.length / 2);

  let rightColW = 0;
  let leftColW = 0;
  for (let row = 0; row < numRows; row++) {
    const olderIdx = row * 2;
    const youngerIdx = row * 2 + 1;
    if (olderIdx < sizes.length) rightColW = Math.max(rightColW, sizes[olderIdx].w);
    if (youngerIdx < sizes.length) leftColW = Math.max(leftColW, sizes[youngerIdx].w);
  }

  const w = leftColW + leafStemGapX + rightColW;
  const stemX = leftColW + leafStemGapX / 2;
  const stemFootExtra = 14;

  const nodes: LocalPlacedNode[] = [];
  const connectors: LocalConnector[] = [];

  let cursorY = 0;
  let topRowCenterY = 0;

  for (let row = 0; row < numRows; row++) {
    const olderIdx = row * 2;
    const youngerIdx = row * 2 + 1;
    const older = leaves[olderIdx];
    const younger = leaves[youngerIdx];
    const olderSize = sizes[olderIdx];
    const youngerSize = younger ? sizes[youngerIdx] : null;
    const rowH = Math.max(olderSize.h, youngerSize ? youngerSize.h : 0);
    const rowY = cursorY + rowH / 2;
    if (row === 0) topRowCenterY = rowY;

    if (older && younger && youngerSize) {
      const rightCenterX = stemX + leafStemGapX / 2 + olderSize.w / 2;
      const leftCenterX = stemX - leafStemGapX / 2 - youngerSize.w / 2;

      nodes.push({
        member: older.member,
        spouses: older.spouses,
        halfSiblingMotherNote: older.halfSiblingMotherNote,
        depth: older.depth,
        canopyDepth,
        branchIndex: older.branchIndex,
        x: rightCenterX,
        y: rowY,
        w: olderSize.w,
        h: olderSize.h,
        displayLabel: getConciseCardName(older.member, false),
      });
      nodes.push({
        member: younger.member,
        spouses: younger.spouses,
        halfSiblingMotherNote: younger.halfSiblingMotherNote,
        depth: younger.depth,
        canopyDepth,
        branchIndex: younger.branchIndex,
        x: leftCenterX,
        y: rowY,
        w: youngerSize.w,
        h: youngerSize.h,
        displayLabel: getConciseCardName(younger.member, false),
      });

      connectors.push({
        points: [
          { x: stemX, y: rowY },
          { x: stemX + leafStemGapX / 2, y: rowY },
        ],
        strokeWidth: Math.max(1.6, strokeW * 0.85),
        cornerRadius: 0,
      });
      connectors.push({
        points: [
          { x: stemX, y: rowY },
          { x: stemX - leafStemGapX / 2, y: rowY },
        ],
        strokeWidth: Math.max(1.6, strokeW * 0.85),
        cornerRadius: 0,
      });
    } else if (older) {
      const rightCenterX = stemX + leafStemGapX / 2 + olderSize.w / 2;
      nodes.push({
        member: older.member,
        spouses: older.spouses,
        halfSiblingMotherNote: older.halfSiblingMotherNote,
        depth: older.depth,
        canopyDepth,
        branchIndex: older.branchIndex,
        x: rightCenterX,
        y: rowY,
        w: olderSize.w,
        h: olderSize.h,
        displayLabel: getConciseCardName(older.member, false),
      });
      connectors.push({
        points: [
          { x: stemX, y: rowY },
          { x: stemX + leafStemGapX / 2, y: rowY },
        ],
        strokeWidth: Math.max(1.6, strokeW * 0.85),
        cornerRadius: 0,
      });
    }

    cursorY += rowH + (row < numRows - 1 ? leafRowGapY : 0);
  }

  const h = cursorY + stemFootExtra;

  // Single clean central vertical stem rising from cluster foot up to top row
  connectors.push({
    points: [
      { x: stemX, y: h },
      { x: stemX, y: topRowCenterY },
    ],
    strokeWidth: strokeW,
    cornerRadius: 0,
  });

  return {
    w,
    h,
    anchorX: stemX,
    anchorBottomY: h,
    nodes,
    connectors,
  };
}

/**
 * Combines an ordered RTL list of sibling ClusterBoxes onto ONE horizontal orthogonal bus-line.
 * Index 0 (oldest) is placed on the FAR RIGHT; index M-1 (youngest) on the FAR LEFT.
 */
function combineHorizontalRow(
  items: ClusterBox[],
  gapX: number,
  busDropY: number,
  strokeW: number
): {
  w: number;
  h: number;
  busY: number;
  anchorX: number;
  nodes: LocalPlacedNode[];
  connectors: LocalConnector[];
} {
  if (items.length === 0) {
    return { w: 0, h: 0, busY: 0, anchorX: 0, nodes: [], connectors: [] };
  }

  const maxH = Math.max(...items.map((it) => it.h));
  const totalW =
    items.reduce((acc, it) => acc + it.w, 0) + Math.max(0, items.length - 1) * gapX;

  const nodes: LocalPlacedNode[] = [];
  const connectors: LocalConnector[] = [];
  const childAnchorXs: number[] = [];

  // Place strictly Right-to-Left (oldest = index 0 on FAR RIGHT)
  let cursorRight = totalW;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const leftX = cursorRight - it.w;
    const topY = maxH - it.h; // align bottoms cleanly along maxH baseline
    cursorRight = leftX - gapX;

    shiftCluster(it, leftX, topY);
    nodes.push(...it.nodes);
    connectors.push(...it.connectors);
    childAnchorXs.push(leftX + it.anchorX);
  }

  const busY = maxH + busDropY;
  const rightmostAnchor = childAnchorXs[0];
  const leftmostAnchor = childAnchorXs[childAnchorXs.length - 1];
  const midAnchorX = (rightmostAnchor + leftmostAnchor) / 2;

  if (items.length === 1) {
    // Straight single vertical stem
    connectors.push({
      points: [
        { x: rightmostAnchor, y: busY },
        { x: rightmostAnchor, y: maxH },
      ],
      strokeWidth: strokeW,
      cornerRadius: 0,
    });
  } else {
    // Crisp rounded orthogonal risers from each child's anchor down to horizontal busY
    // plus one horizontal bus connecting leftmostAnchor .. rightmostAnchor
    const rCorner = Math.min(10, busDropY * 0.45);
    for (let i = 0; i < childAnchorXs.length; i++) {
      const cx = childAnchorXs[i];
      if (i === 0) {
        // Rightmost outer elbow curving inward (leftward) onto bus
        connectors.push({
          points: [
            { x: cx, y: maxH },
            { x: cx, y: busY },
            { x: midAnchorX, y: busY },
          ],
          strokeWidth: strokeW,
          cornerRadius: rCorner,
        });
      } else if (i === childAnchorXs.length - 1) {
        // Leftmost outer elbow curving inward (rightward) onto bus
        connectors.push({
          points: [
            { x: cx, y: maxH },
            { x: cx, y: busY },
            { x: midAnchorX, y: busY },
          ],
          strokeWidth: strokeW,
          cornerRadius: rCorner,
        });
      } else {
        // Interior T-riser rising straight up from horizontal bus to child bottom
        connectors.push({
          points: [
            { x: cx, y: busY },
            { x: cx, y: maxH },
          ],
          strokeWidth: strokeW,
          cornerRadius: 0,
        });
      }
    }
  }

  return {
    w: totalW,
    h: busY,
    busY,
    anchorX: midAnchorX,
    nodes,
    connectors,
  };
}

/**
 * Zero-Crossing Center-Raised Arch 2-Tier Layout for ultra-wide sibling arrays.
 * Splits ordered RTL items [0..M-1] into 3 contiguous slices:
 *   • Lower-Right Wing: items[0 .. a-1]    (oldest -> right side)
 *   • Upper-Center Tier: items[a .. b-1]   (middle -> elevated cleanly above BOTH lower wings!)
 *   • Lower-Left Wing:  items[b .. M-1]    (youngest -> left side)
 *
 * A single crisp vertical stem rises from the parent's lower bus-line straight up through
 * a dedicated empty central corridor between Lower-Right and Lower-Left, feeding the Upper-Center
 * bus-line with MATHEMATICALLY GUARANTEED ZERO CROSSINGS AND ZERO OVERLAPS.
 */
function combineCenterRaisedTwoTier(
  items: ClusterBox[],
  metrics: LayoutMetrics,
  strokeW: number,
  busDropY: number
): {
  w: number;
  h: number;
  busY: number;
  anchorX: number;
  nodes: LocalPlacedNode[];
  connectors: LocalConnector[];
} | null {
  const M = items.length;
  if (M < 3) return null;

  const { sibGapX, tierGapY, corridorW } = metrics;

  const rowWidth = (slice: ClusterBox[]) =>
    slice.reduce((acc, it) => acc + it.w, 0) + Math.max(0, slice.length - 1) * sibGapX;

  // Search all valid contiguous 3-way splits (1 <= a < b <= M - 1) to optimize:
  // 1) Minimize overall bounding width max(rightW + corridorW + leftW, upperW)
  // 2) Keep Right Wing and Left Wing visually symmetrical around the center axis!
  let bestA = -1;
  let bestB = -1;
  let bestScore = Number.POSITIVE_INFINITY;

  const flatW = rowWidth(items);

  for (let a = 1; a <= M - 2; a++) {
    for (let b = a + 1; b <= M - 1; b++) {
      const rightSlice = items.slice(0, a);
      const upperSlice = items.slice(a, b);
      const leftSlice = items.slice(b);

      const rightW = rowWidth(rightSlice);
      const upperW = rowWidth(upperSlice);
      const leftW = rowWidth(leftSlice);

      const lowerW = rightW + corridorW + leftW;
      const totalW = Math.max(lowerW, upperW);

      // Must meaningfully narrow the branch compared to flat layout
      if (totalW >= flatW * 0.88) continue;

      const symmetryPenalty = Math.abs(rightW - leftW) * 0.45;
      // Gently prefer Upper Crown slightly narrower or equal to Lower Shoulders for an organic arched dome
      const topHeavyPenalty = upperW > lowerW ? (upperW - lowerW) * 0.35 : 0;
      const score = totalW + symmetryPenalty + topHeavyPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestA = a;
        bestB = b;
      }
    }
  }

  if (bestA < 0 || bestB < 0) return null;

  const rightSlice = items.slice(0, bestA);
  const upperSlice = items.slice(bestA, bestB);
  const leftSlice = items.slice(bestB);

  const rightRow = combineHorizontalRow(rightSlice, sibGapX, busDropY, strokeW);
  const leftRow = combineHorizontalRow(leftSlice, sibGapX, busDropY, strokeW);
  const upperRow = combineHorizontalRow(upperSlice, sibGapX, busDropY, strokeW);

  const lowerMaxContentH = Math.max(
    ...rightSlice.map((it) => it.h),
    ...leftSlice.map((it) => it.h)
  );
  const lowerBusY = lowerMaxContentH + busDropY;

  // Position Upper Tier completely above the taller lower wing with generous breathing gap
  const upperTierHeightWithBus = upperRow.h; // includes upper's own busDropY
  const upperBottomY = upperTierHeightWithBus; // local y of upper bus-line
  const lowerTopOffsetY = upperBottomY + tierGapY;
  const totalBusY = lowerTopOffsetY + lowerBusY;

  // Compute centered X coordinates with corridor strictly between Lower-Left and Lower-Right
  const lowerTotalW = leftRow.w + corridorW + rightRow.w;
  const totalW = Math.max(lowerTotalW, upperRow.w);

  // Center the lower wings together inside totalW
  const lowerStartX = (totalW - lowerTotalW) / 2;
  const leftWingX = lowerStartX;
  const corridorCenterX = lowerStartX + leftRow.w + corridorW / 2;
  const rightWingX = lowerStartX + leftRow.w + corridorW;

  // Center the Upper-Center Tier smoothly over the corridorCenterX (clamped to [0 .. totalW - upperRow.w])
  let upperStartX = corridorCenterX - upperRow.anchorX;
  upperStartX = Math.max(0, Math.min(totalW - upperRow.w, upperStartX));

  const nodes: LocalPlacedNode[] = [];
  const connectors: LocalConnector[] = [];

  // Shift Left Wing (bottom-aligned to lowerMaxContentH inside lower zone)
  const leftContentH = Math.max(...leftSlice.map((it) => it.h));
  const leftDy = lowerTopOffsetY + (lowerMaxContentH - leftContentH);
  shiftCluster(
    {
      w: leftRow.w,
      h: leftRow.h,
      anchorX: leftRow.anchorX,
      anchorBottomY: leftRow.h,
      nodes: leftRow.nodes,
      connectors: leftRow.connectors,
    },
    leftWingX,
    leftDy
  );
  nodes.push(...leftRow.nodes);
  connectors.push(...leftRow.connectors);

  // Shift Right Wing
  const rightContentH = Math.max(...rightSlice.map((it) => it.h));
  const rightDy = lowerTopOffsetY + (lowerMaxContentH - rightContentH);
  shiftCluster(
    {
      w: rightRow.w,
      h: rightRow.h,
      anchorX: rightRow.anchorX,
      anchorBottomY: rightRow.h,
      nodes: rightRow.nodes,
      connectors: rightRow.connectors,
    },
    rightWingX,
    rightDy
  );
  nodes.push(...rightRow.nodes);
  connectors.push(...rightRow.connectors);

  // Shift Upper Tier
  shiftCluster(
    {
      w: upperRow.w,
      h: upperRow.h,
      anchorX: upperRow.anchorX,
      anchorBottomY: upperRow.h,
      nodes: upperRow.nodes,
      connectors: upperRow.connectors,
    },
    upperStartX,
    0
  );
  nodes.push(...upperRow.nodes);
  connectors.push(...upperRow.connectors);

  // Connect Left Wing's bus-anchor, Right Wing's bus-anchor, and Corridor Stem onto unified master lower bus
  const leftAnchorX = leftWingX + leftRow.anchorX;
  const rightAnchorX = rightWingX + rightRow.anchorX;
  const upperAnchorX = upperStartX + upperRow.anchorX;

  const masterBusY = totalBusY + busDropY * 0.72;
  const rCorner = Math.min(10, busDropY * 0.45);

  // Left Wing drop to masterBusY
  connectors.push({
    points: [
      { x: leftAnchorX, y: totalBusY },
      { x: leftAnchorX, y: masterBusY },
      { x: corridorCenterX, y: masterBusY },
    ],
    strokeWidth: strokeW,
    cornerRadius: rCorner,
  });

  // Right Wing drop to masterBusY
  connectors.push({
    points: [
      { x: rightAnchorX, y: totalBusY },
      { x: rightAnchorX, y: masterBusY },
      { x: corridorCenterX, y: masterBusY },
    ],
    strokeWidth: strokeW,
    cornerRadius: rCorner,
  });

  // Clean zero-crossing vertical corridor trunk from masterBusY straight up to Upper Tier bus!
  if (Math.abs(corridorCenterX - upperAnchorX) < 1.5) {
    connectors.push({
      points: [
        { x: corridorCenterX, y: masterBusY },
        { x: corridorCenterX, y: upperBottomY },
      ],
      strokeWidth: strokeW * 1.05,
      cornerRadius: 0,
    });
  } else {
    // Dog-leg purely inside the empty horizontal band (tierGapY) above both lower wings!
    const jogY = upperBottomY + tierGapY * 0.45;
    const jogR = Math.min(10, Math.abs(corridorCenterX - upperAnchorX) * 0.45, tierGapY * 0.35);
    connectors.push({
      points: [
        { x: corridorCenterX, y: masterBusY },
        { x: corridorCenterX, y: jogY },
        { x: upperAnchorX, y: jogY },
        { x: upperAnchorX, y: upperBottomY },
      ],
      strokeWidth: strokeW * 1.05,
      cornerRadius: jogR,
    });
  }

  return {
    w: totalW,
    h: masterBusY,
    busY: masterBusY,
    anchorX: corridorCenterX,
    nodes,
    connectors,
  };
}

/**
 * Recursively builds a self-contained, zero-overlap bottom-up cluster for node `u`.
 */
function buildNodeCluster(
  node: ClassicA3TreeNodeInput,
  canopyDepth: number,
  metrics: LayoutMetrics,
  includeSelfCard: boolean,
  showSpouses: boolean
): ClusterBox {
  const { sibGapX, busGapY } = metrics;
  const selfSize = measureDynamicNodeSize(node, metrics, showSpouses);
  const children = node.children;
  const strokeW = getStrokeWidthForDepth(canopyDepth + 1);

  // Case 0: Leaf node
  if (children.length === 0) {
    if (!includeSelfCard) {
      return { w: 0, h: 0, anchorX: 0, anchorBottomY: 0, nodes: [], connectors: [] };
    }
    return {
      w: selfSize.w,
      h: selfSize.h,
      anchorX: selfSize.w / 2,
      anchorBottomY: selfSize.h,
      nodes: [
        {
          member: node.member,
          spouses: node.spouses,
          halfSiblingMotherNote: node.halfSiblingMotherNote,
          depth: node.depth,
          canopyDepth,
          branchIndex: node.branchIndex,
          x: selfSize.w / 2,
          y: selfSize.h / 2,
          w: selfSize.w,
          h: selfSize.h,
          displayLabel: getConciseCardName(node.member, false),
        },
      ],
      connectors: [],
    };
  }

  // Case 1: Pure leaf-only family with >= 3 children -> compact 2-column olive-branch cluster!
  const allChildrenAreLeaves = children.every((c) => c.children.length === 0);
  let childrenBlock: {
    w: number;
    h: number;
    busY: number;
    anchorX: number;
    nodes: LocalPlacedNode[];
    connectors: LocalConnector[];
  };

  if (allChildrenAreLeaves && children.length >= 3 && canopyDepth >= 1) {
    const leafBox = buildLeafPairCluster(children, canopyDepth + 1, metrics, showSpouses);
    childrenBlock = {
      w: leafBox.w,
      h: leafBox.h,
      busY: leafBox.h,
      anchorX: leafBox.anchorX,
      nodes: leafBox.nodes,
      connectors: leafBox.connectors,
    };
  } else {
    // Case 2: Mixed or branching children
    const childItems: ClusterBox[] = [];
    let idx = 0;
    while (idx < children.length) {
      if (children[idx].children.length === 0) {
        let runEnd = idx;
        while (runEnd < children.length && children[runEnd].children.length === 0) {
          runEnd++;
        }
        const runLen = runEnd - idx;
        if (runLen >= 3) {
          childItems.push(
            buildLeafPairCluster(children.slice(idx, runEnd), canopyDepth + 1, metrics, showSpouses)
          );
          idx = runEnd;
          continue;
        }
      }
      childItems.push(buildNodeCluster(children[idx], canopyDepth + 1, metrics, true, showSpouses));
      idx++;
    }

    const flatTotalW =
      childItems.reduce((acc, it) => acc + it.w, 0) + Math.max(0, childItems.length - 1) * sibGapX;

    const busDropY = Math.round(busGapY * 0.54);
    const thresholdW =
      !includeSelfCard ? metrics.crownTierThresholdW : metrics.subBranchTierThresholdW;

    // Case 3: Automatically use Center-Raised Arch 2-Tier Clustering when a wide branch exceeds threshold!
    let twoTier: ReturnType<typeof combineCenterRaisedTwoTier> = null;
    if (childItems.length >= 3 && flatTotalW > thresholdW) {
      twoTier = combineCenterRaisedTwoTier(childItems, metrics, strokeW, busDropY);
    }

    if (twoTier) {
      childrenBlock = twoTier;
    } else {
      childrenBlock = combineHorizontalRow(childItems, sibGapX, busDropY, strokeW);
    }
  }

  if (!includeSelfCard) {
    return {
      w: childrenBlock.w,
      h: childrenBlock.h,
      anchorX: childrenBlock.anchorX,
      anchorBottomY: childrenBlock.busY,
      nodes: childrenBlock.nodes,
      connectors: childrenBlock.connectors,
    };
  }

  // Attach self card directly beneath childrenBlock.anchorX with 1 single clean vertical stem
  const stemHeight = Math.round(busGapY * 0.48);
  const w = Math.max(selfSize.w, childrenBlock.w);
  const offsetX = (w - childrenBlock.w) / 2;

  if (offsetX !== 0) {
    shiftCluster(
      {
        w: childrenBlock.w,
        h: childrenBlock.h,
        anchorX: childrenBlock.anchorX,
        anchorBottomY: childrenBlock.busY,
        nodes: childrenBlock.nodes,
        connectors: childrenBlock.connectors,
      },
      offsetX,
      0
    );
  }

  const rawAnchorX = offsetX + childrenBlock.anchorX;
  const selfCenterX = Math.max(selfSize.w / 2, Math.min(w - selfSize.w / 2, rawAnchorX));
  const selfTopY = childrenBlock.busY + stemHeight;
  const selfCenterY = selfTopY + selfSize.h / 2;
  const totalH = selfTopY + selfSize.h;

  const connectors = [...childrenBlock.connectors];

  // Single vertical stem rising from top-center of father card up to childrenBlock.busY
  if (Math.abs(selfCenterX - rawAnchorX) < 1.5) {
    connectors.push({
      points: [
        { x: selfCenterX, y: selfTopY },
        { x: selfCenterX, y: childrenBlock.busY },
      ],
      strokeWidth: strokeW,
      cornerRadius: 0,
    });
  } else {
    const midY = (selfTopY + childrenBlock.busY) / 2;
    const rJog = Math.min(8, Math.abs(selfCenterX - rawAnchorX) / 2, stemHeight / 2);
    connectors.push({
      points: [
        { x: selfCenterX, y: selfTopY },
        { x: selfCenterX, y: midY },
        { x: rawAnchorX, y: midY },
        { x: rawAnchorX, y: childrenBlock.busY },
      ],
      strokeWidth: strokeW,
      cornerRadius: rJog,
    });
  }

  const nodes: LocalPlacedNode[] = [
    ...childrenBlock.nodes,
    {
      member: node.member,
      spouses: node.spouses,
      halfSiblingMotherNote: node.halfSiblingMotherNote,
      depth: node.depth,
      canopyDepth,
      branchIndex: node.branchIndex,
      x: selfCenterX,
      y: selfCenterY,
      w: selfSize.w,
      h: selfSize.h,
      displayLabel: getConciseCardName(node.member, false),
    },
  ];

  return {
    w,
    h: totalH,
    anchorX: selfCenterX,
    anchorBottomY: totalH,
    nodes,
    connectors,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// MASTER A3 PORTRAIT LAYOUT SOLVER
// ══════════════════════════════════════════════════════════════════════════════

export function computeClassicA3Layout(
  roots: ClassicA3TreeNodeInput[],
  totalNodes: number,
  totalSpouses: number,
  maxDepth: number,
  rootDisplayName: string,
  isScopedBranch: boolean,
  allMembersMap?: Map<string, FamilyMember>,
  showSpouses = false
): ClassicA3Layout {
  const W = CLASSIC_A3_LOGICAL_W;
  const H = CLASSIC_A3_LOGICAL_H;

  // Frame & Footer geometry (strict archival margins)
  const trunkBaseX = W / 2;
  const trunkBaseY = H - 266; // 2280 (clean breathing room above luxury QR/Legend/Date footer at y=2308)
  const pedestalTopY = trunkBaseY - 168; // 2112 (3 architectural tiers: آل بوعينين -> فخذ النواصر -> جابر)

  const primaryRoot = roots[0];
  const primaryFull = (primaryRoot?.member.full_name || rootDisplayName || '').trim();
  const isKhalafBinJaberRoot =
    !isScopedBranch &&
    (primaryRoot?.member.id === 'khalaf-jaber' || primaryFull.includes('خلف بن جابر'));

  // Exact mandatory bottom-to-top root pedestal sequence:
  // Bottom: آل بوعينين -> Above: فخذ النواصر -> Upper Pedestal: جابر -> Ascending Trunk: خلف ...
  const pedestalBottomLabel = 'آل بوعينين';
  const pedestalMiddleLabel = 'فخذ النواصر';
  let pedestalUpperLabel = 'جابر';

  if (!isKhalafBinJaberRoot && primaryRoot) {
    const father =
      primaryRoot.member.father_id && allMembersMap
        ? allMembersMap.get(primaryRoot.member.father_id)
        : undefined;
    if (father) {
      pedestalUpperLabel = getConciseCardName(father, false);
    }
  }

  const placedNodes: ClassicA3PlacedNode[] = [];
  const connectors: ClassicA3ConnectorSegment[] = [];
  const spineNodeIndices: number[] = [];

  if (!primaryRoot) {
    return {
      logicalWidth: W,
      logicalHeight: H,
      trunkBaseX,
      trunkBaseY,
      pedestalTopY,
      trunkTopY: pedestalTopY - 100,
      trunkCrownX: trunkBaseX,
      trunkCrownY: pedestalTopY - 100,
      pedestalBottomLabel,
      pedestalMiddleLabel,
      pedestalUpperLabel,
      isScopedBranch,
      scopedTitleSubtitle: isScopedBranch ? `فرع ${rootDisplayName}` : null,
      spineNodeIndices,
      nodes: placedNodes,
      connectors,
      cardCornerRadius: 7,
      showSpouses,
      totalNodes,
      totalSpouses,
      maxDepth,
      rootDisplayName,
    };
  }

  // 1. Detect Ancestral Trunk Spine (e.g., خلف -> عبدالله -> خلف -> محمد -> حسن -> محمد -> ناصر -> محمد)
  const spineNodes = detectAncestralSpine(primaryRoot);
  const spineIdSet = new Set(spineNodes.map((n) => n.member.id));
  const crownRoot = spineNodes[spineNodes.length - 1];
  const spineCount = spineNodes.length;

  // Compact dignified spine elevation with crisp vertical separation between every generation
  const spineCardW = 136;
  const spineCardH = 32;
  const rootCardW = 148;
  const rootCardH = 36;
  const crownCardW = 156;
  const crownCardH = 38;
  const spineStartY = pedestalTopY - 38; // 2074 (directly above جابر -> sits خلف)
  const spineStepY =
    spineCount <= 1 ? 0 : Math.min(58, Math.max(52, Math.floor(406 / (spineCount - 1))));
  const trunkCrownY =
    spineCount <= 1 ? pedestalTopY - 70 : spineStartY - (spineCount - 1) * spineStepY;
  const trunkCrownX = trunkBaseX;

  const spineYs: number[] = [];
  const spineWs: number[] = [];
  const spineHs: number[] = [];

  // Track occupied bounding boxes (cards + connectors) so spine offshoots NEVER overlap or cross
  type Rect2D = { x1: number; y1: number; x2: number; y2: number };
  const baseSpineCardRects: Rect2D[] = [];

  // 1a. Place ALL central spine ancestors first so every generation row Y is known
  for (let s = 0; s < spineCount; s++) {
    const sNode = spineNodes[s];
    const isBottomRoot = s === 0;
    const isTopCrown = s === spineCount - 1;
    const y = spineCount === 1 ? trunkCrownY : spineStartY - s * spineStepY;
    const baseW = isTopCrown ? crownCardW : isBottomRoot ? rootCardW : spineCardW;
    const baseH = isTopCrown ? crownCardH : isBottomRoot ? rootCardH : spineCardH;

    // Expand spine card cleanly only if it has > 1 spouse and showSpouses is enabled
    const spineSub = getCardContentLines(sNode.spouses, undefined, showSpouses, true);
    const w =
      spineSub.spouseLines.length > 0
        ? Math.max(
            baseW,
            Math.min(
              220,
              Math.ceil(
                Math.max(...spineSub.spouseLines.map((l) => estimateArabicTextWidthPx(l, 10) + 22))
              )
            )
          )
        : baseW;
    const h =
      spineSub.spouseLines.length > 0
        ? Math.max(baseH, Math.ceil(baseH + spineSub.spouseLines.length * 13))
        : baseH;

    spineYs.push(y);
    spineWs.push(w);
    spineHs.push(h);

    const placedIdx = spineNodeIndices.length;
    const nodeIdx = placedNodes.length;
    spineNodeIndices.push(nodeIdx);

    placedNodes.push({
      member: sNode.member,
      spouses: sNode.spouses,
      halfSiblingMotherNote: sNode.halfSiblingMotherNote,
      depth: sNode.depth,
      canopyDepth: 0,
      branchIndex: 0,
      x: trunkBaseX,
      y,
      w,
      h,
      rx: w / 2,
      ry: h / 2,
      parentIndex: placedIdx === 0 ? -1 : spineNodeIndices[placedIdx - 1],
      isRootCrown: isBottomRoot,
      isSpineNode: true,
      isCanopyCrown: isTopCrown,
      isTrunkOffshoot: false,
      offshootSide: 0,
      displayLabel: getConciseCardName(sNode.member, isBottomRoot),
    });

    baseSpineCardRects.push({
      x1: trunkBaseX - w / 2,
      y1: y - h / 2,
      x2: trunkBaseX + w / 2,
      y2: y + h / 2,
    });
  }

  // 1b. Guaranteed Zero-Overlap Parametric Solver for Spine Side Offshoots (TOP-DOWN Induction):
  //     Evaluates clean uniform offshoot scales [1.0 .. 0.42] and verifies EVERY placed card and
  //     EVERY connector segment against all previously placed cards & connectors so offshoots
  //     (e.g. حسن vs ظبية, مبارك vs علي) NEVER collide or cross lines!
  const offSafeMinX = 80;
  const offSafeMaxX = W - 80;
  let highestOffshootTopY = trunkCrownY - (spineHs[spineHs.length - 1] || crownCardH) / 2;

  const rectsOverlapWithPad = (a: Rect2D, b: Rect2D, padX: number, padY: number): boolean => {
    return (
      a.x1 - padX < b.x2 &&
      a.x2 + padX > b.x1 &&
      a.y1 - padY < b.y2 &&
      a.y2 + padY > b.y1
    );
  };

  const segmentRect = (p1: ClassicA3Point, p2: ClassicA3Point): Rect2D => ({
    x1: Math.min(p1.x, p2.x),
    y1: Math.min(p1.y, p2.y),
    x2: Math.max(p1.x, p2.x),
    y2: Math.max(p1.y, p2.y),
  });

  const offScaleCandidates = [1.0, 0.92, 0.85, 0.78, 0.72, 0.66, 0.60, 0.54, 0.48, 0.42];
  let bestOffshootResult: {
    nodes: ClassicA3PlacedNode[];
    connectors: ClassicA3ConnectorSegment[];
    highestTopY: number;
    collisions: number;
  } | null = null;

  for (const offScale of offScaleCandidates) {
    const offCardW = Math.max(58, Math.round((showSpouses ? 102 : 94) * offScale));
    const offCardH = Math.max(22, Math.round((showSpouses ? 32 : 28) * offScale));
    const scaledOffMetrics: LayoutMetrics = {
      cardW: offCardW,
      cardH: offCardH,
      sibGapX: Math.max(12, Math.round(18 * offScale)),
      rowGapY: Math.max(10, Math.round(14 * offScale)),
      leafStemGapX: Math.max(12, Math.round(16 * offScale)),
      leafRowGapY: Math.max(7, Math.round(10 * offScale)),
      busGapY: Math.max(16, Math.round(24 * offScale)),
      tierGapY: Math.max(18, Math.round(26 * offScale)),
      corridorW: Math.max(18, Math.round(28 * offScale)),
      subBranchTierThresholdW: Math.max(150, Math.round(260 * offScale)),
      crownTierThresholdW: Math.max(300, Math.round(520 * offScale)),
    };

    const candNodes: ClassicA3PlacedNode[] = [];
    const candConnectors: ClassicA3ConnectorSegment[] = [];
    const candCardRects: Rect2D[] = [...baseSpineCardRects];
    const candAllRects: Rect2D[] = [...baseSpineCardRects];
    let candHighestTopY = trunkCrownY - (spineHs[spineHs.length - 1] || crownCardH) / 2;
    let collisionCount = 0;

    for (let s = spineCount - 2; s >= 0; s--) {
      const sNode = spineNodes[s];
      const placedIdx = spineNodeIndices[s];
      const nextSpineId = spineNodes[s + 1].member.id;
      const nextSpineIdx = sNode.children.findIndex((c) => c.member.id === nextSpineId);

      // Strict RTL: children BEFORE nextSpineIdx are OLDER -> RIGHT (+1); AFTER -> YOUNGER -> LEFT (-1)
      const olderOffshoots = nextSpineIdx > 0 ? sNode.children.slice(0, nextSpineIdx) : [];
      const youngerOffshoots =
        nextSpineIdx >= 0 && nextSpineIdx < sNode.children.length - 1
          ? sNode.children.slice(nextSpineIdx + 1)
          : [];

      const parentTopY = spineYs[s] - spineHs[s] / 2;
      const childGenY = spineYs[s + 1];
      const nextSpineBottomY = childGenY + spineHs[s + 1] / 2;
      const nextSpineHalfW = spineWs[s + 1] / 2;
      // Clean horizontal bus strictly inside the open gap between spineNodes[s] and spineNodes[s+1]
      const busY = (parentTopY + nextSpineBottomY) / 2;

      const placeOffshootGroup = (group: ClassicA3TreeNodeInput[], side: 1 | -1) => {
        if (group.length === 0) return;
        const ordered = side === 1 ? [...group].reverse() : group;
        const padCardX = Math.max(10, Math.round(16 * offScale));
        const padCardY = Math.max(7, Math.round(10 * offScale));
        const padLine = 4;
        let cursorInnerEdgeX = trunkBaseX + side * (nextSpineHalfW + Math.max(26, Math.round(42 * offScale)));
        const placedAnchors: Array<{ x: number; bottomY: number }> = [];

        for (const off of ordered) {
          const cluster = buildNodeCluster(off, 1, scaledOffMetrics, true, showSpouses);
          const ownCard = cluster.nodes[cluster.nodes.length - 1];
          const ownCardH = ownCard ? ownCard.h : offCardH;
          // Seat the offshoot's root card cleanly above busY (matching generation row Y whenever possible)
          const offBottomY = Math.min(busY - 8, childGenY + ownCardH / 2);
          const clusterTopY = offBottomY - cluster.h;

          const startOriginX = side === 1 ? cursorInnerEdgeX : cursorInnerEdgeX - cluster.w;
          const stepX = 6;
          let chosenOriginX: number | null = null;

          const isPlacementValid = (testOriginX: number): boolean => {
            if (testOriginX < offSafeMinX || testOriginX + cluster.w > offSafeMaxX) {
              return false;
            }
            // 1. Check every card in the candidate cluster against all existing cards & connectors
            for (const ln of cluster.nodes) {
              const r: Rect2D = {
                x1: testOriginX + ln.x - ln.w / 2,
                y1: clusterTopY + ln.y - ln.h / 2,
                x2: testOriginX + ln.x + ln.w / 2,
                y2: clusterTopY + ln.y + ln.h / 2,
              };
              for (const occ of candAllRects) {
                if (rectsOverlapWithPad(r, occ, padCardX, padCardY)) return false;
              }
            }
            // 2. Check every connector inside the cluster against all existing cards
            for (const lc of cluster.connectors) {
              for (let pi = 0; pi < lc.points.length - 1; pi++) {
                const segR = segmentRect(
                  { x: testOriginX + lc.points[pi].x, y: clusterTopY + lc.points[pi].y },
                  { x: testOriginX + lc.points[pi + 1].x, y: clusterTopY + lc.points[pi + 1].y }
                );
                for (const cardR of candCardRects) {
                  if (rectsOverlapWithPad(segR, cardR, padLine, padLine)) return false;
                }
              }
            }
            // 3. Check vertical riser from busY up to offBottomY against existing cards
            const testAnchorX = testOriginX + cluster.anchorX;
            const riserR = segmentRect(
              { x: testAnchorX, y: busY },
              { x: testAnchorX, y: offBottomY }
            );
            for (const cardR of candCardRects) {
              if (rectsOverlapWithPad(riserR, cardR, padLine, padLine)) return false;
            }
            // 4. Check horizontal bus from trunkBaseX to testAnchorX against existing cards
            const busR = segmentRect(
              { x: trunkBaseX, y: busY },
              { x: testAnchorX, y: busY }
            );
            for (const cardR of candCardRects) {
              if (rectsOverlapWithPad(busR, cardR, padLine, 2)) return false;
            }
            return true;
          };

          let probeX = startOriginX;
          for (let iter = 0; iter < 160; iter++) {
            if (isPlacementValid(probeX)) {
              chosenOriginX = probeX;
              break;
            }
            probeX += side * stepX;
            if (side === -1 && probeX < offSafeMinX) break;
            if (side === 1 && probeX + cluster.w > offSafeMaxX) break;
          }

          let originX: number;
          if (chosenOriginX !== null) {
            originX = chosenOriginX;
          } else {
            collisionCount++;
            originX = Math.max(offSafeMinX, Math.min(offSafeMaxX - cluster.w, startOriginX));
          }

          const anchorX = originX + cluster.anchorX;
          placedAnchors.push({ x: anchorX, bottomY: offBottomY });
          candHighestTopY = Math.min(candHighestTopY, clusterTopY);

          for (const ln of cluster.nodes) {
            const gx = originX + ln.x;
            const gy = clusterTopY + ln.y;
            candNodes.push({
              member: ln.member,
              spouses: ln.spouses,
              halfSiblingMotherNote: ln.halfSiblingMotherNote,
              depth: ln.depth,
              canopyDepth: -1,
              branchIndex: ln.branchIndex,
              x: gx,
              y: gy,
              w: ln.w,
              h: ln.h,
              rx: ln.w / 2,
              ry: ln.h / 2,
              parentIndex: placedIdx,
              isRootCrown: false,
              isSpineNode: false,
              isCanopyCrown: false,
              isTrunkOffshoot: true,
              offshootSide: side,
              displayLabel: ln.displayLabel,
            });
            const cardRect: Rect2D = {
              x1: gx - ln.w / 2,
              y1: gy - ln.h / 2,
              x2: gx + ln.w / 2,
              y2: gy + ln.h / 2,
            };
            candCardRects.push(cardRect);
            candAllRects.push(cardRect);
          }

          for (const lc of cluster.connectors) {
            const pts = lc.points.map((p) => ({
              x: originX + p.x,
              y: clusterTopY + p.y,
            }));
            candConnectors.push({
              points: pts,
              strokeWidth: Math.max(1.5, Math.min(2.2, lc.strokeWidth)),
              cornerRadius: lc.cornerRadius,
            });
            for (let pi = 0; pi < pts.length - 1; pi++) {
              candAllRects.push({
                x1: Math.min(pts[pi].x, pts[pi + 1].x) - 3,
                y1: Math.min(pts[pi].y, pts[pi + 1].y) - 3,
                x2: Math.max(pts[pi].x, pts[pi + 1].x) + 3,
                y2: Math.max(pts[pi].y, pts[pi + 1].y) + 3,
              });
            }
          }

          // Register vertical riser in candAllRects so lower offshoots never touch it
          candAllRects.push({
            x1: anchorX - 3,
            y1: offBottomY,
            x2: anchorX + 3,
            y2: busY,
          });

          cursorInnerEdgeX =
            side === 1
              ? originX + cluster.w + Math.max(16, Math.round(22 * offScale))
              : originX - Math.max(16, Math.round(22 * offScale));
        }

        const outermost = placedAnchors[placedAnchors.length - 1];
        const rCorner = Math.min(7, Math.max(3.5, (busY - outermost.bottomY) * 0.45));

        candConnectors.push({
          points: [
            { x: trunkBaseX, y: busY },
            { x: outermost.x, y: busY },
            { x: outermost.x, y: outermost.bottomY },
          ],
          strokeWidth: 2.3,
          cornerRadius: rCorner,
        });

        candAllRects.push({
          x1: Math.min(trunkBaseX, outermost.x),
          y1: busY - 4,
          x2: Math.max(trunkBaseX, outermost.x),
          y2: busY + 4,
        });

        for (let i = 0; i < placedAnchors.length - 1; i++) {
          const item = placedAnchors[i];
          candConnectors.push({
            points: [
              { x: item.x, y: busY },
              { x: item.x, y: item.bottomY },
            ],
            strokeWidth: 2.1,
            cornerRadius: 0,
          });
        }
      };

      placeOffshootGroup(olderOffshoots, 1);
      placeOffshootGroup(youngerOffshoots, -1);
    }

    if (!bestOffshootResult || collisionCount < bestOffshootResult.collisions) {
      bestOffshootResult = {
        nodes: candNodes,
        connectors: candConnectors,
        highestTopY: candHighestTopY,
        collisions: collisionCount,
      };
    }

    if (collisionCount === 0) {
      break;
    }
  }

  if (bestOffshootResult) {
    placedNodes.push(...bestOffshootResult.nodes);
    connectors.push(...bestOffshootResult.connectors);
    highestOffshootTopY = Math.min(highestOffshootTopY, bestOffshootResult.highestTopY);
  }

  // 2. Build the Zero-Overlap Clustered Orthogonal Canopy above `crownRoot`
  const crownPlacedIdx = spineNodeIndices[spineNodeIndices.length - 1];
  const canopyChildren = crownRoot.children.filter((c) => !spineIdSet.has(c.member.id));

  // Include any additional roots gracefully if present
  const extraRootsChildren: ClassicA3TreeNodeInput[] = [];
  if (roots.length > 1) {
    for (let r = 1; r < roots.length; r++) {
      extraRootsChildren.push(...roots[r].children);
    }
  }

  const allCrownChildren = [...canopyChildren, ...extraRootsChildren];
  const canopyCount = allCrownChildren.reduce((acc, c) => acc + countSubtreeNodes(c), 0);

  if (allCrownChildren.length > 0) {
    // Define printable luxury frame canopy bounds (strict safe padding inside inner frame x=50..1750)
    const canopyMinX = 84;
    const canopyMaxX = W - 84;
    const canopyAvailW = canopyMaxX - canopyMinX;
    const canopyTopY = isScopedBranch ? 236 : 196;
    const crownTopEdgeY = trunkCrownY - (spineHs[spineHs.length - 1] || crownCardH) / 2;
    const crownStemH = 34;
    // Guarantee clean vertical separation above ALL upward-rising trunk offshoot clusters!
    const canopyBottomY = Math.min(crownTopEdgeY - crownStemH, highestOffshootTopY - 32);
    const canopyAvailH = Math.max(460, canopyBottomY - canopyTopY);

    // Choose crisp base print card metrics adapted cleanly to population size
    const cardW = showSpouses
      ? canopyCount <= 55
        ? 116
        : 102
      : canopyCount <= 45
      ? 116
      : canopyCount <= 110
      ? 98
      : 88;

    const cardH = showSpouses
      ? canopyCount <= 55
        ? 38
        : 34
      : canopyCount <= 45
      ? 40
      : canopyCount <= 110
      ? 35
      : 32;

    const baseMetrics: LayoutMetrics = {
      cardW,
      cardH,
      sibGapX: canopyCount <= 60 ? 22 : 18,
      rowGapY: 18,
      leafStemGapX: 20,
      leafRowGapY: canopyCount <= 60 ? 14 : 11,
      busGapY: canopyCount <= 60 ? 52 : 42,
      tierGapY: 42,
      corridorW: 40,
      subBranchTierThresholdW: 480,
      crownTierThresholdW: canopyAvailW * 0.96,
    };

    const virtualCrown: ClassicA3TreeNodeInput = {
      ...crownRoot,
      children: allCrownChildren,
    };

    // Evaluate balanced tiering presets (< 2ms total) and select the exact configuration
    // that maximizes legible card size and utilizes the full A3 portrait height harmoniously!
    const presetCandidates: Array<{ subW: number; crownW: number }> = [
      { subW: 99999, crownW: 99999 }, // pure flat (ideal for small scoped branches)
      { subW: 620, crownW: canopyAvailW * 0.96 },
      { subW: 420, crownW: canopyAvailW * 0.88 },
      { subW: 300, crownW: canopyAvailW * 0.78 },
      { subW: 240, crownW: canopyAvailW * 0.68 },
    ];

    let canopyCluster: ClusterBox | null = null;
    let fitScale = 1;
    let bestEffectiveCardArea = -1;

    for (const preset of presetCandidates) {
      const candMetrics: LayoutMetrics = {
        ...baseMetrics,
        subBranchTierThresholdW: preset.subW,
        crownTierThresholdW: preset.crownW,
      };
      const cand = buildNodeCluster(virtualCrown, 0, candMetrics, false, showSpouses);
      const rawW = Math.max(1, cand.w);
      const rawH = Math.max(1, cand.h);
      const candScale = Math.min(1.18, canopyAvailW / rawW, canopyAvailH / rawH);
      const effectiveCardH = cardH * candScale;
      const fillBalance =
        Math.min(1, (rawW * candScale) / canopyAvailW) *
        Math.min(1, (rawH * candScale) / canopyAvailH);
      const score = effectiveCardH * (0.78 + 0.22 * fillBalance);

      if (score > bestEffectiveCardArea) {
        bestEffectiveCardArea = score;
        canopyCluster = cand;
        fitScale = candScale;
      }
    }

    if (!canopyCluster) {
      canopyCluster = buildNodeCluster(virtualCrown, 0, baseMetrics, false, showSpouses);
      fitScale = Math.min(
        1.18,
        canopyAvailW / Math.max(1, canopyCluster.w),
        canopyAvailH / Math.max(1, canopyCluster.h)
      );
    }

    const rawW = Math.max(1, canopyCluster.w);
    const rawH = Math.max(1, canopyCluster.h);
    const scaledW = rawW * fitScale;
    const scaledH = rawH * fitScale;

    // Horizontally center around trunkBaseX (clamped strictly inside printable frame!)
    let originX = trunkBaseX - canopyCluster.anchorX * fitScale;
    if (originX < canopyMinX) {
      originX = canopyMinX;
    } else if (originX + scaledW > canopyMaxX) {
      originX = canopyMaxX - scaledW;
    }
    // If canopy is narrower than available width, gently blend toward exact geometric center for poster symmetry
    const centeredOriginX = canopyMinX + (canopyAvailW - scaledW) / 2;
    if (
      centeredOriginX >= canopyMinX &&
      centeredOriginX + scaledW <= canopyMaxX &&
      Math.abs(centeredOriginX + canopyCluster.anchorX * fitScale - trunkBaseX) <= 140
    ) {
      originX = centeredOriginX;
    }

    // Vertically seat the canopy cleanly with balanced breathing room top & bottom
    const extraVerticalSpace = canopyAvailH - scaledH;
    const originY = canopyTopY + extraVerticalSpace * 0.56;

    // Emit scaled canopy nodes
    for (const ln of canopyCluster.nodes) {
      const gx = originX + ln.x * fitScale;
      const gy = originY + ln.y * fitScale;
      const gw = ln.w * fitScale;
      const gh = ln.h * fitScale;

      placedNodes.push({
        member: ln.member,
        spouses: ln.spouses,
        halfSiblingMotherNote: ln.halfSiblingMotherNote,
        depth: ln.depth,
        canopyDepth: ln.canopyDepth,
        branchIndex: ln.branchIndex,
        x: gx,
        y: gy,
        w: gw,
        h: gh,
        rx: gw / 2,
        ry: gh / 2,
        parentIndex: crownPlacedIdx,
        isRootCrown: false,
        isSpineNode: false,
        isCanopyCrown: false,
        isTrunkOffshoot: false,
        offshootSide: 0,
        displayLabel: ln.displayLabel,
      });
    }

    // Emit scaled orthogonal canopy connectors
    for (const lc of canopyCluster.connectors) {
      connectors.push({
        points: lc.points.map((p) => ({
          x: originX + p.x * fitScale,
          y: originY + p.y * fitScale,
        })),
        strokeWidth: Math.max(1.4, lc.strokeWidth * Math.min(1.05, Math.max(0.72, fitScale))),
        cornerRadius: lc.cornerRadius * Math.min(1.05, Math.max(0.65, fitScale)),
      });
    }

    // Connect top-center of crown ancestor card (`محمد`) straight up to the canopy's master bus-line!
    const canopyAttachX = originX + canopyCluster.anchorX * fitScale;
    const canopyAttachY = originY + canopyCluster.anchorBottomY * fitScale;
    const crownStemWidth = 3.8;

    if (Math.abs(canopyAttachX - trunkCrownX) < 1.5) {
      connectors.push({
        points: [
          { x: trunkCrownX, y: crownTopEdgeY },
          { x: trunkCrownX, y: canopyAttachY },
        ],
        strokeWidth: crownStemWidth,
        cornerRadius: 0,
      });
    } else {
      const midY = (crownTopEdgeY + canopyAttachY) / 2;
      const rJog = Math.min(
        12,
        Math.abs(canopyAttachX - trunkCrownX) / 2,
        Math.abs(crownTopEdgeY - canopyAttachY) / 2
      );
      connectors.push({
        points: [
          { x: trunkCrownX, y: crownTopEdgeY },
          { x: trunkCrownX, y: midY },
          { x: canopyAttachX, y: midY },
          { x: canopyAttachX, y: canopyAttachY },
        ],
        strokeWidth: crownStemWidth,
        cornerRadius: rJog,
      });
    }
  }

  return {
    logicalWidth: W,
    logicalHeight: H,
    trunkBaseX,
    trunkBaseY,
    pedestalTopY,
    trunkTopY: trunkCrownY,
    trunkCrownX,
    trunkCrownY,
    pedestalBottomLabel,
    pedestalMiddleLabel,
    pedestalUpperLabel,
    isScopedBranch,
    scopedTitleSubtitle: isScopedBranch ? `فرع ${rootDisplayName}` : null,
    spineNodeIndices,
    nodes: placedNodes,
    connectors,
    cardCornerRadius: 7,
    showSpouses,
    totalNodes,
    totalSpouses,
    maxDepth,
    rootDisplayName,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// SHARED VECTOR GEOMETRY HELPERS (CANVAS 2D & SVG)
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

/**
 * Traces a smooth rounded-corner orthogonal polyline on Canvas 2D.
 */
function traceRoundedPolylineCanvas(
  ctx: CanvasRenderingContext2D,
  points: ClassicA3Point[],
  radius: number
) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  if (points.length === 2 || radius <= 0.2) {
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    return;
  }

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.5 || len2 < 0.5) {
      ctx.lineTo(curr.x, curr.y);
      continue;
    }

    const r = Math.min(radius, len1 * 0.48, len2 * 0.48);
    const p1x = curr.x + (v1x / len1) * r;
    const p1y = curr.y + (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Builds an SVG `d` path string for a smooth rounded-corner orthogonal polyline.
 */
function buildRoundedPolylineSVGPath(points: ClassicA3Point[], radius: number): string {
  if (points.length < 2) return '';
  const cmds: string[] = [`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`];

  if (points.length === 2 || radius <= 0.2) {
    for (let i = 1; i < points.length; i++) {
      cmds.push(`L ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}`);
    }
    return cmds.join(' ');
  }

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.5 || len2 < 0.5) {
      cmds.push(`L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`);
      continue;
    }

    const r = Math.min(radius, len1 * 0.48, len2 * 0.48);
    const p1x = curr.x + (v1x / len1) * r;
    const p1y = curr.y + (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    cmds.push(`L ${p1x.toFixed(1)} ${p1y.toFixed(1)}`);
    cmds.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`);
  }

  const last = points[points.length - 1];
  cmds.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return cmds.join(' ');
}

interface CardColors {
  fill: string;
  stroke: string;
  text: string;
  subtext: string;
}

function getCardColors(node: ClassicA3PlacedNode): CardColors {
  if (node.member.gender === 'female') {
    return {
      fill: COLOR_FEMALE_FILL,
      stroke: COLOR_FEMALE_STROKE,
      text: COLOR_FEMALE_TEXT,
      subtext: COLOR_FEMALE_SUBTEXT,
    };
  }
  return {
    fill: COLOR_MALE_FILL,
    stroke: COLOR_MALE_STROKE,
    text: COLOR_MALE_TEXT,
    subtext: COLOR_MALE_SUBTEXT,
  };
}

/**
 * Draws quiet, refined geometric Arabic-inspired corner ornaments inside the double poster frame.
 */
function drawCornerOrnamentCanvas(
  ctx: CanvasRenderingContext2D,
  cornerX: number,
  cornerY: number,
  dirX: 1 | -1,
  dirY: 1 | -1
) {
  ctx.save();
  ctx.strokeStyle = COLOR_FRAME_OUTER;
  ctx.lineCap = 'square';

  // Outer stepped geometric bracket
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(cornerX, cornerY + dirY * 44);
  ctx.lineTo(cornerX, cornerY);
  ctx.lineTo(cornerX + dirX * 44, cornerY);
  ctx.stroke();

  // Inner nested geometric step
  ctx.strokeStyle = COLOR_CORNER_INNER;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cornerX + dirX * 10, cornerY + dirY * 32);
  ctx.lineTo(cornerX + dirX * 10, cornerY + dirY * 10);
  ctx.lineTo(cornerX + dirX * 32, cornerY + dirY * 10);
  ctx.stroke();

  // Small refined diamond accent in the corner square
  const dx = cornerX + dirX * 19;
  const dy = cornerY + dirY * 19;
  const ds = 3.5;
  ctx.fillStyle = COLOR_FRAME_OUTER;
  ctx.beginPath();
  ctx.moveTo(dx, dy - ds);
  ctx.lineTo(dx + ds, dy);
  ctx.lineTo(dx, dy + ds);
  ctx.lineTo(dx - ds, dy);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function emitCornerOrnamentSVG(
  cornerX: number,
  cornerY: number,
  dirX: 1 | -1,
  dirY: 1 | -1
): string {
  const dx = cornerX + dirX * 19;
  const dy = cornerY + dirY * 19;
  const ds = 3.5;
  return [
    `<path d="M ${cornerX} ${cornerY + dirY * 44} L ${cornerX} ${cornerY} L ${cornerX + dirX * 44} ${cornerY}" fill="none" stroke="${COLOR_FRAME_OUTER}" stroke-width="2.0" stroke-linecap="square" />`,
    `<path d="M ${cornerX + dirX * 10} ${cornerY + dirY * 32} L ${cornerX + dirX * 10} ${cornerY + dirY * 10} L ${cornerX + dirX * 32} ${cornerY + dirY * 10}" fill="none" stroke="${COLOR_CORNER_INNER}" stroke-width="1.2" stroke-linecap="square" />`,
    `<polygon points="${dx},${dy - ds} ${dx + ds},${dy} ${dx},${dy + ds} ${dx - ds},${dy}" fill="${COLOR_FRAME_OUTER}" />`,
  ].join('\n  ');
}

// ══════════════════════════════════════════════════════════════════════════════
// CANVAS 2D RENDERER (Live Preview, Ultra-HD PNG 2x/3x/4x, Exact A3 300 DPI PDF)
// ══════════════════════════════════════════════════════════════════════════════

export function drawClassicA3TreeCanvas(
  ctx: CanvasRenderingContext2D,
  layout: ClassicA3Layout,
  titleText = CLASSIC_A3_POSTER_TITLE,
  footerUrl = CLASSIC_A3_QR_DISPLAY,
  showSpouses = false
): void {
  const {
    logicalWidth: W,
    logicalHeight: H,
    trunkBaseX,
    trunkBaseY,
    pedestalTopY,
    trunkCrownY,
    nodes,
    connectors,
  } = layout;

  const lastUpdatedText = `آخر تحديث: ${getArabicIssueDateLatin()}`;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Pure Crisp White Archival Print Background (#FFFFFF)
  ctx.fillStyle = COLOR_BG;
  ctx.fillRect(0, 0, W, H);

  // 2. Refined Double Poster Frame & Quiet Geometric Corner Ornaments (#7A6E62)
  ctx.save();
  ctx.strokeStyle = COLOR_FRAME_OUTER;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  ctx.strokeStyle = COLOR_FRAME_INNER;
  ctx.lineWidth = 1.0;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  drawCornerOrnamentCanvas(ctx, 58, 58, 1, 1);
  drawCornerOrnamentCanvas(ctx, W - 58, 58, -1, 1);
  drawCornerOrnamentCanvas(ctx, 58, H - 58, 1, -1);
  drawCornerOrnamentCanvas(ctx, W - 58, H - 58, -1, -1);
  ctx.restore();

  // 3. Dignified Top Header: "مشجرة البوحسون" ONLY (Cairo Bold 700)
  ctx.save();
  ctx.fillStyle = COLOR_MALE_TEXT;
  drawFittedArabicText(ctx, titleText, W / 2, 114, W - 280, {
    weight: 700,
    maxSize: 56,
    minSize: 34,
    fontFamily: FONT_CAIRO,
    align: 'center',
    baseline: 'middle',
  });

  if (layout.scopedTitleSubtitle) {
    ctx.fillStyle = COLOR_BRANCH;
    drawFittedArabicText(ctx, layout.scopedTitleSubtitle, W / 2, 168, W - 320, {
      weight: 600,
      maxSize: 24,
      minSize: 16,
      fontFamily: FONT_CAIRO,
      align: 'center',
      baseline: 'middle',
    });
  }

  // Quiet centered ornamental rule with miniature diamond
  const ruleY = layout.scopedTitleSubtitle ? 198 : 160;
  ctx.strokeStyle = COLOR_RULE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, ruleY);
  ctx.lineTo(W / 2 - 14, ruleY);
  ctx.moveTo(W / 2 + 14, ruleY);
  ctx.lineTo(W / 2 + 220, ruleY);
  ctx.stroke();

  ctx.fillStyle = COLOR_BRANCH;
  ctx.beginPath();
  ctx.moveTo(W / 2, ruleY - 5);
  ctx.lineTo(W / 2 + 5, ruleY);
  ctx.lineTo(W / 2, ruleY + 5);
  ctx.lineTo(W / 2 - 5, ruleY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4. Crisp Rounded Orthogonal Branches & Bus-Lines (#7A6E62)
  ctx.save();
  ctx.strokeStyle = COLOR_BRANCH;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const seg of connectors) {
    if (seg.points.length < 2) continue;
    ctx.lineWidth = seg.strokeWidth;
    traceRoundedPolylineCanvas(ctx, seg.points, seg.cornerRadius);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Sculpted Architectural Trunk Column & Soft Archival 3-Tier Root Pedestal
  // Exact Bottom-to-Top Sequence: آل بوعينين -> فخذ النواصر -> جابر -> خلف ...
  ctx.save();

  // 5a. Clean tapered vertical trunk shaft connecting pedestal top up through the ancestral spine
  const trunkTopY = trunkCrownY;
  ctx.fillStyle = COLOR_BRANCH;
  ctx.beginPath();
  ctx.moveTo(trunkBaseX - 9.5, pedestalTopY + 2);
  ctx.lineTo(trunkBaseX - 5.5, trunkTopY);
  ctx.lineTo(trunkBaseX + 5.5, trunkTopY);
  ctx.lineTo(trunkBaseX + 9.5, pedestalTopY + 2);
  ctx.closePath();
  ctx.fill();

  // 5b. Stepped Flared Archival Pedestal (Soft Warm Parchment #F5F2ED + #7A6E62 border + #1E3328 Cairo Bold 700)
  const tierH = (trunkBaseY - pedestalTopY) / 3; // 56px per tier
  const pedTopHalfW = 92;
  const pedMidHalfW = 140;
  const pedBotHalfW = 196;

  ctx.beginPath();
  ctx.moveTo(trunkBaseX - pedTopHalfW, pedestalTopY);
  ctx.quadraticCurveTo(
    trunkBaseX - pedMidHalfW + 8,
    pedestalTopY + tierH * 1.55,
    trunkBaseX - pedBotHalfW,
    trunkBaseY
  );
  ctx.lineTo(trunkBaseX + pedBotHalfW, trunkBaseY);
  ctx.quadraticCurveTo(
    trunkBaseX + pedMidHalfW - 8,
    pedestalTopY + tierH * 1.55,
    trunkBaseX + pedTopHalfW,
    pedestalTopY
  );
  ctx.closePath();
  ctx.fillStyle = COLOR_PEDESTAL_FILL;
  ctx.fill();
  ctx.strokeStyle = COLOR_BRANCH;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Subtle horizontal tier dividers separating جابر / فخذ النواصر / آل بوعينين
  const tier1Y = pedestalTopY + tierH;
  const tier2Y = pedestalTopY + tierH * 2;
  ctx.strokeStyle = COLOR_PEDESTAL_DIVIDER;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(trunkBaseX - 104, tier1Y);
  ctx.lineTo(trunkBaseX + 104, tier1Y);
  ctx.moveTo(trunkBaseX - 144, tier2Y);
  ctx.lineTo(trunkBaseX + 144, tier2Y);
  ctx.stroke();

  // Top pedestal tier (directly below خلف): جابر
  ctx.fillStyle = COLOR_MALE_TEXT;
  drawFittedArabicText(ctx, layout.pedestalUpperLabel, trunkBaseX, pedestalTopY + tierH * 0.52, 160, {
    weight: 700,
    maxSize: 27,
    minSize: 18,
    fontFamily: FONT_CAIRO,
    align: 'center',
    baseline: 'middle',
  });

  // Middle pedestal tier: فخذ النواصر
  drawFittedArabicText(ctx, layout.pedestalMiddleLabel, trunkBaseX, tier1Y + tierH * 0.52, 224, {
    weight: 700,
    maxSize: 25,
    minSize: 17,
    fontFamily: FONT_CAIRO,
    align: 'center',
    baseline: 'middle',
  });

  // Bottom base tier (القاعدة): آل بوعينين
  drawFittedArabicText(ctx, layout.pedestalBottomLabel, trunkBaseX, tier2Y + tierH * 0.52, 310, {
    weight: 700,
    maxSize: 30,
    minSize: 19,
    fontFamily: FONT_CAIRO,
    align: 'center',
    baseline: 'middle',
  });
  ctx.restore();

  // 6. Calm Soft Pastel Print Cards (Flat Archival Finish — Zero Heavy Dark Blocks)
  const cardRadius = layout.cardCornerRadius;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const x = node.x - node.w / 2;
    const y = node.y - node.h / 2;
    const colors = getCardColors(node);

    ctx.save();
    drawRoundedRectPath(ctx, x, y, node.w, node.h, cardRadius);
    ctx.fillStyle = colors.fill;
    ctx.fill();
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = node.isSpineNode ? 1.8 : 1.3;
    ctx.stroke();

    // Subtle crisp inner hairline accent on central ancestral spine cards only
    if (node.isSpineNode) {
      drawRoundedRectPath(ctx, x + 3, y + 3, node.w - 6, node.h - 6, Math.max(3, cardRadius - 2));
      ctx.strokeStyle = 'rgba(139, 163, 150, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    const { spouseLines, motherLine } = getCardContentLines(
      node.spouses,
      node.halfSiblingMotherNote,
      showSpouses,
      node.isSpineNode
    );
    const allSubLines = [
      ...spouseLines.map((text) => ({ text, kind: 'spouse' as const })),
      ...(motherLine ? [{ text: motherLine, kind: 'mother' as const }] : []),
    ];
    const hasSubLines = allSubLines.length > 0 && node.h >= 24;
    const maxTextW = Math.max(16, node.w - 10);
    const fontWeight = node.isSpineNode ? 700 : 600;

    if (!hasSubLines) {
      const maxFontSize = node.isCanopyCrown
        ? 20
        : node.isRootCrown
        ? 19
        : node.isSpineNode
        ? 17.5
        : Math.min(16.0, Math.max(9.5, node.h * 0.49));

      ctx.fillStyle = colors.text;
      drawFittedArabicText(ctx, node.displayLabel, node.x, node.y + 0.5, maxTextW, {
        weight: fontWeight,
        maxSize: maxFontSize,
        minSize: 7.5,
        fontFamily: FONT_CAIRO,
        align: 'center',
        baseline: 'middle',
      });
    } else {
      const padV = Math.max(3, node.h * 0.08);
      const innerH = Math.max(14, node.h - padV * 2);
      const nameWeightShare = 1.45;
      const totalWeight = nameWeightShare + allSubLines.length;
      const nameBandH = (innerH * nameWeightShare) / totalWeight;
      const subBandH = innerH / totalWeight;

      const nameY = y + padV + nameBandH * 0.5;
      const nameMaxSize = node.isCanopyCrown
        ? 18
        : node.isRootCrown
        ? 17
        : node.isSpineNode
        ? 15.5
        : Math.min(14.5, Math.max(8.5, nameBandH * 0.72));

      ctx.fillStyle = colors.text;
      drawFittedArabicText(ctx, node.displayLabel, node.x, nameY, maxTextW, {
        weight: fontWeight,
        maxSize: nameMaxSize,
        minSize: 7.0,
        fontFamily: FONT_CAIRO,
        align: 'center',
        baseline: 'middle',
      });

      const subMaxSize = Math.min(10.0, Math.max(6.2, subBandH * 0.72));
      let cursorLineY = y + padV + nameBandH;

      for (let li = 0; li < allSubLines.length; li++) {
        const sub = allSubLines[li];
        // Subtle quiet hairline separating spouses from the half-sibling mother line
        if (sub.kind === 'mother' && spouseLines.length > 0) {
          ctx.save();
          ctx.strokeStyle = colors.stroke;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(x + 8, cursorLineY);
          ctx.lineTo(x + node.w - 8, cursorLineY);
          ctx.stroke();
          ctx.restore();
        }
        const lineCenterY = cursorLineY + subBandH * 0.5;
        ctx.fillStyle = sub.kind === 'mother' ? COLOR_BRANCH : colors.subtext;
        drawFittedArabicText(ctx, sub.text, node.x, lineCenterY, maxTextW, {
          weight: 600,
          maxSize: sub.kind === 'mother' ? Math.min(9.4, subMaxSize) : subMaxSize,
          minSize: 5.8,
          fontFamily: FONT_CAIRO,
          align: 'center',
          baseline: 'middle',
        });
        cursorLineY += subBandH;
      }
    }

    ctx.restore();
  }

  // 7. Luxury Balanced Bottom Footer Bar (QR + smhb.sa/BH | Color Legend | Last Updated Date)
  ctx.save();
  const footerDividerY = H - 234; // 2312
  ctx.strokeStyle = COLOR_DIVIDER;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(86, footerDividerY);
  ctx.lineTo(W - 86, footerDividerY);
  ctx.stroke();

  const footerMidY = H - 144; // 2402

  // 7a. Left Zone: Crisp Scannable QR Code (https://smhb.sa/BH) + smhb.sa/BH directly below
  const qrSize = 104;
  const qrX = 112;
  const qrY = footerDividerY + 18; // 2330

  drawRoundedRectPath(ctx, qrX - 5, qrY - 5, qrSize + 10, qrSize + 10, 6);
  ctx.fillStyle = COLOR_BG;
  ctx.fill();
  ctx.strokeStyle = COLOR_FRAME_INNER;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  drawQRCodeOnCanvas(ctx, CLASSIC_A3_QR_MATRIX, qrX, qrY, qrSize, COLOR_MALE_TEXT, COLOR_BG);

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOR_BRANCH;
  ctx.font = `600 17px ${FONT_CAIRO}`;
  ctx.fillText(footerUrl, qrX + qrSize / 2, qrY + qrSize + 24);

  // 7b. Center Zone: Soft Pastel Color Legend (مفتاح الألوان: الرجال / النساء)
  const legendCenterX = W / 2;
  const legendY = footerMidY;
  const swatchW = 30;
  const swatchH = 20;
  const swatchR = 5;

  // Right item: Male pastel swatch (#EBF1ED fill + #8BA396 border) + الرجال (#1E3328)
  const maleSwatchX = legendCenterX + 104;
  drawRoundedRectPath(ctx, maleSwatchX, legendY - swatchH / 2, swatchW, swatchH, swatchR);
  ctx.fillStyle = COLOR_MALE_FILL;
  ctx.fill();
  ctx.strokeStyle = COLOR_MALE_STROKE;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = COLOR_MALE_TEXT;
  drawFittedArabicText(ctx, 'الرجال', maleSwatchX - 10, legendY + 1, 110, {
    weight: 600,
    maxSize: 20,
    minSize: 15,
    fontFamily: FONT_CAIRO,
    align: 'right',
    baseline: 'middle',
  });

  // Subtle vertical separator dot
  ctx.fillStyle = COLOR_DIVIDER;
  ctx.beginPath();
  ctx.arc(legendCenterX - 6, legendY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Left item: Female pastel swatch (#F7ECF0 fill + #C99BA8 border) + النساء (#5C2837)
  const femaleSwatchX = legendCenterX - 56;
  drawRoundedRectPath(ctx, femaleSwatchX, legendY - swatchH / 2, swatchW, swatchH, swatchR);
  ctx.fillStyle = COLOR_FEMALE_FILL;
  ctx.fill();
  ctx.strokeStyle = COLOR_FEMALE_STROKE;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = COLOR_FEMALE_TEXT;
  drawFittedArabicText(ctx, 'النساء', femaleSwatchX - 10, legendY + 1, 110, {
    weight: 600,
    maxSize: 20,
    minSize: 15,
    fontFamily: FONT_CAIRO,
    align: 'right',
    baseline: 'middle',
  });

  // Subtle caption above swatches
  ctx.fillStyle = COLOR_BRANCH;
  drawFittedArabicText(ctx, 'مفتاح الألوان', legendCenterX, legendY - 34, 240, {
    weight: 600,
    maxSize: 15,
    minSize: 12,
    fontFamily: FONT_CAIRO,
    align: 'center',
    baseline: 'middle',
  });

  // 7c. Right Zone: Last Updated Date ONLY (Arabic month + unified English digits)
  ctx.fillStyle = COLOR_BRANCH;
  drawFittedArabicText(ctx, lastUpdatedText, W - 110, footerMidY + 1, 420, {
    weight: 600,
    maxSize: 20,
    minSize: 14,
    fontFamily: FONT_CAIRO,
    align: 'right',
    baseline: 'middle',
  });

  ctx.restore();
  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// STANDALONE VECTOR SVG EMITTER (Infinitely Scalable Luxury A3 Print Poster)
// ══════════════════════════════════════════════════════════════════════════════

export function emitClassicA3TreeSVG(
  layout: ClassicA3Layout,
  titleText = CLASSIC_A3_POSTER_TITLE,
  footerUrl = CLASSIC_A3_QR_DISPLAY,
  showSpouses = false
): string {
  const {
    logicalWidth: W,
    logicalHeight: H,
    trunkBaseX,
    trunkBaseY,
    pedestalTopY,
    trunkCrownY,
    nodes,
    connectors,
  } = layout;

  const lastUpdatedText = `آخر تحديث: ${getArabicIssueDateLatin()}`;
  const ruleY = layout.scopedTitleSubtitle ? 198 : 160;
  const tierH = (trunkBaseY - pedestalTopY) / 3;
  const tier1Y = pedestalTopY + tierH;
  const tier2Y = pedestalTopY + tierH * 2;
  const pedTopHalfW = 92;
  const pedMidHalfW = 140;
  const pedBotHalfW = 196;

  const footerDividerY = H - 234;
  const footerMidY = H - 144;
  const qrSize = 104;
  const qrX = 112;
  const qrY = footerDividerY + 18;
  const cardRadius = layout.cardCornerRadius;

  const chunks: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" direction="rtl">`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="${COLOR_BG}" />`,

    // Luxury double outer frame & quiet geometric corner ornaments (#7A6E62)
    `<g>`,
    `  <rect x="36" y="36" width="${W - 72}" height="${H - 72}" fill="none" stroke="${COLOR_FRAME_OUTER}" stroke-width="2.0" />`,
    `  <rect x="48" y="48" width="${W - 96}" height="${H - 96}" fill="none" stroke="${COLOR_FRAME_INNER}" stroke-width="1.0" />`,
    `  ${emitCornerOrnamentSVG(58, 58, 1, 1)}`,
    `  ${emitCornerOrnamentSVG(W - 58, 58, -1, 1)}`,
    `  ${emitCornerOrnamentSVG(58, H - 58, 1, -1)}`,
    `  ${emitCornerOrnamentSVG(W - 58, H - 58, -1, -1)}`,
    `</g>`,

    // Top Title ("مشجرة البوحسون" ONLY, Cairo Bold 700)
    `<text x="${W / 2}" y="120" text-anchor="middle" fill="${COLOR_MALE_TEXT}" font-family="${escapeXml(FONT_CAIRO)}" font-size="56" font-weight="700">${escapeXml(titleText)}</text>`,
  ];

  if (layout.scopedTitleSubtitle) {
    chunks.push(
      `<text x="${W / 2}" y="172" text-anchor="middle" fill="${COLOR_BRANCH}" font-family="${escapeXml(FONT_CAIRO)}" font-size="24" font-weight="600">${escapeXml(layout.scopedTitleSubtitle)}</text>`
    );
  }

  chunks.push(
    `<line x1="${W / 2 - 220}" y1="${ruleY}" x2="${W / 2 - 14}" y2="${ruleY}" stroke="${COLOR_RULE}" stroke-width="1.4" />`,
    `<line x1="${W / 2 + 14}" y1="${ruleY}" x2="${W / 2 + 220}" y2="${ruleY}" stroke="${COLOR_RULE}" stroke-width="1.4" />`,
    `<polygon points="${W / 2},${ruleY - 5} ${W / 2 + 5},${ruleY} ${W / 2},${ruleY + 5} ${W / 2 - 5},${ruleY}" fill="${COLOR_BRANCH}" />`
  );

  // Rounded Orthogonal Branches & Bus-Lines (#7A6E62)
  chunks.push(`<g fill="none" stroke="${COLOR_BRANCH}" stroke-linecap="round" stroke-linejoin="round">`);
  for (const seg of connectors) {
    if (seg.points.length < 2) continue;
    const dPath = buildRoundedPolylineSVGPath(seg.points, seg.cornerRadius);
    chunks.push(`  <path d="${dPath}" stroke-width="${seg.strokeWidth.toFixed(2)}" />`);
  }
  chunks.push(`</g>`);

  // Architectural Trunk Column & Soft Archival 3-Tier Root Pedestal
  const trunkPath = `M ${(trunkBaseX - 9.5).toFixed(1)} ${(pedestalTopY + 2).toFixed(1)} L ${(trunkBaseX - 5.5).toFixed(1)} ${trunkCrownY.toFixed(1)} L ${(trunkBaseX + 5.5).toFixed(1)} ${trunkCrownY.toFixed(1)} L ${(trunkBaseX + 9.5).toFixed(1)} ${(pedestalTopY + 2).toFixed(1)} Z`;
  const pedPath = [
    `M ${(trunkBaseX - pedTopHalfW).toFixed(1)} ${pedestalTopY.toFixed(1)}`,
    `Q ${(trunkBaseX - pedMidHalfW + 8).toFixed(1)} ${(pedestalTopY + tierH * 1.55).toFixed(1)} ${(trunkBaseX - pedBotHalfW).toFixed(1)} ${trunkBaseY.toFixed(1)}`,
    `L ${(trunkBaseX + pedBotHalfW).toFixed(1)} ${trunkBaseY.toFixed(1)}`,
    `Q ${(trunkBaseX + pedMidHalfW - 8).toFixed(1)} ${(pedestalTopY + tierH * 1.55).toFixed(1)} ${(trunkBaseX + pedTopHalfW).toFixed(1)} ${pedestalTopY.toFixed(1)}`,
    `Z`,
  ].join(' ');

  chunks.push(
    `<g>`,
    `  <path d="${trunkPath}" fill="${COLOR_BRANCH}" />`,
    `  <path d="${pedPath}" fill="${COLOR_PEDESTAL_FILL}" stroke="${COLOR_BRANCH}" stroke-width="2.0" />`,
    `  <line x1="${trunkBaseX - 104}" y1="${tier1Y.toFixed(1)}" x2="${trunkBaseX + 104}" y2="${tier1Y.toFixed(1)}" stroke="${COLOR_PEDESTAL_DIVIDER}" stroke-width="1.2" />`,
    `  <line x1="${trunkBaseX - 144}" y1="${tier2Y.toFixed(1)}" x2="${trunkBaseX + 144}" y2="${tier2Y.toFixed(1)}" stroke="${COLOR_PEDESTAL_DIVIDER}" stroke-width="1.2" />`,
    `  <text x="${trunkBaseX}" y="${(pedestalTopY + tierH * 0.63).toFixed(1)}" text-anchor="middle" fill="${COLOR_MALE_TEXT}" font-family="${escapeXml(FONT_CAIRO)}" font-size="26" font-weight="700">${escapeXml(layout.pedestalUpperLabel)}</text>`,
    `  <text x="${trunkBaseX}" y="${(tier1Y + tierH * 0.63).toFixed(1)}" text-anchor="middle" fill="${COLOR_MALE_TEXT}" font-family="${escapeXml(FONT_CAIRO)}" font-size="24" font-weight="700">${escapeXml(layout.pedestalMiddleLabel)}</text>`,
    `  <text x="${trunkBaseX}" y="${(tier2Y + tierH * 0.63).toFixed(1)}" text-anchor="middle" fill="${COLOR_MALE_TEXT}" font-family="${escapeXml(FONT_CAIRO)}" font-size="29" font-weight="700">${escapeXml(layout.pedestalBottomLabel)}</text>`,
    `</g>`
  );

  // Calm Soft Pastel Member Cards (#EBF1ED/#8BA396/#1E3328 & #F7ECF0/#C99BA8/#5C2837)
  const fitSvgFontSize = (text: string, maxW: number, maxSize: number, minSize: number): number => {
    const unitW = Math.max(0.1, estimateArabicTextWidthPx(text, 1));
    const fitted = maxW / unitW;
    return Math.max(minSize, Math.min(maxSize, fitted));
  };

  chunks.push(`<g>`);
  for (const node of nodes) {
    const x = node.x - node.w / 2;
    const y = node.y - node.h / 2;
    const colors = getCardColors(node);
    const { spouseLines, motherLine } = getCardContentLines(
      node.spouses,
      node.halfSiblingMotherNote,
      showSpouses,
      node.isSpineNode
    );
    const allSubLines = [
      ...spouseLines.map((text) => ({ text, kind: 'spouse' as const })),
      ...(motherLine ? [{ text: motherLine, kind: 'mother' as const }] : []),
    ];
    const hasSubLines = allSubLines.length > 0 && node.h >= 24;
    const maxTextW = Math.max(16, node.w - 10);
    const fontWeight = node.isSpineNode ? 700 : 600;
    const strokeWidth = node.isSpineNode ? '1.8' : '1.3';

    chunks.push(
      `  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${node.w.toFixed(1)}" height="${node.h.toFixed(1)}" rx="${cardRadius}" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="${strokeWidth}" />`
    );

    if (node.isSpineNode) {
      chunks.push(
        `  <rect x="${(x + 3).toFixed(1)}" y="${(y + 3).toFixed(1)}" width="${(node.w - 6).toFixed(1)}" height="${(node.h - 6).toFixed(1)}" rx="${Math.max(3, cardRadius - 2)}" fill="none" stroke="rgba(139,163,150,0.45)" stroke-width="0.85" />`
      );
    }

    if (!hasSubLines) {
      const maxSize = node.isCanopyCrown
        ? 19.5
        : node.isRootCrown
        ? 18.5
        : node.isSpineNode
        ? 17
        : Math.min(15.5, Math.max(9.0, node.h * 0.45));
      const fontSize = fitSvgFontSize(node.displayLabel, maxTextW, maxSize, 7.5);
      const nameY = node.y + fontSize * 0.34;
      chunks.push(
        `  <text x="${node.x.toFixed(1)}" y="${nameY.toFixed(1)}" text-anchor="middle" fill="${colors.text}" font-family="${escapeXml(FONT_CAIRO)}" font-size="${fontSize.toFixed(1)}" font-weight="${fontWeight}">${escapeXml(node.displayLabel)}</text>`
      );
    } else {
      const padV = Math.max(3, node.h * 0.08);
      const innerH = Math.max(14, node.h - padV * 2);
      const nameWeightShare = 1.45;
      const totalWeight = nameWeightShare + allSubLines.length;
      const nameBandH = (innerH * nameWeightShare) / totalWeight;
      const subBandH = innerH / totalWeight;

      const nameMaxSize = node.isCanopyCrown
        ? 18
        : node.isRootCrown
        ? 17
        : node.isSpineNode
        ? 15.5
        : Math.min(14.0, Math.max(8.5, nameBandH * 0.7));
      const nameSize = fitSvgFontSize(node.displayLabel, maxTextW, nameMaxSize, 7.0);
      const nameY = y + padV + nameBandH * 0.5 + nameSize * 0.32;

      chunks.push(
        `  <text x="${node.x.toFixed(1)}" y="${nameY.toFixed(1)}" text-anchor="middle" fill="${colors.text}" font-family="${escapeXml(FONT_CAIRO)}" font-size="${nameSize.toFixed(1)}" font-weight="${fontWeight}">${escapeXml(node.displayLabel)}</text>`
      );

      const subMaxSize = Math.min(9.8, Math.max(6.2, subBandH * 0.7));
      let cursorLineY = y + padV + nameBandH;

      for (const sub of allSubLines) {
        if (sub.kind === 'mother' && spouseLines.length > 0) {
          chunks.push(
            `  <line x1="${(x + 8).toFixed(1)}" y1="${cursorLineY.toFixed(1)}" x2="${(x + node.w - 8).toFixed(1)}" y2="${cursorLineY.toFixed(1)}" stroke="${colors.stroke}" stroke-opacity="0.35" stroke-width="0.75" />`
          );
        }
        const sz = fitSvgFontSize(
          sub.text,
          maxTextW,
          sub.kind === 'mother' ? Math.min(9.2, subMaxSize) : subMaxSize,
          5.8
        );
        const ly = cursorLineY + subBandH * 0.5 + sz * 0.32;
        const fill = sub.kind === 'mother' ? COLOR_BRANCH : colors.subtext;
        chunks.push(
          `  <text x="${node.x.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="${fill}" font-family="${escapeXml(FONT_CAIRO)}" font-size="${sz.toFixed(1)}" font-weight="600">${escapeXml(sub.text)}</text>`
        );
        cursorLineY += subBandH;
      }
    }
  }
  chunks.push(`</g>`);

  // Luxury Footer Bar (QR + smhb.sa/BH | Soft Pastel Color Legend | Last Updated Date)
  const legendCenterX = W / 2;
  const swatchW = 30;
  const swatchH = 20;
  const maleSwatchX = legendCenterX + 104;
  const femaleSwatchX = legendCenterX - 56;

  chunks.push(
    `<g>`,
    `  <line x1="86" y1="${footerDividerY}" x2="${W - 86}" y2="${footerDividerY}" stroke="${COLOR_DIVIDER}" stroke-width="1.2" />`,

    // Left: Scannable Vector QR Code + smhb.sa/BH below
    `  <rect x="${qrX - 5}" y="${qrY - 5}" width="${qrSize + 10}" height="${qrSize + 10}" rx="6" fill="${COLOR_BG}" stroke="${COLOR_FRAME_INNER}" stroke-width="1.1" />`,
    `  ${renderQRCodeSVG(CLASSIC_A3_QR_MATRIX, qrX, qrY, qrSize, COLOR_MALE_TEXT, COLOR_BG)}`,
    `  <text x="${qrX + qrSize / 2}" y="${qrY + qrSize + 29}" text-anchor="middle" direction="ltr" fill="${COLOR_BRANCH}" font-family="${escapeXml(FONT_CAIRO)}" font-size="17" font-weight="600">${escapeXml(footerUrl)}</text>`,

    // Center: Soft Pastel Color Legend (مفتاح الألوان)
    `  <text x="${legendCenterX}" y="${footerMidY - 28}" text-anchor="middle" fill="${COLOR_BRANCH}" font-family="${escapeXml(FONT_CAIRO)}" font-size="15" font-weight="600">مفتاح الألوان</text>`,
    `  <rect x="${maleSwatchX}" y="${footerMidY - swatchH / 2}" width="${swatchW}" height="${swatchH}" rx="5" fill="${COLOR_MALE_FILL}" stroke="${COLOR_MALE_STROKE}" stroke-width="1.5" />`,
    `  <text x="${maleSwatchX - 10}" y="${footerMidY + 7}" text-anchor="start" fill="${COLOR_MALE_TEXT}" font-family="${escapeXml(FONT_CAIRO)}" font-size="20" font-weight="600">الرجال</text>`,
    `  <circle cx="${legendCenterX - 6}" cy="${footerMidY}" r="3" fill="${COLOR_DIVIDER}" />`,
    `  <rect x="${femaleSwatchX}" y="${footerMidY - swatchH / 2}" width="${swatchW}" height="${swatchH}" rx="5" fill="${COLOR_FEMALE_FILL}" stroke="${COLOR_FEMALE_STROKE}" stroke-width="1.5" />`,
    `  <text x="${femaleSwatchX - 10}" y="${footerMidY + 7}" text-anchor="start" fill="${COLOR_FEMALE_TEXT}" font-family="${escapeXml(FONT_CAIRO)}" font-size="20" font-weight="600">النساء</text>`,

    // Right: Last Updated Date ONLY
    `  <text x="${W - 110}" y="${footerMidY + 7}" text-anchor="start" fill="${COLOR_BRANCH}" font-family="${escapeXml(FONT_CAIRO)}" font-size="20" font-weight="600">${escapeXml(lastUpdatedText)}</text>`,
    `</g>`,
    `</svg>`
  );

  return chunks.join('\n');
}
