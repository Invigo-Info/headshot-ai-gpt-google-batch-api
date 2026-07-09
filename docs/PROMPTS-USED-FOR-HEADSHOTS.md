# Which prompts are used for the generated headshots

_Written 2026-07-09. Explains exactly which prompt files drive the headshots the
wizard generates, how one is selected per image, and how the final instruction sent
to the image model is assembled._

> **First, the mobile-upload question:** photos uploaded from the phone are **only
> the reference selfies** (identity input). They do **not** change which prompt is
> used. The prompt is chosen entirely by the user's **gender + attire + background**
> selections. A headshot generated from a mobile upload uses the **exact same prompt
> library** as one generated from a desktop upload.

---

## 1. Where the prompts live
```
public/assets/prompts/
  ├─ male/    professional_male_<attire>_<background>_<NNN>.json     (150 files)
  └─ female/  professional_female_<attire>_<background>_<NNN>.json   (150 files)
```
- **300 files total** = 2 genders × **3 attires** × **5 backgrounds** × **10
  variations** (`001`–`010`).
- The filename encodes the combo. `professional_female_business-professional_office_001.json`
  → gender `female`, attire `business-professional`, background `office`, variation `001`.
- A bundled `public/assets/prompts/_index.json` (built at prebuild/predev by
  `scripts/build-prompts-index.mjs`) is loaded once and memoized so generation
  doesn't re-read 300 files per request. It's just a fast copy of the same JSON.
- ⚠️ `public/assets/=====prompts=backup/` is an **inactive** backup — not used.

### The dimensions (what the user picks)
| Dimension | Values |
|---|---|
| **Attire** | `business-casual`, `business-professional`, `smart-casual` |
| **Background** | `city`, `nature`, `office`, `studio`, `wall-and-bricks` |
| **Variation** | `001`–`010` (10 per attire×background combo) |

So each gender has **3 × 5 = 15 combos**, each with **10 variations**.

---

## 2. How a prompt is selected for each image
Code: `selectPrompts()` in [src/lib/headshot-prompts.ts](../src/lib/headshot-prompts.ts),
then combo-grouping in each generation route.

1. **Filter** the gender's prompts to the user's chosen `attire[]` × `background[]`
   (`selectPrompts`). If nothing matches, it falls back to *all* prompts for the
   gender so an image is always produced.
2. **Group** the matches by `attire|background` combo so **every selected combo is
   represented** (the alphabetically-first combo can't dominate).
3. **Assign prompts to images:**
   - **Preview** ([api/generate/preview](../src/app/api/generate/preview/route.ts)):
     aims for **12 images** (`TARGET_TOTAL_IMAGES`). Combos are cycled round-robin;
     each time a combo repeats it advances to the next variation
     (`_001 → _002 → _003 …`) so repeats aren't identical. Each job also carries up
     to 3 candidate prompts as fallbacks (`_001 → _002 → _003`) if the first is
     refused.
   - **Paid** ([api/generate/full](../src/app/api/generate/full/route.ts) /
     `onetime`): builds the full plan count (e.g. 40 / 100 / 150) by cycling the
     matched prompts round-robin: `prompts[i % prompts.length]`.

**Example — user picks `business-professional` + `smart-casual` attire and `office`
+ `studio` backgrounds:** 4 combos are eligible —
`business-professional|office`, `business-professional|studio`,
`smart-casual|office`, `smart-casual|studio`. The 12 preview images cycle those 4
combos (≈3 variations each): `_001, _001, _001, _001, _002, _002, …`.

---

## 3. How the final text prompt is assembled
Code: `promptToText()` in [src/lib/headshot-prompts.ts](../src/lib/headshot-prompts.ts).
The JSON template is **never edited on disk**; the instruction is assembled per user
at request time:

1. **Identity header** (strict tier): "Generate ONE photorealistic professional
   headshot of the exact person shown in the reference photo(s). Preserve their
   identity precisely: same face shape, skin tone, eye shape and color, nose, lips,
   jawline, hair, and any distinguishing features…" (A **softened** tier is used as
   a retry if the model declines the strict one.)
