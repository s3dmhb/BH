/**
 * Shared Export Helpers for «مشجرة البوحسون التفاعلية»
 * - Exact Arabic plural grammar (قواعد المعدود العربي) & unified Latin digits (1, 2, 3)
 * - Unicode BiDi isolation & non-squashing Arabic text fitting for HTML5 Canvas 2D
 * - Explicit Arabic font preloading (document.fonts.load + ready)
 * - CORS-safe circular portrait avatar preloading (crossOrigin="anonymous") & cover-crop drawing
 */

import { FamilyMember } from '../types/family';
import { parseFlexibleDate, toApproxGregorianYear } from './lifespanFormat';

// ══════════════════════════════════════════════════════════════════════════════
// 0. AUTHORITATIVE OLDEST-FIRST SIBLING SORTING & ASCENDING ARABIC LINEAGE
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Extracts a comparable birth year from a member's `birth_date` string (supports Hijri & Gregorian,
 * Western & Arabic-Indic digits). Returns `Infinity` when absent or unparseable.
 */
export function getMemberBirthYear(member: FamilyMember): number {
  const parsed = parseFlexibleDate(member.birth_date);
  if (parsed && parsed.year !== null) {
    return toApproxGregorianYear(parsed.year, parsed.calendar);
  }
  const raw = toLatinDigits(String(member.birth_date || '')).trim();
  if (!raw) return Number.POSITIVE_INFINITY;
  const match = raw.match(/\b(\d{3,4})\b/);
  if (match) {
    const yr = Number.parseInt(match[1], 10);
    if (Number.isFinite(yr) && yr > 0) return yr;
  }
  const fallback = Number.parseInt(raw, 10);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : Number.POSITIVE_INFINITY;
}

/**
 * Extracts an explicit manual `sort_order` (or legacy order) number if present on a record.
 */
