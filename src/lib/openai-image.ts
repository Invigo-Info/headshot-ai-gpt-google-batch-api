// OpenAI image generation (server-only). Replaces the former Gemini image
// backend for headshot generation.
//
// Two modes, both hitting the OpenAI Images API with reference photos:
//   1. Synchronous edits — generateImageWithOpenAI() / ...Retry() — used by the
//      LIVE watermarked preview (/api/generate/preview), which must return
//      images inside the HTTP response while the user waits in the wizard.
//   2. Batch API — submitImageBatch() / retrieveBatch() / downloadBatchResults()
//      — used by the paid background flow (/api/generate/onetime). Cheaper
//      (~50%) and higher-throughput, but async (completion window up to 24h),
//      so it only fits work that doesn't block a live response.
//
// The model (default gpt-image-2, overridable via OPENAI_IMAGE_MODEL) accepts a
// text instruction plus one or more reference images via /v1/images/edits and
// returns base64 PNG data. gpt-image-2 always uses high input fidelity (best
// for preserving a face); older gpt-image-1* models take input_fidelity: high.

const OPENAI_API = "https://api.openai.com/v1";

export interface ReferenceImage {
  /** Raw bytes (Buffer/Uint8Array), a bare base64 string, or a data: URL. */
  data: Buffer | Uint8Array | string;
  mimeType: string;
}

export interface GeneratedImage {
  data: Buffer;
  mimeType: string;
}

// The OpenAI image API accepts ONLY 1024x1024 / 1024x1536 / 1536x1024 / auto —
// there is NO native 4:5 size. OPENAI_IMAGE_SIZE is the *requested* frame; the
// default "4:5" maps to the 2:3 frame (1024x1536) and callers sharp-crop to the
// exact 4:5 output (1024x1280). Accepts an allowed size, an aspect ratio
// ("4:5"), or a WxH ("1024x1280") — see resolveApiSize().
export const OPENAI_IMAGE_SIZE = process.env.OPENAI_IMAGE_SIZE || "4:5";
export const OPENAI_IMAGE_QUALITY = process.env.OPENAI_IMAGE_QUALITY || "low";

// The exact final headshot frame (4:5) that callers normalise to with sharp.
export const OUTPUT_WIDTH = 1024;
export const OUTPUT_HEIGHT = 1280;

type ApiSize = "1024x1024" | "1024x1536" | "1536x1024" | "auto";

/**
 * Map a configured size — an allowed API value, an aspect ratio like "4:5", or
 * a "WxH" like "1024x1280" — to a size the API actually accepts. Portrait ratios
 * (4:5, 2:3, …) → 1024x1536 (callers then crop to 4:5); landscape → 1536x1024;
 * ~square → 1024x1024. Prevents a 400 when someone sets OPENAI_IMAGE_SIZE=4:5.
 */
export function resolveApiSize(raw?: string): ApiSize {
  const v = (raw || "").trim().toLowerCase();
  if (v === "auto") return "auto";
  if (v === "1024x1024" || v === "1024x1536" || v === "1536x1024") {
    return v as ApiSize;
  }
  const ar = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(v); // "W:H"
  const wh = /^(\d+)x(\d+)$/.exec(v); // "WxH"
  let ratio: number | null = null; // width / height
  if (ar) ratio = Number(ar[1]) / Number(ar[2]);
  else if (wh) ratio = Number(wh[1]) / Number(wh[2]);
  if (ratio === null || !Number.isFinite(ratio)) return "1024x1536";
  if (ratio < 0.95) return "1024x1536"; // portrait (4:5 = 0.8)
  if (ratio > 1.05) return "1536x1024"; // landscape
  return "1024x1024"; // ~square
}

function imageModel(): string {
  return process.env.OPENAI_IMAGE_MODEL || "gpt-image-2";
}

function apiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  return key;
}

// input_fidelity is fixed to "high" on gpt-image-2 (the parameter is not
// adjustable there); send it only for models that accept it.
function supportsInputFidelity(model: string): boolean {
  return !model.startsWith("gpt-image-2");
}

function extForMime(mime: string): string {
  if (/png/i.test(mime)) return "png";
  if (/webp/i.test(mime)) return "webp";
  return "jpg";
}

/** Reference bytes → Buffer, accepting Buffer/Uint8Array, base64, or data URL. */
function toBuffer(data: Buffer | Uint8Array | string): Buffer {
  if (typeof data === "string") {
    const m = /^data:.+?;base64,([\s\S]*)$/.exec(data);
    return Buffer.from(m ? m[1] : data, "base64");
  }
  return Buffer.from(data);
}

/** Reference → data: URL, the form the Batch JSONL body expects for `image[]`. */
function toDataUrl(ref: ReferenceImage): string {
  if (typeof ref.data === "string" && ref.data.startsWith("data:")) {
    return ref.data;
  }
  const b64 =
    typeof ref.data === "string"
      ? ref.data
      : Buffer.from(ref.data).toString("base64");
  return `data:${ref.mimeType};base64,${b64}`;
}

