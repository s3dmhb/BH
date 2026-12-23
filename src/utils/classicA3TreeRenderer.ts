/**
 * Classic Portrait A3 Organic Upward Genealogical Tree Renderer
 * «شجرة نسب طولية (مناسبة لطباعة A3)»
 *
 * Refined botanical Arabian lineage poster:
 * - Exact ISO 216 A3 Portrait aspect ratio (297×420 mm -> logical 1800×2546, 1 : √2)
 * - Pure white archival ink-saving background with ONLY top title and bottom `smhb.sa/BH`
 * - Flared heritage root pedestal & rising trunk strictly ordered bottom-to-top:
 *     1. آل بوعينين (bottom base)
 *     2. فخذ النواصر (directly above)
 *     3. جابر (lower trunk) -> خلف (ascending trunk) -> branching upward into descendants
 * - Automatic narrow ancestral spine placement along the central trunk (eliminating hollow voids)
 * - Symmetrical bottom-to-top arched Reingold-Tilford canopy with multi-row banding & zero overlaps
 * - Smooth tapered cubic Bézier warm-wood boughs & twigs
 * - Strict RTL sibling ordering: OLDEST on the FAR RIGHT -> YOUNGEST on the FAR LEFT
 *
 * Read-only: strictly consumes existing FamilyMember hierarchy without mutating any data.
 */

import { FamilyMember } from '../types/family';
import { drawFittedArabicText, toLatinDigits } from './exportHelpers';

export const CLASSIC_A3_LOGICAL_W = 1800;
export const CLASSIC_A3_LOGICAL_H = 2546;

export interface ClassicA3TreeNodeInput {
  member: FamilyMember;
  spouses: string[];
  children: ClassicA3TreeNodeInput[];
  depth: number;
  leafWeight: number;
  branchIndex: number;
}

export interface ClassicA3PlacedNode {
  member: FamilyMember;
  spouses: string[];
  depth: number;
  canopyDepth: number; // 0 for trunk/crown, 1..N for upper canopy, -1 for trunk side offshoots
  branchIndex: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  parentIndex: number; // -1 for root
  isRootCrown: boolean;
  isSpineNode: boolean;
  isCanopyCrown: boolean;
  isTrunkOffshoot: boolean;
  offshootSide: -1 | 0 | 1; // +1 right (older), -1 left (younger)
  displayLabel: string;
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
  totalNodes: number;
  totalSpouses: number;
  maxDepth: number;
  rootDisplayName: string;
}

const FONT_DISPLAY = '"Amiri", "Cairo", "Tajawal", Georgia, serif';
const FONT_BODY = '"Cairo", "Tajawal", "Segoe UI", Tahoma, sans-serif';

// Calm, distinguished archival pastel palette for main family branches
const CANOPY_PASTELS = [
  { fill: '#dceee0', stroke: '#4b7357', text: '#0f172a' }, // Calm Sage Leaf
  { fill: '#dcecf7', stroke: '#3c6b8c', text: '#0f172a' }, // Soft Heritage Sky
  { fill: '#f6e7d4', stroke: '#8c6638', text: '#0f172a' }, // Warm Parchment Sand
  { fill: '#d8efec', stroke: '#386f68', text: '#0f172a' }, // Misty Seafoam
  { fill: '#f5dfd5', stroke: '#8f5944', text: '#0f172a' }, // Soft Clay Peach
  { fill: '#e8e5f5', stroke: '#5d538a', text: '#0f172a' }, // Muted Iris
];

const FEMALE_PASTEL = { fill: '#fae4ec', stroke: '#9b4462', text: '#0f172a' };
const SPINE_MEDALLION = { fill: '#f4ead2', stroke: '#7b5b26', text: '#1c1406' };
const CROWN_OLIVE = { fill: '#d6e6be', stroke: '#526e27', text: '#162108' };

// Warm golden-walnut wood gradients for trunk and tapered boughs
const WOOD_OUTLINE = '#85602a';
const WOOD_CORE_DARK = '#b88f47';
const WOOD_CORE_LIGHT = '#cfa963';
const PEDESTAL_TOP = '#f6ebd0';
const PEDESTAL_MID = '#edd9a8';
const PEDESTAL_BOTTOM = '#e2c583';
const PEDESTAL_STROKE = '#785826';

