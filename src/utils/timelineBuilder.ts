import { FamilyMember } from '../types/family';
import {
  CalendarSystem,
  ParsedDateInfo,
  computeAgeBetween,
  computeCurrentLivingAge,
  formatArabicAge,
  parseFlexibleDate,
  toApproxGregorianYear
} from './lifespanFormat';

export type TimelineEventType = 'birth' | 'death';
export type TimelineFilterType = 'all' | 'birth' | 'death';
export type TimelineSortOrder = 'asc' | 'desc';

export interface TimelineEventItem {
  id: string;
  type: TimelineEventType;
  member: FamilyMember;
  generation: number;
  year: number;
  calendar: CalendarSystem;
  /** Short year text for the timeline medallion (e.g. "1909" or "1345") */
  yearLabel: string;
  /** Calendar marker for Hijri/Gregorian clarity (e.g. "م" or "هـ") */
  calendarMarker: string;
  /** Unified chronological sort value (normalizes Hijri to Gregorian timeline position) */
  sortKey: number;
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

export interface TimelineYearGroup {
  key: string;
  yearLabel: string;
  calendarMarker: string;
  sortYear: number;
  hasBirth: boolean;
  hasDeath: boolean;
  events: TimelineEventItem[];
}

export interface TimelineSummary {
  events: TimelineEventItem[];
  totalCount: number;
  birthsCount: number;
  deathsCount: number;
  generations: number[];
  earliestYearLabel: string | null;
  latestYearLabel: string | null;
}

function computeSortKey(parsed: ParsedDateInfo): number {
  const year = parsed.year ?? 0;
  const normalizedYear = toApproxGregorianYear(year, parsed.calendar);
  const month = parsed.month ?? 0;
  const day = parsed.day ?? 0;
  return normalizedYear * 10000 + month * 100 + day;
}

function buildLifespanFields(
  member: FamilyMember,
  birth: ParsedDateInfo | null,
  death: ParsedDateInfo | null
): Pick<TimelineEventItem, 'spanRange' | 'singleDateText'> {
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

  if (death && death.year !== null) {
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

/**
 * Extracts all dated birth & death events from FamilyMember records (read-only).
 * Supports Gregorian and Hijri dates, year-only or full dates, and calculates age at death automatically.
 */
export function buildGenerationsTimeline(members: FamilyMember[]): TimelineSummary {
  const events: TimelineEventItem[] = [];
  const generationSet = new Set<number>();
  let birthsCount = 0;
  let deathsCount = 0;

  for (const member of members) {
    const birth = parseFlexibleDate(member.birth_date);
    const death = parseFlexibleDate(member.death_date);
    const hasValidBirth = Boolean(birth && birth.year !== null);
    const hasValidDeath = Boolean(death && death.year !== null);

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

  // Sort oldest-first baseline
  events.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
    if (a.type !== b.type) return a.type === 'birth' ? -1 : 1;
    if (a.generation !== b.generation) return a.generation - b.generation;
    return a.member.full_name.localeCompare(b.member.full_name, 'ar');
  });

  const generations = Array.from(generationSet).sort((a, b) => a - b);
  const earliest = events[0];
  const latest = events[events.length - 1];

  return {
    events,
    totalCount: events.length,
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
        events: []
      };
      groupMap.set(key, group);
      groups.push(group);
    }
    if (event.type === 'birth') group.hasBirth = true;
    if (event.type === 'death') group.hasDeath = true;
    group.events.push(event);
  }

  return groups;
}
