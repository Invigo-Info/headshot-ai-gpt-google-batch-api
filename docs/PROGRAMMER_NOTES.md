# Programmer Notes — Onboarding-with-GPT / Gemini work

A living scratchpad of findings, open issues, and recommendations for the
OpenAI/Gemini onboarding wizard. Skim this before touching the preview / paid
generation / My Headshots flows. Dates are absolute.

---

## 1. Session summary (2026-07-08)

Made **Gemini ("nano-banana", `gemini-2.5-flash-image`)** a fully working second
image backend alongside OpenAI, and validated it end-to-end live.

- `src/lib/gemini-image.ts` — Gemini sync preview + **Batch API** (submit /
  retrieve / **streaming** download). Provider abstraction in
  `src/lib/image-provider.ts` routes preview + batch via `<provider>-batch-<id>`
  markers so `collect` knows which API to poll.
- **Core fix:** Gemini batches *succeeded* on Google's side but never ingested.
  Added `streamGeminiBatchResults` (bounded memory — a 100-image output file is
  ~280 MB) and wired it into `full/collect`. Verified live: submit → 100 images
  in ~2.4 min → `collect` streamed all 100 into Supabase in ~55 s.
- **Model picker** (OpenAI vs Gemini) behind `NEXT_PUBLIC_ENABLE_MODEL_PICKER`
  (TESTING only — must be OFF in prod once a model is chosen).
- **Streaming previews** (NDJSON, grid fills progressively, 12 images).
- **Previews now use all 3 reference selfies** (was 1 round-robin) → stronger,
  consistent likeness + fair A/B.
- **Hair injection parity** across preview / full / onetime.
- **Provider-aware copy** + **"Generation Completed"** banner on payment-success.
- **Provider grouping in My Headshots** (All / OpenAI / Gemini tabs, derived from
  `session_id` prefix, filtered download).
- **Reference selfies saved to Supabase** on paid runs → `onboarding-headshots/
  <userId>/uploads/<batchId>/selfie_N.jpg` (best-effort, in `full/route.ts`).
- Backfilled an earlier Gemini 100-set into Supabase.

### Measured batch timings (submit → complete)
- **OpenAI:** 40 ≈ 6.7 min, 100 ≈ 18 min, 300 ≈ 14 min (non-linear; queue ~0).
- **Gemini:** 100 ≈ 3–6 min, 16 ≈ 1 min. Much faster + flatter than OpenAI.
- **Preview:** Gemini 12 images @ concurrency 3 ≈ 56 s (from server log).

---

## 2. OPEN BUGS (prioritized)

### BUG-0 — Auth `?code=` lands on home page, sign-in fails  ✅ CODE-FIXED + needs dashboard config  (2026-07-09)
- **Symptom (Vercel deploy):** after sign-in during the wizard, the browser lands
  on `https://<deploy>.vercel.app/?code=<uuid>` (the HOME page) and bounces to
  `/login` — session never establishes. Reproduced on
  `headshot-ai-onboarding-no-backend.vercel.app`.
- **Root cause:** the code correctly sends `emailRedirectTo=<origin>/auth/callback`
  ([auth-actions.ts:196] / OAuth :160), but Supabase **ignores it and falls back to
  the project Site URL** when the callback URL isn't in the Auth **Redirect URLs
  allowlist**. So `?code=` lands on `/` (the Site URL root), where nothing calls
  `exchangeCodeForSession`. Right host, wrong path = the tell.
- **Code fix (done):** `src/lib/supabase/middleware.ts` — top-of-`updateSession`
  safety net: any `?code=` arriving outside `/auth/*` is redirected to
  `/auth/callback` (preserving `code` + `next`), so exchange still runs. Handles
  Vercel preview URLs that can't all be allowlisted. No loop (target is `/auth/`).
- **REQUIRED on your end (Supabase dashboard → Authentication → URL Configuration):**
  - **Site URL** = `https://headshot-ai-onboarding-no-backend.vercel.app`
  - **Redirect URLs** → add `https://headshot-ai-onboarding-no-backend.vercel.app/**`
    (wildcard covers `/auth/callback` + wizard-resume `next` paths).
  - Do this per deploy domain (prod + any stable preview). Then redeploy so the
    middleware fix ships. The dashboard fix also **preserves the `next` param** →
    users resume inside the wizard (the code safety net alone sends them to
    `/photos`, since the fallback drops `next`).

