import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import {
  createClient as createAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import {
  streamBatchResults,
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
} from "@/lib/openai-image";
import { streamGeminiBatchResults } from "@/lib/gemini-image";
import {
  retrieveBatch,
  isBatchTerminal,
  parseBatchMarker,
  type BatchResultImage,
} from "@/lib/image-provider";

// Poll a "Generate More Headshots" batch (submitted by /api/generate/full) and,
// once complete, ingest every image into the onboarding-headshots bucket +
// onboarding_headshots table so they appear in the My Headshots dashboard, then
// return signed URLs for display on the payment-success page.
//
// Idempotent: rows are tagged session_id = `batch:<batchId>`, so repeated polls
// (or a page reload mid-flight) return the already-stored set instead of
// re-ingesting. Streams the output file to keep memory bounded for 150 images.

export const maxDuration = 300;

const BUCKET = "onboarding-headshots";

interface CollectRequest {
  batchId?: string;
  plan?: string;
  attire?: string[];
  background?: string[];
}

function adminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createAdminClient(url, key);
}

async function signPaths(admin: SupabaseClient, paths: string[]): Promise<string[]> {
  const urls: string[] = [];
  for (const p of paths) {
    const { data } = await admin.storage.from(BUCKET).createSignedUrl(p, 60 * 60);
    if (data?.signedUrl) urls.push(data.signedUrl);
  }
  return urls;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = (await request.json()) as CollectRequest;
    const batchId = (body.batchId || "").trim();
    if (!batchId) {
      return NextResponse.json({ error: "Missing batchId." }, { status: 400 });
    }

    const admin = adminClient();
    if (!admin) {
      return NextResponse.json(
        { status: "unavailable", error: "Storage not configured." },
        { status: 200 },
      );
    }

    // batchId is a `<provider>-batch-<id>` marker (see /api/generate/full). Fall
    // back to treating it as a bare OpenAI id for back-compat with old batches.
    const parsed = parseBatchMarker(batchId);
    const provider = parsed?.provider ?? "openai";
    const realBatchId = parsed?.batchId ?? batchId;
    // Provider ids can contain "/" (Gemini) — sanitise for use in storage paths.
    const pathId = batchId.replace(/[^a-zA-Z0-9_-]/g, "_");

    const sessionMarker = `batch:${batchId}`;

    // Already ingested? Return the stored set (idempotent — avoids duplicates).
    const { data: existing } = await admin
      .from("onboarding_headshots")
      .select("storage_path")
      .eq("user_id", userId)
      .eq("session_id", sessionMarker)
      .order("created_at", { ascending: true });
    if (existing && existing.length > 0) {
      const urls = await signPaths(
        admin,
        existing.map((r) => r.storage_path as string),
      );
      return NextResponse.json({ status: "done", images: urls, count: urls.length });
    }

    // Not yet ingested — check the batch (provider-aware).
    const batch = await retrieveBatch(provider, realBatchId);
    if (!isBatchTerminal(batch.status)) {
      return NextResponse.json({ status: batch.status, counts: batch.counts });
    }
    if (batch.status !== "completed") {
      return NextResponse.json({ status: "failed" });
    }
    if (provider === "openai" && !batch.outputFileId) {
      return NextResponse.json({ status: "failed" });
    }

    // Ingest each image: resize to the 4:5 output frame, upload, collect a row.
    // Files are upserted; rows inserted once at the end so a mid-stream failure
    // re-ingests cleanly.
    const paths: string[] = [];
    const rows: Record<string, unknown>[] = [];
    let idx = 0;
    const ingest = async (r: BatchResultImage) => {
      if (!r.image) return;
      let png: Buffer;
      try {
        png = await sharp(r.image.data)
          .resize(OUTPUT_WIDTH, OUTPUT_HEIGHT, { fit: "cover", position: "top" })
          .png()
          .toBuffer();
      } catch {
        png = r.image.data;
      }
      const path = `${userId}/batch-${pathId}/headshot_${idx + 1}.png`;
      const { error: upErr } = await admin.storage
        .from(BUCKET)
        .upload(path, png, { contentType: "image/png", upsert: true });
      if (upErr) {
        console.warn("[full/collect] upload failed", upErr.message);
        return;
      }
      paths.push(path);
      rows.push({
        user_id: userId,
        storage_path: path,
        plan: body.plan ?? null,
        attire: body.attire ?? null,
        background: body.background ?? null,
        prompt_file: r.customId ?? null,
        session_id: sessionMarker,
      });
      idx++;
    };

    // Stream the output file for BOTH providers to keep memory bounded (Gemini
    // image lines are ~2–3 MB of base64 each — a 100-image file is ~280 MB).
    if (provider === "openai") {
      await streamBatchResults(batch.outputFileId!, ingest);
    } else {
      if (!batch.outputFileId) return NextResponse.json({ status: "failed" });
      await streamGeminiBatchResults(batch.outputFileId, ingest);
    }

    if (rows.length === 0) {
      return NextResponse.json({ status: "failed" });
    }

    const { error: insErr } = await admin
      .from("onboarding_headshots")
      .insert(rows);
    if (insErr) console.warn("[full/collect] insert failed", insErr.message);

    const urls = await signPaths(admin, paths);
    console.log(`[full/collect] ingested ${urls.length} image(s) for batch ${batchId}`);
    return NextResponse.json({ status: "done", images: urls, count: urls.length });
  } catch (err) {
    console.error("[full/collect] error", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Collection failed." },
      { status: 500 },
    );
  }
}
