import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import {
  selectPrompts,
  promptToText,
  type HairSelection,
} from "@/lib/headshot-prompts";
import {
  submitBatch,
  normalizeProvider,
  batchMarker,
  type BatchImageRequest,
  type ReferenceImage,
} from "@/lib/image-provider";

// "Generate More Headshots" — submit an OpenAI image Batch for the user's FULL
// plan count (e.g. 40 / 100 / 150). Triggered from the payment-success page.
//
// Async by nature (Batch API completion window up to 24h): this only SUBMITS and
// returns a batchId; the client polls /api/generate/full/collect to ingest the
// results into the My Headshots dashboard and display them.

export const maxDuration = 300;

const MAX_COUNT = 200; // safety cap
const MAX_REFERENCES = 4; // reference selfies per generation
const BUCKET = "onboarding-headshots";

// Service-role client for persisting the reference selfies (bypasses RLS, same
// as the collect route). Returns null when Supabase isn't configured.
function adminClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createAdminClient(url, key);
}

interface FullRequest {
  images?: string[]; // base64 / data URLs of the uploaded selfies
  gender?: string;
  attire?: string[];
  background?: string[];
  hairColor?: string;
  hairType?: string;
  hairLength?: string;
  count?: number; // plan headshot count (40 / 100 / 150)
  model?: string; // TESTING: "openai" | "gemini"
}

function toBuffer(input: string): Buffer {
  const m = /^data:.+?;base64,([\s\S]*)$/.exec(input);
  return Buffer.from(m ? m[1] : input, "base64");
}

export async function POST(request: NextRequest) {
  try {
    // Require a signed-in user (they've just paid).
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    if (!claims?.claims?.sub) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    const userId = claims.claims.sub as string;

    const body = (await request.json()) as FullRequest;
    const provider = normalizeProvider(body.model);
    const gender = body.gender || "";
    const attire = Array.isArray(body.attire) ? body.attire : [];
    const background = Array.isArray(body.background) ? body.background : [];
    const rawImages = Array.isArray(body.images) ? body.images : [];
    const count = Math.max(1, Math.min(MAX_COUNT, Math.floor(Number(body.count) || 0)));
    const hair: HairSelection = {
      gender,
      color: body.hairColor,
      type: body.hairType,
      length: body.hairLength,
    };

    if (!count) {
      return NextResponse.json({ error: "Invalid headshot count." }, { status: 400 });
    }
    if (rawImages.length === 0) {
      return NextResponse.json({ error: "No reference photos provided." }, { status: 400 });
    }

    // Downscale references so each stays small — they're base64'd into EVERY one
    // of the `count` batch requests, so large refs blow past the 200 MB cap.
    const references: ReferenceImage[] = [];
    for (const img of rawImages.slice(0, MAX_REFERENCES)) {
      try {
        const jpg = await sharp(toBuffer(img))
          .rotate()
          .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 85 })
          .toBuffer();
        references.push({ data: jpg, mimeType: "image/jpeg" });
      } catch (e) {
        console.warn("[full] failed to prepare a reference", e);
      }
    }
    if (references.length === 0) {
      return NextResponse.json({ error: "Reference photos could not be read." }, { status: 400 });
    }

    // Prompts for the selection; fall back to any prompt for the gender.
    let prompts = await selectPrompts(gender, { attire, background });
    if (prompts.length === 0) prompts = await selectPrompts(gender, {});
    if (prompts.length === 0) {
      return NextResponse.json({ error: `No prompts found for gender "${gender}".` }, { status: 400 });
    }

    // Build `count` requests, cycling prompts round-robin so we reach the full
    // plan count even when fewer distinct prompts match. Hair is injected so the
    // full set respects the user's hair selection too.
    const requests: BatchImageRequest[] = [];
    for (let i = 0; i < count; i++) {
      const p = prompts[i % prompts.length];
      requests.push({
        customId: `${i}::${p.file}`,
        prompt: promptToText(p.data, { hair }),
        references,
      });
    }

    const rawBatchId = await submitBatch(provider, requests);
    // Encode the provider into the id the client stores + polls with, so
    // /api/generate/full/collect knows which API to poll (no extra client field).
    const batchId = batchMarker(provider, rawBatchId);
    console.log(
      `[full] submitted ${provider} batch ${rawBatchId} for ${count} image(s)`,
    );

    // Best-effort: persist the reference selfies so they're viewable in Supabase
    // alongside this run. Stored under a `uploads/<batchId>/` folder (separate
    // from the generated `batch-<batchId>/` folder). Never blocks generation.
    try {
      const admin = adminClient();
      if (admin) {
        const pathId = batchId.replace(/[^a-zA-Z0-9_-]/g, "_");
        await Promise.all(
          references.map((ref, i) =>
            admin.storage
              .from(BUCKET)
              .upload(`${userId}/uploads/${pathId}/selfie_${i + 1}.jpg`, ref.data, {
                contentType: ref.mimeType,
                upsert: true,
              })
              .then(({ error }) => {
                if (error) console.warn("[full] reference upload failed", error.message);
              }),
          ),
        );
        console.log(`[full] saved ${references.length} reference selfie(s) for ${userId}`);
      }
    } catch (e) {
      console.warn("[full] reference persistence skipped", e);
    }

    return NextResponse.json({ batchId, total: count });
  } catch (err) {
    console.error("[full] submit error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start generation." },
      { status: 500 },
    );
  }
}
