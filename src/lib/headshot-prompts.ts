import fs from "fs/promises";
import path from "path";

// Headshot prompt JSON files live under public/assets/prompts/<gender>/.
// Each file is a structured prompt object (subject, attire, pose, lighting…).
// We read them at request time on the server and turn them into a single
// natural-language instruction for Gemini image generation.

export type GenderFolder = "male" | "female";

export interface HeadshotPrompt {
  /** Source filename, e.g. professional_female_business-casual_office_001.json */
  file: string;
  /** Parsed JSON prompt object. */
  data: Record<string, unknown>;
}

const PROMPTS_DIR = path.join(process.cwd(), "public", "assets", "prompts");
const INDEX_FILE = path.join(PROMPTS_DIR, "_index.json");

/**
 * Bundled prompt index built at prebuild/predev time by
 * scripts/build-prompts-index.mjs. Shape:
 *   { male: { "<attire>|<background>": HeadshotPrompt[] }, female: {...} }
 * Loaded once and memoized so generation requests don't re-read ~300 files.
 */
type PromptIndex = Record<GenderFolder, Record<string, HeadshotPrompt[]>>;
let indexPromise: Promise<PromptIndex | null> | null = null;

async function loadIndex(): Promise<PromptIndex | null> {
  if (!indexPromise) {
    indexPromise = (async () => {
      try {
        const raw = await fs.readFile(INDEX_FILE, "utf8");
        return JSON.parse(raw) as PromptIndex;
      } catch (err) {
        // Missing index (e.g. prebuild didn't run) → callers fall back to the
        // per-file fs read path so nothing hard-breaks.
        console.warn(
          `[prompts] bundled index not available (${INDEX_FILE}); falling back to per-file reads`,
          err instanceof Error ? err.message : err,
        );
        return null;
      }
    })();
  }
  return indexPromise;
}

/** Read prompts straight off disk (the pre-index behaviour). Used as a fallback. */
async function selectPromptsFromDisk(
  gender: string,
  opts: { attire?: string[]; background?: string[]; limit?: number },
): Promise<HeadshotPrompt[]> {
  const folder = resolveGenderFolder(gender);
  const dir = path.join(PROMPTS_DIR, folder);

  let files: string[];
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  } catch (err) {
    console.error(`Failed to list prompts in ${dir}`, err);
    return [];
  }

  const attireSet =
    opts.attire && opts.attire.length > 0 ? new Set(opts.attire) : null;
  const backgroundSet =
    opts.background && opts.background.length > 0
      ? new Set(opts.background)
      : null;

  if (attireSet || backgroundSet) {
    files = files.filter((file) => {
      const parts = file.replace(/\.json$/, "").split("_");
      const attire = parts[2];
      const background = parts[3];
      if (attireSet && !attireSet.has(attire)) return false;
      if (backgroundSet && !backgroundSet.has(background)) return false;
      return true;
    });
  }

  const chosen =
    typeof opts.limit === "number" ? files.slice(0, opts.limit) : files;

  const prompts: HeadshotPrompt[] = [];
  for (const file of chosen) {
    try {
      const raw = await fs.readFile(path.join(dir, file), "utf8");
      const clean = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
      prompts.push({ file, data: JSON.parse(clean) as Record<string, unknown> });
    } catch (err) {
      console.error(`Failed to read/parse prompt ${file}`, err);
    }
  }
  return prompts;
}

/** Map the onboarding gender value ("man"/"woman"/"other") to a prompt folder. */
export function resolveGenderFolder(gender: string | null | undefined): GenderFolder {
  const g = (gender || "").toLowerCase();
  if (g === "woman" || g === "female" || g === "f") return "female";
  return "male";
}

/**
 * Read the JSON prompts for a gender, optionally filtered to the user's chosen
 * attire and background. Filenames are
 * `professional_<gender>_<attire>_<background>_NNN.json`, so we parse the
 * attire (index 2) and background (index 3) tokens to match the selections.
 *
 * - Empty/omitted `attire`/`background` means "no filter on that dimension".
 * - `limit` caps the count for cheaper test runs.
 */
