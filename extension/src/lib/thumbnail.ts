/**
 * Generates a WebP thumbnail (~400px wide) using OffscreenCanvas in the Extension Service Worker.
 * Always closes the ImageBitmap to avoid GPU/memory leaks. Returns null if unsupported.
 */
export async function createWebpThumbnail(
  blob: Blob,
  maxWidth = 400,
  quality = 0.82,
): Promise<{ thumbBlob: Blob; width: number; height: number } | null> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
    return null;
  }
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const origWidth = bitmap.width;
    const origHeight = bitmap.height;
    if (!origWidth || !origHeight) {
      return null;
    }

    const scale = origWidth > maxWidth ? maxWidth / origWidth : 1;
    const targetWidth = Math.max(1, Math.round(origWidth * scale));
    const targetHeight = Math.max(1, Math.round(origHeight * scale));

    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    const thumbBlob = await canvas.convertToBlob({ type: 'image/webp', quality });

    return {
      thumbBlob,
      width: origWidth,
      height: origHeight,
    };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