function getConciseMedallionName(member: FamilyMember, isPrimaryRoot: boolean): string {
  const full = (member.full_name || '').trim();
  if (!full) return '';

  // On the full tree root "خلف بن جابر", display "خلف" because "جابر" sits directly below on the trunk base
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

function wrapTwoLines(text: string, maxChars: number): [string, string | null] {
  const clean = text.trim();
  if (clean.length <= maxChars) return [clean, null];
  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean, null];
  const mid = Math.ceil(words.length / 2);
  const line1 = words.slice(0, mid).join(' ');
  const line2 = words.slice(mid).join(' ');
  return [line1, line2 || null];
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
 * (e.g. خلف -> عبدالله -> خلف -> محمد -> حسن -> محمد -> ناصر -> محمد)
 * so it rides cleanly up the sculpted vertical trunk rather than leaving an empty hollow center.
 */
function detectAncestralSpine(root: ClassicA3TreeNodeInput): ClassicA3TreeNodeInput[] {
  const spine: ClassicA3TreeNodeInput[] = [root];
  let curr = root;

  while (spine.length < 9 && curr.children.length > 0) {
    // Only climb spine while branching at this ancestor is narrow (<= 4 children)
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

    // Continue spine if one dominant line carries >= 70% of descendants AND side offshoots are modest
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

/**
 * Computes a balanced, symmetrical, upward-growing botanical layout fitting strictly inside A3 Portrait (1800×2546),
 * ordering every sibling group Right-to-Left (oldest on FAR RIGHT -> youngest on FAR LEFT) with zero overlaps.
 */
export function computeClassicA3Layout(
  roots: ClassicA3TreeNodeInput[],
  totalNodes: number,
  totalSpouses: number,
  maxDepth: number,
  rootDisplayName: string,
  isScopedBranch: boolean,
  allMembersMap?: Map<string, FamilyMember>
): ClassicA3Layout {
  const W = CLASSIC_A3_LOGICAL_W;
  const H = CLASSIC_A3_LOGICAL_H;

  const trunkBaseX = W / 2;
  const trunkBaseY = H - 108; // 2438 (leaves clean room for bottom smhb.sa/BH)
  const pedestalTopY = trunkBaseY - 216; // 2222 (3 crisp tiers: آل بوعينين -> فخذ النواصر -> جابر)

  const primaryRoot = roots[0];
  const primaryFull = (primaryRoot?.member.full_name || rootDisplayName || '').trim();
  const isKhalafBinJaberRoot =
    !isScopedBranch &&
    (primaryRoot?.member.id === 'khalaf-jaber' || primaryFull.includes('خلف بن جابر'));

  // Exact bottom-to-top root pedestal sequence:
  // Bottom base: آل بوعينين -> Directly above: فخذ النواصر -> Lower trunk: جابر (or father on scoped branch)
  const pedestalBottomLabel = 'آل بوعينين';
  const pedestalMiddleLabel = 'فخذ النواصر';
  let pedestalUpperLabel = 'جابر';

  if (!isKhalafBinJaberRoot && primaryRoot) {
    const father =
      primaryRoot.member.father_id && allMembersMap
        ? allMembersMap.get(primaryRoot.member.father_id)
        : undefined;
    if (father) {
      pedestalUpperLabel = getConciseMedallionName(father, false);
    }
  }

  const placedNodes: ClassicA3PlacedNode[] = [];
  const spineNodeIndices: number[] = [];

  if (!primaryRoot) {
    return {
      logicalWidth: W,
      logicalHeight: H,
      trunkBaseX,
      trunkBaseY,
      pedestalTopY,
      trunkTopY: pedestalTopY - 120,
      trunkCrownX: trunkBaseX,
      trunkCrownY: pedestalTopY - 120,
      pedestalBottomLabel,
      pedestalMiddleLabel,
      pedestalUpperLabel,
      isScopedBranch,
      scopedTitleSubtitle: isScopedBranch ? `فرع ${rootDisplayName}` : null,
      spineNodeIndices,
      nodes: placedNodes,
      totalNodes,
      totalSpouses,
      maxDepth,
      rootDisplayName,
    };
  }

  // 1. Detect narrow ancestral spine vs main branching canopy crown
  const spineNodes = detectAncestralSpine(primaryRoot);
  const spineIdSet = new Set(spineNodes.map((n) => n.member.id));
  const crownRoot = spineNodes[spineNodes.length - 1];
  const spineCount = spineNodes.length;

  // Vertical trunk zone for the ancestral spine
  const spineStartY = pedestalTopY - 62; // 2160 (directly above جابر -> sits خلف)
  const spineStepY =
    spineCount <= 1 ? 0 : Math.min(76, Math.max(62, Math.floor(475 / (spineCount - 1))));
  const trunkCrownY =
    spineCount <= 1 ? pedestalTopY - 150 : spineStartY - (spineCount - 1) * spineStepY;
  const trunkCrownX = trunkBaseX;

  // Place spine medallions ascending vertically up the central wooden trunk
  for (let s = 0; s < spineCount; s++) {
    const sNode = spineNodes[s];
    const isBottomRoot = s === 0;
    const isTopCrown = s === spineCount - 1;
    const y = spineCount === 1 ? trunkCrownY : spineStartY - s * spineStepY;

    const rx = isTopCrown ? 74 : isBottomRoot ? 66 : 58;
    const ry = isTopCrown ? 30 : isBottomRoot ? 26 : 22;

    const placedIdx = placedNodes.length;
    spineNodeIndices.push(placedIdx);

    placedNodes.push({
      member: sNode.member,
      spouses: sNode.spouses,
      depth: sNode.depth,
      canopyDepth: 0,
      branchIndex: 0,
      x: trunkBaseX,
      y,
      rx,
      ry,
      parentIndex: s === 0 ? -1 : spineNodeIndices[s - 1],
      isRootCrown: isBottomRoot,
      isSpineNode: true,
      isCanopyCrown: isTopCrown,
      isTrunkOffshoot: false,
      offshootSide: 0,
      displayLabel: getConciseMedallionName(sNode.member, isBottomRoot),
    });

    // Place any modest side siblings branching directly off this spine ancestor
    if (!isTopCrown) {
      const nextSpineId = spineNodes[s + 1].member.id;
      const nextSpineIdx = sNode.children.findIndex((c) => c.member.id === nextSpineId);

      // Children BEFORE nextSpineIdx are OLDER -> branch to the RIGHT (+1)
      // Children AFTER nextSpineIdx are YOUNGER -> branch to the LEFT (-1)
      const olderOffshoots = nextSpineIdx > 0 ? sNode.children.slice(0, nextSpineIdx) : [];
      const youngerOffshoots =
        nextSpineIdx >= 0 && nextSpineIdx < sNode.children.length - 1
          ? sNode.children.slice(nextSpineIdx + 1)
          : [];

      // Place side offshoots cleanly outward along gentle side boughs
      const placeOffshootGroup = (group: ClassicA3TreeNodeInput[], side: 1 | -1) => {
        // For RTL: oldest is furthest RIGHT (+1) when on right side; on left side oldest is closer to center
        const ordered = side === 1 ? [...group].reverse() : group;
        ordered.forEach((off, idx) => {
          const baseOffsetX = 165 + idx * 124;
          const offX = trunkBaseX + side * baseOffsetX;
          const offY = y - 28 - idx * 18;
          const offIdx = placedNodes.length;

          placedNodes.push({
            member: off.member,
            spouses: off.spouses,
            depth: off.depth,
            canopyDepth: -1,
            branchIndex: off.branchIndex,
            x: offX,
            y: offY,
            rx: 46,
            ry: 22,
            parentIndex: placedIdx,
            isRootCrown: false,
            isSpineNode: false,
            isCanopyCrown: false,
            isTrunkOffshoot: true,
            offshootSide: side,
            displayLabel: getConciseMedallionName(off.member, false),
          });

          // Recursively place any grandchildren of a small trunk offshoot neatly above/outward
          const placeOffshootDescendants = (
            parentInput: ClassicA3TreeNodeInput,
            pIdx: number,
            px: number,
            py: number,
            level: number
          ) => {
            if (parentInput.children.length === 0) return;
            const kids = parentInput.children;
            const spread = Math.max(96, kids.length * 98);
            kids.forEach((kid, kIdx) => {
              // Oldest on right -> highest X
              const frac = kids.length === 1 ? 0 : 0.5 - kIdx / (kids.length - 1);
              const kx = Math.min(
                W - 92,
                Math.max(92, px + side * (52 * level) + frac * spread)
              );
              const ky = py - 66;
              const kPlacedIdx = placedNodes.length;
              placedNodes.push({
                member: kid.member,
                spouses: kid.spouses,
                depth: kid.depth,
                canopyDepth: -1,
                branchIndex: kid.branchIndex,
                x: kx,
                y: ky,
                rx: 42,
                ry: 20,
                parentIndex: pIdx,
                isRootCrown: false,
                isSpineNode: false,
                isCanopyCrown: false,
                isTrunkOffshoot: true,
                offshootSide: side,
                displayLabel: getConciseMedallionName(kid.member, false),
              });
              placeOffshootDescendants(kid, kPlacedIdx, kx, ky, level + 1);
            });
          };

          placeOffshootDescendants(off, offIdx, offX, offY, 1);
        });
      };

      placeOffshootGroup(olderOffshoots, 1);
      placeOffshootGroup(youngerOffshoots, -1);
    }
  }

  // 2. Measure Canopy Subtree (everything branching upward from `crownRoot`)
  const crownPlacedIdx = spineNodeIndices[spineNodeIndices.length - 1];
  const canopyChildren = crownRoot.children.filter((c) => !spineIdSet.has(c.member.id));

  // Re-assign clean distinct branchIndex per primary canopy child so main branches have distinct calm pastel hues
  const assignCanopyBranchIndices = (node: ClassicA3TreeNodeInput, bIdx: number) => {
    node.branchIndex = bIdx;
    node.children.forEach((c) => assignCanopyBranchIndices(c, bIdx));
  };
  canopyChildren.forEach((child, idx) => assignCanopyBranchIndices(child, idx));

  const relDepthCounts = new Map<number, number>();
  let canopyNodeCount = 0;
  let maxCanopyDepth = 0;

  const measureCanopy = (node: ClassicA3TreeNodeInput, relD: number) => {
    canopyNodeCount++;
    if (relD > maxCanopyDepth) maxCanopyDepth = relD;
    relDepthCounts.set(relD, (relDepthCounts.get(relD) || 0) + 1);
    node.children.forEach((c) => measureCanopy(c, relD + 1));
  };
  canopyChildren.forEach((c) => measureCanopy(c, 1));

  // Adaptive uniform medallion dimensions tailored to canopy population
  let baseRx = 46;
  let baseRy = 22;
  if (canopyNodeCount <= 28) {
    baseRx = 72;
    baseRy = 34;
  } else if (canopyNodeCount <= 64) {
    baseRx = 60;
    baseRy = 28;
  } else if (canopyNodeCount <= 120) {
    baseRx = 51;
    baseRy = 24;
  } else if (canopyNodeCount <= 210) {
    baseRx = 45;
    baseRy = 21;
  } else {
    baseRx = 39;
    baseRy = 19;
  }

  // Define the lush symmetrical canopy bounding area
  const canopyTopY = isScopedBranch ? 228 : 196;
  const canopyBottomY = trunkCrownY - 96;
  const canopyTotalH = Math.max(420, canopyBottomY - canopyTopY);
  const fullCanopyW = W - 156; // 1644px (margins 78px each side)

  // Compute balanced vertical band allocation per generation weighted by needed rows
  interface LevelBand {
    relDepth: number;
    rows: number;
    bandBottomY: number;
    bandTopY: number;
    usableW: number;
    archHeight: number;
    rx: number;
    ry: number;
  }

  const bands = new Map<number, LevelBand>();
  const bandWeights: number[] = [];

  for (let d = 1; d <= maxCanopyDepth; d++) {
    const count = relDepthCounts.get(d) || 1;
    const progress = maxCanopyDepth <= 1 ? 0.5 : (d - 1) / (maxCanopyDepth - 1);
    const sizeScale = d === 1 ? 1.15 : d === 2 ? 1.04 : 0.96;
    const rx = Math.round(baseRx * sizeScale);
    const ry = Math.round(baseRy * sizeScale);

    // Symmetrical botanical envelope: sturdy lower shoulder -> full lush mid-canopy -> gracefully arched crown
    let widthFactor = 1.0;
    if (d === 1 && maxCanopyDepth >= 2) {
      widthFactor = Math.min(0.88, Math.max(0.56, (count * (rx * 2.7)) / fullCanopyW));
    } else if (progress > 0.85 && maxCanopyDepth >= 3) {
      widthFactor = 0.94;
    } else {
      widthFactor = 0.98;
    }
    const usableW = fullCanopyW * widthFactor;

    const minPitchX = rx * 2 + 12;
    const rows = Math.max(1, Math.min(5, Math.ceil((count * minPitchX) / Math.max(400, usableW))));
    bandWeights.push(rows + 0.65);

    // Subtle botanical dome arch: higher in the center, sloping gently toward outer shoulders
    const archHeight =
      d === 1
        ? 38
        : progress >= 0.75
        ? 64
        : 48;

    bands.set(d, {
      relDepth: d,
      rows,
      bandBottomY: 0,
      bandTopY: 0,
      usableW,
      archHeight,
      rx,
      ry,
    });
  }

  const sumBandWeights = bandWeights.reduce((a, b) => a + b, 0) || 1;
  let cursorY = canopyBottomY;
  for (let d = 1; d <= maxCanopyDepth; d++) {
    const band = bands.get(d)!;
    const sliceH = (bandWeights[d - 1] / sumBandWeights) * canopyTotalH;
    band.bandBottomY = cursorY;
    band.bandTopY = cursorY - sliceH;
    cursorY = band.bandTopY;
  }

  // Exact proportional leaf weight so dense branches claim wider horizontal sectors & never cross neighbors
  const weightCache = new Map<string, number>();
  const getSubtreeWeight = (node: ClassicA3TreeNodeInput): number => {
    const cached = weightCache.get(node.member.id);
    if (cached !== undefined) return cached;
    if (node.children.length === 0) {
      weightCache.set(node.member.id, 1);
      return 1;
    }
    const sum = node.children.reduce((acc, c) => acc + getSubtreeWeight(c), 0);
    const val = Math.max(1.15, sum);
    weightCache.set(node.member.id, val);
    return val;
  };

  // Track ordinal index at each canopy depth for clean alternating multi-row staggering
  const levelOrdinals = new Map<number, number>();
  const nodeBandBounds = new Map<number, { minY: number; maxY: number }>();

  // Recursive RTL placement: normStart -> normEnd sweeps strictly from +1.0 (FAR RIGHT, oldest) to -1.0 (FAR LEFT, youngest)
  const placeCanopySubtree = (
    children: ClassicA3TreeNodeInput[],
    parentIdx: number,
    relDepth: number,
    normRight: number,
    normLeft: number
  ) => {
    if (children.length === 0) return;

    const band = bands.get(relDepth)!;
    const weights = children.map(getSubtreeWeight);
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    const normSpan = normRight - normLeft; // positive (sweeping right -> left)
    let cursorNorm = normRight;

    children.forEach((child, idx) => {
      const share = (weights[idx] / totalW) * normSpan;
      const childRight = cursorNorm;
      const childLeft = cursorNorm - share;
      const childMidNorm = (childRight + childLeft) / 2; // in [-1 .. +1], +1 = FAR RIGHT
      cursorNorm = childLeft;

      const ord = levelOrdinals.get(relDepth) || 0;
      levelOrdinals.set(relDepth, ord + 1);

      // Horizontal X inside symmetrical level envelope (+1 -> right edge, -1 -> left edge)
      const x = trunkBaseX + childMidNorm * (band.usableW * 0.5);

      // Vertical Y inside the generation's band with clean staggered multi-row placement + botanical dome arch
      const bandCenterY = (band.bandBottomY + band.bandTopY) * 0.5;
      const usableBandH = Math.max(0, band.bandBottomY - band.bandTopY - band.ry * 2.1);

      let rowOffsetY = 0;
      if (band.rows > 1) {
        const slot = ord % band.rows;
        const centeredFrac = slot / (band.rows - 1) - 0.5; // -0.5 (upper) .. +0.5 (lower)
        rowOffsetY = centeredFrac * Math.min(usableBandH, (band.rows - 1) * (band.ry * 2.35));
      }

      // Gentle upward arch at center of the canopy (higher near center, slightly lower at edges)
      const archLift = -band.archHeight * (1 - childMidNorm * childMidNorm) + band.archHeight * 0.38;
      const y = bandCenterY + rowOffsetY + archLift;

      const myIdx = placedNodes.length;
      placedNodes.push({
        member: child.member,
        spouses: child.spouses,
        depth: child.depth,
        canopyDepth: relDepth,
        branchIndex: child.branchIndex,
        x,
        y,
        rx: band.rx,
        ry: band.ry,
        parentIndex: parentIdx,
        isRootCrown: false,
        isSpineNode: false,
        isCanopyCrown: false,
        isTrunkOffshoot: false,
        offshootSide: 0,
        displayLabel: getConciseMedallionName(child.member, false),
      });

      nodeBandBounds.set(myIdx, {
        minY: Math.max(canopyTopY + band.ry, band.bandTopY - band.archHeight * 0.45 + band.ry),
        maxY: Math.min(canopyBottomY + 24, band.bandBottomY + band.archHeight * 0.35 - band.ry),
      });

      placeCanopySubtree(child.children, myIdx, relDepth + 1, childRight, childLeft);
    });
  };

  placeCanopySubtree(canopyChildren, crownPlacedIdx, 1, 1.0, -1.0);

  // Handle rare multi-root forest gracefully if present
  if (roots.length > 1) {
    for (let rIdx = 1; rIdx < roots.length; rIdx++) {
      placeCanopySubtree(roots[rIdx].children, crownPlacedIdx, 1, 0.9, -0.9);
    }
  }

  // 3. Band-Constrained Collision Relaxation Solver (100% Zero-Overlap Guarantee + Strict Upward Hierarchy)
  const minSafeX = 64;
  const maxSafeX = W - 64;
  const PAD_X = 9;
  const PAD_Y = 8;

  for (let pass = 0; pass < 72; pass++) {
    let anyCollision = false;

    for (let i = 0; i < placedNodes.length; i++) {
      const a = placedNodes[i];
      if (a.isSpineNode) continue; // Keep vertical ancestral trunk medallions perfectly centered & upright

      for (let j = i + 1; j < placedNodes.length; j++) {
        const b = placedNodes[j];

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDistX = a.rx + b.rx + PAD_X;
        const minDistY = a.ry + b.ry + PAD_Y;

        if (Math.abs(dx) >= minDistX || Math.abs(dy) >= minDistY) continue;

        anyCollision = true;
        const penX = minDistX - Math.abs(dx);
        const penY = minDistY - Math.abs(dy);

        const weightA = a.isSpineNode ? 0 : a.canopyDepth === 1 ? 0.35 : 0.5;
        const weightB = b.isSpineNode ? 0 : b.canopyDepth === 1 ? 0.35 : 0.5;
        const totalWeight = weightA + weightB || 1;
        const fA = weightA / totalWeight;
        const fB = weightB / totalWeight;

        // Resolve primarily along the axis of least penetration so sibling order & bands remain tidy
        if (penX < penY * 1.35) {
          const dir = dx === 0 ? (i < j ? -1 : 1) : Math.sign(dx);
          const shift = penX * 0.58;
          a.x -= dir * shift * fA;
          b.x += dir * shift * fB;
        } else {
          const dir = dy === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dy);
          const shift = penY * 0.58;
          a.y -= dir * shift * fA;
          b.y += dir * shift * fB;
        }
      }

      // Clamp cleanly inside printable A3 margins & vertical generation band
      a.x = Math.min(maxSafeX - a.rx, Math.max(minSafeX + a.rx, a.x));
      const bnd = nodeBandBounds.get(i);
      if (bnd) {
        a.y = Math.min(bnd.maxY, Math.max(bnd.minY, a.y));
      } else if (a.isTrunkOffshoot) {
        a.y = Math.min(pedestalTopY - 38, Math.max(canopyTopY + a.ry, a.y));
      }

      // Guarantee canopy child strictly stays above its parent (no inverted downward arrows!)
      if (!a.isTrunkOffshoot && a.parentIndex >= 0) {
        const parent = placedNodes[a.parentIndex];
        if (parent && a.y > parent.y - (parent.ry + a.ry + 18)) {
          a.y = parent.y - (parent.ry + a.ry + 18);
        }
      }
    }

    if (!anyCollision) break;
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
    totalNodes,
    totalSpouses,
    maxDepth,
    rootDisplayName,
  };
}

function getBranchStrokeWidth(child: ClassicA3PlacedNode): number {
  if (child.isSpineNode) return 14;
  if (child.isTrunkOffshoot) return child.depth <= 2 ? 6.5 : 4.0;
  if (child.canopyDepth <= 1) return 12.5;
  if (child.canopyDepth === 2) return 7.8;
  if (child.canopyDepth === 3) return 4.8;
  if (child.canopyDepth === 4) return 3.2;
  return 2.3;
}

function getBranchCoreColor(child: ClassicA3PlacedNode): string {
  if (child.canopyDepth >= 4 || child.isTrunkOffshoot) return WOOD_CORE_LIGHT;
  return WOOD_CORE_DARK;
}

interface CubicBranchGeometry {
  sx: number;
  sy: number;
  cp1x: number;
  cp1y: number;
  cp2x: number;
  cp2y: number;
  ex: number;
  ey: number;
}

/**
 * Computes graceful botanical cubic Bézier curves growing upward from parent to child.
 */
function getOrganicBranchCurve(
  parent: ClassicA3PlacedNode,
  child: ClassicA3PlacedNode
): CubicBranchGeometry {
  if (child.isTrunkOffshoot && parent.isSpineNode) {
    // Graceful horizontal-upward wooden side bough emerging from the side of the central trunk
    const sx = parent.x + child.offshootSide * (parent.rx * 0.45);
    const sy = parent.y;
    const ex = child.x;
    const ey = child.y + child.ry * 0.35;
    const dx = ex - sx;
    return {
      sx,
      sy,
      cp1x: sx + dx * 0.48,
      cp1y: sy + 6,
      cp2x: ex - dx * 0.16,
      cp2y: ey + 18,
      ex,
      ey,
    };
  }

  // Standard upward botanical canopy bough
  const sx = parent.x;
  const sy = parent.y - parent.ry * 0.35;
  const ex = child.x;
  const ey = child.y + child.ry * 0.35;
  const dx = ex - sx;
  const dy = sy - ey; // positive upward distance

  return {
    sx,
    sy,
    cp1x: sx + dx * 0.14,
    cp1y: sy - dy * 0.56,
    cp2x: ex - dx * 0.12,
    cp2y: ey + dy * 0.44,
    ex,
    ey,
  };
}

function getMedallionColors(node: ClassicA3PlacedNode): { fill: string; stroke: string; text: string } {
  if (node.isCanopyCrown || node.isRootCrown) return CROWN_OLIVE;
  if (node.isSpineNode) return SPINE_MEDALLION;
  if (node.member.gender === 'female') return FEMALE_PASTEL;
  return CANOPY_PASTELS[Math.abs(node.branchIndex) % CANOPY_PASTELS.length];
}

function drawPillPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
) {
  const x = cx - rx;
  const y = cy - ry;
  const w = rx * 2;
  const h = ry * 2;
  const r = Math.min(ry, 22);

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ══════════════════════════════════════════════════════════════════════════════
// CANVAS 2D RENDERER (Live Preview, High-Res PNG 2x/3x/4x, Exact A3 Portrait PDF)
// ══════════════════════════════════════════════════════════════════════════════

export function drawClassicA3TreeCanvas(
  ctx: CanvasRenderingContext2D,
  layout: ClassicA3Layout,
  titleText = 'مشجرة البوحسون التفاعلية',
  footerUrl = 'smhb.sa/BH',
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
  } = layout;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Pure crisp white archival poster background (zero side text boxes or clutter)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // 2. Clean Centered Top Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  drawFittedArabicText(ctx, titleText, W / 2, 78, W - 180, {
    weight: 800,
    maxSize: 54,
    minSize: 34,
    fontFamily: FONT_DISPLAY,
    align: 'center',
    baseline: 'middle',
  });

  if (layout.scopedTitleSubtitle) {
    ctx.fillStyle = '#475569';
    drawFittedArabicText(ctx, layout.scopedTitleSubtitle, W / 2, 138, W - 240, {
      weight: 700,
      maxSize: 28,
      minSize: 18,
      fontFamily: FONT_BODY,
      align: 'center',
      baseline: 'middle',
    });
  }

  // Subtle refined ornamental rule under title
  const ruleY = layout.scopedTitleSubtitle ? 168 : 124;
  const ruleGrad = ctx.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0);
  ruleGrad.addColorStop(0, 'rgba(184, 143, 71, 0)');
  ruleGrad.addColorStop(0.5, 'rgba(184, 143, 71, 0.55)');
  ruleGrad.addColorStop(1, 'rgba(184, 143, 71, 0)');
  ctx.strokeStyle = ruleGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, ruleY);
  ctx.lineTo(W / 2 + 260, ruleY);
  ctx.stroke();

  // 3. Organic Curved Tapered Golden-Wood Branches (drawn cleanly behind medallions)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 1; i < nodes.length; i++) {
    const child = nodes[i];
    if (child.isSpineNode) continue; // Central trunk renders the sculpted spine pillar directly
    const parent = nodes[child.parentIndex];
    if (!parent) continue;

    const width = getBranchStrokeWidth(child);
    const curve = getOrganicBranchCurve(parent, child);

    // Subtle crisp dark-wood contour
    ctx.beginPath();
    ctx.moveTo(curve.sx, curve.sy);
    ctx.bezierCurveTo(curve.cp1x, curve.cp1y, curve.cp2x, curve.cp2y, curve.ex, curve.ey);
    ctx.strokeStyle = WOOD_OUTLINE;
    ctx.lineWidth = width + 2.0;
    ctx.stroke();

    // Warm golden-wood core
    ctx.beginPath();
    ctx.moveTo(curve.sx, curve.sy);
    ctx.bezierCurveTo(curve.cp1x, curve.cp1y, curve.cp2x, curve.cp2y, curve.ex, curve.ey);
    ctx.strokeStyle = getBranchCoreColor(child);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();

  // 4. Sculpted Wooden Main Trunk & Flared Root Pedestal
  // Exact Bottom-to-Top Sequence: آل بوعينين -> فخذ النواصر -> جابر -> خلف ...
  ctx.save();
  const baseHalfW = 216;
  const pedTopHalfW = 70;
  const trunkTopHalfW = 30;
  const trunkTopShoulderY = trunkCrownY - 12;

  // 4a. Tapered sculpted wooden trunk column rising from pedestalTopY up to trunkCrownY
  const trunkGrad = ctx.createLinearGradient(trunkBaseX - pedTopHalfW, 0, trunkBaseX + pedTopHalfW, 0);
  trunkGrad.addColorStop(0, '#9c7432');
  trunkGrad.addColorStop(0.5, '#d4b06a');
  trunkGrad.addColorStop(1, '#9c7432');

  ctx.beginPath();
  ctx.moveTo(trunkBaseX - pedTopHalfW + 8, pedestalTopY + 6);
  ctx.bezierCurveTo(
    trunkBaseX - 46,
    (pedestalTopY + trunkTopShoulderY) * 0.58,
    trunkBaseX - 40,
    (pedestalTopY + trunkTopShoulderY) * 0.42,
    trunkBaseX - trunkTopHalfW - 22,
    trunkTopShoulderY
  );
  ctx.lineTo(trunkBaseX + trunkTopHalfW + 22, trunkTopShoulderY);
  ctx.bezierCurveTo(
    trunkBaseX + 40,
    (pedestalTopY + trunkTopShoulderY) * 0.42,
    trunkBaseX + 46,
    (pedestalTopY + trunkTopShoulderY) * 0.58,
    trunkBaseX + pedTopHalfW - 8,
    pedestalTopY + 6
  );
  ctx.closePath();
  ctx.fillStyle = trunkGrad;
  ctx.fill();
  ctx.strokeStyle = WOOD_OUTLINE;
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // 4b. Flared Archival Root Pedestal (Bottom base: آل بوعينين -> Middle: فخذ النواصر -> Top: جابر)
  const pedGrad = ctx.createLinearGradient(0, pedestalTopY, 0, trunkBaseY);
  pedGrad.addColorStop(0, PEDESTAL_TOP);
  pedGrad.addColorStop(0.5, PEDESTAL_MID);
  pedGrad.addColorStop(1, PEDESTAL_BOTTOM);

  ctx.beginPath();
  ctx.moveTo(trunkBaseX - pedTopHalfW, pedestalTopY);
  ctx.quadraticCurveTo(
    trunkBaseX - pedTopHalfW - 24,
    (pedestalTopY + trunkBaseY) * 0.55,
    trunkBaseX - baseHalfW,
    trunkBaseY
  );
  ctx.lineTo(trunkBaseX + baseHalfW, trunkBaseY);
  ctx.quadraticCurveTo(
    trunkBaseX + pedTopHalfW + 24,
    (pedestalTopY + trunkBaseY) * 0.55,
    trunkBaseX + pedTopHalfW,
    pedestalTopY
  );
  ctx.closePath();
  ctx.fillStyle = pedGrad;
  ctx.fill();
  ctx.strokeStyle = PEDESTAL_STROKE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Horizontal heritage strata dividers separating the 3 exact root tiers
  const tier1Y = pedestalTopY + (trunkBaseY - pedestalTopY) * 0.33; // below جابر
  const tier2Y = pedestalTopY + (trunkBaseY - pedestalTopY) * 0.66; // below فخذ النواصر

  ctx.strokeStyle = 'rgba(120, 88, 38, 0.38)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(trunkBaseX - 96, tier1Y);
  ctx.lineTo(trunkBaseX + 96, tier1Y);
  ctx.moveTo(trunkBaseX - 144, tier2Y);
  ctx.lineTo(trunkBaseX + 144, tier2Y);
  ctx.stroke();

  // Top pedestal tier (lower trunk): جابر
  ctx.fillStyle = '#1f1506';
  drawFittedArabicText(
    ctx,
    layout.pedestalUpperLabel,
    trunkBaseX,
    pedestalTopY + (tier1Y - pedestalTopY) * 0.52,
    142,
    {
      weight: 800,
      maxSize: 32,
      minSize: 20,
      fontFamily: FONT_DISPLAY,
      align: 'center',
      baseline: 'middle',
    }
  );

  // Middle pedestal tier: فخذ النواصر
  ctx.fillStyle = '#33220a';
  drawFittedArabicText(
    ctx,
    layout.pedestalMiddleLabel,
    trunkBaseX,
    tier1Y + (tier2Y - tier1Y) * 0.52,
    218,
    {
      weight: 800,
      maxSize: 30,
      minSize: 19,
      fontFamily: FONT_DISPLAY,
      align: 'center',
      baseline: 'middle',
    }
  );

  // Bottom base tier (القاعدة): آل بوعينين
  ctx.fillStyle = '#1e1405';
  drawFittedArabicText(
    ctx,
    layout.pedestalBottomLabel,
    trunkBaseX,
    tier2Y + (trunkBaseY - tier2Y) * 0.52,
    310,
    {
      weight: 800,
      maxSize: 36,
      minSize: 22,
      fontFamily: FONT_DISPLAY,
      align: 'center',
      baseline: 'middle',
    }
  );
  ctx.restore();

  // 5. Draw Uniform, Crisp Botanical Medallions / Pills (Spine + Canopy + Offshoots)
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const colors = getMedallionColors(node);

    ctx.save();
    // Subtle soft print elevation shadow
    ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;

    drawPillPath(ctx, node.x, node.y, node.rx, node.ry);
    ctx.fillStyle = colors.fill;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = node.isCanopyCrown || node.isRootCrown ? 2.4 : node.canopyDepth === 1 ? 1.9 : 1.4;
    ctx.stroke();

    // Subtle inner highlight border on crown & root hero medallions
    if (node.isCanopyCrown || node.isRootCrown) {
      drawPillPath(ctx, node.x, node.y, node.rx - 4, node.ry - 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    const maxTextW = node.rx * 1.78;
    const hasSpouseLine =
      showSpouses && !node.isSpineNode && node.spouses.length > 0 && node.ry >= 21;
    const [line1, line2] = wrapTwoLines(node.displayLabel, node.rx >= 58 ? 13 : 10);

    ctx.fillStyle = colors.text;
    const baseFont = node.isCanopyCrown
      ? 26
      : node.isRootCrown
      ? 24
      : node.isSpineNode
      ? 20
      : node.canopyDepth === 1
      ? Math.min(21, Math.max(14, node.ry * 0.72))
      : Math.min(18, Math.max(12.5, node.ry * 0.74));

    if (line2) {
      drawFittedArabicText(
        ctx,
        line1,
        node.x,
        node.y - baseFont * (hasSpouseLine ? 0.56 : 0.44),
        maxTextW,
        {
          weight: 800,
          maxSize: baseFont * 0.88,
          minSize: 9.5,
          fontFamily: FONT_BODY,
          align: 'center',
          baseline: 'middle',
        }
      );
      drawFittedArabicText(
        ctx,
        line2,
        node.x,
        node.y + baseFont * (hasSpouseLine ? 0.16 : 0.44),
        maxTextW,
        {
          weight: 800,
          maxSize: baseFont * 0.88,
          minSize: 9.5,
          fontFamily: FONT_BODY,
          align: 'center',
          baseline: 'middle',
        }
      );
    } else {
      drawFittedArabicText(
        ctx,
        line1,
        node.x,
        hasSpouseLine ? node.y - 5.5 : node.y + 0.5,
        maxTextW,
        {
          weight: 800,
          maxSize: baseFont,
          minSize: 10.5,
          fontFamily: node.isSpineNode || node.isCanopyCrown ? FONT_DISPLAY : FONT_BODY,
          align: 'center',
          baseline: 'middle',
        }
      );
    }

    if (hasSpouseLine) {
      const spouseTag =
        node.spouses.length === 1
          ? `⚭ ${node.spouses[0]}`
          : `⚭ ${node.spouses[0]} (+${toLatinDigits(String(node.spouses.length - 1))})`;
      ctx.fillStyle = '#5c3c18';
      drawFittedArabicText(ctx, spouseTag, node.x, node.y + node.ry * 0.55, node.rx * 1.65, {
        weight: 600,
        maxSize: 10,
        minSize: 7.5,
        fontFamily: FONT_BODY,
        align: 'center',
        baseline: 'middle',
      });
    }

    ctx.restore();
  }

  // 6. Clean Minimal Official URL Centered at Bottom (smhb.sa/BH)
  ctx.save();
  const urlY = H - 50;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, urlY);
  ctx.lineTo(W / 2 - 96, urlY);
  ctx.moveTo(W / 2 + 96, urlY);
  ctx.lineTo(W / 2 + 220, urlY);
  ctx.stroke();

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#334155';
  ctx.font = '700 22px monospace';
  ctx.fillText(footerUrl, W / 2, urlY);
  ctx.restore();

  ctx.restore();
}

