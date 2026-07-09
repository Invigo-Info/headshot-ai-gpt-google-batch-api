// Dump the EXACT 12 preview prompts (in the sequence they'd be generated) for a
// given set of wizard inputs, so prompt quality can be reviewed offline.
//
// The preview route (src/app/api/generate/preview/route.ts) does NOT persist the
// prompts it used — it only logs the first one. This script faithfully replays
// that route's deterministic job-building + prompt assembly against the real
// on-disk prompt JSON files, and writes a Markdown report.
//
// ⚠️ KEEP IN SYNC with src/lib/headshot-prompts.ts (promptToText / buildHairAttribute
//    / mergeHairIntoPrompt) and the buildJobs loop in the preview route. This is a
//    faithful port (same pattern as the duplicate buildPrompt in check-prompts).
//
// Usage (PowerShell / bash):
//   node scripts/dump-preview-prompts.mjs \
//     --gender=female \
//     --attire=business-professional,smart-casual \
//     --background=office,studio \
//     --hairColor=auburn --hairType=wavy --hairLength=shoulder-length \
//     --name="Jane Doe" --userid=4686c957-057a-434c-9571-... \
//     --selfies=3 --provider=gemini \
//     --out=docs/prompt-tests/jane-preview-prompts.md
//
// Any omitted dimension = "no filter" (same as the wizard). Hair args are optional.

import fs from "fs/promises";
import path from "path";

const ROOT = process.cwd();
const PROMPTS_DIR = path.join(ROOT, "public", "assets", "prompts");
const TARGET_TOTAL_IMAGES = 12; // matches preview route
const MAX_PROMPTS_PER_COMBO = 3; // matches preview route

// ---------- args ----------
function parseArgs() {
  const out = {};
  for (const a of process.argv.slice(2)) {
    const m = /^--([^=]+)=(.*)$/.exec(a);
    if (m) out[m[1]] = m[2];
  }
  return out;
}
const args = parseArgs();
const list = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);

const input = {
  gender: args.gender || "female",
  attire: list(args.attire),
  background: list(args.background),
  hairColor: args.hairColor || "",
  hairType: args.hairType || "",
  hairLength: args.hairLength || "",
  name: args.name || "(anonymous — previews have no user id)",
  userid: args.userid || "(anonymous)",
  selfies: args.selfies || "3",
  provider: args.provider || "openai",
};
const hair = {
  gender: input.gender,
  color: input.hairColor,
  type: input.hairType,
  length: input.hairLength,
};

