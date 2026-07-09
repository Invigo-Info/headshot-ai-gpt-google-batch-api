import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import {
  selectPrompts,
  promptToText,
  buildHairAttribute,
  mergeHairIntoPrompt,
  type HeadshotPrompt,
  type HairSelection,
} from "@/lib/headshot-prompts";
import {
  generatePreviewImage,
  isModerationRefusal,
  normalizeProvider,
  type GeneratedImage,
  type ReferenceImage,
} from "@/lib/image-provider";

// Watermarked preview generation for the unlock step.
//
// Self-contained: takes the user's uploaded reference photos (base64 / data
// URLs) plus gender + attire + background, generates a small batch of headshots
// synchronously with OpenAI (gpt-image-2 via /v1/images/edits), and returns
// them as data URLs. This path is intentionally synchronous — the wizard shows
// the results in this response — so it does NOT use the async Batch API (that
// powers the paid /api/generate/onetime flow instead). No Supabase / auth /
// payment: these are the free, watermarked previews shown before purchase.

export const maxDuration = 300;

// Reference selfies accepted from the request, capped for safety.
const MAX_REFERENCES = 10;
// How many references to attach to EACH generation. Passing all of the user's
// selfies (not one per image) gives the model full identity info → stronger,
// more consistent likeness across the preview grid, and makes the preview match
// the paid batch (which also uses all references). Capped to bound payload/cost;
// uploads are limited to 3 today, so all are used.
const REFERENCES_PER_IMAGE = 4;
const CONCURRENCY = 3;
// Total headshots to produce, regardless of how many attire×background combos
// the user selected. Combos are cycled to reach this count (see job building).
// The first PREVIEW_DISPLAY_COUNT are shown immediately; the rest are revealed
// via "Show more". Jobs are dequeued in index order, so the visible ones start
// first (perceived-speed prioritisation).
const TARGET_TOTAL_IMAGES = 12;
// Previews are generated and normalised to a 4:5 vertical portrait (1024×1280).
const OUTPUT_WIDTH = 1024;
const OUTPUT_HEIGHT = 1280;

interface PreviewRequest {
  gender?: string;
  attire?: string[];
  background?: string[];
  images?: string[]; // base64 or data URLs of the uploaded selfies
  // Onboarding hair selection, nested under grooming in the generated prompt.
  hairColor?: string;
  hairType?: string;
  hairLength?: string;
  // TESTING: which image backend to use ("openai" | "gemini"). Defaults to openai.
  model?: string;
}

function parseImage(input: string): ReferenceImage {
  const match = /^data:(.+?);base64,([\s\S]*)$/.exec(input);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  // Bare base64 — assume JPEG.
  return { mimeType: "image/jpeg", data: input };
}