2. **Hair RESTYLE directive** — only if the user chose hair in the hair steps (see §4).
3. **Structured fields** from the JSON, in this fixed order: `subject`, `attire`,
   `grooming`, *(injected hair here)*, `pose`, `expression`, `location`, `lighting`,
   `style`, `color_grade`, `composition`, `mood`, `quality`, `aspect_ratio`, then
   `camera`.
4. **Framing guardrail** — forces a 4:5 head-and-shoulders crop with headroom so the
   top of the head isn't cut off.
5. **Hair-precedence catch-all** (only if hair chosen) + a final "Output only the
   final photograph. No text, captions, watermark, logo, or border."

All outputs are then normalized/cropped to **4:5 (1024×1280)** by `sharp`.

---

## 4. Hair injection (from the hair-color / hair-type / hair-length steps)
Code: `buildHairAttribute()` / `mergeHairIntoPrompt()`.

- The user's hair choices are inserted as real JSON keys (`hair-color`, `hair-type`,
  `hair-length`) **immediately after `grooming`**, and an explicit **"HAIR —
  INTENTIONAL RESTYLE (overrides the reference photo)"** line is added up front.
- Because gpt-image-2 clings to the reference photo's hair, the assembler also
  **strips** the template's "match the reference hair" wording when a restyle is
  requested, and appends a "HAIR PRECEDENCE" line so the chosen style wins.
- `bald` is length-only (no colour/type). If the user picks no hair, the template's
  "preserve the reference hair" wording is kept instead.

---

## 5. Example prompt templates (verbatim on disk)

### 5a. Female · business-professional · office · variation 001
`public/assets/prompts/female/professional_female_business-professional_office_001.json`
```json
{
  "subject": "The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears, hair length, hair type, hair texture, and hair color. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.",
  "attire": "dark navy bespoke wool tailored pantsuit over a crisp white silk blouse with a refined formal collar, refined fit and silhouette in a register suitable for professional profile editorial photography",
  "grooming": "polished professional editorial finish over the reference look — flyaways smoothed, natural hair definition retained, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.",
  "pose": "body angled 20 degrees camera-right … (Hurley turtle technique + squinch) … framed half-body crop from the upper hip up, eye-level camera",
  "expression": "refined warm closed-mouth slight smile … trustworthy",
  "location": "a softly blurred luxury executive office with layered architectural depth …",
  "lighting": "natural daylight from a large window at camera-front-left, soft and diffused …",
  "camera": { "body": "Canon EOS R5", "lens": "35mm f/1.8", "aperture": "f/2.8 — both eyes tack sharp …" },
  "style": "candid on-location professional photograph taken in a real working office …",
  "color_grade": "neutral on-location professional palette … 5500K …",
  "composition": "professional half-body crop from the upper hip up … f/2.8 …",
  "mood": ["professional","female","office","business-professional","credible","trustworthy","authentic"],
  "quality": "ultra high resolution, professional editorial quality, tack-sharp focus on both eyes …",
  "aspect_ratio": "4:5"
}
```

