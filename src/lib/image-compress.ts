/**
 * Receipt (মেমো) photo compression — client only.
 * Resizes to max 900px, encodes WebP (JPEG fallback) at quality 0.62 and
 * rejects anything still over 180KB so the data URL stays small enough to
 * store on the expense/bill document.
 */

export const RECEIPT_MAX_DIMENSION = 900;
export const RECEIPT_QUALITY = 0.62;
export const RECEIPT_MAX_BYTES = 180 * 1024;
export const RECEIPT_ACCEPT = "image/*";

export const RECEIPT_TOO_LARGE_MESSAGE =
  "মেমোর ছবিটি অনেক বড় — আরেকটু ছোট বা পরিষ্কার ছবি দিন (সর্বোচ্চ ১৮০ কেবি)।";
export const RECEIPT_NOT_IMAGE_MESSAGE =
  "শুধু ছবি দেওয়া যাবে — মেমোর ছবি বেছে নিন।";
export const RECEIPT_READ_ERROR_MESSAGE =
  "ছবিটি পড়া যায়নি — আবার চেষ্টা করুন।";

/** Scale (width,height) down so the longest side is at most `max`. Never upscales. */
export function computeResizedDimensions(
  width: number,
  height: number,
  max: number = RECEIPT_MAX_DIMENSION,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const longest = Math.max(w, h);
  if (longest <= max) return { width: w, height: h };
  const scale = max / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** Approximate decoded byte size of a base64 data URL. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const base64 = dataUrl.slice(comma + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function isReceiptTooLarge(bytes: number): boolean {
  return bytes > RECEIPT_MAX_BYTES;
}

/** Pure validation for a compressed receipt data URL. Returns a Bengali
 *  error message, or null when the value is acceptable (null = no receipt). */
export function validateReceiptDataUrl(
  value: string | null | undefined,
): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (!/^data:image\/(webp|jpeg|jpg|png);base64,/.test(value)) {
    return RECEIPT_NOT_IMAGE_MESSAGE;
  }
  if (isReceiptTooLarge(estimateDataUrlBytes(value))) {
    return RECEIPT_TOO_LARGE_MESSAGE;
  }
  return null;
}

async function loadBitmap(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  close: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> path (e.g. HEIC on some browsers).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(RECEIPT_READ_ERROR_MESSAGE));
      img.src = url;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      close: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  quality: number,
): string {
  const webp = canvas.toDataURL("image/webp", quality);
  // Browsers without WebP encoding silently return PNG — fall back to JPEG.
  if (webp.startsWith("data:image/webp")) return webp;
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Compress a receipt photo to a data URL (max 900px, WebP/JPEG q0.62).
 * If the result is still over 180KB, retries smaller/lower-quality twice
 * before rejecting with a Bengali message.
 */
export async function compressReceiptImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error(RECEIPT_NOT_IMAGE_MESSAGE);
  }
  const source = await loadBitmap(file);
  try {
    const attempts: Array<{ max: number; quality: number }> = [
      { max: RECEIPT_MAX_DIMENSION, quality: RECEIPT_QUALITY },
      { max: 720, quality: 0.55 },
      { max: 540, quality: 0.5 },
    ];
    for (const attempt of attempts) {
      const { width, height } = computeResizedDimensions(
        source.width,
        source.height,
        attempt.max,
      );
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(RECEIPT_READ_ERROR_MESSAGE);
      // White backdrop so transparent PNGs don't turn black as JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      source.draw(ctx, width, height);
      const dataUrl = encodeCanvas(canvas, attempt.quality);
      if (!isReceiptTooLarge(estimateDataUrlBytes(dataUrl))) return dataUrl;
    }
    throw new Error(RECEIPT_TOO_LARGE_MESSAGE);
  } finally {
    source.close();
  }
}
