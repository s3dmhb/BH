import { FamilyMember, MarriageStatus } from '../types/family';
import { getMemberMarriages } from './marriageHelpers';

export interface MaritalAllianceMatch {
  id: string;
  member: FamilyMember;
  spouseName: string;
  linkedSpouseMember: FamilyMember | null;
  status: MarriageStatus;
  label?: string;
  notes?: string;
}

export interface MaritalAllianceEntry {
  key: string;
  family: string;
  count: number;
  isBuainainTribe: boolean;
  matches: MaritalAllianceMatch[];
}

export interface MaritalAlliancesReport {
  /** All extracted marital alliance families, sorted descending by count then alphabetically (Arabic) */
  alliances: MaritalAllianceEntry[];
  /** Total unique marital alliance families */
  totalFamilies: number;
  /** Total counted marriages linked to an identified family */
  totalNamedMarriages: number;
  /** Count of unique families within tribe آل بوعينين */
  buainainFamiliesCount: number;
  /** Count of unique families outside tribe آل بوعينين */
  otherFamiliesCount: number;
  /** Count of spouse entries that had no family/surname recorded (e.g., "فاطمة بنت ناصر") */
  unspecifiedFamilyCount: number;
}

const COMPOUND_ABD_SECOND_WORDS = new Set([
  'الله',
  'الرحمن',
  'الرحيم',
  'العزيز',
  'الوهاب',
  'اللطيف',
  'الكريم',
  'المحسن',
  'المجيد',
  'الرزاق',
  'الغني',
  'القادر',
  'الهادي',
  'السلام',
  'الملك',
  'الحميد',
  'المنعم',
  'الفتاح',
  'الباسط',
  'الرؤوف',
  'الرءوف',
  'الودود',
  'الجليل',
  'الحي',
  'الستار',
  'الصمد',
  'العظيم',
  'الغفار',
  'النور',
  'الرشيد',
  'القوي',
  'المطلب',
  'ربه',
  'الرب',
  'الاله',
  'الإله',
  'الناصر',
  'الباري',
  'البارئ',
  'المعطي',
  'الصبور',
  'الحكيم',
  'الحليم',
  'السميع',
  'البصير',
  'الشكور',
  'الواسع',
  'الوكيل',
  'المعين',
  'المتعال',
  'الباقي',
  'الخالق',
  'المالك',
  'القيوم'
]);

const PATRONYMIC_CONNECTORS = new Set(['بن', 'بنت', 'ابن', 'ابنة', 'ابنه']);

const NON_FAMILY_WORDS = new Set([
  'بن',
  'بنت',
  'ابن',
  'ابنة',
  'ابنه',
  'من',
  'في',
  'على',
  'عن',
  'الى',
  'إلى',
  'و',
  'ام',
  'أم',
  'والدة',
  'والده',
  'زوجة',
  'زوجه',
  'زوج',
  'اخت',
  'أخت',
  'كريمة',
  'كريمه',
  'اسرة',
  'أسرة',
  'عائلة',
  'عائله',
  'قبيلة',
  'قبيله',
  'فخذ',
  'الشيخ',
  'الشيخة',
  'الشيخه',
  'الدكتور',
  'الدكتورة',
  'المهندس',
  'المهندسة',
  'الاستاذ',
  'الأستاذ',
  'الاستاذة',
  'الأستاذة'
]);

const PAREN_STATUS_REGEX =
  /(رحم[هها]|حفظ[هها]|غفر|متوف[ىيةه]|الاول[ىي]|الأول[ىي]|الثاني[ةه]|الثالث[ةه]|الرابع[ةه]|سابق|مطلق|ارمل|أرمل|ام\s|أم\s|ابو\s|أبو\s)/i;

const LEADING_PREFIX_REGEX =
  /^(?:(?:الشيخ|الشيخة|الشيخه|الدكتور|الدكتورة|الدكتوره|المهندس|المهندسة|المهندسه|الأستاذ|الاستاذ|الأستاذة|الاستاذة|د\.|أ\.|م\.|ا\.)\s+)+/g;

