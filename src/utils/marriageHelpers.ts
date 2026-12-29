import { FamilyMember, Gender, MarriageRecord, MarriageStatus } from '../types/family';
import { parseSpouseNames } from './treeImageGenerator';

export const MAX_MARRIAGES_PER_MEMBER = 12;

export const VALID_MARRIAGE_STATUSES: readonly MarriageStatus[] = [
  'current',
  'divorced',
  'widowed',
  'unspecified'
] as const;

export const MARRIAGE_STATUS_LABELS: Record<MarriageStatus, string> = {
  current: 'قائمة',
  divorced: 'سابقة · طلاق',
  widowed: 'سابقة · وفاة',
  unspecified: 'غير محدد'
};

export interface ResolvedMarriage {
  id: string;
  spouseName: string;
  spouseMemberId: string | null;
  linkedMember: FamilyMember | null;
  status: MarriageStatus;
  label: string;
  notes?: string;
  source: 'structured' | 'legacy';
}

export interface FatherWifeOption {
  key: string;
  name: string;
  memberId: string | null;
  status: MarriageStatus;
  label: string;
  isDefault: boolean;
}

export interface ResolvedMother {
  name: string;
  memberId: string | null;
  linkedMember: FamilyMember | null;
  source: 'explicit' | 'default_father_spouse';
  fatherHasMultipleWives: boolean;
}

/**
 * Normalizes Arabic text for duplicate detection between legacy spouse_info and structured marriages.
 */
export function normalizeMarriageName(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Returns a clean Arabic ordinal label when no custom label is specified.
 */
export function getDefaultMarriageLabel(gender: Gender, index: number, total: number): string {
  if (gender === 'male') {
    if (total <= 1) return 'الزوجة';
    const ordinals = ['الزوجة الأولى', 'الزوجة الثانية', 'الزوجة الثالثة', 'الزوجة الرابعة'];
    return ordinals[index] || `الزوجة ${index + 1}`;
  }
  if (total <= 1) return 'الزوج';
  const ordinals = ['الزوج الأول', 'الزوج الثاني', 'الزوج الثالث', 'الزوج الرابع'];
  return ordinals[index] || `الزوج ${index + 1}`;
}

/**
 * Validates and sanitizes raw marriage records for safe storage and reading (zero crashes on malformed data).
 */
export function sanitizeMarriageRecords(raw: unknown): MarriageRecord[] {
  if (!Array.isArray(raw)) return [];

  const sanitized: MarriageRecord[] = [];
  for (let i = 0; i < raw.length && sanitized.length < MAX_MARRIAGES_PER_MEMBER; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;

    const spouseName = typeof obj.spouse_name === 'string' ? obj.spouse_name.trim().slice(0, 200) : '';
    const spouseMemberId =
      typeof obj.spouse_member_id === 'string' && obj.spouse_member_id.trim()
        ? obj.spouse_member_id.trim().slice(0, 128)
        : null;

    if (!spouseName && !spouseMemberId) continue;

    const rawStatus = typeof obj.status === 'string' ? obj.status : 'unspecified';
    const status: MarriageStatus = (VALID_MARRIAGE_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as MarriageStatus)
      : 'unspecified';

    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 80)
        : `m-${i + 1}`;

    const record: MarriageRecord = {
      id,
      spouse_name: spouseName,
      status
    };

    if (spouseMemberId) {
      record.spouse_member_id = spouseMemberId;
    }

    if (typeof obj.label === 'string' && obj.label.trim()) {
      record.label = obj.label.trim().slice(0, 80);
    }

    if (typeof obj.notes === 'string' && obj.notes.trim()) {
      record.notes = obj.notes.trim().slice(0, 300);
    }

    sanitized.push(record);
  }

  return sanitized;
}

/**
 * Unified read-only resolver that merges legacy `spouse_info` (kept as primary/default)
 * with optional structured `marriages` cleanly without duplicates or mutating existing data.
 */