export async function POST(request: NextRequest) {
  let body: PreviewRequest;
  try {
    body = (await request.json()) as PreviewRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
  const gender = body.gender || "";
  const provider = normalizeProvider(body.model);
  const attire = Array.isArray(body.attire) ? body.attire : [];
  const background = Array.isArray(body.background) ? body.background : [];
  const rawImages = Array.isArray(body.images) ? body.images : [];
  const hair: HairSelection = {
    gender,
    color: body.hairColor,
    type: body.hairType,
    length: body.hairLength,
  };
  // The hair attributes injected into every prompt (after `grooming`). Base
  // prompt JSON files are never modified — this block is added per-user at
  // request time. Logged so it's verifiable against the generated headshots.
  const hairAttr = buildHairAttribute(hair);
  console.log(
    "[preview] hair attributes injected after grooming:",
    hairAttr ? hairAttr.attributes : "(none selected)",
  );

  if (rawImages.length === 0) {
    return NextResponse.json(
      { error: "No reference photos provided." },
      { status: 400 },
    );
  }

  const references = rawImages
    .slice(0, MAX_REFERENCES)
    .map(parseImage)
    .filter((r) => r.data);

  if (references.length === 0) {
    return NextResponse.json(
      { error: "Reference photos could not be read." },
      { status: 400 },
    );
  }

  // Prefer prompts matching the user's selections; fall back to any prompts for
  // the gender so a preview is always produced.
  let candidate = await selectPrompts(gender, { attire, background });
  if (candidate.length === 0) {
    candidate = await selectPrompts(gender, {});
  }
  if (candidate.length === 0) {
    return NextResponse.json(
      { error: `No prompts found for gender "${gender}".` },
      { status: 400 },
    );
  }

  // Group matching prompts by their attire×background combo (filename token 2 =
  // attire, token 3 = background) so we can guarantee every selected combo is
  // represented instead of letting the alphabetically-first combo dominate.
  const byCombo = new Map<string, HeadshotPrompt[]>();
  for (const p of candidate) {
    const parts = p.file.replace(/\.json$/, "").split("_");
    const key = `${parts[2]}|${parts[3]}`;
    const arr = byCombo.get(key) ?? [];
    arr.push(p);
    byCombo.set(key, arr);
  }

  // Selected dimensions (fall back to whatever the prompts offer if the user
  // didn't constrain a dimension).
  const attires = attire.length
    ? attire
    : [...new Set([...byCombo.keys()].map((k) => k.split("|")[0]))];
  const backgrounds = background.length
    ? background
    : [...new Set([...byCombo.keys()].map((k) => k.split("|")[1]))];

  // Each job carries SEVERAL candidate prompts for its combo so a transient
  // failure on the first prompt can fall back to the next (e.g. _001 → _002 →
  // _003) instead of dropping the image.
  const MAX_PROMPTS_PER_COMBO = 3;
  const comboKeys: string[] = [];
  for (const a of attires) {
    for (const b of backgrounds) {
      if (byCombo.has(`${a}|${b}`)) comboKeys.push(`${a}|${b}`);
    }
  }

  type Job = { label: string; prompts: HeadshotPrompt[] };

  // The reference selfies attached to EVERY generation (all of them, capped).
  const refsForGen = references.slice(0, REFERENCES_PER_IMAGE);

  // Always aim for TARGET_TOTAL_IMAGES headshots, regardless of how many combos
  // the user selected. Combos are cycled round-robin; each time a combo repeats
  // it advances to the next prompt variation (_001 → _002 → …) so repeated
  // combos don't produce identical images. Every image uses the full reference
  // set. If more than TARGET combos exist, only the first TARGET are used.
  const buildJobs = (): Job[] => {
    if (comboKeys.length === 0) {
      // Fallback if combo grouping matched nothing (e.g. naming mismatch): take
      // up to TARGET candidate prompts directly.
      return candidate.slice(0, TARGET_TOTAL_IMAGES).map((p) => ({
        label: p.file,
        prompts: [p],
      }));
    }
    const out: Job[] = [];
    for (let i = 0; i < TARGET_TOTAL_IMAGES; i++) {
      const key = comboKeys[i % comboKeys.length];
      const comboPrompts = byCombo.get(key) ?? [];
      if (comboPrompts.length === 0) continue;
      // Which pass over the combo list this is (0 for the first cycle, 1 for
      // the second, …) — used to pick a distinct prompt variation each pass.
      const occurrence = Math.floor(i / comboKeys.length);
      const start = occurrence % comboPrompts.length;
      // Rotate so the primary prompt is `start`, with the following prompts as
      // that job's fallbacks.
      const rotated = [
        ...comboPrompts.slice(start),
        ...comboPrompts.slice(0, start),
      ].slice(0, MAX_PROMPTS_PER_COMBO);
      out.push({
        label: `${key}#${occurrence + 1}`,
        prompts: rotated,
      });
    }
    return out;
  };
  const jobs: Job[] = buildJobs();

  // Show one fully-assembled prompt JSON exactly as used for generation: the
  // base template with the user's hair-color/hair-type/hair-length inserted
  // right after `grooming`. The on-disk template files are never modified.
  if (jobs.length && jobs[0].prompts.length) {
    const sample = jobs[0].prompts[0];
    console.log(
      `[preview] assembled prompt JSON for ${sample.file} (hair injected after grooming):\n` +
        JSON.stringify(mergeHairIntoPrompt(sample.data, hair), null, 2),
    );
  }

  // Generate a single headshot from one reference + prompt, escalating through
  // fallback tiers. gpt-image can decline an edit on the strict prompt, so we
  // retry once, then fall back to a softened prompt. A hard moderation refusal
  // won't self-resolve, so we surface it immediately instead of burning tiers.
  const generateOne = async (
    data: Record<string, unknown>,
  ): Promise<GeneratedImage> => {
    const strict = promptToText(data, { hair });
    const soft = promptToText(data, { soften: true, hair });
    const tiers = [strict, strict, soft];

    let lastErr: unknown;
    for (const text of tiers) {
      try {
        // Attach ALL of the user's selfies (identity signal) to every image.
        return await generatePreviewImage(provider, refsForGen, text, {
          // OpenAI-only: FREE watermarked previews honour OPENAI_PREVIEW_QUALITY
          // first, then OPENAI_IMAGE_QUALITY, then "medium". Ignored by Gemini.
          quality:
            process.env.OPENAI_PREVIEW_QUALITY ||
            process.env.OPENAI_IMAGE_QUALITY ||
            "medium",
        });
      } catch (e) {
        lastErr = e;
        if (isModerationRefusal(provider, e)) break;
        await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("generation failed");
  };

  // Try each candidate prompt for a combo until one succeeds, then normalise the
  // output to an exact 1024×1024 square (face-aware crop). Falls back to the raw
  // image if the resize ever fails so a successful generation isn't lost.
  const generateForCombo = async (
    job: Job,
  ): Promise<{ image: string; file: string }> => {
    let lastErr: unknown;
    for (const p of job.prompts) {
      try {
        const img = await generateOne(p.data);
        let outBuf = img.data;
        let mime = img.mimeType;
        try {
          outBuf = await sharp(img.data)
            .resize(OUTPUT_WIDTH, OUTPUT_HEIGHT, {
              fit: "cover",
              // gpt-image returns a 2:3 portrait (1024×1536); crop to 4:5,
              // biased to the TOP so the head/headroom is kept, not clipped.
              position: "top",
            })
            .png()
            .toBuffer();
          mime = "image/png";
        } catch (resizeErr) {
          console.warn("[preview] resize to 1024 failed, using raw", resizeErr);
        }
        return {
          image: `data:${mime};base64,${outBuf.toString("base64")}`,
          file: p.file,
        };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("combo failed");
  };

  // Stream results as NDJSON so the client can render each headshot the moment
  // it's ready (perceived speed) instead of waiting for the whole batch. Jobs
  // are dequeued in index order, so the first (visible) previews start first.
  const encoder = new TextEncoder();
  const started = Date.now();
  let firstError = "";
  let moderationFailures = 0;
  let produced = 0;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));

      const queue = jobs.map((job, index) => ({ job, index }));

      const worker = async () => {
        for (;;) {
          const next = queue.shift();
          if (!next) return;
          const t0 = Date.now();
          try {
            const r = await generateForCombo(next.job);
            produced++;
            send({
              type: "image",
              index: next.index,
              image: r.image,
              file: r.file,
              ms: Date.now() - t0,
            });
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (!firstError) firstError = msg;
            if (isModerationRefusal(provider, e)) moderationFailures++;
            console.error(
              `Preview generation failed for combo ${next.job.label}`,
              e,
            );
            send({ type: "error", index: next.index, message: msg });
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
      } catch (e) {
        console.error("[preview] worker pool crashed", e);
      }

      // Terminal event. When nothing was produced, distinguish "the model won't
      // render these faces" (moderation) from a transient outage so the UI can
      // show an actionable message (headers are already sent, so we can't use
      // an HTTP status here — the client reads `code`).
      const declined =
        produced === 0 && moderationFailures >= Math.max(1, jobs.length - 1);
      console.log(
        `[preview] provider=${provider} produced ${produced}/${jobs.length} in ${Date.now() - started}ms`,
      );
      send({
        type: "done",
        provider,
        total: produced,
        target: jobs.length,
        ms: Date.now() - started,
        code:
          produced === 0
            ? declined
              ? "PHOTOS_DECLINED"
              : "GENERATION_FAILED"
            : undefined,
        error:
          produced === 0
            ? declined
              ? "We couldn't generate headshots from these photos. Please use clear, well-lit photos showing a single adult face, looking toward the camera, with no heavy filters."
              : "Generation failed. Please try again."
            : undefined,
        detail: produced === 0 ? firstError || undefined : undefined,
      });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
  } catch (err) {
    // Never leak a raw 500/HTML page to the client — surface the real cause as
    // JSON so the UI can show a message and logs are actionable.
    const detail = err instanceof Error ? err.message : String(err);
    console.error("[preview] unhandled error:", err);
    return NextResponse.json(
      {
        error: "Something went wrong generating your previews.",
        code: "INTERNAL",
        detail,
      },
      { status: 500 },
    );
  }
}
