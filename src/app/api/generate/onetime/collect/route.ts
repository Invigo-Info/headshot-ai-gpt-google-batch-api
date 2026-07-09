import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { revalidateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-config";
import { OUTPUT_WIDTH, OUTPUT_HEIGHT } from "@/lib/openai-image";
import {
  retrieveBatch,
  downloadBatchResults,
  isBatchTerminal,
  parseBatchMarker,
  type ImageProvider,
} from "@/lib/image-provider";

// Ingest completed OpenAI image batches submitted by /api/generate/onetime.
//
// The paid flow submits an async batch (completion window up to 24h) and leaves
// the album "generating", recording the batch id on the training row as
// `openai-batch-<id>`. This route polls those batches and, once complete,
// downloads the images into the same output-images / generated_images shape the
// dashboard already reads — then flips the album to "done".
//
//   GET  — cron entry point (Bearer CRON_SECRET): collects EVERY pending album.
//   POST — user-triggered (authenticated): collects only the caller's albums,
//          so the client can nudge collection instead of waiting for the cron.
//
// Idempotent by album status: a "done"/"failed" album is never re-selected.

export const maxDuration = 300;

const OUTPUT_BUCKET = "output-images";

interface PendingAlbum {
  albumId: string;
  userId: string;
  provider: ImageProvider;
  batchId: string;
}

function adminClient(): SupabaseClient {
  return createAdminClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

/**
 * Find albums still "generating" whose training carries an `openai-batch-<id>`
 * id. Optionally scoped to a single user (for the POST/self-service path).
 */
async function findPendingAlbums(
  admin: SupabaseClient,
  userId?: string,
): Promise<PendingAlbum[]> {
  let query = admin
    .from("albums")
    .select("id, user_id, training_id, trainings!inner(replicate_training_id)")
    .eq("status", "generating")
    // Matches both `openai-batch-…` and `gemini-batch-…` markers.
    .like("trainings.replicate_training_id", "%-batch-%");
  if (userId) query = query.eq("user_id", userId);

  const { data, error } = await query;
  if (error) {
    console.error("[collect] pending albums query failed", error);
    return [];
  }

  const out: PendingAlbum[] = [];
  for (const row of (data ?? []) as unknown as {
    id: string;
    user_id: string;
    trainings: { replicate_training_id: string } | { replicate_training_id: string }[];
  }[]) {
    const training = Array.isArray(row.trainings) ? row.trainings[0] : row.trainings;
    const rid = training?.replicate_training_id ?? "";
    const marker = parseBatchMarker(rid);
    if (!marker || !row.user_id) continue;
    out.push({
      albumId: row.id,
      userId: row.user_id,
      provider: marker.provider,
      batchId: marker.batchId,
    });
  }
  return out;
}

/** Poll one album's batch and, if complete, ingest its images. */
async function collectAlbum(
  admin: SupabaseClient,
  { albumId, userId, provider, batchId }: PendingAlbum,
): Promise<{ albumId: string; status: string; stored?: number }> {
  let batch;
  try {
    batch = await retrieveBatch(provider, batchId);
  } catch (e) {
    console.error(`[collect] retrieveBatch failed for ${provider} ${batchId}`, e);
    return { albumId, status: "error" };
  }

  if (!isBatchTerminal(batch.status)) {
    return { albumId, status: batch.status }; // still running — leave generating
  }

  if (batch.status !== "completed") {
    await admin.from("albums").update({ status: "failed" }).eq("id", albumId);
    revalidateTag(CACHE_TAGS.userAlbums(userId));
    console.error(`[collect] batch ${batchId} ended ${batch.status} — album ${albumId} failed`);
    return { albumId, status: batch.status };
  }

  const results = await downloadBatchResults(provider, batch);
  let stored = 0;
  for (const r of results) {
    if (!r.image) continue;
    try {
      // Normalise to the same exact 4:5 (1024×1280) frame as the previews,
      // biasing the crop to the TOP so headroom is kept. Fall back to the raw
      // image if the resize ever fails so a successful generation isn't lost.
      let png: Buffer;
      try {
        png = await sharp(r.image.data)
          .resize(OUTPUT_WIDTH, OUTPUT_HEIGHT, { fit: "cover", position: "top" })
          .png()
          .toBuffer();
      } catch (resizeErr) {
        console.warn("[collect] 4:5 normalize failed, using raw", resizeErr);
        png =
          r.image.mimeType === "image/png"
            ? r.image.data
            : await sharp(r.image.data).png().toBuffer();
      }
      const meta = await sharp(png).metadata();

      const storagePath = `${userId}/${albumId}/${uuidv4()}.png`;
      const { error: upErr } = await admin.storage
        .from(OUTPUT_BUCKET)
        .upload(storagePath, png, { contentType: "image/png", upsert: true });
      if (upErr) {
        console.error("[collect] output-images upload failed", upErr, r.customId);
        continue;
      }

      const { error: dbErr } = await admin.from("generated_images").insert({
        album_id: albumId,
        storage_path: storagePath,
        width: meta.width ?? null,
        height: meta.height ?? null,
        prediction_id: uuidv4(),
        output_index: 0,
        url_hash: crypto
          .createHash("sha256")
          .update(storagePath)
          .digest("hex")
          .slice(0, 16),
      });
      if (dbErr) {
        console.error("[collect] generated_images insert failed", dbErr);
        continue;
      }
      stored++;
    } catch (e) {
      console.error(`[collect] failed to ingest result ${r.customId}`, e);
    }
  }

  await admin
    .from("albums")
    .update({ status: stored > 0 ? "done" : "failed", generated_count: stored })
    .eq("id", albumId);
  revalidateTag(CACHE_TAGS.userAlbums(userId));
  console.log(
    `[collect] album ${albumId} ingested ${stored}/${results.length} from batch ${batchId}`,
  );
  return { albumId, status: stored > 0 ? "done" : "failed", stored };
}

/**
 * Collect all pending image batches (optionally scoped to one user). Creates its
 * own admin client. Exported so the daily cleanup cron (/api/cron) can reuse it
 * without duplicating logic.
 */
export async function collectPendingBatches(
  userId?: string,
): Promise<{ albumId: string; status: string; stored?: number }[]> {
  const admin = adminClient();
  const pending = await findPendingAlbums(admin, userId);
  const out = [];
  for (const p of pending) {
    out.push(await collectAlbum(admin, p));
  }
  return out;
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const results = await collectPendingBatches();
  return NextResponse.json({ ok: true, collected: results });
}

export async function POST() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const results = await collectPendingBatches(userId);
  return NextResponse.json({ ok: true, collected: results });
}