export function getMemberMarriages(
  member: FamilyMember,
  memberMap?: Map<string, FamilyMember>
): ResolvedMarriage[] {
  const structuredList = Array.isArray(member.marriages) ? member.marriages : [];
  const legacyNames = member.spouse_info ? parseSpouseNames(member.spouse_info) : [];

  const structuredResolved: Omit<ResolvedMarriage, 'label'>[] = [];
  const structuredRawLabels: (string | undefined)[] = [];
  const seenNormalized = new Set<string>();

  for (let i = 0; i < structuredList.length; i++) {
    const rec = structuredList[i];
    const linkedMember =
      rec.spouse_member_id && memberMap ? memberMap.get(rec.spouse_member_id) || null : null;
    const spouseName = (rec.spouse_name || '').trim() || linkedMember?.full_name || '';
    if (!spouseName) continue;

    const norm = normalizeMarriageName(spouseName);
    if (norm) seenNormalized.add(norm);

    const status: MarriageStatus = (VALID_MARRIAGE_STATUSES as readonly string[]).includes(rec.status)
      ? rec.status
      : 'unspecified';

    structuredResolved.push({
      id: rec.id || `structured-${i}`,
      spouseName,
      spouseMemberId: linkedMember?.id || rec.spouse_member_id || null,
      linkedMember,
      status,
      notes: rec.notes?.trim() || undefined,
      source: 'structured'
    });
    structuredRawLabels.push(rec.label?.trim() || undefined);
  }

  // Include any legacy spouse_info entries not already represented in structured marriages
  const legacyOnly: Omit<ResolvedMarriage, 'label'>[] = [];
  for (let i = 0; i < legacyNames.length; i++) {
    const name = legacyNames[i].trim();
    if (!name) continue;
    const norm = normalizeMarriageName(name);
    if (norm && seenNormalized.has(norm)) continue;
    if (norm) seenNormalized.add(norm);

    legacyOnly.push({
      id: `legacy-${i}`,
      spouseName: name,
      spouseMemberId: null,
      linkedMember: null,
      status: 'unspecified',
      source: 'legacy'
    });
  }

  const combined = [
    ...legacyOnly.map((item) => ({ item, customLabel: undefined as string | undefined })),
    ...structuredResolved.map((item, idx) => ({ item, customLabel: structuredRawLabels[idx] }))
  ];

  const total = combined.length;
  return combined.map(({ item, customLabel }, idx) => ({
    ...item,
    label: customLabel || getDefaultMarriageLabel(member.gender, idx, total)
  }));
}

/**
 * Returns all recorded wives of a father (merged from legacy `spouse_info` and `marriages`)
 * for mother-selection dropdowns and smart default resolution.
 */
export function getFatherWifeOptions(
  father: FamilyMember | null | undefined,
  memberMap?: Map<string, FamilyMember>
): FatherWifeOption[] {
  if (!father || father.gender !== 'male') return [];

  const resolved = getMemberMarriages(father, memberMap);
  if (resolved.length === 0) return [];

  // Default/primary wife: first marriage marked 'current', otherwise the first recorded wife
  const currentIdx = resolved.findIndex((m) => m.status === 'current');
  const defaultIdx = currentIdx >= 0 ? currentIdx : 0;

  return resolved.map((m, idx) => ({
    key: m.id,
    name: m.spouseName,
    memberId: m.spouseMemberId,
    status: m.status,
    label: m.label,
    isDefault: idx === defaultIdx
  }));
}

/**
 * Resolves a member's mother with strict backward compatibility:
 * 1. Explicit `mother_name` / `mother_id` on the member always wins.
 * 2. Smart Default: if unset, automatically falls back to the father's primary/current recorded wife.
 * 3. Returns null if neither explicit mother nor father's wife is recorded.
 */
export function resolveMemberMother(
  member: FamilyMember,
  father: FamilyMember | null | undefined,
  memberMap?: Map<string, FamilyMember>
): ResolvedMother | null {
  const fatherWives = getFatherWifeOptions(father, memberMap);
  const fatherHasMultipleWives = fatherWives.length > 1;

  const explicitMember =
    member.mother_id && memberMap ? memberMap.get(member.mother_id) || null : null;
  const explicitName = (member.mother_name || '').trim() || explicitMember?.full_name || '';

  if (explicitName) {
    return {
      name: explicitName,
      memberId: explicitMember?.id || member.mother_id || null,
      linkedMember: explicitMember,
      source: 'explicit',
      fatherHasMultipleWives
    };
  }

  if (fatherWives.length > 0) {
    const defaultWife = fatherWives.find((w) => w.isDefault) || fatherWives[0];
    const linkedMember =
      defaultWife.memberId && memberMap ? memberMap.get(defaultWife.memberId) || null : null;

    return {
      name: defaultWife.name,
      memberId: defaultWife.memberId,
      linkedMember,
      source: 'default_father_spouse',
      fatherHasMultipleWives
    };
  }

  return null;
}

/**
 * Returns ALL recorded spouse names for a member (both legacy `spouse_info` and all
 * structured `marriages`, current & previous, deduplicated per member) for alliance statistics.
 */
export function getAllSpouseNamesForMember(
  member: FamilyMember,
  memberMap?: Map<string, FamilyMember>
): string[] {
  return getMemberMarriages(member, memberMap).map((m) => m.spouseName);
}