interface ImagesResponse {
  data?: { b64_json?: string }[];
  error?: { message?: string; code?: string; type?: string };
}

/**
 * Generate a single image synchronously from reference photo(s) + a text
 * prompt via /v1/images/edits. Throws on API errors or if no image is returned.
 */
export async function generateImageWithOpenAI(
  references: ReferenceImage[],
  promptText: string,
  opts: {
    model?: string;
    size?: string;
    quality?: string;
    /** "low" reduces benign refusals (the analogue of Gemini's BLOCK_NONE). */
    moderation?: "low" | "auto";
    signal?: AbortSignal;
  } = {},
): Promise<GeneratedImage> {
  const model = opts.model || imageModel();

  const form = new FormData();
  form.append("model", model);
  form.append("prompt", promptText);
  form.append("size", resolveApiSize(opts.size || OPENAI_IMAGE_SIZE));
  form.append("quality", opts.quality || OPENAI_IMAGE_QUALITY);
  form.append("moderation", opts.moderation || "low");
  form.append("output_format", "png");
  form.append("n", "1");
  if (supportsInputFidelity(model)) form.append("input_fidelity", "high");
  for (const ref of references) {
    // Copy into a fresh Uint8Array so the Blob part is ArrayBuffer-backed
    // (a Node Buffer trips the DOM BlobPart typing).
    const bytes = new Uint8Array(toBuffer(ref.data));
    const blob = new Blob([bytes], { type: ref.mimeType });
    // gpt-image-1+ accepts several reference images under the image[] field.
    form.append("image[]", blob, `reference.${extForMime(ref.mimeType)}`);
  }

  const res = await fetch(`${OPENAI_API}/images/edits`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: form,
    signal: opts.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `OpenAI images/edits failed (${res.status}): ${errText.slice(0, 500)}`,
    );
  }

  const json = (await res.json()) as ImagesResponse;
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error(
      `OpenAI returned no image: ${JSON.stringify(json.error ?? json).slice(0, 300)}`,
    );
  }
  return { data: Buffer.from(b64, "base64"), mimeType: "image/png" };
}

/** Synchronous generation with a small retry budget for transient failures. */
export async function generateImageWithOpenAIRetry(
  references: ReferenceImage[],
  promptText: string,
  opts: { model?: string; size?: string; maxRetries?: number } = {},
): Promise<GeneratedImage> {
  const maxRetries = opts.maxRetries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await generateImageWithOpenAI(references, promptText, {
        model: opts.model,
        size: opts.size,
      });
    } catch (err) {
      lastErr = err;
      // Don't burn retries on a hard moderation refusal — it won't self-resolve.
      if (isModerationRefusal(err)) throw err;
      if (attempt < maxRetries) {
        const delay = 1000 * Math.pow(2, attempt) + Math.random() * 400;
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("OpenAI generation failed");
}

/**
 * True when the error looks like OpenAI declining the content (moderation /
 * safety / content policy) rather than a transient outage — used by callers to
 * tell "use different photos" apart from "try again".
 */
export function isModerationRefusal(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("moderation") ||
    msg.includes("safety") ||
    msg.includes("content policy") ||
    msg.includes("content_policy") ||
    msg.includes("rejected") ||
    msg.includes("safety_violation")
  );
}

// ---------------------------------------------------------------------------
// Batch API (async, up to 24h). Used by the paid /api/generate/onetime flow.
// ---------------------------------------------------------------------------

export interface BatchImageRequest {
  /** Stable id echoed back in the results so you can map outputs → prompts. */
  customId: string;
  prompt: string;
  references: ReferenceImage[];
  size?: string;
  quality?: string;
}

/**
 * Build the JSONL, upload it via the Files API (purpose=batch), and create a
 * batch against /v1/images/edits. Returns the batch id to persist and poll.
 */
