import { FamilyMember, HistoricalTimelineEvent } from '../types/family';
import {
  CalendarSystem,
  ParsedDateInfo,
  computeAgeBetween,
  computeCurrentLivingAge,
  formatArabicAge,
  parseFlexibleDate,
  toApproxGregorianYear
} from './lifespanFormat';

export type TimelineEventType = 'birth' | 'death' | 'historical';
export type TimelineFilterType = 'all' | 'historical' | 'birth' | 'death';
export type TimelineSortOrder = 'asc' | 'desc';

interface BaseTimelineEventItem {
  id: string;
  year: number;
  calendar: CalendarSystem;
  /** Short year text for the timeline medallion (e.g. "1909" or "1345") */
  yearLabel: string;
  /** Calendar marker for Hijri/Gregorian clarity (e.g. "م" or "هـ") */
  calendarMarker: string;
  /** Unified chronological sort value (normalizes Hijri to Gregorian timeline position) */
  sortKey: number;
}

export interface TimelineMemberEventItem extends BaseTimelineEventItem {
  type: 'birth' | 'death';
  member: FamilyMember;
  generation: number;
  /** Structured lifespan span for clean BiDi-safe rendering */
  spanRange?: {
    core: string;
    suffix?: string;
    ageText?: string;
  };
  /** Single-date fallback text when only birth or death is recorded */
  singleDateText?: {
    prefix: string;
    core: string;
    suffix?: string;
    ageText?: string;
  };
}

export interface TimelineHistoricalEventItem extends BaseTimelineEventItem {
  type: 'historical';
  historicalEvent: HistoricalTimelineEvent;
  /** Optional refined date display string (e.g. "ربيع الأول 1350 هـ" or "1340 هـ") */
  formattedDateText: string;
}

export type TimelineEventItem = TimelineMemberEventItem | TimelineHistoricalEventItem;

export interface TimelineYearGroup {
  key: string;
  yearLabel: string;
  calendarMarker: string;
  sortYear: number;
  hasBirth: boolean;
  hasDeath: boolean;
  hasHistorical: boolean;
  events: TimelineEventItem[];
}

export interface TimelineSummary {
  events: TimelineEventItem[];
  totalCount: number;
  historicalCount: number;
  birthsCount: number;
  deathsCount: number;
  generations: number[];
  earliestYearLabel: string | null;
  latestYearLabel: string | null;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EASTERN_ARABIC_DIGITS.indexOf(d)));
}

function computeSortKey(parsed: ParsedDateInfo): number {
  const year = parsed.year ?? 0;
  const normalizedYear = toApproxGregorianYear(year, parsed.calendar);
  const month = parsed.month ?? 0;
  const day = parsed.day ?? 0;
  return normalizedYear * 10000 + month * 100 + day;
}

function parseHistoricalEventYear(event: HistoricalTimelineEvent): {
  year: number;
  yearLabel: string;
  calendar: 'hijri' | 'gregorian';
  calendarMarker: 'هـ' | 'م';
  sortKey: number;
  formattedDateText: string;
} {
  const calendar: 'hijri' | 'gregorian' = event.calendarType === 'gregorian' ? 'gregorian' : 'hijri';
  const calendarMarker: 'هـ' | 'م' = calendar === 'hijri' ? 'هـ' : 'م';

  let numericYear: number | null = null;
  let yearLabel = '';

  if (typeof event.year === 'number' && Number.isFinite(event.year)) {
    numericYear = Math.trunc(event.year);
    yearLabel = String(numericYear);
  } else {
    const rawStr = String(event.year || '').trim();
    const normalized = normalizeDigits(rawStr);
    const match = normalized.match(/\b(\d{3,4})\b/);
    if (match) {
      numericYear = Number.parseInt(match[1], 10);
      yearLabel = String(numericYear);
    } else {
      yearLabel = rawStr || '—';
    }
  }

  // Fallback: attempt to extract numeric year from dateLabel if year field was purely descriptive
  if (numericYear === null && event.dateLabel) {
    const parsedLabel = parseFlexibleDate(event.dateLabel);
    if (parsedLabel?.year) {
      numericYear = parsedLabel.year;
      if (!yearLabel || yearLabel === '—') {
        yearLabel = String(numericYear);
      }
    }
  }

  const effectiveYear = numericYear ?? 0;
  const approxGregYear = effectiveYear > 0 ? toApproxGregorianYear(effectiveYear, calendar) : 0;

  // Check if dateLabel specifies month/day for finer intra-year ordering
  const parsedLabel = event.dateLabel ? parseFlexibleDate(event.dateLabel) : null;
  const month = parsedLabel?.month ?? 0;
  const day = parsedLabel?.day ?? 0;
  const sortKey = approxGregYear * 10000 + month * 100 + day;

  const customDate = (event.dateLabel || '').trim();
  const formattedDateText = customDate || (yearLabel !== '—' ? `${yearLabel} ${calendarMarker}` : '');

  return {
    year: effectiveYear,
    yearLabel,
    calendar,
    calendarMarker,
    sortKey,
    formattedDateText
  };
}