### BUG-1 — Preview save/email fails on >10 MB body  ⚠️ HIGH
- `saveGeneratedHeadshots` + `emailGeneratedHeadshots` POST ~12 full preview
  images as base64 in one request → exceeds Next's 10 MB body limit → truncated →
  `SyntaxError: Unterminated string in JSON at position 10485760` → 500.
- **Impact:** the free watermark-free *preview* images don't save to the
  dashboard and auto-email fails. (Paid set is unaffected — goes via `collect`.)
- **Fix (recommended):** downscale previews before the server action (same trick
  as references). Alt: raise `serverActions.bodySizeLimit` +
  `middlewareClientMaxBodySize` in `next.config.ts`.

### BUG-2 — Paid batch only ingests while on payment-success page  ⚠️ HIGH
- The `full` batch is collected **only** by client-side polling on the
  payment-success page. There is **no cron / server-side collector** for it
  (unlike the `onetime` flow, which the daily cron picks up).
- The page copy says *"You can safely leave this page — they'll be waiting in My
  Headshots"* — **this is currently false.** Close the tab during the 3–18 min
  wait → headshots never collect.
- **Fix:** persist the batch id server-side at submit (on the training/order row)
  and add `full` batches to `collectPendingBatches()` in the daily cron; and/or
  trigger a collect on My Headshots page load.

### BUG-3 — "Generation Completed" state lost on navigation  ⚠️ MEDIUM
- payment-success polls `collect`; if the user navigates away while a poll is
  in-flight (collect takes 5–55 s), the `pollCancelled` guard discards the
  "done" result AND the `localStorage` batch-id is only removed inside that same
  discarded branch. So it never flips to "Completed" and re-shows "Processing"
  on return. Data is fine (fully ingested) — display only.
- **Fix:** apply "done" from a lightweight status check on load; remove the
  batch-id independent of the cancel guard. Folds into BUG-2's server-side
  collection.

### BUG-4 — No 429 / rate-limit handling on preview + no global concurrency cap  ⚠️ MEDIUM
- The OpenAI/Gemini preview path has **no 429/Retry-After backoff** (only the
  legacy Replicate path has `with429Retry`).
- `CONCURRENCY = 3` is **per request**; there is **no cross-user/global limiter**.
  5 simultaneous users = up to 15 concurrent provider calls with no cap → 429s on
  lower API tiers → failed preview tiles (no retry).
- See §5 for the fix set.

---

## 3. Architecture notes

- **Two generation backends** — the LIVE OpenAI/Gemini wizard (no training) vs the
  legacy Replicate LoRA path. Don't conflate. This work is all the former.
- **Prompt storage today:** `public/assets/prompts/<gender>/professional_<gender>_
  <attire>_<background>_NNN.json` (~300 files), bundled at build into
  `_index.json`, memoized in-process. Selection = `selectPrompts(gender,
  {attire, background})` — sub-ms.
- **Reference count per output:** paid (`full`/`onetime`) = all 3 selfies;
  preview = all 3 (fixed). Providers don't support prompt/token caching for
  images, so no token-level savings possible.
- **Storage layout** (`onboarding-headshots` bucket):
  - `‹userId›/batch-‹marker›/headshot_N.png` — generated outputs
  - `‹userId›/uploads/‹marker›/selfie_N.jpg` — reference selfies (paid only)
  - provider distinguishable by folder + `session_id` prefix (`batch:batch_…` =
    OpenAI, `batch:gemini-batch-…` = Gemini). One bucket is fine — do NOT split.

---

## 4. NEW prompt library (33,900 category prompts) — ingestion plan

