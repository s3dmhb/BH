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
import { GalleryItem } from '../types/family';
import {
  CompressedGalleryImage,
  uploadGalleryImage,
  deleteGalleryImage
} from '../utils/galleryStorage';

const GALLERY_COLLECTION = 'gallery_items';
const MAX_TITLE_LEN = 200;
const MAX_DESC_LEN = 3000;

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

function toFriendlyGalleryError(error: unknown, fallback: string): Error {
  const firebaseErr = error as { code?: string; message?: string };
  const code = firebaseErr?.code || '';
  const msg = firebaseErr?.message || (error instanceof Error ? error.message : String(error || ''));

  if (msg.includes('Quota exceeded')) {
    return new Error(`تم بلوغ الحد اليومي المجاني لقاعدة البيانات (${code || 'resource-exhausted'}): ${msg}`);
  }

  if (code && msg) {
    return new Error(`خطأ Firestore — ${code}: ${msg}`);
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
  if (raw && typeof raw === 'object' && 'toMillis' in raw && typeof (raw as { toMillis: () => number }).toMillis === 'function') {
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

function generateGalleryDocId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `doc_${Date.now()}_${rand}`;
}

export function useGalleryItems(enabled: boolean = true) {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    setIsLoading(true);
    setError(null);

    const q = query(
      collection(db, GALLERY_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: GalleryItem[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            title: typeof data.title === 'string' ? data.title : 'وثيقة بدون عنوان',
            description: typeof data.description === 'string' ? data.description : '',
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
            storagePath: typeof data.storagePath === 'string' ? data.storagePath : '',
            createdAtMs: parseTimestampMs(data.createdAt),
            updatedAtMs: data.updatedAt ? parseTimestampMs(data.updatedAt) : undefined
          };
        });
        setItems(loaded);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        logStructuredFirestoreError(err, OperationType.LIST, GALLERY_COLLECTION);
        setError('تعذّر تحميل معرض الوثائق والصور حالياً. يرجى التحقق من اتصال الإنترنت.');
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [enabled]);

  const addGalleryItem = useCallback(
    async (
      params: {
        title: string;
        description: string;
        compressedImage: CompressedGalleryImage;
      },
      onUploadProgress?: (percent: number) => void
    ): Promise<void> => {
      const cleanTitle = params.title.trim().slice(0, MAX_TITLE_LEN);
      const cleanDescription = params.description.trim().slice(0, MAX_DESC_LEN);

      if (!cleanTitle) {
        throw new Error('يرجى إدخال عنوان للوثيقة أو الصورة.');
      }

      const itemId = generateGalleryDocId();
      const uploaded = await uploadGalleryImage(itemId, params.compressedImage, onUploadProgress);

      const docPath = `${GALLERY_COLLECTION}/${itemId}`;
      try {
        await setDoc(doc(db, GALLERY_COLLECTION, itemId), {
          title: cleanTitle,
          description: cleanDescription,
          imageUrl: uploaded.imageUrl,
          storagePath: uploaded.storagePath,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        logStructuredFirestoreError(err, OperationType.CREATE, docPath);
        // Roll back the uploaded Storage file so we never leave orphaned files if Firestore rejects
        await deleteGalleryImage(uploaded.storagePath).catch(() => {});
        throw toFriendlyGalleryError(err, 'تعذّر حفظ بيانات الوثيقة في قاعدة البيانات.');
      }
    },
    []
  );

  const updateGalleryItem = useCallback(
    async (
      item: GalleryItem,
      params: {
        title: string;
        description: string;
        newCompressedImage?: CompressedGalleryImage | null;
      },
      onUploadProgress?: (percent: number) => void
    ): Promise<void> => {
      const cleanTitle = params.title.trim().slice(0, MAX_TITLE_LEN);
      const cleanDescription = params.description.trim().slice(0, MAX_DESC_LEN);

      if (!cleanTitle) {
        throw new Error('يرجى إدخال عنوان للوثيقة أو الصورة.');
      }

      let nextImageUrl = item.imageUrl;
      let nextStoragePath = item.storagePath;
      let uploadedNewPath: string | null = null;

      if (params.newCompressedImage) {
        const uploaded = await uploadGalleryImage(
          item.id,
          params.newCompressedImage,
          onUploadProgress
        );
        nextImageUrl = uploaded.imageUrl;
        nextStoragePath = uploaded.storagePath;
        uploadedNewPath = uploaded.storagePath;
      }

      const docPath = `${GALLERY_COLLECTION}/${item.id}`;
      try {
        await updateDoc(doc(db, GALLERY_COLLECTION, item.id), {
          title: cleanTitle,
          description: cleanDescription,
          imageUrl: nextImageUrl,
          storagePath: nextStoragePath,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        logStructuredFirestoreError(err, OperationType.UPDATE, docPath);
        if (uploadedNewPath) {
          await deleteGalleryImage(uploadedNewPath).catch(() => {});
        }
        throw toFriendlyGalleryError(err, 'تعذّر تحديث بيانات الوثيقة في قاعدة البيانات.');
      }

      // Clean up previous image file only after Firestore update succeeds
      if (uploadedNewPath && item.storagePath && item.storagePath !== uploadedNewPath) {
        await deleteGalleryImage(item.storagePath).catch(() => {});
      }
    },
    []
  );

  const deleteGalleryItem = useCallback(async (item: GalleryItem): Promise<void> => {
    const docPath = `${GALLERY_COLLECTION}/${item.id}`;

    // Delete Firestore doc first so permission check runs cleanly before deleting the Storage file
    try {
      await deleteDoc(doc(db, GALLERY_COLLECTION, item.id));
    } catch (err) {
      logStructuredFirestoreError(err, OperationType.DELETE, docPath);
      throw toFriendlyGalleryError(err, 'تعذّر حذف الوثيقة من قاعدة البيانات.');
    }

    // Delete image file from Firebase Storage
    if (item.storagePath) {
      await deleteGalleryImage(item.storagePath).catch((storageErr) => {
        console.warn('Storage file cleanup warning:', storageErr);
      });
    }
  }, []);

  return {
    items,
    isLoading,
    error,
    addGalleryItem,
    updateGalleryItem,
    deleteGalleryItem
  };
}
