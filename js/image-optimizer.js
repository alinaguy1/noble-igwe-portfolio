const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image could not be decoded. Try exporting it as JPG, PNG or WebP.'));
    };
    image.src = url;
  });
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image compression failed.'))),
      type,
      quality,
    );
  });
}

/**
 * Resize large raster images before they are sent to Supabase Storage.
 * SVGs and animated GIFs are left untouched to preserve vector detail and animation.
 */
export async function optimizeImageFile(
  file,
  { maxDimension = 1920, quality = 0.82, maxSourceBytes = MAX_SOURCE_BYTES, maxUploadBytes = MAX_UPLOAD_BYTES } = {},
) {
  if (!file || !String(file.type || '').startsWith('image/')) return file;
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    if (file.size > maxUploadBytes) throw new Error(`Image files must be ${Math.ceil(maxUploadBytes / (1024 * 1024))} MB or smaller.`);
    return file;
  }
  if (file.size > maxSourceBytes) {
    throw new Error('Choose an image smaller than 20 MB before compression.');
  }

  let bitmap;
  let width;
  let height;
  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
    } else {
      bitmap = await loadImage(file);
      width = bitmap.naturalWidth;
      height = bitmap.naturalHeight;
    }
  } catch {
    if (file.size <= maxUploadBytes) return file;
    throw new Error('This image could not be resized. Please use JPG, PNG or WebP.');
  }

  const longestSide = Math.max(width, height);
  const needsResize = longestSide > maxDimension;
  const needsCompression = file.size > Math.min(450 * 1024, maxUploadBytes);
  if (!needsResize && !needsCompression) {
    bitmap.close?.();
    return file;
  }

  const scale = Math.min(1, maxDimension / longestSide);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) {
    bitmap.close?.();
    if (file.size <= maxUploadBytes) return file;
    throw new Error('Your browser could not prepare this image for upload.');
  }
  context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close?.();

  let blob = await canvasBlob(canvas, 'image/webp', quality);
  if (blob.type !== 'image/webp') {
    blob = await canvasBlob(canvas, 'image/jpeg', quality);
  }
  if (blob.size >= file.size && !needsResize) {
    if (file.size <= maxUploadBytes) return file;
  }
  if (blob.size > maxUploadBytes) {
    blob = await canvasBlob(canvas, blob.type || 'image/webp', 0.68);
  }
  if (blob.size > maxUploadBytes) {
    throw new Error(`The resized image is still larger than ${Math.ceil(maxUploadBytes / (1024 * 1024))} MB. Choose a smaller image.`);
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
  const extension = blob.type === 'image/jpeg' ? '.jpg' : blob.type === 'image/png' ? '.png' : '.webp';
  return new File([blob], baseName + extension, {
    type: blob.type || 'image/webp',
    lastModified: Date.now(),
  });
}