Network share: `\\INVIGO-ABHINAV\…\All Packs JSON Prompts\`.
- **~55 categories** (Yoga Teacher, Doctor, Lawyer, Business, CEO, …),
  **33,900** `Nano Banana Prompts` JSON (~100 MB).
- Filename: `‹category›_‹gender›_‹attire›_‹background›_NNN.json` — nearly the same
  as today's `professional_…`, just a category prefix.
- Two org styles: **attire-first** (Doctor/Female/Scrubs/Hospital/…) and
  **background-first** (Yoga/Female/Indoor Yoga Studio/…). ~50 variations per
  (gender × attire × background).

**Key finding:** prompt *serving* is NOT the preview bottleneck at any scale —
generation is (56 s for 12 images). BUT 100 MB is too big for one in-memory index.
- **Plan:** build-time **per-category sharded indexes** (one small `_index.json`
  per category, ~2 MB). Runtime `selectPrompts(category, gender, {attire,
  background})` loads only the active category shard (memoized) → sub-ms.
- **Later optimization (not required for speed):** composition refactor — store
  `subject`/`quality`/`grooming`/`camera` once (they're duplicated across all
  33,900) + attire/background/pose fragments + per-category manifest; compose at
  runtime (same pattern as hair injection). Shrinks ~100 MB → a few MB.

---

## 5. Recommendations — best quality at quick preview

### Speed (preview) — the bottleneck is generation, not prompts
- **Reveal fewer first:** generate 6 up-front, rest on "Show more"/on demand →
  ~halves time-to-full-grid. (Streaming already shows first image in ~5 s.)
- **Tune concurrency** (3 → 6) — faster wall-clock, but must pair with a global
  limiter + 429 handling (BUG-4) or it trips rate limits under load.
- **Prefer Gemini for preview** — measurably faster than OpenAI.
- **Lower preview res/quality** deliberately (already `OPENAI_PREVIEW_QUALITY`);
  do the same for Gemini preview settings.

### Quality
- Consider **face-aware crop** (detect + center) instead of top-biased cover crop.
- Keep the strict→soft prompt escalation; keep all-3-references.
- Finish the **model A/B** (Gemini vs OpenAI quality) and lock one for prod.

### UI/UX — make users confident they'll get great previews
- **Skeleton/shimmer placeholders** for all 12 slots immediately → grid feels
  alive from t=0.
- **Live progress**: "4 of 12 ready" + subtle progress bar; set expectation copy
  ("usually ~30–60 s, first photos in seconds").
- **Animate tiles in** as they stream; never block on the whole batch.
- **Graceful partial failure**: show the tiles that succeeded + "a few are still
  cooking · Retry", never a hard error for the whole grid. Add per-tile
  regenerate.
- **Reassurance copy**: "Previews are low-res + watermarked — your final
  headshots are higher-res and look even more like you."
- **Engagement during wait**: example-output carousel / tips / testimonials.
- **Confidence cue**: show one uploaded selfie next to results (before→after) so
  the likeness reads immediately.

### Resilience / multiple APIs
- **Provider failover (recommended):** on 429/5xx from the chosen provider,
  retry the tile on the *other* provider. We already abstract both — this is the
  single biggest uptime win if one API is down.
- **Multiple APIs for pure speed (NOT recommended):** splitting 12 tiles across
  both providers gives inconsistent style per tile and little gain (Gemini is
  already fast). Better to use Gemini + more concurrency.
- **Scaling the ceiling:** NOT via key rotation — Gemini limits are per GCP
  project, OpenAI's per org, so extra keys share the ceiling. Raise the **tier**
  (cumulative spend) or use **separate projects/orgs**. See §5 rate-limits.

### Rate limits (e.g. 5 users generating at once)  — researched 2026-07-08
**OUR ACTUAL TIERS (confirmed by owner):** OpenAI = **Tier 5 (250 images/min)**,
Gemini = **Tier 2 (1,000+ RPM)**. At these tiers rate limits are NOT a concern:
5-user burst (60 images) clears in ~14 s (OpenAI) / ~4 s (Gemini). Sustainable
concurrent preview users ≈ **20 (OpenAI) / ~80 (Gemini)**.

**⇒ Priority flips from "limits" to "speed".** The bottleneck is per-user latency
(`CONCURRENCY=3` → ~56 s for 12 Gemini images), not the API ceiling. Actions:
  - **Raise preview `CONCURRENCY`**: Gemini 3→**10–12** (~56 s → ~15 s, ~3–4×);
    OpenAI 3→**6–8**.
  - **Light global cap for OpenAI only** (~200 IPM) to stay under Tier 5's 250.
  - **Keep 429-retry** (cheap safety net); **skip the queue** — unneeded at this
    headroom.

---
**Reference — documented limits by tier (for future scaling):**
| | OpenAI `gpt-image-1` (images/min) | Gemini 2.5 Flash Image |
|---|---|---|
| Free | n/a | 10 RPM, 500/day |
| Tier 1 | **5 IPM** | ~150–300 RPM |
| Tier 2 | 20 IPM | 1,000+ RPM |
| Tier 3 | 50 IPM | enterprise/custom |
| Tier 4/5 | 100 / 250 IPM | — |

**5-user burst = 12 images each = 60 images:**
- OpenAI Tier 1 (5 IPM) → ~12 min → floods 429s. Tier 2 → ~3 min (still bad).
  Tier 3 (50) → ~1.2 min (OK). Gemini Tier 1 → ~15–25 s (fine). Gemini free → bad.
- **OpenAI below Tier 3 genuinely breaks with 5 concurrent users.** Gemini paid
  Tier 1 has ~10–30× the headroom → strong reason to default previews to Gemini.

**Today's gaps:** 5 users × 12 × concurrency 3 = up to 15 concurrent calls, with
**no global cap and no 429 retry** → failed tiles.

**CORRECTION:** **Key rotation does NOT raise limits.** Gemini limits are **per
Google Cloud project**; OpenAI's are **per organization**. Extra keys in the same
project/org share the ceiling. Raise limits via **tier (cumulative spend)** or
**separate projects/orgs**, not more keys.

**Fixes (in order):**
  1. **Default previews to Gemini** — its RPM dwarfs OpenAI's IPM at comparable
     cost; largely dissolves the problem at Tier 1.
  2. **Global rate limiter (token bucket) sized to tier IPM** — cap submissions
     per minute app-wide (not just per-request `CONCURRENCY=3`).
  3. **429-aware retry** honoring `Retry-After` (mirror `with429Retry`).
  4. **Lightweight server-side queue** — admit work at ≤ IPM; overflow users see
     a brief "in queue" instead of errors. (Preview is synchronous today.)
  5. **Provider failover / spill** to the other provider on 429.
  6. **Reduce per-user load** — 6 previews first, rest on demand (5×6=30 not 60).
  7. **Raise the tier** — OpenAI Tier 3 (50 IPM) or Gemini Tier 1+ handles 5+
     concurrent users.
- **Action:** confirm current OpenAI + Gemini tiers and size the token bucket to
  the tier's IPM. Don't guess in prod.
- Sources: ai.google.dev/gemini-api/docs/rate-limits ,
  help.openai.com image-generation rate limits , scriptbyai.com/rate-limits-openai-api

---

## 6. Operational notes
- **Run only ONE dev server** (`:3000`). Multiple `npm run dev` spawned strays on
  3001/3002 running stale code and caused hours of "not updating" confusion.
  Per-port `localStorage`/IndexedDB isolation means uploads/batch-ids on `:3001`
  are invisible on `:3000`.
- **`NEXT_PUBLIC_ENABLE_MODEL_PICKER` must be OFF in prod** once a model is chosen.
- **Gemini image gen needs a billed key** (`gemini-2.5-flash-image`) — free-tier
  keys 403/quota out.
- `.next` can bloat; clearing it is safe (regenerates).
- Local `gemini-output/` folder holds ad-hoc downloaded batches — gitignore/clean.

---

## 7. UX / UI / Conversion review (from onboarding screenshots, 2026-07-09)
Full desktop flow reviewed (13 steps). 60% of users are mobile/iOS — weight fixes
accordingly. Items are logged here for the owner to prioritize.

### Tier 1 — biggest conversion levers
- **Remove the 5-min countdown** on the preview/auth step. Signals a long wait,
  contradicts "previews in seconds", drives "come back later" (→ never). Replace
  with live progress + streaming tiles.
- **Show 1–2 watermarked previews BEFORE the hard signup gate** (or soften it).
  Currently must create an account before seeing any result → commitment before
  value. Reveal a taste → then gate the rest for email/login (still captures the
  lead for abandoned-cart emails). A/B test.
- **Add "Continue with Apple"** on the auth gate — 60% iOS, one-tap, expected.
  Today only Google + email.
- **Mobile upload: hide the QR** for phone users (they're already on the phone —
  QR is useless/confusing). Lead with "Upload from this device"/camera on mobile;
  QR desktop-only. Upload is the #1 drop point — make it one tap on mobile.
- **iOS HEIC (see §7a below).** Verify/convert or iOS uploads silently fail.

### Tier 2 — friction / clarity
- **Hair steps (color/type/length):** these are 3 full-screen steps. NOTE (owner
  feedback): the multi-step flow deliberately builds engagement/investment and
  signals personalization — keep that. The question is *form*, not whether to ask:
  consider 1 screen with 3 quick tappable sections (keeps the personalization feel
  with fewer page loads). A/B: 3-screens vs 1-screen-3-sections. Hair inputs also
  genuinely improve output (hair injection), so they're "productive friction", not
  pure friction.
- **Name field on Step 1:** move to the email step / post-payment (name not needed
  until delivery; asking upfront is commitment-before-value).
- **Gender-appropriate examples:** hair/attire cards show female-only photos in a
  male flow. NOTE (owner): these are placeholder DEMO images. Must swap by Step-1
  gender before prod.
- **Clear "Step X of Y" progress** (current number badge doesn't show total length).
- **Empty desktop space (steps 2–6):** fill with a persistent "what you'll get"
  example / social proof to reinforce value each step. Minor; mobile unaffected.

### Tier 3 — DB / performance
- **Batch signed URLs:** `getUserHeadshots` signs each image in a loop (100 imgs =
  100 sequential calls). Use `createSignedUrls` (plural) → one call. Biggest easy win.
- **Indexes:** ensure `onboarding_headshots` has `(user_id, created_at)` and
  `(user_id, session_id)`.
- **Serve grid images via the cached image proxy** (`image/[...path]`, 30-day cache)
  instead of re-signing per page load → edge-cached, faster repeat loads.

### §7a — HEIC handling (detail)
Current pipeline:
- File input `accept="image/jpeg,image/jpg,image/png,image/webp"` — **HEIC not listed.**
- `fileToReferenceDataUrl` uses `createImageBitmap`→canvas→`toDataURL('image/jpeg')`.
  Safari/iOS **can** decode HEIC (→ converts fine); **Chrome/Firefox/Android cannot**
  → throws → falls back to raw HEIC data URL.
- Server `sharp(...).jpeg()` decodes HEIC **only if libvips has libheif** — often
  EXCLUDED on Vercel (HEVC patent/licensing). So server HEIC decode is NOT guaranteed.
- **Never send raw HEIC as a reference** — neither OpenAI images/edits nor Gemini
  accept HEIC. Must convert to JPEG/PNG first.
- **Sizes:** iPhone 12MP HEIC ≈ 1.5–2.5 MB (up to ~4 MB). Not a size problem — after
  downscale to 1024px q85 references are ~50–200 KB (observed 40–65 KB). It's a
  *format/decode* problem, not size.
- **Recommended fix:** client-side convert with `heic2any` (libheif WASM) — detect
  HEIC by ext/mime, convert → JPEG before upload/validation, works on ALL browsers.
  Also add `image/heic,image/heif,.heic,.heif` to the input `accept`. This closes
  the silent-failure leak for the 60% iOS base regardless of browser.

---

## 8. PROGRAMMER ACTION LIST — pick up here
Actionable, prioritized. Check off as done. Detail lives in the referenced sections.

### 🔴 CONVERSION PROBLEMS — Tier 1 (fix first) [detail §7]
These are the highest-impact drop-off causes in the onboarding funnel:
- [ ] **Remove the 5-minute countdown** on the preview/auth step. It signals a long
      wait, contradicts "previews in seconds", and causes "come back later" churn.
      Replace with live progress + the streaming tiles.
- [ ] **Show 1–2 watermarked previews BEFORE the hard signup gate** (or soften the
      gate). Today users must create an account before seeing ANY result →
      commitment before value. Reveal a taste, then gate the rest for email/login.
      (Still capture the lead for abandoned-cart emails.) A/B test.
- [ ] **Add "Continue with Apple"** to the auth gate. 60% iOS; one-tap; expected.
      Today only Google + email → silent loss of iOS signups.
- [ ] **Mobile upload: hide the QR code** for phone users (they're already on the
      phone). Lead with "Upload from this device"/camera on mobile; QR desktop-only.
      Upload is the #1 drop point — make it one tap on mobile.
- [ ] **iOS HEIC conversion** [detail §7a] — add `heic2any` client-side convert +
      widen input `accept`. Prevents silent upload failures for iOS users on
      Chrome/Android and where the server lacks libheif.

### 🟠 CONVERSION PROBLEMS — Tier 2 [detail §7]
- [ ] **Hair steps:** keep the personalization (it builds engagement + feeds hair
      injection). Test 1 screen w/ 3 tappable sections vs 3 full-screen steps.
- [ ] **Move Name field** off Step 1 → to the email step / post-payment.
- [ ] **Gender-appropriate examples** (currently female-only DEMO placeholders) —
      swap by Step-1 gender before prod.
- [ ] **Clear "Step X of Y" progress** indicator.
- [ ] **Fill empty desktop space** (steps 2–6) with a "what you'll get" gallery /
      social proof. Desktop-only.

### ⚡ DATABASE & PERFORMANCE — make it fast
- [ ] **Batch signed URLs (N+1 → 1).** Replace per-row `createSignedUrl` loops with
      **`createSignedUrls`** (plural, one call) at:
        - `src/actions/headshot-actions.ts:185` (getUserHeadshots — 100 imgs = 100 calls)
        - `src/app/api/generate/full/collect/route.ts` `signPaths()` loop
        - `src/actions/album-actions.ts:265,317`
        - `src/actions/upload-actions.ts:255,332`
      Biggest, easiest win — My Headshots load drops from ~100 round-trips to 1.
- [ ] **Paginate `getUserHeadshots`.** It currently `order(created_at desc)` with
      **no `limit`** (`headshot-actions.ts:174-177`) → loads ALL rows for the user
      every load. Add `.range()`/`.limit()` + infinite scroll or "load more".
- [ ] **Add DB indexes** on `onboarding_headshots`:
        - `(user_id, created_at desc)` — for getUserHeadshots ordering
        - `(user_id, session_id)` — for the collect idempotency check
      Without them these scan and degrade as rows grow.
- [ ] **Serve grid images via the cached proxy** `src/app/api/image/[...path]/route.ts`
      (30-day edge cache) instead of re-signing 1-hr URLs every page load [detail §13].
      Render `<img src="/image/<storage_path>">`; pairs with batch-signing above.
- [ ] **Cache the read** (optional): getUserHeadshots uses the admin client (not
      `serverCached`) so it doesn't join the Next data cache. If moved behind the
      proxy for images, the row read can be cached + `revalidateTag` on new inserts.
- [ ] **Trim `select` columns** in hot reads to only what's rendered.

### 🐞 KNOWN BUGS [detail §2]
- [ ] BUG-1 — preview save/email >10 MB body (downscale before server action)
- [ ] BUG-2 — no server-side collector for `full` batches (cron / My-Headshots collect)
- [ ] BUG-3 — "Generation Completed" state lost on navigation
- [ ] BUG-4 — no 429 retry + no global rate limiter [detail §5; tiers OK though]

### 🧹 PROD CLEANUP
- [ ] Turn OFF `NEXT_PUBLIC_ENABLE_MODEL_PICKER` once a model is chosen.
- [ ] Remove `TEST MODE` Stripe / testing artifacts.
- [ ] Ensure Apple Pay is enabled in the embedded Stripe checkout (iOS one-tap).

---

## 9. How to send a batch to Google Gemini "Nano Banana" (reference)
Model: `gemini-2.5-flash-image` ("nano banana"). All of this is implemented in
`src/lib/gemini-image.ts` and validated live 2026-07-08. The Gemini Batch API is a
**4-step, file-based** flow (NOT a single request like the sync API).

**Constants**
- `GENAI_API   = https://generativelanguage.googleapis.com`
- `UPLOAD_API  = https://generativelanguage.googleapis.com/upload/v1beta/files`
- Model env `GEMINI_IMAGE_MODEL` (default `gemini-2.5-flash-image`)
- Aspect env `GEMINI_IMAGE_ASPECT` (default `4:5` — natively supported, unlike OpenAI)
- Auth: `?key=<GEMINI_API_KEY>` on every call. Needs a **billed** key (Tier 1+).