// ---------- ported from src/lib/headshot-prompts.ts ----------
function resolveGenderFolder(gender) {
  const g = (gender || "").toLowerCase();
  if (g === "woman" || g === "female" || g === "f") return "female";
  return "male";
}
function labelize(key) {
  return key.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function stripReferenceHair(text) {
  return text
    .replace(/,?\s*hair length,\s*hair type,\s*hair texture,\s*and hair color/gi, "")
    .replace(/,?\s*natural hair definition retained/gi, "");
}
function buildHairAttribute(sel) {
  if (!sel) return null;
  const length = (sel.length || "").trim();
  const isBald = length.toLowerCase() === "bald";
  const norm = (v) => v.trim().replace(/-/g, " ").toLowerCase();
  const attributes = {};
  if (!isBald) {
    if (sel.color?.trim()) attributes["hair-color"] = [norm(sel.color)];
    if (sel.type?.trim()) attributes["hair-type"] = [norm(sel.type)];
  }
  if (length) attributes["hair-length"] = [norm(length)];
  if (Object.keys(attributes).length === 0) return null;
  const lines = [];
  if (attributes["hair-color"]) lines.push(`Hair Color: ${attributes["hair-color"].join(", ")}`);
  if (attributes["hair-type"]) lines.push(`Hair Type: ${attributes["hair-type"].join(", ")}`);
  if (attributes["hair-length"]) lines.push(`Hair Length: ${attributes["hair-length"].join(", ")}`);
  return { attributes, lines };
}
function mergeHairIntoPrompt(data, sel) {
  const attr = buildHairAttribute(sel);
  if (!attr) return { ...data };
  const out = {};
  let inserted = false;
  for (const [key, value] of Object.entries(data)) {
    out[key] = value;
    if (key === "grooming") {
      Object.assign(out, attr.attributes);
      inserted = true;
    }
  }
  if (!inserted) Object.assign(out, attr.attributes);
  return out;
}
function promptToText(data, opts = {}) {
  const hairAttr = opts.hair ? buildHairAttribute(opts.hair) : null;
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
  const lines = [...header];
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
      ].filter(Boolean).join(", ");
      lines.push(
        `HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be ${desc}.` +
          (length ? ` The hair LENGTH must be ${length} — this is critical.` : "") +
          " Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.",
      );
    }
  }
  const d = opts.hair ? mergeHairIntoPrompt(data, opts.hair) : data;
  const stringFields = [
    "subject", "attire", "grooming",
    "hair-color", "hair-type", "hair-length",
    "pose", "expression", "location", "lighting", "style",
    "color_grade", "composition", "mood", "quality", "aspect_ratio",
  ];
  for (const key of stringFields) {
    const value = d[key];
    if (!value) continue;
    if (typeof value === "string") {
      const v = hairAttr ? stripReferenceHair(value) : value;
      lines.push(`${labelize(key)}: ${v}`);
    } else if (Array.isArray(value)) {
      lines.push(`${labelize(key)}: ${value.join(", ")}`);
    }
  }
  const camera = d["camera"];
  if (camera && typeof camera === "object") {
    const c = camera;
    const cameraStr = [c.body, c.lens, c.aperture].filter((v) => typeof v === "string").join(", ");
    if (cameraStr) lines.push(`Camera: ${cameraStr}`);
  }
  lines.push(
    "Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.",
  );
  if (hairAttr) {
    lines.push(
      "HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.",
    );
  }
  lines.push("Output only the final photograph. No text, captions, watermark, logo, or border.");
  return lines.join("\n");
}

// ---------- select + group (mirrors selectPrompts + preview route byCombo) ----------
async function loadPrompts(gender, attire, background) {
  const folder = resolveGenderFolder(gender);
  const dir = path.join(PROMPTS_DIR, folder);
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  const attireSet = attire.length ? new Set(attire) : null;
  const backgroundSet = background.length ? new Set(background) : null;
  const prompts = [];
  for (const file of files) {
    const parts = file.replace(/\.json$/, "").split("_");
    if (attireSet && !attireSet.has(parts[2])) continue;
    if (backgroundSet && !backgroundSet.has(parts[3])) continue;
    const raw = await fs.readFile(path.join(dir, file), "utf8");
    const clean = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    prompts.push({ file, data: JSON.parse(clean) });
  }
  return { folder, prompts };
}