function buildLifespanFields(
  member: FamilyMember,
  birth: ParsedDateInfo | null,
  death: ParsedDateInfo | null
): Pick<TimelineMemberEventItem, 'spanRange' | 'singleDateText'> {
  if (birth && death && birth.year !== null && death.year !== null) {
    const age = computeAgeBetween(birth, death);
    const ageText = age !== null ? formatArabicAge(age) : undefined;
    const sameCalendar =
      birth.calendar === death.calendar && birth.calendar !== 'unknown';

    if (sameCalendar) {
      return {
        spanRange: {
          core: `${birth.displayYear} – ${death.displayYear}`,
          suffix: birth.calendar === 'hijri' ? 'هـ' : 'م',
          ageText
        }
      };
    }

    const bSuffix = birth.calendar === 'hijri' ? ' هـ' : birth.calendar === 'gregorian' ? ' م' : '';
    const dSuffix = death.calendar === 'hijri' ? ' هـ' : death.calendar === 'gregorian' ? ' م' : '';
    return {
      spanRange: {
        core: `${birth.displayYear}${bSuffix} – ${death.displayYear}${dSuffix}`,
        ageText
      }
    };
  }

  if (birth && birth.year !== null) {
    const suffix = birth.calendar === 'hijri' ? 'هـ' : birth.calendar === 'gregorian' ? 'م' : undefined;
    const currentAge = member.is_living ? computeCurrentLivingAge(birth) : null;
    return {
      singleDateText: {
        prefix: 'مواليد',
        core: birth.displayYear,
        suffix,
        ageText: currentAge !== null ? formatArabicAge(currentAge) : undefined
      }
    };
  }

  if (!member.is_living && death && death.year !== null) {
    const suffix = death.calendar === 'hijri' ? 'هـ' : death.calendar === 'gregorian' ? 'م' : undefined;
    return {
      singleDateText: {
        prefix: member.gender === 'female' ? 'توفيت' : 'توفي',
        core: death.displayYear,
        suffix
      }
    };
  }

  return {};
}

const EVENT_TYPE_PRIORITY: Record<TimelineEventType, number> = {
  historical: 0,
  birth: 1,
  death: 2
};

/**
 * Extracts all dated birth & death events from FamilyMember records (strictly read-only)
 * and merges them chronologically with independent HistoricalTimelineEvent records.
 */