### Step 1 — Build the input JSONL (one line per image request)
`buildParts()` + `imageGenerationConfig()`. Each line:
```json
{"key":"<customId>","request":{
  "contents":[{"role":"user","parts":[
    {"text":"<prompt text>"},
    {"inline_data":{"mime_type":"image/jpeg","data":"<base64 selfie>"}}
    // ...one inline_data part per reference selfie (all 3)
  ]}],
  "generationConfig":{"responseModalities":["IMAGE"],"imageConfig":{"aspectRatio":"4:5"}}
}}
```
- `key` = your `customId` (we use `"<index>::<promptfile>"`) — echoed back in output.
- References go as **base64 `inline_data`** (snake_case in the request). **HEIC is NOT
  allowed** — convert to JPEG/PNG first (see §7a).

### Step 2 — Upload the JSONL via resumable upload  (`uploadBatchFile`)
Two requests to `UPLOAD_API`:
1. **Start** — POST with headers `X-Goog-Upload-Protocol: resumable`,
   `X-Goog-Upload-Command: start`, `X-Goog-Upload-Header-Content-Length: <bytes>`,
   `X-Goog-Upload-Header-Content-Type: application/jsonl`; body
   `{"file":{"display_name":"..."}}`. The **upload URL comes back in the
   `X-Goog-Upload-URL` response header.**
