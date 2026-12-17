import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '../lib/firebase';

export interface CompressedAvatarResult {
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
  sizeKB: number;
  contentType: string;
}

export interface UploadedAvatarResult {
  url: string;
  sizeKB: number;
  width: number;
  height: number;
}

const DEFAULT_MAX_DIMENSION = 300;
const TARGET_MAX_BYTES = 40 * 1024; // ~40 KB upper target
const QUALITY_STEPS = [0.8, 0.7, 0.6, 0.5, 0.4, 0.32];

function loadImageElement(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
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
      reject(new Error('تعذّر قراءة ملف الصورة. يرجى اختيار صورة صالحة (JPG / PNG / WebP).'));
    };
    img.src = objectUrl;
  });
}

async function decodeImageSource(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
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
      // Fallback to HTMLImageElement for formats/browsers where createImageBitmap fails
    }
  }
  return loadImageElement(file);
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Center-crops an image into a square (max 300x300 px) and compresses it to WebP
 * targeting ~20-40 KB using the browser Canvas API.
 */
export async function compressImageToWebP(
  file: File,
  maxDimension: number = DEFAULT_MAX_DIMENSION,
  targetMaxBytes: number = TARGET_MAX_BYTES
): Promise<CompressedAvatarResult> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).');
  }

  const decoded = await decodeImageSource(file);

  try {
    const { source, width, height } = decoded;
    if (!width || !height) {
      throw new Error('أبعاد الصورة غير صالحة.');
    }

    // Center-crop to square so avatars always frame cleanly without distortion
    const cropSide = Math.min(width, height);
    const sx = Math.floor((width - cropSide) / 2);
    const sy = Math.floor((height - cropSide) / 2);
    const targetSize = Math.min(maxDimension, cropSide);

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذّر تهيئة معالج الصور في المتصفح.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, sx, sy, cropSide, cropSide, 0, 0, targetSize, targetSize);

    let bestBlob: Blob | null = null;
    let preferredMime = 'image/webp';

    // Try WebP first across adaptive quality steps until within target size
    for (const quality of QUALITY_STEPS) {
      const candidate = await canvasToBlob(canvas, preferredMime, quality);
      if (!candidate) continue;

      // Some older browsers silently fall back to image/png if WebP encoding isn't supported
      if (candidate.type !== 'image/webp') {
        preferredMime = 'image/jpeg';
        const jpegCandidate = await canvasToBlob(canvas, 'image/jpeg', Math.min(quality, 0.78));
        if (jpegCandidate) {
          bestBlob = jpegCandidate;
          if (jpegCandidate.size <= targetMaxBytes) break;
        }
        continue;
      }

      bestBlob = candidate;
      if (candidate.size <= targetMaxBytes) {
        break;
      }
    }

    if (!bestBlob) {
      throw new Error('تعذّر ضغط الصورة. يرجى المحاولة بصورة أخرى.');
    }

    return {
      blob: bestBlob,
      width: targetSize,
      height: targetSize,
      sizeBytes: bestBlob.size,
      sizeKB: Math.max(1, Math.round(bestBlob.size / 1024)),
      contentType: bestBlob.type || 'image/webp'
    };
  } finally {
    decoded.cleanup();
  }
}

function mapStorageError(error: unknown, fallbackMessage: string): Error {
  const code = (error as { code?: string })?.code || '';
  if (code === 'storage/unauthorized') {
    return new Error(
      'ليس لديك صلاحية الكتابة في Firebase Storage. تأكد من تسجيل الدخول بحساب المدير (Google) وأن قواعد Firebase Storage تسمح بالرفع لمجلد avatars/.'
    );
  }
  if (code === 'storage/canceled') {
    return new Error('تم إلغاء عملية رفع الصورة.');
  }
  if (code === 'storage/retry-limit-exceeded' || code === 'storage/unknown') {
    return new Error('تعذّر الاتصال بخدمة تخزين الصور. تحقق من اتصال الإنترنت وحاول مجدداً.');
  }
  if (error instanceof Error && error.message) {
    return new Error(error.message);
  }
  return new Error(fallbackMessage);
}

/**
 * Compresses and uploads a member's avatar to Firebase Storage at `avatars/{memberId}.webp`,
 * automatically overwriting any previous photo for that member.
 */
export async function uploadMemberAvatar(memberId: string, file: File): Promise<UploadedAvatarResult> {
  const safeId = memberId.trim();
  if (!safeId) {
    throw new Error('معرّف الفرد غير متوفر لرفع الصورة.');
  }

  const compressed = await compressImageToWebP(file);
  const avatarRef = ref(storage, `avatars/${safeId}.webp`);

  try {
    await uploadBytes(avatarRef, compressed.blob, {
      contentType: compressed.contentType,
      cacheControl: 'public, max-age=31536000'
    });
    const url = await getDownloadURL(avatarRef);
    return {
      url,
      sizeKB: compressed.sizeKB,
      width: compressed.width,
      height: compressed.height
    };
  } catch (error) {
    throw mapStorageError(error, 'حدث خطأ أثناء رفع الصورة إلى Firebase Storage.');
  }
}

/**
 * Deletes a member's avatar from Firebase Storage (`avatars/{memberId}.webp`).
 * Safely ignores `storage/object-not-found` if no file exists in Storage.
 */
export async function deleteMemberAvatar(memberId: string): Promise<void> {
  const safeId = memberId.trim();
  if (!safeId) return;

  const avatarRef = ref(storage, `avatars/${safeId}.webp`);
  try {
    await deleteObject(avatarRef);
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'storage/object-not-found') {
      return;
    }
    throw mapStorageError(error, 'حدث خطأ أثناء حذف الصورة من Firebase Storage.');
  }
}
