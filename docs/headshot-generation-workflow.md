# Generating AI Headshots — Detailed Workflow

> **⚠️ Backend updated — generation is now OpenAI, not Gemini.** Headshot
> generation moved from `gemini-2.5-flash-image` to OpenAI's image API
> (`gpt-image-2` by default, `/v1/images/edits`) in **`src/lib/openai-image.ts`**.
> The pipeline **shape** described below (prompt selection → hair injection →
> per-combo prompt fallback → `sharp` 4:5 normalize) is unchanged — only the
> model call differs. Concrete deltas to keep in mind while reading:
> - **Preview** (`/api/generate/preview`) is still **synchronous**, but the
>   Gemini "response modalities" tiers are gone. Tiers are now strict → strict →
>   **softened prompt**; a hard moderation refusal short-circuits them. gpt-image
>   returns a 2:3 frame (1024×1536) that `sharp` crops to 4:5 (1024×1280).
> - **Paid `onetime`** (`/api/generate/onetime`) no longer generates inline — it
>   submits an OpenAI **Batch API** job (async, completion window up to 24h) and
>   **`/api/generate/onetime/collect`** ingests the results once the batch
>   completes (run by `/api/cron`, or `POST` from the client to pull sooner).
> - **Env:** generation needs **`OPENAI_API_KEY`** (`OPENAI_IMAGE_MODEL`,
>   `OPENAI_IMAGE_SIZE`, `OPENAI_IMAGE_QUALITY`, `OPENAI_PREVIEW_QUALITY` are
>   optional overrides). `GEMINI_API_KEY` now powers **photo validation only**.
> Where the text below says "Gemini", read "OpenAI gpt-image"; where it says the
> preview returns a 4:5 frame directly, note the model returns 2:3 and we crop.

This document explains **how AI headshots are generated** in the onboarding flow,
end to end: where generation is triggered, how the request is built, the full
server pipeline (prompt selection → hair-attribute injection → concurrent
generation → 4:5 output), the async/concurrency model, caching, and what happens
to the images afterward.

- **Generation API:** [`src/app/api/generate/preview/route.ts`](../src/app/api/generate/preview/route.ts)
- **Gemini client:** [`src/lib/gemini-image.ts`](../src/lib/gemini-image.ts)
- **Prompt loader/builder:** [`src/lib/headshot-prompts.ts`](../src/lib/headshot-prompts.ts)
- **Triggered from:** [`preview-step.tsx`](../src/components/generate/preview-step.tsx) and [`unlock-step.tsx`](../src/components/generate/unlock-step.tsx)

> Companion docs: [onboarding-workflow.md](./onboarding-workflow.md) (the full wizard)
> and [generated-headshot-prompts.md](./generated-headshot-prompts.md) (the prompt files).

---

## 1. Where generation fits in the onboarding flow

```
gender → hair-color → hair-type → hair-length → attire → background → upload → preview → unlock → checkout → payment-success
                                                                                  │          │
                                                                                  └── generation happens here ──┘
                                                                         (client POSTs to /api/generate/preview,
                                                                          one headshot per attire×background combo)
```

- The user's **selfies live in IndexedDB** (the `headshot-images` DB); their
  **selections** (gender, hair color/type/length, attire[], background[]) live in
  the Zustand store ([`form-store.ts`](../src/store/form-store.ts)).
- The **upload step is capped at 3 photos** (`MAX_UPLOADED_IMAGES = 3`,
  `MIN_ACCEPTED_IMAGES = 3`); the device picker also refuses more than 3 per
  selection (`DEVICE_UPLOAD_LIMIT = 3`). "Create Your Headshots" activates once 3
  photos are accepted.
- The preview/unlock steps send the selections + references to the generation API
  and cache the resulting headshots back into IndexedDB.

---

## 2. Is it async or sync? — Async + concurrent

Generation is **fully asynchronous** (Promise-based, non-blocking I/O) and runs a
**worker pool with a concurrency cap of 3**, so multiple headshots generate in
parallel.

```ts
const CONCURRENCY = 3;
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
```

| Level | Behavior |
|-------|----------|
| Across combos (the N images) | **Parallel** — up to 3 at a time via the worker pool |
| Per-combo prompt fallback (`_001 → _002 → _003`) | **Sequential** (next prompt only if previous fails) |
| Per-attempt tier escalation (IMAGE → TEXT+IMAGE → softened) | **Sequential** (escalate only on failure) |
| Each Gemini HTTP call | `await`ed — the worker yields while waiting |

**Timing example (2 attires × 3 backgrounds = 6 images):** ~19s with the pool of 3
(≈2 rounds × ~9.5s). Synchronously it would be ~57s. Raising `CONCURRENCY` is the
speed lever, at the cost of more Gemini rate-limit (429) risk.