async function main() {
  let { folder, prompts: candidate } = await loadPrompts(
    input.gender, input.attire, input.background,
  );
  if (candidate.length === 0) {
    ({ folder, prompts: candidate } = await loadPrompts(input.gender, [], []));
  }
  if (candidate.length === 0) {
    console.error(`No prompts found for gender "${input.gender}".`);
    process.exit(1);
  }

  const byCombo = new Map();
  for (const p of candidate) {
    const parts = p.file.replace(/\.json$/, "").split("_");
    const key = `${parts[2]}|${parts[3]}`;
    const arr = byCombo.get(key) ?? [];
    arr.push(p);
    byCombo.set(key, arr);
  }
  const attires = input.attire.length
    ? input.attire
    : [...new Set([...byCombo.keys()].map((k) => k.split("|")[0]))];
  const backgrounds = input.background.length
    ? input.background
    : [...new Set([...byCombo.keys()].map((k) => k.split("|")[1]))];
  const comboKeys = [];
  for (const a of attires) for (const b of backgrounds) {
    if (byCombo.has(`${a}|${b}`)) comboKeys.push(`${a}|${b}`);
  }

  const jobs = [];
  if (comboKeys.length === 0) {
    for (const p of candidate.slice(0, TARGET_TOTAL_IMAGES)) jobs.push({ label: p.file, prompts: [p] });
  } else {
    for (let i = 0; i < TARGET_TOTAL_IMAGES; i++) {
      const key = comboKeys[i % comboKeys.length];
      const comboPrompts = byCombo.get(key) ?? [];
      if (comboPrompts.length === 0) continue;
      const occurrence = Math.floor(i / comboKeys.length);
      const start = occurrence % comboPrompts.length;
      const rotated = [...comboPrompts.slice(start), ...comboPrompts.slice(0, start)].slice(0, MAX_PROMPTS_PER_COMBO);
      jobs.push({ label: `${key}#${occurrence + 1}`, prompts: rotated });
    }
  }

  const hairAttr = buildHairAttribute(hair);
  const md = [];
  md.push(`# Preview prompt manifest — ${input.name}`);
  md.push("");
  md.push(`_Generated ${new Date().toISOString()} by scripts/dump-preview-prompts.mjs._`);
  md.push("");
  md.push("## Inputs (every value fed into generation)");
  md.push(`- **User / id:** ${input.name} — \`${input.userid}\``);
  md.push(`- **Gender / prompt folder:** ${input.gender} → \`${folder}\``);
  md.push(`- **Attire selected:** ${input.attire.length ? input.attire.join(", ") : "(all)"}`);
  md.push(`- **Background selected:** ${input.background.length ? input.background.join(", ") : "(all)"}`);
  md.push(`- **Hair choices:** color=${input.hairColor || "—"}, type=${input.hairType || "—"}, length=${input.hairLength || "—"}`);
  md.push(`- **Hair injected into prompts:** ${hairAttr ? "`" + JSON.stringify(hairAttr.attributes) + "`" : "(none — reference hair preserved)"}`);
  md.push(`- **Reference selfies:** ${input.selfies} (all attached to every image)`);
  md.push(`- **Provider (image model):** ${input.provider}`);
  md.push(`- **Eligible combos:** ${comboKeys.length ? comboKeys.join(", ") : "(none matched — fell back to raw candidates)"}`);
  md.push(`- **Total images:** ${jobs.length} (target ${TARGET_TOTAL_IMAGES})`);
  md.push("");
  md.push("> Sequence below is the exact order the preview grid fills (jobs dequeued in index order). Each slot lists the PRIMARY prompt actually used, its fallbacks (used only if the primary is refused), and the full assembled instruction sent to the model.");
  md.push("");

  jobs.forEach((job, i) => {
    const primary = job.prompts[0];
    const parts = primary.file.replace(/\.json$/, "").split("_");
    md.push(`## Slot ${i + 1} — ${job.label}`);
    md.push(`- **Combo:** ${parts[2]} · ${parts[3]}`);
    md.push(`- **Variation used:** ${parts[4]}`);
    md.push(`- **Source file:** \`public/assets/prompts/${folder}/${primary.file}\``);
    md.push(`- **Fallbacks (if primary refused):** ${job.prompts.slice(1).map((p) => "`" + p.file + "`").join(", ") || "(none)"}`);
    md.push("");
    md.push("**Assembled prompt (strict tier — exact text sent):**");
    md.push("```text");
    md.push(promptToText(primary.data, { hair }));
    md.push("```");
    md.push("");
  });

  const outPath = args.out
    ? path.join(ROOT, args.out)
    : path.join(ROOT, "docs", "prompt-tests", `${resolveGenderFolder(input.gender)}-preview-prompts.md`);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, md.join("\n"), "utf8");
  console.log(`Wrote ${jobs.length} prompts → ${path.relative(ROOT, outPath)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