2. **Upload+finalize** — POST that URL with `X-Goog-Upload-Offset: 0`,
   `X-Goog-Upload-Command: upload, finalize`, body = the raw JSONL.
   Response JSON → `file.name` (e.g. `files/xxxx`). Keep it.

### Step 3 — Create the batch  (`submitGeminiBatch`)
```
POST {GENAI_API}/v1beta/models/{model}:batchGenerateContent?key=...
body: {"batch":{"display_name":"headshot-batch","input_config":{"file_name":"files/xxxx"}}}
```
Response → **`name`** = the operation/batch id, e.g. `batches/abc123`
(**can contain a `/`** — keep it intact). We wrap it as marker
**`gemini-batch-<name>`** so `collect` knows the provider (see `image-provider.ts`).

### Step 4a — Poll status  (`retrieveGeminiBatch`)
```
GET {GENAI_API}/v1beta/{name}?key=...
```
Response (verified shape):
```json
{"name":"batches/…","done":true,
 "metadata":{"state":"BATCH_STATE_SUCCEEDED",
   "batchStats":{"requestCount":"100","successfulRequestCount":"100"},
   "output":{"responsesFile":"files/batch-…"}},
 "response":{"responsesFile":"files/batch-…"}}
```
- Map `metadata.state`: `…SUCCEEDED`→completed, `…FAILED/EXPIRED/CANCELLED`→failed,
  else pending. (`mapGeminiState`)