---

## 3. Client-side preparation (before the request)

In the preview/unlock step effects:

1. Build a **`selectionKey`** from the selections + upload count. If
   `formData.generatedPreviews` already match this key, **reuse the cached images**
   from IndexedDB and skip generation entirely.
2. Otherwise, for each uploaded selfie:
   - Load the `File` from IndexedDB.
   - **Downscale** it to a data URL via `fileToReferenceDataUrl` (max 768px,
     JPEG q0.85) to keep the request body small.
3. POST to `/api/generate/preview`, **including the onboarding hair fields**:
   ```jsonc
   {
     "gender": "woman",
     "attire": ["business-casual", "business-professional"],
     "background": ["office", "studio", "city"],
     "images": ["data:image/jpeg;base64,…", ...],   // reference selfies (max 3)
     "hairColor": "blonde",
     "hairType": "wavy",
     "hairLength": "long"
   }
   ```

---

## 4. The server pipeline (step by step)

`export const maxDuration = 300;` — long-running route. Constants:
`MAX_REFERENCES = 10`, `CONCURRENCY = 3`, `ASPECT_RATIO = "4:5"`,
`OUTPUT_WIDTH = 1024`, `OUTPUT_HEIGHT = 1280`, `MAX_PROMPTS_PER_COMBO = 3`.

### 4.1 Parse & validate the request
- Reads `gender`, `attire[]`, `background[]`, `images[]`, and
  `hairColor`/`hairType`/`hairLength`.
- Builds a `HairSelection` (`{ gender, color, type, length }`).
- Rejects with **400** if no reference photos.
- Parses each reference (`data:` URL → `{ mimeType, data }`), capped at
  `MAX_REFERENCES` (10).

### 4.2 Select prompts for the selections
`selectPrompts(gender, { attire, background })`:
- Maps gender → folder (`female`/`male`).
- Loads only the JSON prompt files whose **attire token** (filename index 2) and
  **background token** (index 3) match the selections.
- If nothing matches, falls back to all prompts for the gender; if still none →
  **400** "No prompts found".

### 4.3 Group prompts into combos
Prompts are grouped by `"<attire>|<background>"`. The selected dimensions form the
combo list **in `attire → background` order** (outer loop attire, inner background):

```
business-casual|office, business-casual|studio, business-casual|city,
business-professional|office, business-professional|studio, business-professional|city
```

### 4.4 Build one job per combo (with prompt fallbacks)
Each job carries up to `MAX_PROMPTS_PER_COMBO` (3) candidate prompts for that combo
(`_001`, `_002`, `_003`) and a reference image (round-robin across uploaded photos):

```ts
type Job = { label: string; prompts: HeadshotPrompt[]; ref: ReferenceImage };
```

> **# of images generated = # of combos = (#attire) × (#background).**
> e.g. 2 × 3 = **6 headshots** (1 per combo). The **3 uploaded photos** are the
> identity references, reused round-robin across combos — they do **not** change
> the number of images.

### 4.5 Run the concurrent worker pool
- A shared `queue` holds all jobs; `results[]` is pre-allocated (null per combo).
- **3 workers** run via `Promise.all`. Each worker loops: `queue.shift()` →
  `await generateForCombo(job)` → store at `results[index]` → repeat.
- Per-combo failures are caught (logged, counted) so one bad combo never aborts
  the others.

### 4.6 `generateForCombo` — per-combo prompt fallback + 4:5 normalize
For each candidate prompt in order:
1. `generateOne(ref, prompt.data)` → a generated image.
2. **Normalize to an exact 1024×1280 (4:5) frame** with sharp
   (`fit: "cover", position: "top"`), falling back to the raw image if resize fails.
3. Return on the first success; otherwise try the next prompt. If all fail → throw.

### 4.7 `generateOne` — tiered escalation per attempt
Tries 3 tiers in order (stops at first success), varying the request because a
reference can make the model silently decline (`IMAGE_OTHER`). **Every tier passes
`aspectRatio: "4:5"`:**

| Tier | Prompt | Modalities |
|------|--------|------------|
| 1 | strict | `["IMAGE"]` |
| 2 | strict | `["TEXT","IMAGE"]` |
| 3 | **softened** | `["TEXT","IMAGE"]` |

Both the strict and softened prompt text are built with the user's hair selection
(`promptToText(data, { hair })` / `{ soften: true, hair }`) — see §5.