export async function submitImageBatch(
  requests: BatchImageRequest[],
  opts: { model?: string } = {},
): Promise<string> {
  if (requests.length === 0) throw new Error("No batch requests provided");
  const model = opts.model || imageModel();

  const jsonl = requests
    .map((r) => {
      const body: Record<string, unknown> = {
        model,
        prompt: r.prompt,
        // Batch bodies are application/json. The JSON /v1/images/edits form wants
        // `images` (plural) as an array of OBJECTS `{ image_url: "data:…" }` — not
        // bare strings, and not the multipart endpoint's `image[]` binary files.
        images: r.references.map((ref) => ({ image_url: toDataUrl(ref) })),
        size: resolveApiSize(r.size || OPENAI_IMAGE_SIZE),
        quality: r.quality || OPENAI_IMAGE_QUALITY,
        moderation: "low",
        output_format: "png",
        n: 1,
      };
      if (supportsInputFidelity(model)) body.input_fidelity = "high";
      return JSON.stringify({
        custom_id: r.customId,
        method: "POST",
        url: "/v1/images/edits",
        body,
      });
    })
    .join("\n");

  // 1) Upload the JSONL input file.
  const fileForm = new FormData();
  fileForm.append("purpose", "batch");
  fileForm.append(
    "file",
    new Blob([jsonl], { type: "application/jsonl" }),
    "batch-input.jsonl",
  );
  const upRes = await fetch(`${OPENAI_API}/files`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: fileForm,
  });
  if (!upRes.ok) {
    const t = await upRes.text().catch(() => "");
    throw new Error(`OpenAI file upload failed (${upRes.status}): ${t.slice(0, 300)}`);
  }
  const inputFileId = ((await upRes.json()) as { id?: string }).id;
  if (!inputFileId) throw new Error("OpenAI file upload returned no id");

  // 2) Create the batch.
  const batchRes = await fetch(`${OPENAI_API}/batches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input_file_id: inputFileId,
      endpoint: "/v1/images/edits",
      completion_window: "24h",
    }),
  });
  if (!batchRes.ok) {
    const t = await batchRes.text().catch(() => "");
    throw new Error(`OpenAI batch create failed (${batchRes.status}): ${t.slice(0, 300)}`);
  }
  const batchId = ((await batchRes.json()) as { id?: string }).id;
  if (!batchId) throw new Error("OpenAI batch create returned no id");
  return batchId;
}

export interface BatchStatus {
  id: string;
  /** validating | in_progress | finalizing | completed | failed | expired | cancelling | cancelled */
  status: string;
  outputFileId?: string;
  errorFileId?: string;
  counts?: { total: number; completed: number; failed: number };
}

const BATCH_TERMINAL = new Set([
  "completed",
  "failed",
  "expired",
  "cancelled",
]);

export function isBatchTerminal(status: string): boolean {
  return BATCH_TERMINAL.has(status);
}

/** Fetch current batch status (poll this until isBatchTerminal(status)). */
export async function retrieveBatch(batchId: string): Promise<BatchStatus> {
  const res = await fetch(`${OPENAI_API}/batches/${batchId}`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`OpenAI batch retrieve failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const j = (await res.json()) as {
    id: string;
    status: string;
    output_file_id?: string;
    error_file_id?: string;
    request_counts?: { total: number; completed: number; failed: number };
  };
  return {
    id: j.id,
    status: j.status,
    outputFileId: j.output_file_id,
    errorFileId: j.error_file_id,
    counts: j.request_counts,
  };
}

export interface BatchResultImage {
  customId: string;
  image?: GeneratedImage;
  error?: string;
}

/** Download + parse a completed batch's output file into per-request images. */
export async function downloadBatchResults(
  outputFileId: string,
): Promise<BatchResultImage[]> {
  const res = await fetch(`${OPENAI_API}/files/${outputFileId}/content`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`OpenAI batch output download failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const text = await res.text();
  const out: BatchResultImage[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line) as {
        custom_id?: string;
        response?: { body?: ImagesResponse };
        error?: unknown;
      };
      const customId = parsed.custom_id ?? "";
      const b64 = parsed.response?.body?.data?.[0]?.b64_json;
      if (b64) {
        out.push({
          customId,
          image: { data: Buffer.from(b64, "base64"), mimeType: "image/png" },
        });
      } else {
        out.push({
          customId,
          error: JSON.stringify(
            parsed.error ?? parsed.response?.body ?? parsed,
          ).slice(0, 300),
        });
      }
    } catch {
      // Skip an unparseable line rather than failing the whole ingestion.
    }
  }
  return out;
}

/**
 * Stream a completed batch's output file line-by-line, invoking `onResult` per
 * request. Unlike downloadBatchResults() this never holds the whole file (or all
 * images) in memory — essential for large batches (100–150 images ≈ hundreds of
 * MB of base64). The callback is awaited, so ingestion (resize + upload) happens
 * incrementally with roughly one image resident at a time.
 */
export async function streamBatchResults(
  outputFileId: string,
  onResult: (r: BatchResultImage) => Promise<void>,
): Promise<void> {
  const res = await fetch(`${OPENAI_API}/files/${outputFileId}/content`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    throw new Error(
      `OpenAI batch output stream failed (${res.status}): ${t.slice(0, 300)}`,
    );
  }

  const handleLine = async (line: string) => {
    if (!line.trim()) return;
    try {
      const parsed = JSON.parse(line) as {
        custom_id?: string;
        response?: { body?: ImagesResponse };
        error?: unknown;
      };
      const customId = parsed.custom_id ?? "";
      const b64 = parsed.response?.body?.data?.[0]?.b64_json;
      if (b64) {
        await onResult({
          customId,
          image: { data: Buffer.from(b64, "base64"), mimeType: "image/png" },
        });
      } else {
        await onResult({
          customId,
          error: JSON.stringify(parsed.error ?? parsed.response?.body ?? parsed).slice(0, 300),
        });
      }
    } catch {
      // Skip an unparseable line.
    }
  };

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      await handleLine(line);
    }
  }
  if (buffer) await handleLine(buffer);
}