- **Output file id** = `response.responsesFile` (fallback `metadata.output.responsesFile`).

### Step 4b — Download + parse output  (`streamGeminiBatchResults`)
```
GET {GENAI_API}/v1beta/{responsesFile}:download?alt=media&key=...
```
- **Issues a 302 redirect** to the actual bytes — `fetch` follows it automatically
  (curl needs `-L`). Don't treat the redirect as an error.
- Body is **JSONL, one line per result** (each line ~2–3 MB of base64 → a 100-image
  file is ~280 MB). **STREAM it** line-by-line — never `await res.text()` the whole
  thing (OOM). Output line shape (verified):
```json
{"response":{"candidates":[{"content":{"parts":[
   {"inlineData":{"mimeType":"image/png","data":"<base64>"}}],"role":"model"},
   "finishReason":"STOP","index":0}]},
 "key":"<customId>"}
```
- Extract `response.candidates[0].content.parts[].inlineData.data` (camelCase in the
  **output**, snake_case in the **input** — Google is inconsistent), and `key`.

### Gotchas
- **Timings:** 100 images ≈ 3–6 min (batch parallelizes heavily). Much faster than
  OpenAI batch (100 ≈ 18 min).
- **Rate limits are per Google Cloud PROJECT, not per key** — key rotation doesn't
  help (see §5).
