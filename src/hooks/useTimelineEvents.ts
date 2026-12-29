import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { db, auth, OperationType, FirestoreErrorInfo } from '../lib/firebase';
import {
  HistoricalEventCategory,
  HistoricalTimelineEvent,
  HistoricalTimelineEventInput,
  TimelineCalendarType
} from '../types/family';

const TIMELINE_EVENTS_COLLECTION = 'timeline_events';
const MAX_TITLE_LEN = 200;
const MAX_YEAR_STR_LEN = 40;
const MAX_DATE_LABEL_LEN = 100;
const MAX_DESC_LEN = 2000;
const MAX_LOCATION_LEN = 150;

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EASTERN_ARABIC_DIGITS.indexOf(d)));
}

function logStructuredFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string
): void {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

function toFriendlyTimelineError(error: unknown, fallback: string): Error {
  const firebaseErr = error as { code?: string; message?: string };
  const code = firebaseErr?.code || '';
  const msg = firebaseErr?.message || (error instanceof Error ? error.message : String(error || ''));

  if (msg.includes('Quota exceeded')) {
    return new Error(`تم بلوغ الحد اليومي المجاني لقاعدة البيانات (${code || 'resource-exhausted'}).`);
  }
  if (code === 'permission-denied') {
    return new Error('تعذّر إتمام العملية بسبب صلاحيات قاعدة البيانات. يرجى المحاولة مجدداً.');
  }
  if (msg) {
    return new Error(msg);
  }
  return new Error(fallback);
}

function parseTimestampMs(raw: unknown): number {
  if (raw instanceof Timestamp) {
    return raw.toMillis();
  }
  if (
    raw &&
    typeof raw === 'object' &&
    'toMillis' in raw &&
    typeof (raw as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : Date.now();
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  return Date.now();
}

function generateEventDocId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `evt_${Date.now()}_${rand}`;
}

function sanitizeYearValue(rawYear: number | string): number | string {
  if (typeof rawYear === 'number') {
    const rounded = Math.trunc(rawYear);
    if (!Number.isFinite(rounded) || rounded < 1 || rounded > 2500) {
      throw new Error('يرجى إدخال سنة صحيحة.');
    }
    return rounded;
  }

  const trimmed = rawYear.trim().slice(0, MAX_YEAR_STR_LEN);
  if (!trimmed) {
    throw new Error('يرجى إدخال سنة الحدث.');
  }

  const normalized = normalizeDigits(trimmed);
  if (/^\d{1,4}$/.test(normalized)) {
    const parsedNum = Number.parseInt(normalized, 10);
    if (parsedNum >= 1 && parsedNum <= 2500) {
      return parsedNum;
    }
  }

  return trimmed;
}

function sanitizeCalendarType(val: unknown): TimelineCalendarType {
  return val === 'gregorian' ? 'gregorian' : 'hijri';
}

function sanitizeCategory(val: unknown): HistoricalEventCategory {
  if (val === 'migration' || val === 'milestone' || val === 'historical') {
    return val;
  }
  return 'historical';
}

function buildSanitizedPayload(input: HistoricalTimelineEventInput) {
  const title = input.title.trim().slice(0, MAX_TITLE_LEN);
  if (!title) {
    throw new Error('يرجى إدخال عنوان الحدث التاريخي.');
  }

  const year = sanitizeYearValue(input.year);
  const calendarType = sanitizeCalendarType(input.calendarType);
  const category = sanitizeCategory(input.category);
  const dateLabel = (input.dateLabel || '').trim().slice(0, MAX_DATE_LABEL_LEN);
  const description = (input.description || '').trim().slice(0, MAX_DESC_LEN);
  const location = (input.location || '').trim().slice(0, MAX_LOCATION_LEN);

  return {
    title,
    year,
    calendarType,
    dateLabel,
    description,
    location,
    category
  };
}

/**
 * Independent real-time hook for the `timeline_events` Firestore collection.
 * Completely isolated from the `members` collection.
 */
export function useTimelineEvents(enabled: boolean = true) {
  const [events, setEvents] = useState<HistoricalTimelineEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    setIsLoading(true);
    setError(null);

    const q = query(
      collection(db, TIMELINE_EVENTS_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: HistoricalTimelineEvent[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const rawYear =
            typeof data.year === 'number' || typeof data.year === 'string'
              ? data.year
              : '';
          return {
            id: docSnap.id,
            title: typeof data.title === 'string' ? data.title : 'حدث تاريخي',
            year: rawYear,
            calendarType: sanitizeCalendarType(data.calendarType),
            dateLabel: typeof data.dateLabel === 'string' ? data.dateLabel : '',
            description: typeof data.description === 'string' ? data.description : '',
            location: typeof data.location === 'string' ? data.location : '',
            category: sanitizeCategory(data.category),
            createdAtMs: parseTimestampMs(data.createdAt),
            updatedAtMs: data.updatedAt ? parseTimestampMs(data.updatedAt) : undefined
          };
        });
        setEvents(loaded);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        logStructuredFirestoreError(err, OperationType.LIST, TIMELINE_EVENTS_COLLECTION);
        setError('تعذّر تحميل الأحداث التاريخية حالياً.');
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [enabled]);

  const addTimelineEvent = useCallback(async (input: HistoricalTimelineEventInput): Promise<void> => {
    const payload = buildSanitizedPayload(input);
    const eventId = generateEventDocId();
    const docPath = `${TIMELINE_EVENTS_COLLECTION}/${eventId}`;

    try {
      await setDoc(doc(db, TIMELINE_EVENTS_COLLECTION, eventId), {
        ...payload,
        createdAt: serverTimestamp()
      });
    } catch (err) {
      logStructuredFirestoreError(err, OperationType.CREATE, docPath);
      throw toFriendlyTimelineError(err, 'تعذّر حفظ الحدث التاريخي في قاعدة البيانات.');
    }
  }, []);

  const updateTimelineEvent = useCallback(
    async (eventId: string, input: HistoricalTimelineEventInput): Promise<void> => {
      const payload = buildSanitizedPayload(input);
      const docPath = `${TIMELINE_EVENTS_COLLECTION}/${eventId}`;

      try {
        await updateDoc(doc(db, TIMELINE_EVENTS_COLLECTION, eventId), {
          ...payload,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        logStructuredFirestoreError(err, OperationType.UPDATE, docPath);
        throw toFriendlyTimelineError(err, 'تعذّر تحديث الحدث التاريخي في قاعدة البيانات.');
      }
    },
    []
  );

  const deleteTimelineEvent = useCallback(async (eventId: string): Promise<void> => {
    const docPath = `${TIMELINE_EVENTS_COLLECTION}/${eventId}`;
    try {
      await deleteDoc(doc(db, TIMELINE_EVENTS_COLLECTION, eventId));
    } catch (err) {
      logStructuredFirestoreError(err, OperationType.DELETE, docPath);
      throw toFriendlyTimelineError(err, 'تعذّر حذف الحدث التاريخي من قاعدة البيانات.');
    }
  }, []);

  return {
    events,
    isLoading,
    error,
    addTimelineEvent,
    updateTimelineEvent,
    deleteTimelineEvent
  };
}