### 4.8 The Gemini image call
`generateImageWithGemini(references, promptText, opts)` POSTs to:
```
https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent
```
with:
- `contents`: the prompt text + inline reference image(s).
- `generationConfig.responseModalities`: the tier's modalities.
- **`generationConfig.imageConfig.aspectRatio: "4:5"`** → the model composes for a
  **4:5 vertical frame** with headroom (so the head isn't cropped — see §7).
- `safetySettings`: all categories `BLOCK_NONE` (headshots are benign; defaults can
  intermittently suppress an image).

It returns the first inline image part, or throws with diagnostics
(`finishReason`, `promptFeedback`, `safetyRatings`) if none.

### 4.9 Assemble the response
- `chosen` = all non-null results.
- If **zero** succeeded, classify the failure:
  - mostly bare `IMAGE_OTHER` → **422 `PHOTOS_DECLINED`** ("use clearer photos").
  - otherwise → **502 `GENERATION_FAILED`** ("try again").
- Logs the exact prompt files used, then returns:
  ```jsonc
  { "images": ["data:image/png;base64,…", ...], "prompts": ["..._001.json", ...] }
  ```
  `images[i]` ↔ `prompts[i]` (same order).

---

## 5. Prompt building & hair-attribute injection

`promptToText(data, { soften?, hair })` in
[`headshot-prompts.ts`](../src/lib/headshot-prompts.ts) turns a structured prompt
JSON into the single instruction string sent to Gemini:

1. An **identity header** (strict or softened) telling the model to preserve the
   person from the reference photo(s).
2. The JSON's string/array fields in fixed order:
   `subject, attire, grooming, pose, expression, location, lighting, style,
   color_grade, composition, mood, quality, aspect_ratio`.
3. **Hair attributes injected immediately after `grooming`** from the user's
   onboarding selection, built by `buildHairAttribute(hair)`:

   ```
   Grooming: polished professional editorial finish…
   Hair Color: blonde
   Hair Type: wavy
   Hair Length: long
   Pose: …
   ```

   Conceptually this is the JSON block (arrays, like `mood`):
   ```jsonc
   "hair-color":  ["blonde"],
   "hair-type":   ["wavy"],
   "hair-length": ["long"]
   ```
   - Built **per-user at runtime** — the base prompt JSON files are never edited.
   - **Gender-aware** — gender picks the `male`/`female` prompt folder, and the
     values carry gender-specific slugs (e.g. `buzz cut` male / `pixie cut` female),
     normalized to plain words.
   - **`bald`** collapses to `hair-length: ["bald"]` only (color/type are cleared).
4. A **framing guardrail** — "4:5 vertical head-and-shoulders portrait; show the
   ENTIRE head with headroom; do not crop the top of the head."
5. A final "output only the photograph, no text/watermark/border" line.

### Prompt → image mapping
- Filenames: `professional_<gender>_<attire>_<background>_<NNN>.json`.
- One image per combo, using `_001` first (then `_002`/`_003` on failure).
- The authoritative per-run mapping is the response's `prompts[]` array + the
  `[preview] generated N image(s) … from prompts:` server log.
- Full details: [generated-headshot-prompts.md](./generated-headshot-prompts.md).

---

## 6. Which model generates the images

- **Image model:** `gemini-2.5-flash-image` (Google Generative Language REST API),
  overridable via `GEMINI_IMAGE_MODEL`. Called directly with `GEMINI_API_KEY`.
- **Text validation model (separate):** `gemini-2.5-flash` is used only to *validate*
  uploaded photos in [`upload-actions.ts`](../src/actions/upload-actions.ts) — not
  for generating headshots.
- The Replicate flux/LoRA training constants in `constants.ts` belong to the
  original paid backend and are **not** used by this no-backend preview pipeline.

---

## 7. 4:5 vertical output (the head-cropping fix)

Originally, non-square Gemini output was squared with `position: "attention"`, which
trimmed the headroom and **clipped the top of the head**. It was first fixed with a
square 1:1 frame; the output is now a **4:5 vertical portrait**, which gives even
more vertical headroom. The protection is threefold:

1. **Requesting a 4:5 frame from Gemini** (`imageConfig.aspectRatio: "4:5"`) so the
   model composes head-and-shoulders with headroom and returns a true 1024×1280 —
   the post-crop becomes a near no-op.
2. **Prompt framing guardrails** — "4:5 vertical portrait; show the ENTIRE head with
   headroom; do not crop the top of the head."
3. **Safety-net crop biased to the top** (`position: "top"`) if a differently-shaped
   frame ever slips through, so the head is kept rather than clipped.

---

## 8. Caching & persistence

- **Generation cache:** if `generatedPreviewsKey === selectionKey`, the previously
  generated images are reused from IndexedDB — no regeneration unless the
  selection signature (gender / hair / attire / background / upload-count) changes.
- **Storage:** each returned image is turned into a `File`, stored in IndexedDB
  under a `gen-…` id, and the ids saved to `formData.generatedPreviews`.
- These same images are later shown **watermarked** (preview), then **without
  watermark** after payment, and bundled into the **download ZIP** / **email**.

---

## 9. After generation

| Stage | What happens to the images |
|-------|----------------------------|
| Preview reveal | Shown with a tiled **"HEADSHOT.AI" watermark** overlay, behind a soft "Continue with Google + timer" gate that auto-reveals when generation finishes |
| Unlock showcase | Used in the right-side scrolling marquee |
| Checkout panel | Shown in the marketing gallery (user's own headshots only) |
| Payment success | Shown **without watermark**; downloadable as a **ZIP** named after the user (`<Name>-headshots/<Name>_headshot_N.png`); auto/manual **emailed** as attachments; best-effort **saved to Supabase** for the dashboard |

---

## 10. Failure handling & resilience

- **`IMAGE_OTHER`** (transient model decline): handled by the tiered escalation +
  per-combo prompt fallback + over-provisioning. A combo only fails if all its
  prompts × all tiers fail.
- **No early-stop:** one failing combo never aborts the rest (each worker catches
  its own errors).
- **`PHOTOS_DECLINED` (422)** vs **`GENERATION_FAILED` (502)**: the client shows
  "use different photos" vs "try again" accordingly.
- **Resize failure:** falls back to the raw generated image (never loses a success).
- **Vercel note:** the route declares `maxDuration = 300`, but on the **Hobby plan
  the function cap is 60s** — very large selections can time out there. Upgrade to
  Pro or select fewer combos.

---

## 11. Configuration reference

| Constant / setting | Value | Where | Meaning |
|--------------------|-------|-------|---------|
| `MAX_UPLOADED_IMAGES` | 3 | constants | Hard cap of uploaded photos |
| `MIN_ACCEPTED_IMAGES` | 3 | constants | Photos required to continue |
| `DEVICE_UPLOAD_LIMIT` | 3 | upload-step | Max photos per device picker selection |
| `MAX_REFERENCES` | 10 | route | Max uploaded selfies used as references |
| `CONCURRENCY` | 3 | route | Parallel generations |
| `ASPECT_RATIO` | `4:5` | route | Requested/normalized frame |
| `OUTPUT_WIDTH` × `OUTPUT_HEIGHT` | 1024 × 1280 | route | 4:5 output px |
| `MAX_PROMPTS_PER_COMBO` | 3 | route | Prompt fallbacks per combo |
| `maxDuration` | 300 | route | Server time budget (capped to plan limit) |
| Image model | `gemini-2.5-flash-image` | gemini-image | Generation model |
| `aspectRatio` | `4:5` | gemini-image | Vertical portrait framing |
| `safetySettings` | `BLOCK_NONE` | gemini-image | Avoid benign suppression |
| Reference downscale | 768px / q0.85 | preview/unlock step | Smaller request body |

### Environment
| Var | Purpose |
|-----|---------|
| `GEMINI_API_KEY` | **Required** — image generation |
| `GEMINI_IMAGE_MODEL` | Optional model override (default `gemini-2.5-flash-image`) |

> Generation needs **only `GEMINI_API_KEY`** — no Supabase/Stripe required to
> produce the headshots themselves.

---

## 12. End-to-end summary

```
selfies (IndexedDB, max 3) + selections (gender, hair color/type/length, attire[], background[])
        │
        ▼  client downscales references, POST /api/generate/preview (+ hair fields)
selectPrompts → group by attire×background combo → 1 job/combo (3 prompt fallbacks)
        │
        ▼  async worker pool (3 parallel)
generateForCombo → generateOne (3 tiers)
        │           promptToText injects hair-color/hair-type/hair-length after grooming
        ▼
Gemini (gemini-2.5-flash-image, aspectRatio 4:5, BLOCK_NONE)
        │
        ▼  sharp normalize → exact 1024×1280 (4:5, top-biased safety crop)
{ images[], prompts[] }  ←  aligned 1:1
        │
        ▼  client stores in IndexedDB (cached by selectionKey)
watermarked preview → unlock → checkout → payment-success (download ZIP / email / save)
```

| File | Role |
|------|------|
| `src/app/api/generate/preview/route.ts` | Orchestrates the whole generation pipeline |
| `src/lib/gemini-image.ts` | Calls the Gemini image model (4:5, safety, tiers) |
| `src/lib/headshot-prompts.ts` | Loads/filters prompt JSON, builds instruction text + injects hair attributes |
| `src/components/generate/upload-step.tsx` | Collects up to 3 reference photos |
| `src/components/generate/preview-step.tsx` | Triggers generation, shows watermarked reveal |
| `src/components/generate/unlock-step.tsx` | Triggers/caches generation, showcase |
| `src/components/generate/payment-success-step.tsx` | Download ZIP / email / save |
```
