// Google Gemini image generation (server-only). Sibling to openai-image.ts,
// exposing the SAME shapes (ReferenceImage / GeneratedImage / BatchImageRequest
// / BatchStatus / BatchResultImage) so the provider layer can dispatch to either
// backend without callers caring which one runs.
//
// Model: gemini-2.5-flash-image ("nano banana"), overridable via
// GEMINI_IMAGE_MODEL. It natively supports a 4:5 aspect ratio (unlike OpenAI),
// requested via generationConfig.imageConfig.aspectRatio — but callers still
// sharp-normalise to an exact 1024x1280 frame for consistency across providers.
//
// Two modes, both on the Generative Language REST API:
//   1. Synchronous  — generateImageWithGemini() via :generateContent — used by
//      the live watermarked preview.
//   2. Batch API    — submitGeminiBatch() / retrieveGeminiBatch() /
//      downloadGeminiBatchResults() via :batchGenerateContent — used by the paid
//      background flow. Batch API is confirmed supported for this model.
//
// The classic :generateContent surface is used (not the newer /interactions
// endpoint) because the codebase already talks to Gemini this way in
// upload-actions.ts. Endpoints are centralised in this file so switching the
// surface later is a one-place edit.

import type {
  ReferenceImage,
  GeneratedImage,
  BatchImageRequest,
  BatchStatus,
  BatchResultImage,
} from "@/lib/openai-image";

const GENAI_API = "https://generativelanguage.googleapis.com";
const UPLOAD_API = "https://generativelanguage.googleapis.com/upload/v1beta/files";

// The aspect ratio requested from Gemini. 4:5 is natively supported. Output is
// still sharp-cropped to an exact 1024x1280 frame by callers.
export const GEMINI_IMAGE_ASPECT = process.env.GEMINI_IMAGE_ASPECT || "4:5";

export function geminiImageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
}

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return key;
}

/** Reference bytes → base64 (no data: prefix), accepting Buffer/Uint8Array/base64/data URL. */
function toBase64(data: Buffer | Uint8Array | string): string {
  if (typeof data === "string") {
    const m = /^data:.+?;base64,([\s\S]*)$/.exec(data);
    return m ? m[1] : data;
  }
  return Buffer.from(data).toString("base64");
}

/** Build the `parts` array (prompt text + inline reference images) for a request. */
function buildParts(
  references: ReferenceImage[],
  promptText: string,
): Record<string, unknown>[] {
  const parts: Record<string, unknown>[] = [{ text: promptText }];
  for (const ref of references) {
    parts.push({
      inline_data: { mime_type: ref.mimeType, data: toBase64(ref.data) },
    });
  }
  return parts;
}

/** The generationConfig used for image output (image modality + 4:5 framing). */
function imageGenerationConfig(): Record<string, unknown> {
  return {
    responseModalities: ["IMAGE"],
    imageConfig: { aspectRatio: GEMINI_IMAGE_ASPECT },
  };
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
  inline_data?: { mime_type?: string; data?: string };
}
interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; code?: number; status?: string };
}

/** Pull the first inline image (base64) out of a :generateContent response. */
function extractImage(json: GeminiResponse): GeneratedImage | null {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  for (const p of parts) {
    const inline = p.inlineData ?? p.inline_data;
    const b64 = inline?.data;
    if (b64) {
      const mime =
        (p.inlineData?.mimeType || p.inline_data?.mime_type) ?? "image/png";
      return { data: Buffer.from(b64, "base64"), mimeType: mime };
    }
  }
  return null;
}

/**
 * Generate a single image synchronously from reference photo(s) + a text prompt
 * via :generateContent. Throws on API errors, a safety block, or if no image is
 * returned.
 */
export async function generateImageWithGemini(
  references: ReferenceImage[],
  promptText: string,
  opts: { model?: string; signal?: AbortSignal } = {},
): Promise<GeneratedImage> {
  const model = opts.model || geminiImageModel();
  const res = await fetch(
    `${GENAI_API}/v1beta/models/${model}:generateContent?key=${apiKey()}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: buildParts(references, promptText) }],
        generationConfig: imageGenerationConfig(),
      }),
      signal: opts.signal,
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Gemini generateContent failed (${res.status}): ${errText.slice(0, 500)}`,
    );
  }

  const json = (await res.json()) as GeminiResponse;

  // A safety/policy block returns 200 with a blockReason and no image.
  const block =
    json.promptFeedback?.blockReason ||
    json.candidates?.[0]?.finishReason === "SAFETY"
      ? json.promptFeedback?.blockReason || "SAFETY"
      : null;
  if (block) {
    throw new Error(`Gemini blocked the request (safety: ${block})`);
  }

  const image = extractImage(json);
  if (!image) {
    throw new Error(
      `Gemini returned no image: ${JSON.stringify(json.error ?? json).slice(0, 300)}`,
    );
  }
  return image;
}