export async function selectPrompts(
  gender: string,
  opts: { attire?: string[]; background?: string[]; limit?: number } = {},
): Promise<HeadshotPrompt[]> {
  const folder = resolveGenderFolder(gender);

  // Prefer the memoized bundled index; fall back to per-file disk reads if it
  // hasn't been built (keeps behaviour identical to the pre-index version).
  const index = await loadIndex();
  if (!index) {
    return selectPromptsFromDisk(gender, opts);
  }

  const combos = index[folder] ?? {};
  const attireSet =
    opts.attire && opts.attire.length > 0 ? new Set(opts.attire) : null;
  const backgroundSet =
    opts.background && opts.background.length > 0
      ? new Set(opts.background)
      : null;

  // Walk combos in sorted key order so results are deterministic (matches the
  // old sorted-filename ordering the callers relied on).
  const prompts: HeadshotPrompt[] = [];
  for (const key of Object.keys(combos).sort()) {
    const [attire, background] = key.split("|");
    if (attireSet && !attireSet.has(attire)) continue;
    if (backgroundSet && !backgroundSet.has(background)) continue;
    // Files within a combo were sorted at build time; keep that order.
    for (const p of combos[key]) prompts.push(p);
  }

  return typeof opts.limit === "number" ? prompts.slice(0, opts.limit) : prompts;
}