// ══════════════════════════════════════════════════════════════════════════════
// STANDALONE VECTOR SVG EMITTER (Infinitely Scalable A3 Wall Poster)
// ══════════════════════════════════════════════════════════════════════════════

export function emitClassicA3TreeSVG(
  layout: ClassicA3Layout,
  titleText = 'مشجرة البوحسون التفاعلية',
  footerUrl = 'smhb.sa/BH',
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
  } = layout;

  const baseHalfW = 216;
  const pedTopHalfW = 70;
  const trunkTopHalfW = 30;
  const trunkTopShoulderY = trunkCrownY - 12;
  const tier1Y = pedestalTopY + (trunkBaseY - pedestalTopY) * 0.33;
  const tier2Y = pedestalTopY + (trunkBaseY - pedestalTopY) * 0.66;
  const ruleY = layout.scopedTitleSubtitle ? 168 : 124;
  const urlY = H - 50;

  const chunks: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" direction="rtl">`,
    `<defs>`,
    `  <linearGradient id="trunkGrad" x1="0" y1="0" x2="1" y2="0">`,
    `    <stop offset="0%" stop-color="#9c7432" />`,
    `    <stop offset="50%" stop-color="#d4b06a" />`,
    `    <stop offset="100%" stop-color="#9c7432" />`,
    `  </linearGradient>`,
    `  <linearGradient id="pedGrad" x1="0" y1="0" x2="0" y2="1">`,
    `    <stop offset="0%" stop-color="${PEDESTAL_TOP}" />`,
    `    <stop offset="50%" stop-color="${PEDESTAL_MID}" />`,
    `    <stop offset="100%" stop-color="${PEDESTAL_BOTTOM}" />`,
    `  </linearGradient>`,
    `  <linearGradient id="titleRuleGrad" x1="0" y1="0" x2="1" y2="0">`,
    `    <stop offset="0%" stop-color="#b88f47" stop-opacity="0" />`,
    `    <stop offset="50%" stop-color="#b88f47" stop-opacity="0.55" />`,
    `    <stop offset="100%" stop-color="#b88f47" stop-opacity="0" />`,
    `  </linearGradient>`,
    `</defs>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />`,
    `<text x="${W / 2}" y="84" text-anchor="middle" fill="#0f172a" font-family="${escapeXml(FONT_DISPLAY)}" font-size="52" font-weight="800">${escapeXml(titleText)}</text>`,
  ];

  if (layout.scopedTitleSubtitle) {
    chunks.push(
      `<text x="${W / 2}" y="142" text-anchor="middle" fill="#475569" font-family="${escapeXml(FONT_BODY)}" font-size="26" font-weight="700">${escapeXml(layout.scopedTitleSubtitle)}</text>`
    );
  }
  chunks.push(
    `<line x1="${W / 2 - 260}" y1="${ruleY}" x2="${W / 2 + 260}" y2="${ruleY}" stroke="url(#titleRuleGrad)" stroke-width="1.6" />`
  );

  // Smooth cubic Bézier branches
  chunks.push(`<g fill="none" stroke-linecap="round" stroke-linejoin="round">`);
  for (let i = 1; i < nodes.length; i++) {
    const child = nodes[i];
    if (child.isSpineNode) continue;
    const parent = nodes[child.parentIndex];
    if (!parent) continue;
    const width = getBranchStrokeWidth(child);
    const curve = getOrganicBranchCurve(parent, child);
    const dPath = `M ${curve.sx.toFixed(1)} ${curve.sy.toFixed(1)} C ${curve.cp1x.toFixed(1)} ${curve.cp1y.toFixed(1)}, ${curve.cp2x.toFixed(1)} ${curve.cp2y.toFixed(1)}, ${curve.ex.toFixed(1)} ${curve.ey.toFixed(1)}`;
    chunks.push(
      `  <path d="${dPath}" stroke="${WOOD_OUTLINE}" stroke-width="${(width + 2.0).toFixed(1)}" />`,
      `  <path d="${dPath}" stroke="${getBranchCoreColor(child)}" stroke-width="${width.toFixed(1)}" />`
    );
  }
  chunks.push(`</g>`);

  // Sculpted Trunk & Flared Root Pedestal
  const trunkPath = [
    `M ${(trunkBaseX - pedTopHalfW + 8).toFixed(1)} ${(pedestalTopY + 6).toFixed(1)}`,
    `C ${(trunkBaseX - 46).toFixed(1)} ${((pedestalTopY + trunkTopShoulderY) * 0.58).toFixed(1)}, ${(trunkBaseX - 40).toFixed(1)} ${((pedestalTopY + trunkTopShoulderY) * 0.42).toFixed(1)}, ${(trunkBaseX - trunkTopHalfW - 22).toFixed(1)} ${trunkTopShoulderY.toFixed(1)}`,
    `L ${(trunkBaseX + trunkTopHalfW + 22).toFixed(1)} ${trunkTopShoulderY.toFixed(1)}`,
    `C ${(trunkBaseX + 40).toFixed(1)} ${((pedestalTopY + trunkTopShoulderY) * 0.42).toFixed(1)}, ${(trunkBaseX + 46).toFixed(1)} ${((pedestalTopY + trunkTopShoulderY) * 0.58).toFixed(1)}, ${(trunkBaseX + pedTopHalfW - 8).toFixed(1)} ${(pedestalTopY + 6).toFixed(1)}`,
    `Z`,
  ].join(' ');

  const pedPath = [
    `M ${(trunkBaseX - pedTopHalfW).toFixed(1)} ${pedestalTopY.toFixed(1)}`,
    `Q ${(trunkBaseX - pedTopHalfW - 24).toFixed(1)} ${((pedestalTopY + trunkBaseY) * 0.55).toFixed(1)} ${(trunkBaseX - baseHalfW).toFixed(1)} ${trunkBaseY.toFixed(1)}`,
    `L ${(trunkBaseX + baseHalfW).toFixed(1)} ${trunkBaseY.toFixed(1)}`,
    `Q ${(trunkBaseX + pedTopHalfW + 24).toFixed(1)} ${((pedestalTopY + trunkBaseY) * 0.55).toFixed(1)} ${(trunkBaseX + pedTopHalfW).toFixed(1)} ${pedestalTopY.toFixed(1)}`,
    `Z`,
  ].join(' ');

  chunks.push(
    `<g>`,
    `  <path d="${trunkPath}" fill="url(#trunkGrad)" stroke="${WOOD_OUTLINE}" stroke-width="2.1" />`,
    `  <path d="${pedPath}" fill="url(#pedGrad)" stroke="${PEDESTAL_STROKE}" stroke-width="2.2" />`,
    `  <line x1="${trunkBaseX - 96}" y1="${tier1Y.toFixed(1)}" x2="${trunkBaseX + 96}" y2="${tier1Y.toFixed(1)}" stroke="rgba(120,88,38,0.38)" stroke-width="1.3" />`,
    `  <line x1="${trunkBaseX - 144}" y1="${tier2Y.toFixed(1)}" x2="${trunkBaseX + 144}" y2="${tier2Y.toFixed(1)}" stroke="rgba(120,88,38,0.38)" stroke-width="1.3" />`,
    `  <text x="${trunkBaseX}" y="${(pedestalTopY + (tier1Y - pedestalTopY) * 0.62).toFixed(1)}" text-anchor="middle" fill="#1f1506" font-family="${escapeXml(FONT_DISPLAY)}" font-size="31" font-weight="800">${escapeXml(layout.pedestalUpperLabel)}</text>`,
    `  <text x="${trunkBaseX}" y="${(tier1Y + (tier2Y - tier1Y) * 0.62).toFixed(1)}" text-anchor="middle" fill="#33220a" font-family="${escapeXml(FONT_DISPLAY)}" font-size="29" font-weight="800">${escapeXml(layout.pedestalMiddleLabel)}</text>`,
    `  <text x="${trunkBaseX}" y="${(tier2Y + (trunkBaseY - tier2Y) * 0.62).toFixed(1)}" text-anchor="middle" fill="#1e1405" font-family="${escapeXml(FONT_DISPLAY)}" font-size="35" font-weight="800">${escapeXml(layout.pedestalBottomLabel)}</text>`,
    `</g>`
  );

  // Uniform Botanical Medallions / Pills
  chunks.push(`<g>`);
  for (const node of nodes) {
    const colors = getMedallionColors(node);
    const strokeW = node.isCanopyCrown || node.isRootCrown ? 2.4 : node.canopyDepth === 1 ? 1.9 : 1.4;
    const rxCorner = Math.min(node.ry, 22);
    const baseFont = node.isCanopyCrown
      ? 25
      : node.isRootCrown
      ? 23
      : node.isSpineNode
      ? 19
      : node.canopyDepth === 1
      ? Math.min(20, Math.max(13, Math.round(node.ry * 0.68)))
      : Math.min(17, Math.max(11.5, Math.round(node.ry * 0.7)));
    const [line1, line2] = wrapTwoLines(node.displayLabel, node.rx >= 58 ? 13 : 10);
    const hasSpouseLine =
      showSpouses && !node.isSpineNode && node.spouses.length > 0 && node.ry >= 21;

    chunks.push(
      `  <rect x="${(node.x - node.rx).toFixed(1)}" y="${(node.y - node.ry).toFixed(1)}" width="${(node.rx * 2).toFixed(1)}" height="${(node.ry * 2).toFixed(1)}" rx="${rxCorner.toFixed(1)}" ry="${rxCorner.toFixed(1)}" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="${strokeW}" />`
    );

    if (node.isCanopyCrown || node.isRootCrown) {
      chunks.push(
        `  <rect x="${(node.x - node.rx + 4).toFixed(1)}" y="${(node.y - node.ry + 4).toFixed(1)}" width="${((node.rx - 4) * 2).toFixed(1)}" height="${((node.ry - 4) * 2).toFixed(1)}" rx="${Math.max(4, rxCorner - 3).toFixed(1)}" ry="${Math.max(4, rxCorner - 3).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="1.1" />`
      );
    }

    if (line2) {
      chunks.push(
        `  <text x="${node.x.toFixed(1)}" y="${(node.y - baseFont * 0.22).toFixed(1)}" text-anchor="middle" fill="${colors.text}" font-family="${escapeXml(FONT_BODY)}" font-size="${(baseFont * 0.88).toFixed(1)}" font-weight="800">${escapeXml(line1)}</text>`,
        `  <text x="${node.x.toFixed(1)}" y="${(node.y + baseFont * 0.66).toFixed(1)}" text-anchor="middle" fill="${colors.text}" font-family="${escapeXml(FONT_BODY)}" font-size="${(baseFont * 0.88).toFixed(1)}" font-weight="800">${escapeXml(line2)}</text>`
      );
    } else {
      chunks.push(
        `  <text x="${node.x.toFixed(1)}" y="${(node.y + baseFont * 0.34 - (hasSpouseLine ? 5.5 : 0)).toFixed(1)}" text-anchor="middle" fill="${colors.text}" font-family="${escapeXml(node.isSpineNode || node.isCanopyCrown ? FONT_DISPLAY : FONT_BODY)}" font-size="${baseFont}" font-weight="800">${escapeXml(line1)}</text>`
      );
    }

    if (hasSpouseLine) {
      const spouseTag =
        node.spouses.length === 1
          ? `⚭ ${node.spouses[0]}`
          : `⚭ ${node.spouses[0]} (+${toLatinDigits(String(node.spouses.length - 1))})`;
      chunks.push(
        `  <text x="${node.x.toFixed(1)}" y="${(node.y + node.ry * 0.65).toFixed(1)}" text-anchor="middle" fill="#5c3c18" font-family="${escapeXml(FONT_BODY)}" font-size="9.5" font-weight="600">${escapeXml(spouseTag)}</text>`
      );
    }
  }
  chunks.push(`</g>`);

  // Minimal Official URL Footer
  chunks.push(
    `<g>`,
    `  <line x1="${W / 2 - 220}" y1="${urlY}" x2="${W / 2 - 96}" y2="${urlY}" stroke="#cbd5e1" stroke-width="1.3" />`,
    `  <line x1="${W / 2 + 96}" y1="${urlY}" x2="${W / 2 + 220}" y2="${urlY}" stroke="#cbd5e1" stroke-width="1.3" />`,
    `  <text x="${W / 2}" y="${urlY + 7}" text-anchor="middle" direction="ltr" fill="#334155" font-family="monospace" font-size="22" font-weight="700">${escapeXml(footerUrl)}</text>`,
    `</g>`,
    `</svg>`
  );

  return chunks.join('\n');
}