- **No UI** to browse batches — list via `GET /v1beta/batches?key=...`.
- **Batch is atomic** — no partial results before completion (can't stream images
  as they generate; that's the sync API's job).
- Marker round-trips through the client in `localStorage` and back to `collect`;
  `parseBatchMarker` splits `gemini-batch-<name>` → provider + real id.

_(OpenAI batch equivalent lives in `src/lib/openai-image.ts` — submit via
`/v1/batches` with a JSONL of `/v1/images/edits` requests; `streamBatchResults`
streams the output file the same way.)_

---

## 10. QR "upload from your phone" (desktop) — how it works + best-practice fixes
Flow today (`upload-step.tsx` + `api/mobile-upload/[token]`): desktop mints a random
token → builds `/m/<token>` → shows a QR → phone POSTs photos → stored in private
`mobile-uploads` bucket under `<token>/` → desktop **polls** GET, ingests, DELETEs.

### 🔴 Fix first — QR is generated by a 3rd-party API
`upload-step.tsx:336` builds the QR via **`https://api.qrserver.com/...`**. Problems:
- **Privacy:** the capability URL (`/m/<token>`) is the ONLY auth — sending it to an
  external service leaks the session token to a third party.
- **Reliability/latency:** external dependency can rate-limit / go down / lag.
- **Fix:** generate the QR **locally** with `qrcode.react` (`<QRCodeSVG value=… />`)
  or the `qrcode` npm lib. Pure in-browser SVG, instant, private, zero external calls.
  This is the single most important change.

