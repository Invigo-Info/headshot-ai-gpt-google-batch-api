# Feature: "Upload photos from your phone" (phone → desktop)

Reference/design doc for the cross-device photo handoff used in the onboarding
upload step. Desktop users scan a QR with their phone, pick/take selfies on the
phone, and those photos appear in the desktop wizard to continue the flow.

_Last updated 2026-07-09. Key claims web-verified 2026-07-09 (see §6 HEIC + §4
Supabase notes). See also `PROGRAMMER_NOTES.md` §10._

> **Auth model note:** login is taken **before** onboarding, so the desktop side of
> this flow is an **authenticated user**. Mint the upload token bound to their
> `auth.uid()` and gate storage with RLS on user-scoped paths. The **phone stays
> anonymous** (it only holds the token) and never logs in — it fetches a scoped
> signed upload URL from our API using the token. Login-first makes this *more*
> secure, not less.

---

## 1. Why this exists
Desktop users don't have their selfies on the desktop — they're on their phone.
Rather than force AirDrop/email/cable, we let them **scan a QR → upload on the
phone → photos stream to the desktop session** and the wizard continues. Upload is
the #1 drop-off point, so this must be fast, obvious, and reliable — especially on
**iOS (60% of users)**.

---

## 2. Our tech stack (what we build with)
- **Next.js 15 App Router + React 19** (server components + route handlers).
- **Supabase**: Storage (private buckets) + **Realtime** (WebSocket) + `service_role`
  admin client. We already use signed URLs everywhere.
- **Tailwind v4 + shadcn/ui**, `lucide-react` icons.
- **sharp** server-side for image normalization.
- Route protection via `middleware.ts` `publicRoutes` allowlist (both `/m` and
  `/api/mobile-upload` are already public — anonymous by design).

Implication: **we do NOT need a third-party upload API.** Supabase Storage +
Realtime gives us direct-to-storage uploads and instant push. (See §7.)

---

## 3. How it works TODAY (current implementation)
Files:
- Desktop: `src/components/generate/upload-step.tsx` (token, QR, poll, ingest)
- Phone page: `src/app/m/[token]/page.tsx`
- Relay API: `src/app/api/mobile-upload/[token]/route.ts` (POST/GET/DELETE)
- Bucket: `mobile-uploads` (private, 10 MB limit, jpeg/png/webp only)

Flow:
1. Desktop mints a token (`crypto.randomUUID()`, with a weak `Math.random` fallback)
   → builds `/m/<token>` → renders the QR **via the 3rd-party `api.qrserver.com`**. ⚠️
2. Phone opens `/m/<token>`: two inputs — gallery
   (`accept="image/jpeg,jpg,png,webp" multiple`) and camera
   (`accept="image/*" capture="user"`). Each pick `POST`s to
   `/api/mobile-upload/<token>` as `FormData`.
3. Server validates token (`/^[a-zA-Z0-9-]{8,64}$/`), size ≤10 MB, mime allowlist →
   stores in `mobile-uploads/<token>/<ts>-<rand>.<ext>` with the **service_role** key.
4. Desktop **polls** `GET /api/mobile-upload/<token>` (no realtime), gets 10-min
   signed URLs, ingests each, then `DELETE`s it.

### Known gaps in the current version
- 🔴 QR via **api.qrserver.com** — leaks the capability token to a 3rd party.
- 🟠 **HEIC handling** — allowlist has no `image/heic`. Most iOS *Photos* picks
  arrive pre-converted to JPEG (Safari does this when `accept` omits HEIC — see §6),
  so the common path works; but **Files-app picks / some Android send raw HEIC and
  415-fail.** Make the server convert-not-reject.
- 🟠 **Polling** instead of realtime push (laggy, wasteful).
- 🟠 **No token TTL / no rate limit** on POST — a leaked/guessed token is valid
  forever and can be spammed.
- 🟠 `Math.random` fallback token is predictable if `crypto` is unavailable.

---

## 4. Recommended SAFE architecture (target)
Same Supabase stack, upgraded on four axes: **local QR, direct-to-storage upload,
realtime sync, hardened token.**