function getExplicitBirthOrder(member: FamilyMember): number {
  const raw = member as unknown as Record<string, unknown>;
  const candidate = raw.sort_order ?? raw.birth_order ?? raw.order ?? raw.sibling_order;
  if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
  if (typeof candidate === 'string' && candidate.trim()) {
    const parsed = Number.parseFloat(toLatinDigits(candidate));
    if (Number.isFinite(parsed)) return parsed;
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Builds a deterministic original-index lookup map from the authoritative `members` array.
 */
export function buildMemberOrderIndexMap(members: FamilyMember[]): Map<string, number> {
  const map = new Map<string, number>();
  members.forEach((m, idx) => map.set(m.id, idx));
  return map;
}

/**
 * Sorts siblings strictly from OLDEST to YOUNGEST so callers rendering Right-to-Left
 * place the oldest child on the FAR RIGHT and youngest on the FAR LEFT.
 * Priority:
 *  1. Explicit `birth_order` / `order` numeric field (if present on record)
 *  2. Numeric birth year parsed from `birth_date` (smaller year = older; undated = Infinity)
 *  3. Authoritative sequence in `members` array (preserves curated family order on ties)
 */
export function sortSiblingsOldestFirst<T extends FamilyMember>(
  list: T[],
  indexMap?: Map<string, number>
): T[] {
  if (list.length <= 1) return [...list];
  return [...list].sort((a, b) => {
    const ordA = getExplicitBirthOrder(a);
    const ordB = getExplicitBirthOrder(b);
    if (ordA !== ordB) return ordA - ordB;

    const yrA = getMemberBirthYear(a);
    const yrB = getMemberBirthYear(b);
    if (yrA !== yrB) return yrA - yrB;

    if (indexMap) {
      const idxA = indexMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const idxB = indexMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) return idxA - idxB;
    }

    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

/**
 * Extracts a concise individual name segment for patronymic chains, preserving compound roots
 * like "خلف بن جابر" when the member is the highest ancestor (no father_id).
 */
function getPatronymicSegment(member: FamilyMember, isRootAncestor: boolean): string {
  const full = (member.full_name || '').trim();
  if (!full) return '';
  if (isRootAncestor) return full;

  const words = full.split(/\s+/);
  if (words.length >= 2 && (words[0] === 'عبد' || words[0] === 'أبو' || words[0] === 'ابو')) {
    return `${words[0]} ${words[1]}`;
  }
  return words[0];
}

/**
 * Builds an authentic Arabic ascending patronymic lineage string read Right-to-Left,
 * starting from `member` on the RIGHT and climbing UP to the highest recorded ancestor on the LEFT.
 * Example: "سعد بن محمد بن حسن بن محمد بن خلف بن عبدالله بن خلف بن جابر"
 */
export function buildAscendingPatronymicLineage(
  member: FamilyMember,
  memberMap: Map<string, FamilyMember>
): string {
  const chain: FamilyMember[] = [];
  const visited = new Set<string>();
  let curr: FamilyMember | undefined = member;

  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.push(curr);
    curr = curr.father_id ? memberMap.get(curr.father_id) : undefined;
  }

  if (chain.length === 0) return '';
  if (chain.length === 1) return (chain[0].full_name || '').trim();

  let result = getPatronymicSegment(chain[0], false);
  for (let i = 1; i < chain.length; i++) {
    const prev = chain[i - 1];
    const anc = chain[i];
    const isTopAncestor = i === chain.length - 1;
    const connector = i === 1 && prev.gender === 'female' ? 'بنت' : 'بن';
    const seg = getPatronymicSegment(anc, isTopAncestor);
    if (!seg) continue;

    // Avoid duplicating "بن" if root segment already starts with "بن" or "بنت"
    if (seg.startsWith('بن ') || seg.startsWith('بنت ')) {
      result += ` ${seg}`;
    } else {
      result += ` ${connector} ${seg}`;
    }
  }

  return result;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. UNIFIED NUMERALS & CORRECT ARABIC GRAMMAR (المعدود العربي)
// ══════════════════════════════════════════════════════════════════════════════

const EASTERN_ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Normalizes any Eastern Arabic-Indic (٠-٩) or Persian (۰-۹) digits to unified Western digits (0-9).
 */
export function toLatinDigits(input: string): string {
  if (!input) return '';
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const eIdx = EASTERN_ARABIC_DIGITS.indexOf(ch);
    if (eIdx >= 0) {
      out += String(eIdx);
      continue;
    }
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx >= 0) {
      out += String(pIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Formats today's issue date cleanly in Gregorian Arabic with unified Western numerals (e.g. "19 ديسمبر 2026").
 */
export function getArabicIssueDateLatin(): string {
  try {
    const formatted = new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return toLatinDigits(formatted);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Applies standard Arabic countable noun grammar:
 * - 1 -> singular
 * - 2 -> dual
 * - 3..10 (and mod 100 in 3..10) -> plural3to10
 * - 0, 11..99, 100+ -> singularAccusative (e.g. "32 صفحة", "120 فرداً")
 */
export function formatArabicCount(
  n: number,
  singular: string,
  dual: string,
  plural3to10: string,
  singularAccusative: string
): string {
  const num = Math.max(0, Math.floor(n));
  if (num === 0) return `0 ${singularAccusative}`;
  if (num === 1) return singular;
  if (num === 2) return dual;
  const mod100 = num % 100;
  if (mod100 >= 3 && mod100 <= 10) {
    return `${num} ${plural3to10}`;
  }
  return `${num} ${singularAccusative}`;
}

export function formatArabicPages(n: number): string {
  return formatArabicCount(n, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة');
}

export function formatArabicMembers(n: number): string {
  return formatArabicCount(n, 'فرد واحد', 'فردان', 'أفراد', 'فرداً');
}

export function formatArabicSpouses(n: number): string {
  return formatArabicCount(n, 'مصاهرة واحدة', 'مصاهرتان', 'مصاهرات', 'مصاهرة');
}

export function formatArabicGenerations(n: number): string {
  return formatArabicCount(n, 'جيل واحد', 'جيلان', 'أجيال', 'جيلاً');
}

export function formatArabicBranches(n: number): string {
  return formatArabicCount(n, 'فرع واحد', 'فرعان', 'فروع', 'فرعاً');
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. UNICODE BIDI ISOLATION & NON-SQUASHING ARABIC TEXT FITTING FOR CANVAS 2D
// ══════════════════════════════════════════════════════════════════════════════

const RLI = '\u2067'; // Right-to-Left Isolate
const LRI = '\u2066'; // Left-to-Right Isolate
const PDI = '\u2069'; // Pop Directional Isolate
const RLM = '\u200F'; // Right-to-Left Mark

/** Wraps an Arabic/RTL phrase in Unicode RLI..PDI isolate so Canvas 2D never scrambles its direction. */
export function isolateRTL(text: string): string {
  return `${RLI}${text}${PDI}`;
}

/** Wraps an LTR token (e.g. "A4", "smhb.sa/BH", "1932–2010") in Unicode LRI..PDI isolate. */
export function isolateLTR(text: string): string {
  return `${LRI}${text}${PDI}`;
}

/**
 * Joins multiple Arabic metadata segments safely for RTL Canvas rendering without BiDi scrambling.
 */
export function joinRTLSegments(segments: string[], separator = '  ·  '): string {
  const sep = `${RLM}${separator}${RLM}`;
  return isolateRTL(segments.filter(Boolean).map(isolateRTL).join(sep));
}

/**
 * Joins a lineage chain from ancestor (right) to descendant (left) with BiDi-safe RTL arrows.
 */
export function joinRTLLineageChain(names: string[]): string {
  const arrow = `${RLM}  ←  ${RLM}`;
  return isolateRTL(names.filter(Boolean).map(isolateRTL).join(arrow));
}

/**
 * Explicitly preloads all Arabic weights of Cairo/Tajawal before Canvas measuring & drawing,
 * preventing broken Arabic shaping or fallback font metrics on the first export.
 */
export async function ensureArabicFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.allSettled([
      document.fonts.load('500 16px "Cairo"'),
      document.fonts.load('600 16px "Cairo"'),
      document.fonts.load('700 18px "Cairo"'),
      document.fonts.load('800 22px "Cairo"'),
      document.fonts.load('600 16px "Tajawal"'),
      document.fonts.load('700 18px "Tajawal"'),
      document.fonts.ready,
    ]);
  } catch {
    // Proceed safely even if FontFaceSet rejects
  }
}

export interface DrawFittedArabicTextOptions {
  weight: number | string;
  maxSize: number;
  minSize: number;
  fontFamily: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

/**
 * Draws crisp Arabic text within `maxWidth` WITHOUT using Canvas's horizontal squash parameter
 * (which causes Arabic connected letters to collide and look garbled).
 * Smoothly reduces font size down to `minPx`, and only truncates with "…" if still wider.
 */
export function drawFittedArabicText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  y: number,
  maxWidth: number,
  weight: number | string,
  initialPx: number,
  minPx: number,
  fontFamily: string
): void;
export function drawFittedArabicText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  y: number,
  maxWidth: number,
  options: DrawFittedArabicTextOptions
): void;
export function drawFittedArabicText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  y: number,
  maxWidth: number,
  weightOrOptions: number | string | DrawFittedArabicTextOptions,
  initialPxArg?: number,
  minPxArg?: number,
  fontFamilyArg?: string
): void {
  const text = toLatinDigits(rawText || '').trim();
  if (!text) return;

  const isObj = typeof weightOrOptions === 'object' && weightOrOptions !== null;
  const weight = isObj ? weightOrOptions.weight : weightOrOptions;
  const initialPx = isObj ? weightOrOptions.maxSize : (initialPxArg ?? 14);
  const minPx = isObj ? weightOrOptions.minSize : (minPxArg ?? 9);
  const fontFamily = isObj ? weightOrOptions.fontFamily : (fontFamilyArg ?? '"Cairo", sans-serif');
  const align = isObj ? weightOrOptions.align : undefined;
  const baseline = isObj ? weightOrOptions.baseline : undefined;

  let size = initialPx;
  ctx.font = `${weight} ${size}px ${fontFamily}`;

  while (size > minPx && ctx.measureText(text).width > maxWidth) {
    size = Math.max(minPx, Number((size - 0.5).toFixed(1)));
    ctx.font = `${weight} ${size}px ${fontFamily}`;
  }

  let output = text;
  if (ctx.measureText(output).width > maxWidth) {
    const ellipsis = '…';
    let chars = output.length;
    while (chars > 2 && ctx.measureText(`${output.slice(0, chars).trimEnd()}${ellipsis}`).width > maxWidth) {
      chars--;
    }
    output = `${output.slice(0, chars).trimEnd()}${ellipsis}`;
  }

  const prevAlign = ctx.textAlign;
  const prevBaseline = ctx.textBaseline;
  if (align) ctx.textAlign = align;
  if (baseline) ctx.textBaseline = baseline;
  ctx.direction = 'rtl';
  ctx.fillText(isolateRTL(output), x, y);
  if (align) ctx.textAlign = prevAlign;
  if (baseline) ctx.textBaseline = prevBaseline;
}

// ══════════════════════════════════════════════════════════════════════════════
// 3. CORS-SAFE MALE CIRCULAR AVATAR PRELOADER & COVER-CROP DRAWER
// ══════════════════════════════════════════════════════════════════════════════

function loadImageWithCORS(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !url.trim()) {
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);

    try {
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

/**
 * Preloads all male member avatar images with `crossOrigin="anonymous"` in parallel batches.
 * Strictly respects the app rule: females never display avatars.
 * Safely skips any unavailable or CORS-blocked image so Canvas export never taints or fails.
 */
export async function preloadMemberAvatars(
  members: FamilyMember[]
): Promise<Map<string, HTMLImageElement>> {
  const result = new Map<string, HTMLImageElement>();
  const urlToMemberIds = new Map<string, string[]>();

  for (const m of members) {
    if (m.gender !== 'male') continue;
    const url = (m.avatar_url || '').trim();
    if (!url) continue;
    const list = urlToMemberIds.get(url) || [];
    list.push(m.id);
    urlToMemberIds.set(url, list);
  }

  if (urlToMemberIds.size === 0) return result;

  const entries = Array.from(urlToMemberIds.entries());
  const BATCH_SIZE = 10;

  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    const loaded = await Promise.all(
      batch.map(async ([url, ids]) => {
        const img = await loadImageWithCORS(url);
        return { ids, img };
      })
    );

    for (const item of loaded) {
      if (item.img) {
        for (const id of item.ids) {
          result.set(id, item.img);
        }
      }
    }
  }

  return result;
}

/**
 * Draws an avatar image cleanly inside a crisp circular frame using center-crop (object-fit: cover),
 * preventing any aspect-ratio distortion or clipping glitches.
 */
export function drawCircularAvatarCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  radius: number,
  borderColor: string,
  bgColor = '#ffffff'
): void {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) return;

  const cropSize = Math.min(sw, sh);
  const sx = (sw - cropSize) / 2;
  const sy = (sh - cropSize) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Clean circular backing
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();

  // Clip & center-crop draw
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.8, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(
    img,
    sx,
    sy,
    cropSize,
    cropSize,
    cx - radius,
    cy - radius,
    radius * 2,
    radius * 2
  );
  ctx.restore();

  // Crisp outer ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.restore();
}