function labelize(key: string): string {
  return key
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * When the user restyles the hair, the base prompt templates (read-only, uniform
 * across all files) still tell the model to copy the reference photo's hair,
 * which fights the restyle and — with gpt-image-2's high input fidelity — often
 * wins. Strip those specific reference-hair-matching clauses at assembly time so
 * only the user's HAIR RESTYLE directive remains. Non-hair grooming (e.g. beard)
 * is left untouched.
 */
function stripReferenceHair(text: string): string {
  return text
    .replace(
      /,?\s*hair length,\s*hair type,\s*hair texture,\s*and hair color/gi,
      "",
    )
    .replace(/,?\s*natural hair definition retained/gi, "");
}

/**
 * The user's onboarding hair selection (from the hair-color / hair-type /
 * hair-length steps). Values are the raw slugs stored in the form store, e.g.
 * color "auburn", type "wavy", length "buzz-cut" (male) / "pixie-cut" (female).
 */
export interface HairSelection {
  gender?: string;
  color?: string;
  type?: string;
  length?: string;
}

/**
 * Turn the onboarding hair selection into the `hair-color` / `hair-type` /
 * `hair-length` array attributes that get appended immediately AFTER the
 * `grooming` field in the prompt (mirroring how `mood` is an array). Returns
 * the attribute object (the JSON view, e.g. `{ "hair-color": ["blonde"] }`)
 * plus the natural-language lines rendered into the prompt text. Returns null
 * when nothing usable was selected.
 *
 * `bald` is length-only — there is no visible hair colour or type, so those are
 * dropped even if leftover values are present.
 */
export function buildHairAttribute(
  sel: HairSelection | undefined,
): { attributes: Record<string, string[]>; lines: string[] } | null {
  if (!sel) return null;

  const length = (sel.length || "").trim();
  const isBald = length.toLowerCase() === "bald";
  // Normalise slugs to plain words: "buzz-cut" -> "buzz cut", "Blonde" -> "blonde".
  const norm = (v: string) => v.trim().replace(/-/g, " ").toLowerCase();

  const attributes: Record<string, string[]> = {};
  if (!isBald) {
    if (sel.color?.trim()) attributes["hair-color"] = [norm(sel.color)];
    if (sel.type?.trim()) attributes["hair-type"] = [norm(sel.type)];
  }
  if (length) attributes["hair-length"] = [norm(length)];

  if (Object.keys(attributes).length === 0) return null;

  // Emit in color -> type -> length order directly after grooming.
  const lines: string[] = [];
  if (attributes["hair-color"])
    lines.push(`Hair Color: ${attributes["hair-color"].join(", ")}`);
  if (attributes["hair-type"])
    lines.push(`Hair Type: ${attributes["hair-type"].join(", ")}`);
  if (attributes["hair-length"])
    lines.push(`Hair Length: ${attributes["hair-length"].join(", ")}`);

  return { attributes, lines };
}

/**
 * Return a NEW prompt object that is the base template plus the user's hair
 * selection inserted as real JSON keys (`hair-color` / `hair-type` /
 * `hair-length`) immediately AFTER `grooming`, preserving key order. The base
 * template object is never mutated. When no hair is selected the input is
 * returned unchanged (shallow-copied). This is the exact object used to build
 * the generation prompt — logging it shows the hair sitting after grooming.
 */
export function mergeHairIntoPrompt(
  data: Record<string, unknown>,
  sel: HairSelection | undefined,
): Record<string, unknown> {
  const attr = buildHairAttribute(sel);
  if (!attr) return { ...data };

  const out: Record<string, unknown> = {};
  let inserted = false;
  for (const [key, value] of Object.entries(data)) {
    out[key] = value;
    if (key === "grooming") {
      Object.assign(out, attr.attributes);
      inserted = true;
    }
  }
  // If the template has no `grooming` field, still append the hair keys.
  if (!inserted) Object.assign(out, attr.attributes);
  return out;
}

/**
 * Convert a structured JSON prompt into a single instruction string for the
 * Gemini image model, given one or more reference photos of the subject.
 */
export function promptToText(
  data: Record<string, unknown>,
  opts: { soften?: boolean; hair?: HairSelection } = {},
): string {
  // The strict identity-locking header gives the best likeness but can
  // intermittently make the model decline (finishReason IMAGE_OTHER) for some
  // reference photos. `soften` swaps in gentler wording used as a retry tier so
  // a preview is still produced when the strict prompt is refused.
  // The user's chosen hair style (if any). gpt-image-2 has HIGH input fidelity,
  // so it clings to the reference photo's hair unless we (a) stop telling it to
  // preserve the reference hair and (b) issue an explicit restyle override.
  const hairAttr = opts.hair ? buildHairAttribute(opts.hair) : null;
  // Only ask the model to keep the reference's hair when the user did NOT choose
  // a style — otherwise "preserve hair" fights the user's selection.
  const preserveHair = !hairAttr;

  const header = opts.soften
    ? [
        "Create ONE photorealistic professional headshot portrait of the person in the reference photo(s).",
        `Keep their general likeness — face, skin tone,${preserveHair ? " hair," : ""} and overall look.`,
      ]
    : [
        "Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).",
        `Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline,${preserveHair ? " hair," : ""} and any distinguishing features. Do not beautify or alter their identity.`,
      ];
  const lines: string[] = [...header];

  // Explicit hair RESTYLE directive, stated up front so it outranks the
  // reference photo. Emphasises length because that's the attribute the model
  // most often carries over from the reference.
  if (hairAttr) {
    const a = hairAttr.attributes;
    const length = a["hair-length"]?.join(", ") ?? "";
    if (length.toLowerCase() === "bald") {
      lines.push(
        "HAIR — INTENTIONAL RESTYLE (overrides the reference photo): render the person completely BALD with no hair, even if the reference photo shows hair.",
      );
    } else {
      const desc = [
        length ? `${length} length` : "",
        a["hair-type"] ? `${a["hair-type"].join(", ")} texture` : "",
        a["hair-color"] ? `${a["hair-color"].join(", ")} color` : "",
      ]
        .filter(Boolean)
        .join(", ");
      lines.push(
        `HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be ${desc}.` +
          (length
            ? ` The hair LENGTH must be ${length} — this is critical.`
            : "") +
          " Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.",
      );
    }
  }

  // Merge the user's onboarding hair selection into the prompt object as real
  // keys (hair-color / hair-type / hair-length) right after `grooming`. The
  // base template is never mutated — `d` is the assembled per-user prompt.
  const d = opts.hair ? mergeHairIntoPrompt(data, opts.hair) : data;

  const stringFields = [
    "subject",
    "attire",
    "grooming",
    // Injected right after grooming for this user (mirrors the JSON key order).
    "hair-color",
    "hair-type",
    "hair-length",
    "pose",
    "expression",
    "location",
    "lighting",
    "style",
    "color_grade",
    "composition",
    "mood",
    "quality",
    "aspect_ratio",
  ];

  for (const key of stringFields) {
    const value = d[key];
    if (!value) continue;
    if (typeof value === "string") {
      // Neutralise the template's reference-hair-matching wording when the user
      // chose a hair style, so it doesn't override the restyle directive.
      const v = hairAttr ? stripReferenceHair(value) : value;
      lines.push(`${labelize(key)}: ${v}`);
    } else if (Array.isArray(value)) {
      lines.push(`${labelize(key)}: ${value.join(", ")}`);
    }
  }

  const camera = d["camera"];
  if (camera && typeof camera === "object") {
    const c = camera as Record<string, unknown>;
    const cameraStr = [c.body, c.lens, c.aperture]
      .filter((v) => typeof v === "string")
      .join(", ");
    if (cameraStr) lines.push(`Camera: ${cameraStr}`);
  }

  // Framing guardrails — the #1 visible defect was the top of the head being
  // cut off. Force a head-and-shoulders crop with clear headroom and the whole
  // head inside the frame, centred, on a square 1:1 canvas.
  lines.push(
    "Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.",
  );

  // Final catch-all: outrank any remaining "preserve the reference's styling"
  // wording so the chosen hair length/type/colour is what actually renders.
  if (hairAttr) {
    lines.push(
      "HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.",
    );
  }

  lines.push(
    "Output only the final photograph. No text, captions, watermark, logo, or border.",
  );

  return lines.join("\n");
}