const LEADING_LABEL_REGEX =
  /^(?:(?:الزوجة|الزوجه|الزوج|الأم|الام|الوالدة|الوالده|متزوج\s+من|متزوجة\s+من|متزوجه\s+من|كريمة|كريمه|من\s+أسرة|من\s+اسرة|من\s+عائلة|من\s+عائله|من\s+قبيلة|من\s+قبيله|أسرة|اسرة|عائلة|عائله)\s*:?\s*)+/g;

const TRAILING_HONORIFIC_REGEX =
  /(?:\s+(?:رحمه\s+الله|رحمها\s+الله|رحمهم\s+الله|حفظه\s+الله|حفظها\s+الله|غفر\s+الله\s+له|غفر\s+الله\s+لها|الأولى|الاولى|الثانية|الثانيه|الثالثة|الثالثه|الرابعة|الرابعه|متوفى|متوفاة|متوفي|متوفية|سابقاً|سابقا))+$/g;

// Matches trailing tribe name variants: آل بوعينين / ال بوعينين / البوعينين / آل بو عينين / البو عينين / بوعينين (optionally followed by التميمي)
const TRAILING_BUAINAIN_REGEX =
  /(?:^|\s)(?:(?:آل|ال|أل|إل)\s+)?(?:ال)?بو\s*عينين(?:\s+التميم[يى])?$/;

/**
 * Strips Arabic diacritics and tatweel while keeping base letters intact.
 */
function stripDiacritics(input: string): string {
  return input.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
}

/**
 * Produces a normalized Arabic comparison string (unifies أ/إ/آ -> ا, ى -> ي, ة -> ه, spaces).
 */