### 5b. Male · smart-casual · studio · variation 001
`public/assets/prompts/male/professional_male_smart-casual_studio_001.json`
```json
{
  "subject": "The person from the uploaded reference photograph. Match the reference exactly … distinguishing feature from the reference. Render real skin with visible pores …",
  "attire": "navy V-neck sweater layered over a crisp light blue dress shirt, refined fit and silhouette …",
  "grooming": "polished professional editorial finish over the reference look — flyaways smoothed … (clean shave or neatly trimmed beard preserved exactly as shown in the reference) …",
  "pose": "body angled 20 degrees camera-right … framed bust-crop from the upper chest up, eye-level camera",
  "expression": "refined warm closed-mouth slight smile … trustworthy",
  "location": "professional photography studio with a Soft Gradient Grey seamless studio backdrop",
  "lighting": "soft directional natural light from camera-front-left at 45 degrees … 2.5 to 1 ratio … rim …",
  "camera": { "body": "Canon EOS R5", "lens": "85mm f/1.4", "aperture": "f/2.2 — both eyes tack sharp …" },
  "style": "professional directory-credible studio editorial register … smart-casual …",
  "color_grade": "refined neutral directory-credible palette … 5500K …",
  "composition": "professional tight bust crop from the upper chest up … face fills 60 to 70 percent of frame …",
  "mood": ["professional","male","studio","smart-casual","credible","trustworthy","authentic"],
  "quality": "ultra high resolution, professional editorial quality …",
  "aspect_ratio": "4:5"
}
```
_(Fields above are elided with `…` for readability; the on-disk files are the full
text. All 300 files share this exact schema — only `attire`, `location`,
`lighting`, `camera`, `composition`, and `mood` change per combo/variation.)_

---

## 6. The fully-assembled instruction actually sent to the model
For 5a **with no hair restyle selected**, `promptToText()` produces (verbatim shape):
```
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, hair, and any distinguishing features. Do not beautify or alter their identity.
Subject: The person from the uploaded reference photograph. Match the reference exactly …
Attire: dark navy bespoke wool tailored pantsuit over a crisp white silk blouse …
Grooming: polished professional editorial finish over the reference look …
Pose: body angled 20 degrees camera-right …
Expression: refined warm closed-mouth slight smile …
Location: a softly blurred luxury executive office …
Lighting: natural daylight from a large window at camera-front-left …
Style: candid on-location professional photograph …
Color Grade: neutral on-location professional palette …
Composition: professional half-body crop from the upper hip up …
Mood: professional, female, office, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality …
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp …
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head … Do NOT crop or cut off the top of the head …
Output only the final photograph. No text, captions, watermark, logo, or border.
```
If the user **did** pick hair (e.g. auburn / wavy / shoulder-length), two extra
blocks appear: a `HAIR — INTENTIONAL RESTYLE …` line right after the identity
header, `Hair Color / Hair Type / Hair Length` lines after `Grooming`, and a
`HAIR PRECEDENCE …` line before the final output line — and the "match the
reference hair" wording is stripped from `Subject`/`Grooming`.

---

## 7. How to find the EXACT prompt used for a specific generated image
- **Preview:** the route logs the assembled prompt JSON of the first job —
  `[preview] assembled prompt JSON for <file> (hair injected after grooming): …`
  (see [preview route](../src/app/api/generate/preview/route.ts) ~L213). Hair
  attributes are logged separately: `[preview] hair attributes injected after grooming: …`.
- **Paid batch:** each batch request's `customId` is **`${i}::${p.file}`**
  ([full route](../src/app/api/generate/full/route.ts) ~L120), so the **prompt
  filename is stamped into every image's id**. The collect route can map each
  output image back to the exact `professional_<gender>_<attire>_<background>_NNN.json`
  it came from. That is the definitive record of which prompt produced which
  headshot.

**So, to answer "which prompts were used for the just-generated set":** it's the
subset of `professional_<gender>_<attire>_<background>_NNN.json` files matching the
selected gender/attire/background, cycled across the image count — and the precise
per-image file is recoverable from the batch `customId` (paid) or the server log
(preview).

---

## 8. Related docs
- `docs/headshot-generation-workflow.md` — the server generation pipeline.
- `docs/generated-headshot-prompts.md` — the prompt JSON files.
- `All Packs JSON Prompts/_ANALYSIS-AND-HANDOFF.md` — the larger (Gemini) prompt
  library curation work (a separate, much bigger library; this doc covers the
  **live wizard's** 300-file set).
