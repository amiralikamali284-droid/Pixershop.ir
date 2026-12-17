import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { storage } from './config';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_VIDEO_SECONDS = 61;

async function compressImageIfNeeded(file: File): Promise<{ blob: Blob; ext: string; mime: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('فایل انتخاب‌شده تصویر نیست');
  }
  // Keep GIFs untouched to preserve animation
  if (file.type === 'image/gif') {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('حجم تصویر بیشتر از ۵ مگابایت است');
    }
    return { blob: file, ext: 'gif', mime: 'image/gif' };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن تصویر ممکن نشد'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر پشتیبانی نمی‌شود'));
      img.onload = () => {
        const maxDim = 1000;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('خطا در پردازش تصویر'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const ext = targetMime === 'image/png' ? 'png' : 'jpg';
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('تبدیل تصویر ناموفق بود'));
              return;
            }
            if (blob.size > MAX_IMAGE_BYTES) {
              reject(new Error('حجم تصویر پس از بهینه‌سازی همچنان بیشتر از ۵ مگابایت است'));
              return;
            }
            resolve({ blob, ext, mime: targetMime });
          },
          targetMime,
          0.82
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadProductImage(
  productId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES * 3) {
    throw new Error('حجم فایل خام تصویر بیش از حد مجاز است');
  }
  const { blob, ext, mime } = await compressImageIfNeeded(file);
  const path = `products/${productId}/images/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, blob, { contentType: mime });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        reject(err);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadDataUrlImage(
  productId: string,
  dataUrl: string,
  index: number
): Promise<string> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const mime = blob.type || 'image/jpeg';
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const path = `products/${productId}/images/migrated-${Date.now()}-${index}.${ext}`;
  const storageRef = ref(storage, path);
  const task = uploadBytesResumable(storageRef, blob, { contentType: mime });
  await task;
  return getDownloadURL(storageRef);
}

function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      const d = v.duration || 0;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    v.src = url;
  });
}

export async function uploadProductVideo(
  productId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (!file.type.startsWith('video/')) {
    throw new Error('فایل انتخاب‌شده ویدیو نیست');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error('حجم ویدیو بیشتر از ۲۵ مگابایت است');
  }
  const duration = await getVideoDuration(file);
  if (duration > MAX_VIDEO_SECONDS) {
    throw new Error('مدت ویدیو نباید بیشتر از ۱ دقیقه باشد');
  }
  const extMatch = (file.name || '').match(/\.(mp4|webm|mov|m4v)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
  const path = `products/${productId}/videos/${Date.now()}.${ext}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'video/mp4',
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        reject(err);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function deleteStorageByUrl(url: string): Promise<void> {
  if (!url || !url.includes('firebasestorage.googleapis.com')) return;
  try {
    const storageRef = ref(storage, url);
    await deleteObject(storageRef);
  } catch {
    // Ignore if already deleted or external path
  }
}
