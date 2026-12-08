/*
 * Browser-side image optimiser. Runs before a file is sent to Supabase Storage.
 *
 *   const { file } = await prepareImageForUpload(rawFile, { label: 'Cover image', maxBytes: 5 * MB });
 *
 * - Raster images (JPEG, PNG, WebP, static GIF, AVIF, BMP) are resized to at most `maxDimension`
 *   on the longest side (never enlarged), re-encoded as WebP and kept only if that is smaller.
 * - SVG, animated GIF / WebP / PNG and anything that is not an image are returned untouched.
 * - The final size is validated against `maxBytes`; if needed the encoder retries with lower
 *   quality and then smaller dimensions. A clear error is thrown when it still does not fit.
 * - Files already in storage are never touched; this only handles new uploads.
 */

export const MB = 1024 * 1024;

export const IMAGE_PROFILES = Object.freeze({
  standard: { maxDimension: 1920, quality: 0.82 },
  logo: { maxDimension: 1400, quality: 0.92 },
});

// Browsers can decode far more than they can safely hold in memory; refuse absurd inputs early.
const MAX_INPUT_BYTES = 40 * MB;
const MIN_QUALITY = 0.6;
const MIN_DIMENSION = 640;

const RASTER_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
]);

const formatBytes = (bytes) =>
  bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function inferType(file) {
  if (file.type) return file.type.toLowerCase();
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  return (
    {
      svg: 'image/svg+xml',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      gif: 'image/gif',
      avif: 'image/avif',
      bmp: 'image/bmp',
      mp4: 'video/mp4',
      m4v: 'video/mp4',
      webm: 'video/webm',
      mov: 'video/quicktime',
      ogv: 'video/ogg',
    }[extension] || ''
  );
}

// Animated GIFs contain more than one Graphic Control Extension block (0x21 0xF9 0x04).
function isAnimatedGif(bytes) {
  let frames = 0;
  for (let i = 0; i < bytes.length - 3; i += 1) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
      frames += 1;
      if (frames > 1) return true;
    }
  }
  return false;
}

// Animated WebP has an "ANIM" chunk in its header area; animated PNG has an "acTL" chunk.
function hasChunk(bytes, tag, limit = 4096) {
  const end = Math.min(bytes.length - 3, limit);
  for (let i = 0; i < end; i += 1) {
    if (
      bytes[i] === tag.charCodeAt(0) &&
      bytes[i + 1] === tag.charCodeAt(1) &&
      bytes[i + 2] === tag.charCodeAt(2) &&
      bytes[i + 3] === tag.charCodeAt(3)
    )
      return true;
  }
  return false;
}

async function isAnimated(file, type) {
  if (type !== 'image/gif' && type !== 'image/webp' && type !== 'image/png') return false;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (type === 'image/gif') return isAnimatedGif(bytes);
  if (type === 'image/webp') return hasChunk(bytes, 'ANIM');
  return hasChunk(bytes, 'acTL');
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* Fall through to <img> decoding. */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const sizeOf = (source) => ({
  width: source.naturalWidth || source.width,
  height: source.naturalHeight || source.height,
});

function encode(source, width, height, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: true });
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
}

const webpName = (name) => `${name.replace(/\.[^./\\]+$/, '') || 'image'}.webp`;

/**
 * @param {File} file
 * @param {object} [options]
 * @param {'standard'|'logo'} [options.profile]
 * @param {number} [options.maxDimension]
 * @param {number} [options.quality]       0–1
 * @param {number} [options.maxBytes]      Final size limit enforced before upload
 * @param {string} [options.label]         Used in error messages, e.g. "Cover image"
 * @returns {Promise<{file: File, optimized: boolean, originalSize: number, finalSize: number, note: string}>}
 */
export async function prepareImageForUpload(file, options = {}) {
  const profile = IMAGE_PROFILES[options.profile || 'standard'];
  const maxDimension = options.maxDimension ?? profile.maxDimension;
  const startQuality = options.quality ?? profile.quality;
  const maxBytes = options.maxBytes ?? Infinity;
  const label = options.label || file?.name || 'Image';
  if (!(file instanceof Blob)) throw new Error(`${label}: no file was selected.`);
  const originalSize = file.size;
  const untouched = (note = '') => {
    if (file.size > maxBytes)
      throw new Error(
        `${label} is ${formatBytes(file.size)}, which is over the ${formatBytes(maxBytes)} upload limit.` +
          (note ? ` ${note}` : ''),
      );
    return { file, optimized: false, originalSize, finalSize: file.size, note };
  };

  const type = inferType(file);

  // Video (MP4, WebM, MOV…) is never touched, resized or size-checked as an image.
  if (type.startsWith('video/')) {
    return {
      file,
      optimized: false,
      originalSize,
      finalSize: file.size,
      note: 'Video files are uploaded unchanged.',
    };
  }
  // Not an image, or an image format that must stay exactly as supplied.
  if (!type.startsWith('image/')) return untouched();
  if (type === 'image/svg+xml') return untouched('SVG files are uploaded unchanged.');
  if (!RASTER_TYPES.has(type)) return untouched();
  if (await isAnimated(file, type)) return untouched('Animated images are uploaded unchanged.');
  if (file.size > MAX_INPUT_BYTES)
    throw new Error(
      `${label} is ${formatBytes(file.size)}. Please choose an image under ${formatBytes(MAX_INPUT_BYTES)}.`,
    );

  let source;
  try {
    source = await decode(file);
  } catch {
    // The browser cannot read it; upload as-is only if it already fits.
    return untouched('The image could not be optimised in this browser.');
  }

  try {
    const { width: sourceWidth, height: sourceHeight } = sizeOf(source);
    if (!sourceWidth || !sourceHeight) return untouched();

    let scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const resizedByLimit = scale < 1;
    let quality = startQuality;
    let blob = null;

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const width = Math.max(1, Math.round(sourceWidth * scale));
      const height = Math.max(1, Math.round(sourceHeight * scale));
      blob = await encode(source, width, height, quality);
      if (!blob || blob.type !== 'image/webp') {
        // Browser without WebP encoding (very old Safari): keep the original if it fits.
        return untouched('This browser cannot convert images to WebP.');
      }
      if (blob.size <= maxBytes) break;
      if (quality > MIN_QUALITY + 0.001) {
        quality = Math.max(MIN_QUALITY, quality - 0.08);
      } else if (Math.max(width, height) > MIN_DIMENSION) {
        scale *= 0.85;
      } else {
        break;
      }
    }

    // Do not make an already efficient file bigger, unless it was resized to the limit.
    if (blob.size >= file.size && !resizedByLimit && file.size <= maxBytes) {
      return untouched('Already optimised.');
    }

    if (blob.size > maxBytes) {
      throw new Error(
        `${label} is still ${formatBytes(blob.size)} after optimisation, over the ${formatBytes(maxBytes)} limit. Try a smaller image.`,
      );
    }

    const optimizedFile = new File([blob], webpName(file.name), {
      type: 'image/webp',
      lastModified: Date.now(),
    });
    return {
      file: optimizedFile,
      optimized: true,
      originalSize,
      finalSize: optimizedFile.size,
      note: `Optimised ${formatBytes(originalSize)} → ${formatBytes(optimizedFile.size)}.`,
    };
  } finally {
    if (typeof source.close === 'function') source.close();
  }
}
