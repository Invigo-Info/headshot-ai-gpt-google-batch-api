// Client-side helpers for turning an uploaded selfie (a File from IndexedDB)
// into a compact base64 data URL suitable for POSTing to the generation routes.
//
// Why this exists: the selfies are base64'd into a JSON request body. Full-res
// phone photos are several MB each, and 3–4 of them overflow the ~10 MB request
// limit — the body gets truncated and the server's `request.json()` throws
// "Unterminated string in JSON at position 10485760". Downscaling on the client
// keeps the payload tiny. The server downscales again anyway, so no quality is
// lost. Used by BOTH the free preview (preview-step) and the paid
// "Generate More Headshots" batch (payment-success-step) — keep them in sync by
// sharing this one helper.
//
// Browser-only (uses createImageBitmap / canvas) — import from client components.

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Downscale a reference selfie to keep the request body small. Falls back to the
// raw data URL if canvas decoding fails (e.g. an unusual codec).
export async function fileToReferenceDataUrl(
  file: File,
  maxDim = 768,
  quality = 0.85,
): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return fileToDataUrl(file);
  }
}