/**
 * True when the error looks like Gemini declining the content (safety / policy)
 * rather than a transient outage — mirrors openai-image.isModerationRefusal so
 * callers can tell "use different photos" apart from "try again".
 */
export function isGeminiModerationRefusal(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("safety") ||
    msg.includes("blocked") ||
    msg.includes("block_reason") ||
    msg.includes("blockreason") ||
    msg.includes("policy") ||
    msg.includes("prohibited")
  );
}

// ---------------------------------------------------------------------------
// Batch API (async). Used by the paid /api/generate/onetime flow.
//   1. Resumable-upload a JSONL file of requests to /upload/v1beta/files.
//   2. Create the batch via models/<model>:batchGenerateContent.
//   3. Poll the returned operation/batch name until JOB_STATE_SUCCEEDED.
//   4. Download the output file and parse one image per `key`.
// ---------------------------------------------------------------------------

/** Upload a JSONL blob via Gemini's resumable upload protocol; returns the file name (`files/xyz`). */
async function uploadBatchFile(jsonl: string): Promise<string> {
  const bytes = Buffer.byteLength(jsonl, "utf8");

  // 1) Start a resumable upload — the upload URL comes back in a response header.
  const startRes = await fetch(`${UPLOAD_API}?key=${apiKey()}`, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes),
      "X-Goog-Upload-Header-Content-Type": "application/jsonl",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "headshot-batch-input" } }),
  });
  if (!startRes.ok) {
    const t = await startRes.text().catch(() => "");
    throw new Error(`Gemini upload start failed (${startRes.status}): ${t.slice(0, 300)}`);
  }
  const uploadUrl =
    startRes.headers.get("x-goog-upload-url") ||
    startRes.headers.get("X-Goog-Upload-URL");
  if (!uploadUrl) throw new Error("Gemini upload start returned no upload URL");

  // 2) Upload the bytes and finalize in one request.
  const upRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
      "Content-Type": "application/jsonl",
    },
    body: jsonl,
  });
  if (!upRes.ok) {
    const t = await upRes.text().catch(() => "");
    throw new Error(`Gemini file upload failed (${upRes.status}): ${t.slice(0, 300)}`);
  }
  const meta = (await upRes.json()) as { file?: { name?: string } };
  const fileName = meta.file?.name;
  if (!fileName) throw new Error("Gemini file upload returned no file name");
  return fileName;
}

/**
 * Build the JSONL, upload it, and create a batch against
 * <model>:batchGenerateContent. Returns the operation/batch name to poll.
 */
