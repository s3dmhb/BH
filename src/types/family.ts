/**
 * Family Tree Data Models for Albuhasson (فخذ النواصر - آل جابر - قبيلة آل بوعينين)
 */

export type Gender = 'male' | 'female';

export type SubFamilyName =
  | 'البوحسون'
  | 'النصف'
  | 'الدرويش'
  | 'الأزرق'
  | 'آل جابر'
  | 'النواصر'
  | 'آل جابر والنواصر';

export type MarriageStatus = 'current' | 'divorced' | 'widowed' | 'unspecified';

export interface MarriageRecord {
  id: string;
  spouse_name: string; // اسم الزوج أو الزوجة
  spouse_member_id?: string | null; // ربط اختياري بسجل موجود داخل الشجرة
  status: MarriageStatus; // قائمة | سابقة (طلاق) | سابقة (وفاة) | غير محدد
  label?: string; // ترتيب أو وصف مختصر اختياري (مثل: الزوجة الأولى، الزوج الأول)
  notes?: string; // ملاحظة مختصرة اختيارية
}

export interface FamilyMember {
  id: string;
  full_name: string;
  nickname: string; // اسم الشهرة للبحث السريع والتصنيف
  gender: Gender;
  father_id: string | null; // null for patriarch
  birth_date: string; // Year or date string (e.g. "1945")
  death_date?: string; // Optional year or date
  is_living: boolean;
  branch?: string; // e.g. "فرع محمد", "فرع علي", "فرع مبارك"
  sub_family?: SubFamilyName | string; // وسم العائلة الفرعية (البوحسون، النصف، الدرويش، الأزرق، آل جابر، النواصر)
  sub_tags?: string[]; // وسوم إضافية مخصصة
  generation?: number; // 1 for founding patriarch, 2 for sons/daughters, etc.
  sort_order?: number | null; // الترتيب اليدوي الاختياري للأبناء (1 للأكبر، 2 للثاني...)

  // Default/legacy spouse field (preserved untouched for backward compatibility)
  spouse_info?: string; // أسماء الزوجات / اسم الزوج
  // Optional structured marriages list (supports polygamy and previous marriages for men & women)
  marriages?: MarriageRecord[];
  // Optional explicit mother assignment (supports half-siblings when father has multiple wives)
  mother_name?: string;
  mother_id?: string | null;

  // Male-specific fields
  bio?: string; // السيرة الذاتية / النبذة التاريخية
  avatar_url?: string; // رابط الصورة المصغرة (للذكور فقط)

  // Female-specific fields (STRICTLY WITHOUT avatar/thumbnail image)
  children_summary?: string; // أسماء الأبناء والبنات
  notes?: string; // ملاحظات خاصة
}

export interface FamilyStats {
  total: number;
  males: number;
  females: number;
  living: number;
  deceased: number;
  generationsCount: number;
  branches: { name: string; count: number }[];
  patriarchName: string;
}

export type ViewMode = 'home' | 'tree' | 'gallery' | 'directory' | 'stats' | 'timeline';

export interface GalleryItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  storagePath: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export type TimelineCalendarType = 'hijri' | 'gregorian';

export type HistoricalEventCategory = 'historical' | 'migration' | 'milestone';

export interface HistoricalTimelineEvent {
  id: string;
  title: string;
  year: number | string;
  calendarType: TimelineCalendarType;
  dateLabel?: string;
  description?: string;
  location?: string;
  category: HistoricalEventCategory;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface HistoricalTimelineEventInput {
  title: string;
  year: number | string;
  calendarType: TimelineCalendarType;
  dateLabel?: string;
  description?: string;
  location?: string;
  category: HistoricalEventCategory;
}

export interface FilterOptions {
  searchQuery: string;
  gender: 'all' | 'male' | 'female';
  status: 'all' | 'living' | 'deceased';
  branch: string;
  subFamily: string; // 'all' | 'آل جابر' | 'النواصر' | string
  generation: number | 'all';
}
