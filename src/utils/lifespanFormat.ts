import { FamilyMember } from '../types/family';

export type CalendarSystem = 'gregorian' | 'hijri' | 'unknown';

export interface ParsedDateInfo {
  raw: string;
  year: number | null;
  month: number | null;
  day: number | null;
  calendar: CalendarSystem;
  displayYear: string;
}

export interface DateEndpointDisplay {
  /** Numeric year or date string (rendered LTR internally so digits/slashes never flip) */
  core: string;
  /** Optional calendar suffix ("م" or "هـ") placed immediately after `core` in RTL order */
  suffix?: string;
  /** True when the input was descriptive Arabic text rather than a parsed numeric date */
  isDescriptive?: boolean;
}

export interface CardLifespanInfo {
  /** Whether both birth and death dates are present (range display) */
  mode: 'range' | 'birth_only' | 'death_only';
  /** Leading Arabic label if applicable (e.g. "مواليد", "توفي", "توفيت") */
  prefix?: string;
  /** Structured birth endpoint (placed on the RIGHT in RTL) */
  birthEndpoint?: DateEndpointDisplay;
  /** Structured death endpoint (placed on the LEFT in RTL) */
  deathEndpoint?: DateEndpointDisplay;
  /** BiDi-safe RTL formatted string (birth right – death left) for plain text / Canvas */
  dateCore: string;
  /** Calendar suffix when single date (kept for compatibility) */
  calendarSuffix?: string;
  /** Optional formatted age badge text, e.g. "(76 عاماً)" */
  ageBadge?: string;
  /** Plain full summary for accessibility title attribute */
  fullTitle: string;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

const RLI = '\u2067'; // Right-to-Left Isolate
const LRI = '\u2066'; // Left-to-Right Isolate
const PDI = '\u2069'; // Pop Directional Isolate
const RLM = '\u200F'; // Right-to-Left Mark

function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EASTERN_ARABIC_DIGITS.indexOf(d)));
}

/**
 * Formats an integer age using proper Arabic plural grammar (قواعد المعدود العربي).
 */
export function formatArabicAge(age: number): string {
  if (age <= 0) return 'أقل من عام';
  if (age === 1) return 'عام واحد';
  if (age === 2) return 'عامان';
  if (age >= 3 && age <= 10) return `${age} أعوام`;
  return `${age} عاماً`;
}

/**
 * Parses a birth_date or death_date string (Gregorian or Hijri, year-only or full date,
 * Western or Arabic-Indic digits) without mutating source records.
 */
export function parseFlexibleDate(rawInput?: string): ParsedDateInfo | null {
  const raw = (rawInput || '').trim();
  if (!raw) return null;

  const normalized = normalizeDigits(raw);

  // Detect explicit calendar hints
  const hasHijriHint = /(?:هـ|هجري|هجرية|\bه\b|\bAH\b|\bH\b)/i.test(normalized);
  const hasGregorianHint = /(?:ميلادي|ميلادية|\bم\b|\bAD\b|\bCE\b)/i.test(normalized);

  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;

  // Pattern 1: YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = normalized.match(/\b(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})\b/);
  if (ymdMatch) {
    year = Number.parseInt(ymdMatch[1], 10);
    month = Number.parseInt(ymdMatch[2], 10);
    day = Number.parseInt(ymdMatch[3], 10);
  } else {
    // Pattern 2: DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = normalized.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b/);
    if (dmyMatch) {
      day = Number.parseInt(dmyMatch[1], 10);
      month = Number.parseInt(dmyMatch[2], 10);
      year = Number.parseInt(dmyMatch[3], 10);
    } else {
      // Pattern 3: Standalone 4-digit year (e.g. "1909", "1345 هـ", "حوالي 1890")
      const yearMatch = normalized.match(/\b(1[0-9]{3}|2[0-1][0-9]{2})\b/);
      if (yearMatch) {
        year = Number.parseInt(yearMatch[1], 10);
      }
    }
  }

  let calendar: CalendarSystem = 'unknown';
  if (hasHijriHint && !hasGregorianHint) {
    calendar = 'hijri';
  } else if (hasGregorianHint && !hasHijriHint) {
    calendar = 'gregorian';
  } else if (year !== null) {
    if (year >= 1000 && year <= 1550) {
      calendar = 'hijri';
    } else if (year >= 1600 && year <= 2150) {
      calendar = 'gregorian';
    }
  }

  const displayYear = year !== null ? String(year) : raw;

  return {
    raw,
    year,
    month: month !== null && month >= 1 && month <= 12 ? month : null,
    day: day !== null && day >= 1 && day <= 31 ? day : null,
    calendar,
    displayYear
  };
}