export async function submitGeminiBatch(
  requests: BatchImageRequest[],
  opts: { model?: string } = {},
): Promise<string> {
  if (requests.length === 0) throw new Error("No batch requests provided");
  const model = opts.model || geminiImageModel();

  const jsonl = requests
    .map((r) =>
      JSON.stringify({
        key: r.customId,
        request: {
          contents: [{ role: "user", parts: buildParts(r.references, r.prompt) }],
          generationConfig: imageGenerationConfig(),
        },
      }),
    )
    .join("\n");

  const fileName = await uploadBatchFile(jsonl);

  const res = await fetch(
    `${GENAI_API}/v1beta/models/${model}:batchGenerateContent?key=${apiKey()}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        batch: {
          display_name: "headshot-batch",
          input_config: { file_name: fileName },
        },
      }),
    },
  );
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Gemini batch create failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const j = (await res.json()) as { name?: string };
  if (!j.name) throw new Error("Gemini batch create returned no operation name");
  return j.name; // e.g. "batches/abc" or "operations/xyz"
}

/**
 * Map Gemini's JOB_STATE_* / operation `done` into the same BatchStatus vocab
 * used by openai-image (completed | failed | expired | cancelled | in_progress).
 */
function mapGeminiState(state: string | undefined, done: boolean | undefined): string {
  const s = (state || "").toUpperCase();
  if (s.includes("SUCCEEDED")) return "completed";
  if (s.includes("FAILED")) return "failed";
  if (s.includes("CANCELL")) return "cancelled";
  if (s.includes("EXPIRED")) return "expired";
  if (done) return "completed";
  return "in_progress";
}

interface GeminiBatchOp {
  name?: string;
  done?: boolean;
  error?: { message?: string };
  metadata?: {
    state?: string;
    batchStats?: { requestCount?: string; successfulRequestCount?: string; failedRequestCount?: string };
  };
  response?: {
    // The completed batch points at an output file with one line per request.
    responsesFile?: string;
    output?: { responsesFile?: string };
    // Some responses inline the results directly.
    inlinedResponses?: { inlinedResponses?: GeminiInlinedResponse[] };
  };
}

interface GeminiInlinedResponse {
  metadata?: { key?: string };
  response?: GeminiResponse;
  error?: { message?: string };
}

/** Fetch current batch status (poll until isBatchTerminal(status)). */
export async function retrieveGeminiBatch(name: string): Promise<BatchStatus> {
  const res = await fetch(`${GENAI_API}/v1beta/${name}?key=${apiKey()}`, {
    method: "GET",
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Gemini batch retrieve failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const j = (await res.json()) as GeminiBatchOp;
  const status = mapGeminiState(j.metadata?.state, j.done);
  const stats = j.metadata?.batchStats;
  // Stash the output file id (if present) so downloadGeminiBatchResults can use it.
  const outputFileId =
    j.response?.responsesFile || j.response?.output?.responsesFile || undefined;
  return {
    id: name,
    status,
    outputFileId,
    counts: stats
      ? {
          total: Number(stats.requestCount ?? 0),
          completed: Number(stats.successfulRequestCount ?? 0),
          failed: Number(stats.failedRequestCount ?? 0),
        }
      : undefined,
  };
}

/** Parse one JSONL results line into a BatchResultImage. */
function parseGeminiResultLine(line: string): BatchResultImage | null {
  if (!line.trim()) return null;
  try {
    const parsed = JSON.parse(line) as GeminiInlinedResponse & { key?: string };
    const key = parsed.key ?? parsed.metadata?.key ?? "";
    if (parsed.response) {
      const image = extractImage(parsed.response);
      if (image) return { customId: key, image };
      return {
        customId: key,
        error: JSON.stringify(parsed.response.promptFeedback ?? parsed.response.error ?? parsed.response).slice(0, 300),
      };
    }
    return { customId: key, error: JSON.stringify(parsed.error ?? parsed).slice(0, 300) };
  } catch {
    return null;
  }
}

/**
 * Stream a completed batch's output file line-by-line, invoking `onResult` per
 * request. Mirrors openai-image.streamBatchResults so ingestion stays bounded in
 * memory — each Gemini image line is ~2–3 MB of base64, so a 100-image output
 * file is ~280 MB; loading it all at once (downloadGeminiBatchResults) can OOM.
 * The callback is awaited so resize+upload happen incrementally.
 */
export async function streamGeminiBatchResults(
  outputFileId: string,
  onResult: (r: BatchResultImage) => Promise<void>,
): Promise<void> {
  const res = await fetch(
    `${GENAI_API}/v1beta/${outputFileId}:download?alt=media&key=${apiKey()}`,
    { method: "GET" },
  );
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    throw new Error(
      `Gemini batch output stream failed (${res.status}): ${t.slice(0, 300)}`,
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const flush = async (line: string) => {
    const r = parseGeminiResultLine(line);
    if (r) await onResult(r);
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      await flush(line);
    }
  }
  if (buffer) await flush(buffer);
}

/**
 * Download + parse a completed batch's output into per-request images. Handles
 * both the file-based output (responsesFile) and inlined responses. `status`
 * should be the BatchStatus returned by retrieveGeminiBatch (for its
 * outputFileId); pass the batch `name` too so inlined responses can be re-fetched.
 *
 * NOTE: holds all images in memory — prefer streamGeminiBatchResults for large
 * batches. Kept for the onetime path / inlined-response fallback.
 */
export async function downloadGeminiBatchResults(
  status: BatchStatus,
): Promise<BatchResultImage[]> {
  // Preferred path: a results file with one JSONL line per request.
  if (status.outputFileId) {
    const res = await fetch(
      `${GENAI_API}/v1beta/${status.outputFileId}:download?alt=media&key=${apiKey()}`,
      { method: "GET" },
    );
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`Gemini batch output download failed (${res.status}): ${t.slice(0, 300)}`);
    }
    const text = await res.text();
    const out: BatchResultImage[] = [];
    for (const line of text.split("\n")) {
      const r = parseGeminiResultLine(line);
      if (r) out.push(r);
    }
    return out;
  }

  // Fallback: re-fetch the operation and read inlined responses.
  const opRes = await fetch(`${GENAI_API}/v1beta/${status.id}?key=${apiKey()}`, {
    method: "GET",
  });
  if (!opRes.ok) {
    const t = await opRes.text().catch(() => "");
    throw new Error(`Gemini batch op re-fetch failed (${opRes.status}): ${t.slice(0, 300)}`);
  }
  const op = (await opRes.json()) as GeminiBatchOp;
  const inlined = op.response?.inlinedResponses?.inlinedResponses ?? [];
  const out: BatchResultImage[] = [];
  for (const item of inlined) {
    const key = item.metadata?.key ?? "";
    if (item.response) {
      const image = extractImage(item.response);
      if (image) out.push({ customId: key, image });
      else out.push({ customId: key, error: JSON.stringify(item.response).slice(0, 300) });
    } else {
      out.push({ customId: key, error: JSON.stringify(item.error ?? item).slice(0, 300) });
    }
  }
  return out;
}