export function buildGenerationsTimeline(
  members: FamilyMember[],
  historicalEvents: HistoricalTimelineEvent[] = []
): TimelineSummary {
  const events: TimelineEventItem[] = [];
  const generationSet = new Set<number>();
  let birthsCount = 0;
  let deathsCount = 0;
  let historicalCount = 0;

  for (const member of members) {
    const birth = parseFlexibleDate(member.birth_date);
    const death = member.is_living ? null : parseFlexibleDate(member.death_date);
    const hasValidBirth = Boolean(birth && birth.year !== null);
    const hasValidDeath = Boolean(!member.is_living && death && death.year !== null);

    if (!hasValidBirth && !hasValidDeath) continue;

    const generation = member.generation || 1;
    const lifespanFields = buildLifespanFields(member, birth, death);

    if (hasValidBirth && birth && birth.year !== null) {
      birthsCount += 1;
      generationSet.add(generation);
      events.push({
        id: `${member.id}-birth`,
        type: 'birth',
        member,
        generation,
        year: birth.year,
        calendar: birth.calendar,
        yearLabel: birth.displayYear,
        calendarMarker: birth.calendar === 'hijri' ? 'هـ' : 'م',
        sortKey: computeSortKey(birth),
        ...lifespanFields
      });
    }

    if (hasValidDeath && death && death.year !== null) {
      deathsCount += 1;
      generationSet.add(generation);
      events.push({
        id: `${member.id}-death`,
        type: 'death',
        member,
        generation,
        year: death.year,
        calendar: death.calendar,
        yearLabel: death.displayYear,
        calendarMarker: death.calendar === 'hijri' ? 'هـ' : 'م',
        sortKey: computeSortKey(death),
        ...lifespanFields
      });
    }
  }

  for (const hist of historicalEvents) {
    if (!hist.title || !String(hist.year || '').trim()) continue;
    historicalCount += 1;
    const parsed = parseHistoricalEventYear(hist);
    events.push({
      id: `historical-${hist.id}`,
      type: 'historical',
      historicalEvent: hist,
      year: parsed.year,
      calendar: parsed.calendar,
      yearLabel: parsed.yearLabel,
      calendarMarker: parsed.calendarMarker,
      sortKey: parsed.sortKey,
      formattedDateText: parsed.formattedDateText
    });
  }

  // Sort oldest-first baseline (normalized across Hijri & Gregorian calendars)
  events.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
    if (a.type !== b.type) return EVENT_TYPE_PRIORITY[a.type] - EVENT_TYPE_PRIORITY[b.type];
    if (a.type !== 'historical' && b.type !== 'historical') {
      if (a.generation !== b.generation) return a.generation - b.generation;
      return a.member.full_name.localeCompare(b.member.full_name, 'ar');
    }
    if (a.type === 'historical' && b.type === 'historical') {
      return a.historicalEvent.title.localeCompare(b.historicalEvent.title, 'ar');
    }
    return 0;
  });

  const generations = Array.from(generationSet).sort((a, b) => a - b);
  const datedEvents = events.filter((ev) => ev.sortKey > 0);
  const earliest = datedEvents[0] || events[0];
  const latest = datedEvents[datedEvents.length - 1] || events[events.length - 1];

  return {
    events,
    totalCount: events.length,
    historicalCount,
    birthsCount,
    deathsCount,
    generations,
    earliestYearLabel: earliest ? `${earliest.yearLabel} ${earliest.calendarMarker}` : null,
    latestYearLabel: latest ? `${latest.yearLabel} ${latest.calendarMarker}` : null
  };
}

/**
 * Groups filtered timeline events by year (preserving chosen chronological sort order)
 * so concurrent events in the same year share one crisp year node on the vertical axis.
 */
export function groupTimelineEventsByYear(
  events: TimelineEventItem[],
  sortOrder: TimelineSortOrder
): TimelineYearGroup[] {
  const ordered = sortOrder === 'asc' ? events : [...events].reverse();
  const groups: TimelineYearGroup[] = [];
  const groupMap = new Map<string, TimelineYearGroup>();

  for (const event of ordered) {
    const key = `${event.calendar}-${event.yearLabel}`;
    let group = groupMap.get(key);
    if (!group) {
      group = {
        key,
        yearLabel: event.yearLabel,
        calendarMarker: event.calendarMarker,
        sortYear: toApproxGregorianYear(event.year, event.calendar),
        hasBirth: false,
        hasDeath: false,
        hasHistorical: false,
        events: []
      };
      groupMap.set(key, group);
      groups.push(group);
    }
    if (event.type === 'birth') group.hasBirth = true;
    if (event.type === 'death') group.hasDeath = true;
    if (event.type === 'historical') group.hasHistorical = true;
    group.events.push(event);
  }

  return groups;
}
