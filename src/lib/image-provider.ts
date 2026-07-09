// Provider dispatch layer. Lets the preview / onetime / collect routes work
// against "openai" or "gemini" without importing either backend directly. Both
// backends expose the same shapes (ReferenceImage / GeneratedImage /
// BatchImageRequest / BatchStatus / BatchResultImage), so this is a thin switch.

import {
  generateImageWithOpenAI,
  isModerationRefusal as isOpenAIModerationRefusal,
  submitImageBatch,
  retrieveBatch as retrieveOpenAIBatch,
  downloadBatchResults as downloadOpenAIBatchResults,
  isBatchTerminal,
  type ReferenceImage,
  type GeneratedImage,
  type BatchImageRequest,
  type BatchStatus,
  type BatchResultImage,
} from "@/lib/openai-image";
import {
  generateImageWithGemini,
  isGeminiModerationRefusal,
  submitGeminiBatch,
  retrieveGeminiBatch,
  downloadGeminiBatchResults,
} from "@/lib/gemini-image";

export { isBatchTerminal };
export type {
  ReferenceImage,
  GeneratedImage,
  BatchImageRequest,
  BatchStatus,
  BatchResultImage,
};

export type ImageProvider = "openai" | "gemini";

/** Coerce arbitrary input (form field / query param) to a valid provider. */
export function normalizeProvider(v: unknown): ImageProvider {
  return String(v ?? "").toLowerCase() === "gemini" ? "gemini" : "openai";
}

/** Training-row marker so /collect knows which API to poll: `<provider>-batch-<id>`. */
export function batchMarker(provider: ImageProvider, batchId: string): string {
  return `${provider}-batch-${batchId}`;
}

/** Parse a `<provider>-batch-<id>` marker. Returns null for anything else. */
export function parseBatchMarker(
  marker: string,
): { provider: ImageProvider; batchId: string } | null {
  const m = /^(openai|gemini)-batch-(.+)$/.exec(marker);
  if (!m) return null;
  return { provider: m[1] as ImageProvider, batchId: m[2] };
}

/** True if a batch marker (any provider) — used by the collect query prefix match. */
export const BATCH_MARKER_PREFIXES = ["openai-batch-", "gemini-batch-"] as const;

// --- Synchronous preview generation ---------------------------------------

export async function generatePreviewImage(
  provider: ImageProvider,
  references: ReferenceImage[],
  promptText: string,
  opts: { quality?: string; signal?: AbortSignal } = {},
): Promise<GeneratedImage> {
  if (provider === "gemini") {
    return generateImageWithGemini(references, promptText, { signal: opts.signal });
  }
  return generateImageWithOpenAI(references, promptText, {
    moderation: "low",
    quality: opts.quality,
    signal: opts.signal,
  });
}

export function isModerationRefusal(
  provider: ImageProvider,
  err: unknown,
): boolean {
  return provider === "gemini"
    ? isGeminiModerationRefusal(err)
    : isOpenAIModerationRefusal(err);
}

// --- Batch generation ------------------------------------------------------

export async function submitBatch(
  provider: ImageProvider,
  requests: BatchImageRequest[],
): Promise<string> {
  return provider === "gemini"
    ? submitGeminiBatch(requests)
    : submitImageBatch(requests);
}

export async function retrieveBatch(
  provider: ImageProvider,
  batchId: string,
): Promise<BatchStatus> {
  return provider === "gemini"
    ? retrieveGeminiBatch(batchId)
    : retrieveOpenAIBatch(batchId);
}

export async function downloadBatchResults(
  provider: ImageProvider,
  status: BatchStatus,
): Promise<BatchResultImage[]> {
  if (provider === "gemini") {
    return downloadGeminiBatchResults(status);
  }
  if (!status.outputFileId) return [];
  return downloadOpenAIBatchResults(status.outputFileId);
}