function normalizeArabicBase(input: string): string {
  return stripDiacritics(input)
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cleans a raw single spouse string from punctuation, titles, and honorifics.
 */
function cleanSpouseSegment(raw: string): string {
  let s = stripDiacritics(raw);

  // Strip parenthetical status notes like (رحمها الله) or (الأولى); unwrap family-name parentheticals like (الخاطر)
  s = s.replace(/\(([^)]*)\)/g, (_full, inner: string) => {
    const trimmedInner = inner.trim();
    if (!trimmedInner || PAREN_STATUS_REGEX.test(normalizeArabicBase(trimmedInner))) {
      return ' ';
    }
    return ` ${trimmedInner} `;
  });

  // Replace separators/punctuation with space
  s = s
    .replace(/[:\-—–"«»'[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove leading labels and honorific titles (iterate twice for nested combos like "الزوجة: د. لمياء")
  for (let i = 0; i < 2; i++) {
    s = s.replace(LEADING_LABEL_REGEX, '').trim();
    s = s.replace(LEADING_PREFIX_REGEX, '').trim();
  }

  // Remove trailing honorifics like "رحمها الله"
  s = s.replace(TRAILING_HONORIFIC_REGEX, '').trim();

  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Groups multi-word Arabic name units so compound personal/family names are never split apart:
 * - "عبد الله" -> one unit
 * - "آل راشد" / "آل خليفة" / "آل عبد الله" -> one unit
 * - "بو حسون" / "أبو خماس" / "أبا الخيل" / "بني خالد" -> one unit
 */
function tokenizeArabicUnits(text: string): string[] {
  const words = text.split(' ').filter(Boolean);
  if (words.length === 0) return [];

  // Pass 1: Merge "عبد + <Divine Name>" (e.g. "عبد الله", "عبد الرحمن", "عبد العزيز")
  const pass1: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const curr = words[i];
    const currNorm = normalizeArabicBase(curr);
    const next = words[i + 1];
    if (next && (currNorm === 'عبد' || currNorm === 'العبد')) {
      const nextNorm = normalizeArabicBase(next);
      if (COMPOUND_ABD_SECOND_WORDS.has(next) || COMPOUND_ABD_SECOND_WORDS.has(nextNorm)) {
        pass1.push(`${curr} ${next}`);
        i++;
        continue;
      }
    }
    pass1.push(curr);
  }

  // Pass 2: Merge "بو / أبو / أبا / بني / بنو + <unit>" first (so "آل بو حسون" merges cleanly in Pass 3)
  const pass2: string[] = [];
  for (let i = 0; i < pass1.length; i++) {
    const curr = pass1[i];
    const currNorm = normalizeArabicBase(curr);
    const next = pass1[i + 1];

    if (
      next &&
      !PATRONYMIC_CONNECTORS.has(normalizeArabicBase(next)) &&
      (currNorm === 'بو' ||
        currNorm === 'ابو' ||
        currNorm === 'ابا' ||
        currNorm === 'بني' ||
        currNorm === 'بنو')
    ) {
      const cleanPrefix = currNorm === 'ابو' ? 'أبو' : currNorm === 'ابا' ? 'أبا' : curr;
      pass2.push(`${cleanPrefix} ${next}`);
      i++;
      continue;
    }
    pass2.push(curr);
  }

  // Pass 3: Merge standalone "آل / أل / ال + <unit>" (e.g. "آل راشد", "آل خليفة", "آل بو حسون", "آل عبد الله")
  const pass3: string[] = [];
  for (let i = 0; i < pass2.length; i++) {
    const curr = pass2[i];
    const next = pass2[i + 1];

    if (
      next &&
      !PATRONYMIC_CONNECTORS.has(normalizeArabicBase(next)) &&
      (curr === 'آل' || curr === 'أل' || curr === 'ال')
    ) {
      pass3.push(`آل ${next}`);
      i++;
      continue;
    }
    pass3.push(curr);
  }

  return pass3;
}

/**
 * Checks whether a single standalone unit clearly looks like a family/tribal name
 * (used when only 1 unit appears after "بن/بنت", e.g. "بنت الخاطر" vs "فاطمة بنت ناصر").
 */
function hasExplicitFamilyMarker(unit: string): boolean {
  const norm = normalizeArabicBase(unit);
  if (norm.startsWith('ال ') || norm.startsWith('بني ') || norm.startsWith('بنو ')) return true;
  if (norm.startsWith('بو') && norm.length >= 4) return true;
  if (norm.startsWith('ابو') && norm.length >= 5) return true;
  if (norm.startsWith('ابا ')) return true;
  if (norm.startsWith('با') && norm.length >= 5) return true;
  if (norm.startsWith('ال') && !norm.includes(' ') && norm.length >= 4) return true;
  return false;
}

/**
 * Normalizes a family root into a deduplication key:
 * - Unifies أ/إ/آ, ة/ه, ى/ي, spaces
 * - Collapses "عبد الله" <-> "عبدالله" and "بو حسون" <-> "بوحسون"
 * - Unifies leading "ال" / "آل " so "بوحسون" & "البوحسون" or "راشد" & "الراشد" merge cleanly
 */
function buildFamilyDedupRoot(familyPart: string): string {
  let norm = normalizeArabicBase(familyPart)
    .replace(/عبد\s+ال/g, 'عبدال')
    .replace(/^ابو\s+/g, 'بو')
    .replace(/^بو\s+/g, 'بو')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading "ال " (from "آل " or "ال ") if followed by a substantive word
  if (norm.startsWith('ال ') && norm.length >= 5) {
    norm = norm.slice(3).trim();
  }
  // Strip attached definite article "ال" when remaining root has >= 3 chars (avoids breaking short roots)
  if (norm.startsWith('ال') && !norm.startsWith('الله') && norm.length >= 5) {
    norm = norm.slice(2).trim();
  }

  return norm;
}

/**
 * Scores a display variant so merged duplicates always display the cleanest canonical Arabic name:
 * prefers definite "ال..." / "آل ..." form, proper "آل" spelling, and proper "ة" ending.
 */
function scoreDisplayVariant(label: string): number {
  let score = 0;
  if (label.startsWith('آل ')) score += 3;
  else if (label.startsWith('ال') && !label.startsWith('ال ')) score += 4;
  if (!label.startsWith('ال ')) score += 1;
  if (label.includes('آل بوعينين')) score += 2;
  if (label.includes('ة')) score += 1;
  return score;
}

interface ExtractedFamily {
  dedupKey: string;
  displayLabel: string;
  isBuainainTribe: boolean;
}

/**
 * Extracts the family/house name from a single cleaned spouse entry, honoring:
 * 1. If it ends with "آل بوعينين" / "البوعينين", include the preceding family name
 *    (e.g., "البوحسون آل بوعينين", "الراشد آل بوعينين", "الناصر آل بوعينين").
 * 2. Otherwise extract the family name cleanly while avoiding false family names from
 *    plain father-only entries like "فاطمة بنت ناصر".
 */
function extractFamilyFromSpouse(rawSpouse: string): ExtractedFamily | null {
  const cleaned = cleanSpouseSegment(rawSpouse);
  if (!cleaned) return null;

  const normalizedCheck = normalizeArabicBase(cleaned);

  // Rule 1: Ends with "آل بوعينين" / "البوعينين" / "بوعينين"
  if (TRAILING_BUAINAIN_REGEX.test(normalizedCheck)) {
    const beforeTribe = cleaned.replace(TRAILING_BUAINAIN_REGEX, '').trim();
    const units = tokenizeArabicUnits(beforeTribe).filter(
      (u) => !NON_FAMILY_WORDS.has(normalizeArabicBase(u))
    );

    if (units.length === 0) {
      return {
        dedupKey: 'buainain:_general',
        displayLabel: 'آل بوعينين',
        isBuainainTribe: true
      };
    }

    // Handle compound sub-house like "آل عبدالله بن خلف آل بوعينين"
    let houseUnit = units[units.length - 1];
    const rawUnitsBefore = tokenizeArabicUnits(beforeTribe);
    if (
      rawUnitsBefore.length >= 3 &&
      normalizeArabicBase(rawUnitsBefore[rawUnitsBefore.length - 2]) === 'بن' &&
      rawUnitsBefore[rawUnitsBefore.length - 3].startsWith('آل ')
    ) {
      houseUnit = `${rawUnitsBefore[rawUnitsBefore.length - 3]} بن ${rawUnitsBefore[rawUnitsBefore.length - 1]}`;
    }

    const houseRoot = buildFamilyDedupRoot(houseUnit);
    if (!houseRoot) {
      return {
        dedupKey: 'buainain:_general',
        displayLabel: 'آل بوعينين',
        isBuainainTribe: true
      };
    }

    return {
      dedupKey: `buainain:${houseRoot}`,
      displayLabel: `${houseUnit} آل بوعينين`,
      isBuainainTribe: true
    };
  }

  // Rule 2: Families outside "آل بوعينين" (or written without the tribe suffix)
  const units = tokenizeArabicUnits(cleaned);
  if (units.length === 0) return null;

  // Locate the last patronymic connector (بن / بنت / ابن / ابنة)
  let lastConnIdx = -1;
  for (let i = 0; i < units.length; i++) {
    if (PATRONYMIC_CONNECTORS.has(normalizeArabicBase(units[i]))) {
      lastConnIdx = i;
    }
  }

  let candidate: string | null = null;

  if (lastConnIdx >= 0) {
    const tail = units
      .slice(lastConnIdx + 1)
      .filter((u) => !NON_FAMILY_WORDS.has(normalizeArabicBase(u)));

    if (tail.length >= 2) {
      // e.g. ["عبد الله", "الخاطر"] -> "الخاطر"
      candidate = tail[tail.length - 1];
    } else if (tail.length === 1 && hasExplicitFamilyMarker(tail[0])) {
      // e.g. "بنت الخاطر" or "بنت آل خليفة" -> "الخاطر" / "آل خليفة"
      candidate = tail[0];
    }
  } else {
    const meaningful = units.filter((u) => !NON_FAMILY_WORDS.has(normalizeArabicBase(u)));
    if (meaningful.length >= 2) {
      // e.g. "نورة الدوسري" or "مريم محمد الخاطر" -> last unit
      candidate = meaningful[meaningful.length - 1];
    } else if (meaningful.length === 1 && hasExplicitFamilyMarker(meaningful[0])) {
      // e.g. "الخاطر" or "آل خليفة"
      candidate = meaningful[0];
    }
  }

  if (!candidate) return null;

  const familyRoot = buildFamilyDedupRoot(candidate);
  if (!familyRoot || NON_FAMILY_WORDS.has(familyRoot)) return null;

  return {
    dedupKey: `other:${familyRoot}`,
    displayLabel: candidate,
    isBuainainTribe: false
  };
}

/**
 * Read-only analyzer that extracts and aggregates ALL marital alliance families
 * from existing FamilyMember records without mutating any data.
 */
export function computeMaritalAlliances(members: FamilyMember[]): MaritalAlliancesReport {
  const buckets = new Map<
    string,
    {
      count: number;
      isBuainainTribe: boolean;
      variantCounts: Map<string, number>;
      matches: MaritalAllianceMatch[];
    }
  >();

  let unspecifiedFamilyCount = 0;

  const memberMap = new Map<string, FamilyMember>();
  for (const member of members) {
    memberMap.set(member.id, member);
  }

  for (const member of members) {
    const resolvedMarriages = getMemberMarriages(member, memberMap);
    if (resolvedMarriages.length === 0) continue;

    for (const marriage of resolvedMarriages) {
      const extracted = extractFamilyFromSpouse(marriage.spouseName);
      if (!extracted) {
        unspecifiedFamilyCount++;
        continue;
      }

      const matchRecord: MaritalAllianceMatch = {
        id: `${member.id}__${marriage.id}`,
        member,
        spouseName: marriage.spouseName,
        linkedSpouseMember: marriage.linkedMember,
        status: marriage.status,
        label: marriage.label,
        notes: marriage.notes
      };

      const existing = buckets.get(extracted.dedupKey);
      if (existing) {
        existing.count += 1;
        existing.matches.push(matchRecord);
        existing.variantCounts.set(
          extracted.displayLabel,
          (existing.variantCounts.get(extracted.displayLabel) || 0) + 1
        );
      } else {
        const variantCounts = new Map<string, number>();
        variantCounts.set(extracted.displayLabel, 1);
        buckets.set(extracted.dedupKey, {
          count: 1,
          isBuainainTribe: extracted.isBuainainTribe,
          variantCounts,
          matches: [matchRecord]
        });
      }
    }
  }

  const alliances: MaritalAllianceEntry[] = [];
  let totalNamedMarriages = 0;
  let buainainFamiliesCount = 0;
  let otherFamiliesCount = 0;

  for (const [key, bucket] of buckets.entries()) {
    // Select cleanest canonical display spelling among merged variants
    let bestLabel = '';
    let bestRank = -1;
    let bestFreq = -1;

    for (const [variant, freq] of bucket.variantCounts.entries()) {
      const rank = scoreDisplayVariant(variant);
      if (
        rank > bestRank ||
        (rank === bestRank && freq > bestFreq) ||
        (rank === bestRank && freq === bestFreq && variant.length > bestLabel.length)
      ) {
        bestLabel = variant;
        bestRank = rank;
        bestFreq = freq;
      }
    }

    // Sort matches by generation ascending (oldest generation first), then Arabic member name
    const sortedMatches = [...bucket.matches].sort((a, b) => {
      const genDiff = (a.member.generation || 1) - (b.member.generation || 1);
      if (genDiff !== 0) return genDiff;
      return a.member.full_name.localeCompare(b.member.full_name, 'ar');
    });

    alliances.push({
      key,
      family: bestLabel,
      count: bucket.count,
      isBuainainTribe: bucket.isBuainainTribe,
      matches: sortedMatches
    });

    totalNamedMarriages += bucket.count;
    if (bucket.isBuainainTribe) {
      buainainFamiliesCount += 1;
    } else {
      otherFamiliesCount += 1;
    }
  }

  // Sort strictly descending by count, then alphabetically in Arabic on ties
  alliances.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.family.localeCompare(b.family, 'ar');
  });

  return {
    alliances,
    totalFamilies: alliances.length,
    totalNamedMarriages,
    buainainFamiliesCount,
    otherFamiliesCount,
    unspecifiedFamilyCount
  };
}
