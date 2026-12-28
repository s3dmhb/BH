import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject
} from 'firebase/storage';
import { storage } from '../lib/firebase';

export interface CompressedGalleryImage {
  blob: Blob;
  previewUrl: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  savedPercent: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  contentType: string;
  extension: 'webp' | 'jpg';
}

export interface UploadedGalleryFileResult {
  imageUrl: string;
  storagePath: string;
}

const DEFAULT_MAX_WIDTH = 1600;
const DEFAULT_MAX_HEIGHT = 2800; // Guard against extreme canvas memory on ultra-tall stitched images
const DEFAULT_WEBP_QUALITY = 0.80; // Balanced 0.78–0.82 quality preserving crisp Arabic document text

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function loadImageElement(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl)
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذّر قراءة ملف الصورة. يرجى اختيار صورة صالحة (JPG أو PNG أو WebP).'));
    };
    img.src = objectUrl;
  });
}

async function decodeImageSource(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close()
      };
    } catch {
      // Fallback to HTMLImageElement on browsers where createImageBitmap rejects the format
    }
  }
  return loadImageElement(file);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compresses & converts a gallery document/photo inside the browser using HTML5 Canvas:
 * - Converts to `image/webp` (fallback `image/jpeg` on legacy browsers without WebP encoding)
 * - Caps width at max 1600px while strictly preserving aspect ratio (NO cropping of documents)
 * - Uses balanced 0.80 quality to keep Arabic manuscript/document text sharp while saving bandwidth
 */
export async function compressGalleryImageToWebP(
  file: File,
  maxWidth: number = DEFAULT_MAX_WIDTH,
  quality: number = DEFAULT_WEBP_QUALITY
): Promise<CompressedGalleryImage> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).');
  }

  const decoded = await decodeImageSource(file);

  try {
    const { source, width: originalWidth, height: originalHeight } = decoded;
    if (!originalWidth || !originalHeight) {
      throw new Error('أبعاد الصورة غير صالحة.');
    }

    let scale = 1;
    if (originalWidth > maxWidth) {
      scale = Math.min(scale, maxWidth / originalWidth);
    }
    if (originalHeight * scale > DEFAULT_MAX_HEIGHT) {
      scale = Math.min(scale, DEFAULT_MAX_HEIGHT / originalHeight);
    }

    const targetWidth = Math.max(1, Math.round(originalWidth * scale));
    const targetHeight = Math.max(1, Math.round(originalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذّر تهيئة معالج ضغط الصور في المتصفح.');
    }

    // Fill pure white first so transparent PNG documents never produce dark backgrounds
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    const clampedQuality = Math.min(0.82, Math.max(0.78, quality));
    let outputBlob = await canvasToBlob(canvas, 'image/webp', clampedQuality);
    let extension: 'webp' | 'jpg' = 'webp';

    // Some legacy Safari versions silently output PNG when WebP encoding is unavailable
    if (!outputBlob || outputBlob.type !== 'image/webp') {
      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', clampedQuality);
      if (jpegBlob) {
        outputBlob = jpegBlob;
        extension = 'jpg';
      }
    }

    if (!outputBlob) {
      throw new Error('تعذّر ضغط الصورة في المتصفح. يرجى المحاولة بصورة أخرى.');
    }

    const originalSizeBytes = file.size;
    const compressedSizeBytes = outputBlob.size;
    const savedPercent =
      originalSizeBytes > 0
        ? Math.max(0, Math.round(((originalSizeBytes - compressedSizeBytes) / originalSizeBytes) * 100))
        : 0;

    return {
      blob: outputBlob,
      previewUrl: URL.createObjectURL(outputBlob),
      originalSizeBytes,
      compressedSizeBytes,
      savedPercent,
      originalWidth,
      originalHeight,
      width: targetWidth,
      height: targetHeight,
      contentType: outputBlob.type || 'image/webp',
      extension
    };
  } finally {
    decoded.cleanup();
  }
}

function formatFirebaseStorageError(
  error: unknown,
  storagePath: string,
  fallbackMessage: string
): Error {
  const storageErr = error as {
    code?: string;
    message?: string;
    serverResponse?: string;
  };
  const code = storageErr?.code || 'unknown';
  const message = storageErr?.message || (error instanceof Error ? error.message : String(error || ''));
  const bucket = storage.app.options.storageBucket || '';

  console.error('Firebase Storage Error:', {
    code,
    message,
    serverResponse: storageErr?.serverResponse,
    bucket,
    storagePath,
    rawError: error
  });

  if (code || message) {
    const details = `${code}: ${message || fallbackMessage}`;
    return new Error(`خطأ Firebase Storage — ${details}`);
  }
  return new Error(fallbackMessage);
}

/**
 * Uploads a pre-compressed WebP image to Firebase Storage inside `gallery/`
 * with live upload percentage reporting.
 */
export async function uploadGalleryImage(
  itemId: string,
  compressed: CompressedGalleryImage,
  onProgress?: (percent: number) => void
): Promise<UploadedGalleryFileResult> {
  const safeId = itemId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) {
    throw new Error('معرّف الوثيقة غير صالح.');
  }

  const storagePath = `gallery/${safeId}_${Date.now()}.${compressed.extension}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, compressed.blob, {
      contentType: compressed.contentType,
      cacheControl: 'public, max-age=31536000'
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          const pct = Math.min(100, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          onProgress(pct);
        }
      },
      (error) => {
        reject(
          formatFirebaseStorageError(
            error,
            storagePath,
            'حدث خطأ أثناء رفع الصورة إلى السحابة.'
          )
        );
      },
      async () => {
        try {
          const imageUrl = await getDownloadURL(task.snapshot.ref);
          resolve({ imageUrl, storagePath });
        } catch (err) {
          reject(
            formatFirebaseStorageError(
              err,
              storagePath,
              'تم رفع الصورة ولكن تعذّر الحصول على رابط العرض.'
            )
          );
        }
      }
    );
  });
}

/**
 * Deletes a gallery image from Firebase Storage by its `storagePath`.
 * Safely ignores `storage/object-not-found` so Firestore cleanup can still proceed.
 */
export async function deleteGalleryImage(storagePath: string): Promise<void> {
  const trimmed = storagePath.trim();
  if (!trimmed || !trimmed.startsWith('gallery/')) return;

  const fileRef = ref(storage, trimmed);
  try {
    await deleteObject(fileRef);
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'storage/object-not-found') {
      return;
    }
    throw formatFirebaseStorageError(
      error,
      trimmed,
      'حدث خطأ أثناء حذف ملف الصورة من التخزين السحابي.'
    );
  }
}