```
Desktop                         Server / Supabase                 Phone
───────                         ─────────────────                 ─────
1. mint token (crypto UUID)
   + create session row  ─────► sessions table (token, exp, used) 
2. render QR LOCALLY
   (qrcode.react)
                                                          3. scan → open /m/<token>
                                                          4. GET signed UPLOAD url ◄──
                                ◄───── createSignedUploadUrl (2h)
                                                          5. upload photo DIRECT
                                                             to storage (signed url)
6. Realtime: subscribe  ◄────── Storage/DB insert event ─────────┘
   to token's inserts
7. pull image → ingest
   → mark used/delete
```

### Process, step by step (with example)
**Desktop — start a session**
```ts
const token = crypto.randomUUID();                 // unguessable
await supabase.from("mobile_sessions").insert({     // TTL + single-use guard
  token, expires_at: new Date(Date.now() + 15*60_000).toISOString(),
});
const url = `${origin}/m/${token}`;
// render locally — NO external call:
<QRCodeSVG value={url} size={240} marginSize={0} />
```

**Phone — get a signed upload URL, upload direct to storage**
```ts
// GET /api/mobile-upload/<token>/signed  → { path, token: uploadToken }
const { data } = await admin.storage.from("mobile-uploads")
  .createSignedUploadUrl(`${token}/${crypto.randomUUID()}.jpg`);  // 2h expiry
// phone uploads straight to Supabase (bypasses our route body limit):
await supabase.storage.from("mobile-uploads")
  .uploadToSignedUrl(data.path, data.token, jpegBlob);
```

**Desktop — realtime, no polling**
```ts
supabase.channel(`mobile:${token}`)
  .on("postgres_changes",
      { event: "INSERT", schema: "storage", table: "objects",
        filter: `name=like.${token}/%` },
      (payload) => ingest(payload.new.name))     // appears instantly
  .subscribe();
```
(If subscribing to `storage.objects` is awkward, insert a row into a
`mobile_uploads` table on each phone upload and subscribe to THAT — simpler filter.)

**Cleanup:** after ingest, delete the object + mark the session `used`. Expire
sessions via a cron/GC.

**Supabase primitives — verified 2026-07-09 (these all exist and fit):**
- `createSignedUploadUrl(path)` → `uploadToSignedUrl(path, token, blob)` uploads
  **direct from the phone to Storage, no intermediary server**. Token expiry is a
  **fixed 2 hours** (not configurable). ([docs](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl))