### 🟠 Upgrades (nice-to-have, in order)
- **Realtime instead of polling.** Desktop currently polls GET every N s (laggy,
  wasteful). Use **Supabase Realtime** (subscribe to the bucket/table) or **SSE** so
  photos appear on the desktop the instant the phone uploads. Keep polling as fallback.
- **Connection/status UX.** Show "Waiting for phone… → Phone connected → 2 photos
  received" + live thumbnails as they arrive, so the user trusts the link worked.
- **Token hardening.** Add a **TTL/expiry** (e.g. 15 min) and a **rate limit** on the
  POST endpoint — anyone with the token can upload (capability URL). Already
  single-use-ish (deletes after ingest); add expiry + abuse guard.
- **Direct-to-storage (scale).** Instead of relaying bytes through the route, mint a
  signed upload URL so the phone uploads straight to storage. Minor for 3 small photos.
- **Mobile page (`/m/<token>`) UX.** Ensure camera capture (`<input capture>`),
  multi-select, HEIC handling (§7a), and clear per-photo success feedback.

### Best-practice summary
Client-side QR (privacy) + realtime relay (speed) + status UI (trust) + token TTL
(security). The #1 action is dropping `api.qrserver.com` for a local QR lib.

### Researched recommendation (2026-07-09) — build on Supabase, no 3rd-party API
- **No turnkey "QR → photos on desktop" API exists.** Uploadcare/Filestack/Uppy are
  upload SDKs (camera, multi-source, CDN) but the cross-device QR handoff is always
  custom (which is why we already have it). Don't buy one for "3 selfies from phone"
  — overkill + per-upload cost + a third party. Only consider if we ever want
  multi-source import (Drive/Dropbox/Instagram) or heavy processing.
- **Industry pattern** (WhatsApp Web, "continue on phone"): QR encodes a session/room
  id → phone + desktop join the same room → server relays over **WebSocket** (not
  polling). Real-time push beats polling on latency + load.
- **NOT WebRTC/P2P:** our photos must reach the server anyway (for the batch), so P2P
  phone→desktop-browser gives no benefit — you'd re-upload.
- **Best fit = our existing Supabase**, zero new infra:
  1. Desktop: token → **local QR** (`qrcode.react`).
  2. Phone `/m/<token>`: get **`createSignedUploadUrl`** → upload **directly to
     storage** (chunked/resumable, bypasses route body limit).
  3. Desktop: **subscribe to Supabase Realtime** (WebSocket) on that token → photos
     appear instantly (replaces the GET poll loop).
  4. Desktop pulls from storage → ingest → delete.
- Transport ranking: Supabase Realtime (WebSocket, already ours) > SSE > polling
  (current) ; WebRTC not applicable.