/**
 * Converts a parsed date into a concise year + calendar suffix endpoint (e.g. { core: "1902", suffix: "م" }).
 */
export function formatDateEndpoint(parsed: ParsedDateInfo): DateEndpointDisplay {
  if (parsed.year === null) {
    return {
      core: parsed.raw,
      isDescriptive: true
    };
  }
  const suffix =
    parsed.calendar === 'hijri'
      ? 'هـ'
      : parsed.calendar === 'gregorian'
      ? 'م'
      : undefined;
  return {
    core: parsed.displayYear,
    suffix,
    isDescriptive: false
  };
}

/**
 * Formats a raw birth_date or death_date string for detail/list views while preserving
 * full dates (like "1980-05-12") without duplicating "م" or "هـ".
 */
export function formatRawDateEndpoint(rawInput?: string): DateEndpointDisplay | null {
  const parsed = parseFlexibleDate(rawInput);
  if (!parsed) return null;

  if (parsed.year === null) {
    return {
      core: parsed.raw,
      isDescriptive: true
    };
  }

  const normalized = normalizeDigits(parsed.raw);
  const cleanedCore = normalized
    .replace(/(?:هـ|هجري|هجرية|ميلادي|ميلادية|\bه\b|\bم\b|\bAH\b|\bAD\b|\bCE\b)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const suffix =
    parsed.calendar === 'hijri'
      ? 'هـ'
      : parsed.calendar === 'gregorian'
      ? 'م'
      : undefined;

  return {
    core: cleanedCore || parsed.displayYear,
    suffix,
    isDescriptive: /[ء-ي]/.test(cleanedCore)
  };
}

/**
 * Builds a BiDi-safe RTL string for a single date endpoint (e.g. "1902 م" reading right-to-left).
 */
export function formatRtlDateEndpointString(endpoint: DateEndpointDisplay): string {
  if (endpoint.isDescriptive) {
    return `${RLI}${endpoint.core}${PDI}`;
  }
  const coreToken = `${LRI}${endpoint.core}${PDI}`;
  return endpoint.suffix
    ? `${RLI}${coreToken} ${endpoint.suffix}${PDI}`
    : `${RLI}${coreToken}${PDI}`;
}

/**
 * Builds a strict BiDi-safe RTL date range string where BIRTH is always on the RIGHT
 * and DEATH is always on the LEFT (e.g. "1902 م – 2005 م" in Arabic RTL reading order).
 * Safe for Canvas 2D (`ctx.direction = 'rtl'`), SVG (`direction="rtl"`), PDFs, and tooltips.
 */
export function formatRtlDateRangeString(
  birth: DateEndpointDisplay,
  death: DateEndpointDisplay
): string {
  const bStr = formatRtlDateEndpointString(birth);
  const dStr = formatRtlDateEndpointString(death);
  return `${RLI}${bStr}${RLM} – ${RLM}${dStr}${PDI}`;
}

export function toApproxGregorianYear(year: number, calendar: CalendarSystem): number {
  if (calendar === 'hijri') {
    return Math.round(year * 0.970224 + 621.564);
  }
  return year;
}

export function computeAgeBetween(birth: ParsedDateInfo, death: ParsedDateInfo): number | null {
  if (birth.year === null || death.year === null) return null;

  const sameCalendar =
    birth.calendar === death.calendar ||
    birth.calendar === 'unknown' ||
    death.calendar === 'unknown';

  let age: number;
  if (sameCalendar) {
    age = death.year - birth.year;
    if (
      birth.month !== null &&
      death.month !== null &&
      (death.month < birth.month ||
        (death.month === birth.month &&
          birth.day !== null &&
          death.day !== null &&
          death.day < birth.day))
    ) {
      age -= 1;
    }
  } else {
    // Mixed Hijri + Gregorian conversion
    const bGreg = toApproxGregorianYear(birth.year, birth.calendar);
    const dGreg = toApproxGregorianYear(death.year, death.calendar);
    age = dGreg - bGreg;
  }

  if (!Number.isFinite(age) || age < 0 || age > 130) return null;
  return age;
}

export function computeCurrentLivingAge(birth: ParsedDateInfo): number | null {
  if (birth.year === null) return null;

  const now = new Date();
  const currentGregYear = now.getFullYear();

  if (birth.calendar === 'gregorian') {
    let age = currentGregYear - birth.year;
    if (birth.month !== null) {
      const curMonth = now.getMonth() + 1;
      const curDay = now.getDate();
      if (
        curMonth < birth.month ||
        (curMonth === birth.month && birth.day !== null && curDay < birth.day)
      ) {
        age -= 1;
      }
    }
    return age >= 0 && age <= 120 ? age : null;
  }

  if (birth.calendar === 'hijri') {
    // Approximate current Hijri year from current Gregorian year
    const approxCurrentHijri = Math.floor((currentGregYear - 621.564) / 0.970224);
    const age = approxCurrentHijri - birth.year;
    return age >= 0 && age <= 120 ? age : null;
  }

  return null;
}

/**
 * Produces a concise, strict-RTL lifespan & age display model for cards and modals.
 * Returns `null` when neither birth_date nor death_date is available so the card stays clean.
 */
export function formatMemberCardLifespan(member: FamilyMember): CardLifespanInfo | null {
  const birth = parseFlexibleDate(member.birth_date);
  const death = member.is_living ? null : parseFlexibleDate(member.death_date);

  if (!birth && !death) return null;

  // Case 1: Both birth_date and death_date are recorded -> Birth on RIGHT, Death on LEFT
  if (birth && death) {
    const age = computeAgeBetween(birth, death);
    const ageBadge = age !== null ? `(${formatArabicAge(age)})` : undefined;

    const birthEndpoint = formatDateEndpoint(birth);
    const deathEndpoint = formatDateEndpoint(death);
    const dateCore = formatRtlDateRangeString(birthEndpoint, deathEndpoint);
    const fullTitle = [
      dateCore,
      age !== null ? `العمر: ${formatArabicAge(age)}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      mode: 'range',
      birthEndpoint,
      deathEndpoint,
      dateCore,
      ageBadge,
      fullTitle
    };
  }

  // Case 2: Only birth_date is recorded
  if (birth) {
    const birthEndpoint = formatDateEndpoint(birth);
    const isDescriptiveText = Boolean(birthEndpoint.isDescriptive);
    const prefix = isDescriptiveText ? undefined : 'مواليد';
    const dateCore = formatRtlDateEndpointString(birthEndpoint);

    if (!member.is_living) {
      const fullTitle = [prefix, dateCore].filter(Boolean).join(' ');
      return {
        mode: 'birth_only',
        prefix,
        birthEndpoint,
        dateCore,
        calendarSuffix: birthEndpoint.suffix,
        fullTitle
      };
    }

    const currentAge = computeCurrentLivingAge(birth);
    const ageBadge = currentAge !== null ? `(${formatArabicAge(currentAge)})` : undefined;
    const fullTitle = [
      [prefix, dateCore].filter(Boolean).join(' '),
      currentAge !== null ? `العمر الحالي: ${formatArabicAge(currentAge)}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      mode: 'birth_only',
      prefix,
      birthEndpoint,
      dateCore,
      calendarSuffix: birthEndpoint.suffix,
      ageBadge,
      fullTitle
    };
  }

  // Case 3: Only death_date is recorded
  if (death) {
    const deathEndpoint = formatDateEndpoint(death);
    const prefix = member.gender === 'female' ? 'توفيت' : 'توفي';
    const dateCore = formatRtlDateEndpointString(deathEndpoint);
    const fullTitle = [prefix, dateCore].filter(Boolean).join(' ');
    return {
      mode: 'death_only',
      prefix,
      deathEndpoint,
      dateCore,
      calendarSuffix: deathEndpoint.suffix,
      fullTitle
    };
  }

  return null;
}