- Realtime on Storage needs a one-time
  `alter publication supabase_realtime add table storage.objects;`; then subscribe
  to INSERTs filtered by `name=like.<token>/%`. If that filter is awkward, insert a
  row into a `mobile_uploads` table per upload and subscribe to THAT (simpler, and
  Supabase recommends **Broadcast** over Postgres Changes at scale).
  ([docs](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes),
  [#2794](https://github.com/orgs/supabase/discussions/2794))
- Because the **desktop user is logged in**, mint the token bound to their
  `auth.uid()`, store uploads under `<user_id>/<token>/…`, and RLS-scope reads to
  that user. The phone's signed upload URL is created **server-side** (service role
  or the desktop user's session) — the phone never touches Supabase auth.

---

## 5. Best UX / UI (make it dead-simple on the phone)
Goal: from scan → photos-on-desktop in under 30s, zero confusion.

**Desktop side**
- **Local QR**, large, high-contrast, with the URL as **tappable text** underneath
  ("or open headshot.ai/m/ab12 on your phone") for anyone who can't scan.
- **Live connection status:** `Waiting for your phone…` → `📱 Phone connected` →
  `✓ 2 of 3 received`, with thumbnails popping in as they arrive. Never leave the
  desktop silent — users must trust the link works.
- Auto-advance / enable "Continue" the moment enough photos (≥ MIN) arrive.

**Phone side (`/m/<token>`)**
- **Two big thumb buttons:** "📷 Take a photo" and "🖼️ Choose from gallery"
  (you already have both inputs). Gallery = `multiple`.
- **Instant per-photo feedback:** thumbnail + `Uploading… → ✓ Sent`, with retry on
  failure (mobile networks drop).
- **Clear finish state:** "✓ 3 photos sent — you can return to your computer."
- **Guidance up front:** 1 line + a good/bad example ("clear face, good light, no
  sunglasses"). This raises accepted-photo rate and cuts rejections.
- **No login required** on the phone (token is the capability) — keep it frictionless.
- Big tap targets, single column, system font, minimal chrome.

---

## 6. iOS & Android device issues to handle
### iOS (critical — 60% of users)
- **HEIC/HEIF — the nuance (VERIFIED 2026-07-09, corrects earlier advice):**
  iPhone photos are stored `.heic`, BUT **iOS Safari auto-converts HEIC→JPEG on
  file-input upload — *only if* you do NOT list `image/heic` in `accept`.**
  ⚠️ **Do the OPPOSITE of "add HEIC to accept":** adding `image/heic` DISABLES that
  conversion and Safari then hands you raw HEIC (and can even turn a PNG *into*
  HEIC, 2–3× larger). ([Apple dev forum](https://developer.apple.com/forums/thread/743049),
  [Apple community](https://discussions.apple.com/thread/252256459))
  **Correct strategy (works on all mobiles):**
  1. **Client:** keep `accept` broad + **HEIC-free** (`image/*` or
     `image/jpeg,image/png,image/webp`) → iOS delivers JPEG for you.
  2. **Server:** be robust anyway — some paths (Files-app pick, certain Android)
     still send true HEIC, so **accept it and convert** (server sharp *if* libvips
     has libheif — often not on Vercel; else client `heic2any` fallback). Never
     hard-415 on HEIC.
  3. Always `sharp().rotate()` — the iOS-converted JPEGs carry an **EXIF rotation
     bug**. ([sharp #4059](https://github.com/lovell/sharp/issues/4059))
  (See `PROGRAMMER_NOTES.md` §7a.)
- **Live Photos:** may upload as HEIC + a paired MOV; take only the still.
- **48MP / large files:** ProRAW/HEIF Max can exceed the 10 MB limit → downscale
  client-side before upload (also faster on cell data).
- **EXIF orientation:** iOS photos carry rotation metadata; normalize with
  `sharp().rotate()` server-side (already done in generation) and fix phone-side
  thumbnails so previews aren't sideways.
- **`capture` attribute:** `capture="user"` forces the front camera and *skips the
  gallery* — keep camera and gallery as **separate** inputs (you do). Don't put
  `capture` on the gallery input.
- **Safari `multiple`:** supported Safari 14+ — fine for modern iOS; degrade to
  one-at-a-time gracefully.

### Android
- **Format spread:** newer Android shoots HEIF/AVIF/WebP; accept broadly + convert
  unknowns to JPEG. Some OEM galleries return `content://` with odd mime — validate
  by decoded bytes, not just `file.type`.
- **Chrome file picker** honors `accept`/`multiple` well; some OEM browsers vary —
  keep `accept="image/*"` on the camera input as a safety net.
- **Back button / app switch** mid-upload can cancel the request → retry logic.

### Both
- **Flaky mobile networks:** add **retry with backoff** + resumable/chunked upload
  (Supabase resumable/TUS) for large files.
- **Orientation/size normalization** should happen before the photo is used as a
  reference (we downscale to 1024 q85 anyway).

---

## 7. Security — lapses to take care of
The token is a **capability**: anyone who has it can upload to (and, via GET, read)
that session's photos. Harden accordingly.

- 🔴 **Unguessable token only.** Use `crypto.randomUUID()` (128-bit) — **remove the
  `Math.random` fallback** (predictable). Enforce a **min length** in
  `isValidToken` (UUID is 36 chars; `{8,64}` currently allows short, brute-forceable
  tokens).
- 🔴 **TTL / expiry.** Tokens must **expire** (~15 min) and be **single-use** —
  store in a `mobile_sessions` table (`token, user?, expires_at, used_at`) and reject
  expired/used tokens in POST/GET. Today a leaked token is valid forever.
- 🔴 **Rate limit the POST** (per token + per IP) — otherwise a leaked/guessed token
  lets an attacker spam uploads → storage-fill DoS + cost. Cap files-per-token
  (e.g. ≤ MAX_UPLOADED_IMAGES) server-side.
- 🟠 **Bind token to the desktop session** where possible (store which browser
  session/user opened it) so a stolen token can't be replayed elsewhere.
- 🟠 **Signed URLs stay short** (GET currently 10 min — good; upload signed URL 2h —
  fine, but scope to one object).
- 🟠 **Never expose the `service_role` key client-side** — it stays server-only (it
  does today). Phone uploads use a **scoped signed upload URL**, not the admin key.
- 🟠 **Validate by content, not just extension/mime** — decode the image (sharp) to
  confirm it's a real image; reject payloads that lie about their type.
- 🟠 **Strip EXIF GPS** on ingest (privacy — photos may carry location).
- 🟠 **Private bucket + path scoping** (already: DELETE checks `path.startsWith(
  token + "/")`) — keep every op scoped to `<token>/`.
- 🟠 **GC orphaned uploads** — a cron to purge `mobile-uploads/<token>/` for expired
  sessions so abandoned/never-ingested photos don't linger.

---

## 8b. Competitor teardown — Aragon.ai (observed 2026-07-09)
Screenshots of Aragon's onboarding confirm our architecture is right; the gaps are
all in the details. Their mechanism:

- **URL/token:** `https://dashboard.aragon.ai/upload-session/<uuid-v4>` — e.g.
  `2673b5df-c2d2-4a01-8a42-8ffe10084790`. A 128-bit UUID capability token in the
  URL, no phone login. Same model as our `/m/<token>`. **No special API / WebRTC /
  Bluetooth** — just a shared-secret URL + a session the desktop watches. Confirms
  our "no third-party API needed" conclusion (§2).
- **Desktop modal:** QR **plus the raw URL in a text field with a Copy button**
  (fallback for non-scanners), and numbered 4-step instructions. A sidebar QR +
  "How do I upload from my phone?" help link.
- **Phone page copy:** "**Keep the desktop session open to finish uploading your
  pictures.**" → confirms desktop stays subscribed/polling while the phone pushes
  (same as ours).
- **Phone upload options:** THREE buttons — *Choose from gallery*, *Take photos*,
  *Choose files* (we have two; they add a files option).
- **🔴 They accept HEIC + big files:** desktop spec reads "PNG, JPG, HEIC, WEBP up
  to **120 MB**." We reject HEIC and cap at 10 MB → iPhone gallery photos silently
  415-fail for us. This is our #1 gap vs them (already checklist item 2).

**Scorecard (us vs Aragon):** architecture matches (capability token + watched
session). Deltas to close: HEIC support, larger size cap, visible copy-URL
fallback, "keep desktop open" hint, optional third "Choose files" button, and the
weak `Math.random` token fallback to remove.

### Auth timing — they gate login BEFORE onboarding; we don't
Aragon requires **login before the onboarding wizard**. We deliberately let
**anonymous** users start and gate at the **preview** step (the URL is public;
auth is the preview, per CLAUDE.md). Implications:

- **What login-first buys Aragon:** (1) the `upload-session/<uuid>` token is
  inherently **user-bound** — replay-protection for free; (2) **email capture** →
  they can remarket abandoners (headshots are a considered purchase); (3)
  **free-preview abuse control** (previews cost compute — ties to BUG-4 / the
  "5 concurrent previewers" cost risk); (4) **cross-device continuity** (no
  per-browser localStorage/IndexedDB reliance).
- **What it costs them:** a top-of-funnel tax, worst on **mobile/iOS (our 60%)** —
  typing/confirming an email before any value is shown sheds users. Our
  invest-then-gate ramp (gender→hair→attire→upload→**preview gate**) is the better
  conversion play for a mobile-heavy audience.
- **Decision for us: keep anonymous-first, but borrow the wins without the tax:**
  1. **Bind the upload token to the minting browser/desktop session** (get their
     replay-protection without forcing login) — raises priority of the §7 "bind
     token to session" item.
  2. **Capture email at the preview gate** (single magic-link/OTP field — "see your
     previews"), NOT full account creation → the remarketing hook at a fraction of
     the friction.
  3. **Rate-limit anonymous previews** (per-IP + per-session) to neutralize the
     abuse vector their login wall handles = BUG-4 regardless.

---

## 8. Migration checklist (incremental, low-risk order)
1. [ ] **Local QR** — replace `api.qrserver.com` with `qrcode.react`. (privacy, tiny)
2. [ ] **HEIC (corrected)** — do NOT add `image/heic` to the client `accept`
       (keep it HEIC-free so iOS auto-converts to JPEG); make the SERVER accept +
       convert true HEIC as a safety net; always `sharp().rotate()`.
3. [ ] **Token hardening** — drop `Math.random` fallback; enforce UUID length; add
       `mobile_sessions` table with TTL + single-use.
4. [ ] **Rate limit + per-token file cap** on POST.
5. [ ] **Realtime** — replace desktop GET-poll with a Supabase Realtime subscription.
6. [ ] **Direct-to-storage** — phone uploads via `createSignedUploadUrl` instead of
       relaying bytes through the route.
7. [ ] **Status UI** (desktop) + retry (phone) + EXIF-GPS strip on ingest.
8. [ ] **GC cron** for expired/orphaned `mobile-uploads`.

Do 1–2 first (privacy + the iOS HEIC leak) — highest impact, smallest change.

---

## 9. Sources / references (web-verified 2026-07-09)

**iOS HEIC ↔ JPEG upload behavior (§3, §6, checklist item 2)**
- Apple Developer Forums — Safari 17+ auto-converts on upload; behavior tied to
  whether `image/heic` is in `accept`:
  https://developer.apple.com/forums/thread/743049
- Apple Community — Safari converts images despite settings (PNG→HEIC bloat):
  https://discussions.apple.com/thread/252256459
- Hacker News — "iOS supposed to convert HEIC to JPEG automatically" discussion:
  https://news.ycombinator.com/item?id=23260987
- lovell/sharp #4059 — iOS-converted JPEGs have EXIF rotation issues (use
  `.rotate()`): https://github.com/lovell/sharp/issues/4059
- nextcloud/server #30375 — real-world HEIC-upload-via-public-link handling:
  https://github.com/nextcloud/server/issues/30375

**Supabase direct-to-storage signed uploads (§4)**
- JS API reference — `createSignedUploadUrl`:
  https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl
- Resumable uploads (signed upload tokens, TUS, 2h expiry, 50 GB support):
  https://supabase.com/docs/guides/storage/uploads/resumable-uploads
- Storage v3 resumable uploads announcement:
  https://supabase.com/blog/storage-v3-resumable-uploads
- DeepWiki — signed URLs & public access overview:
  https://deepwiki.com/supabase/supabase-js/6.5-signed-urls

**Supabase Realtime on Storage (§4)**
- Subscribing to database changes (publication + INSERT events):
  https://supabase.com/docs/guides/realtime/subscribing-to-database-changes
- Postgres Changes guide (event types, filters, scaling caveats):
  https://supabase.com/docs/guides/realtime/postgres-changes
- Discussion #2794 — subscribe to Storage object/bucket changes
  (`alter publication supabase_realtime add table storage.objects;`):
  https://github.com/orgs/supabase/discussions/2794

**Competitor reference (§8b)**
- Aragon.ai mobile upload flow — observed live 2026-07-09
  (`https://dashboard.aragon.ai/upload-session/<uuid-v4>`; desktop QR modal +
  copy-URL; phone page: gallery / camera / files; "PNG, JPG, HEIC, WEBP up to
  120 MB"; "keep the desktop session open"). Not a doc link — captured from
  screenshots.
