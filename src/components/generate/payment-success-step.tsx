"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import JSZip from "jszip";
import { useFormStore, imageStorage } from "@/store/form-store";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  Download,
  Images,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { getPricingDetails } from "@/data/one-time-pricing-details";
import { saveGeneratedHeadshots } from "@/actions/headshot-actions";
import { emailGeneratedHeadshots } from "@/actions/email-headshots";
import { fileToReferenceDataUrl } from "@/lib/reference-image";

const PRETTY_LABELS: Record<string, string> = {
  gender: "Gender",
  ageGroup: "Age Group",
  hairColor: "Hair Color",
  hairLength: "Hair Length",
  hairType: "Hair Type",
  ethnicity: "Ethnicity",
  bodyType: "Body Type",
  attire: "Outfits",
  background: "Backgrounds",
  glassesPreference: "Glasses",
};

const formatValue = (value: string) =>
  value
    .replace(/-/g, " ")
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

// Turn the user's given name into a filesystem-safe slug for ZIP folder +
// file names. Falls back to a generic label when no name was provided.
const slugifyName = (raw: string | undefined | null): string => {
  const cleaned = (raw ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "headshot-ai";
};

// Build a short, friendly order ID from the Stripe checkout session id.
const buildOrderId = (sessionId: string | null): string => {
  if (!sessionId) return "HS-MP6P4QB0";
  const tail = sessionId.replace(/^cs_(test|live)_/, "");
  return `HS-${tail.slice(0, 8).toUpperCase()}`;
};

export function PaymentSuccessStep() {
  const searchParams = useSearchParams();
  const { formData, slug } = useFormStore();
  const [isDownloading, setIsDownloading] = useState(false);
  const [isEmailing, setIsEmailing] = useState(false);
  const [emailed, setEmailed] = useState(false);

  // Generated headshots from the preview/unlock step — shown here WITHOUT the
  // watermark now that the user has paid.
  const [unlockedPreviews, setUnlockedPreviews] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    const load = async () => {
      const ids = formData.generatedPreviews ?? [];
      for (const id of ids) {
        const file = await imageStorage.getImage(id);
        if (file) urls.push(URL.createObjectURL(file));
      }
      if (cancelled) {
        urls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setUnlockedPreviews(urls);
    };
    load();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [formData.generatedPreviews]);

  const category = slug.replace(/-headshots$/, "") || "professional";
  const pricingDetails = getPricingDetails(category);

  const selectedPlan = useMemo(
    () =>
      pricingDetails.plans.find(
        (p) => p.name.toLowerCase() === formData.selectedPlan,
      ),
    [pricingDetails.plans, formData.selectedPlan],
  );

  const sessionId = searchParams.get("session_id");
  const orderId = useMemo(() => buildOrderId(sessionId), [sessionId]);

  // --- "Generate More Headshots": the full plan set via the OpenAI Batch API ---
  // Async (Batch API, up to 24h): submit → poll /collect → display + save to the
  // My Headshots dashboard. batchId is persisted so a reload resumes polling.
  const fullCount = selectedPlan?.headshots ?? 40;
  // Provider label for the progress copy — the paid set uses whichever model the
  // user picked in the wizard (OpenAI or Google Gemini), not always OpenAI.
  const providerLabel =
    formData.imageModel === "gemini" ? "Google Gemini" : "OpenAI";
  const batchKey = `full-batch:${sessionId ?? "nosession"}`;
  const [fullStatus, setFullStatus] = useState<
    "idle" | "submitting" | "generating" | "done" | "failed"
  >("idle");
  const [fullImages, setFullImages] = useState<string[]>([]);
  const [fullError, setFullError] = useState("");
  const [fullProgress, setFullProgress] = useState<{
    status?: string;
    completed?: number;
    total?: number;
  } | null>(null);
  const pollCancelled = useRef(false);
  useEffect(() => {
    return () => {
      pollCancelled.current = true;
    };
  }, []);

  const startPolling = async (batchId: string) => {
    while (!pollCancelled.current) {
      try {
        const res = await fetch("/api/generate/full/collect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batchId,
            plan: formData.selectedPlan,
            attire: formData.attire,
            background: formData.background,
          }),
        });
        const json = await res.json().catch(() => null);
        if (pollCancelled.current) return;
        if (json?.status === "done") {
          setFullImages(Array.isArray(json.images) ? json.images : []);
          setFullStatus("done");
          if (typeof window !== "undefined") localStorage.removeItem(batchKey);
          return;
        }
        if (json?.status === "failed" || json?.status === "unavailable") {
          setFullStatus("failed");
          setFullError(
            json?.status === "unavailable"
              ? "Saving isn't configured on this environment yet."
              : "Generation failed. Please try again, or use different photos.",
          );
          if (typeof window !== "undefined") localStorage.removeItem(batchKey);
          return;
        }
        // validating / in_progress / finalizing → surface progress, keep polling
        setFullProgress({
          status: typeof json?.status === "string" ? json.status : undefined,
          completed: json?.counts?.completed,
          total: json?.counts?.total ?? fullCount,
        });
      } catch {
        // transient network error — keep polling
      }
      await new Promise((r) => setTimeout(r, 15000));
    }
  };

  // Resume an in-flight batch after a page reload.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = localStorage.getItem(batchKey);
    if (stored) {
      setFullStatus("generating");
      void startPolling(stored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateMore = async () => {
    if (fullStatus === "submitting" || fullStatus === "generating") return;
    setFullError("");
    setFullStatus("submitting");
    try {
      // Reference selfies live in IndexedDB from the upload step. Downscale each
      // one (same helper the preview flow uses) — full-res base64 selfies overflow
      // the ~10 MB request body and truncate the JSON ("Unterminated string…").
      const refs: string[] = [];
      for (const photo of formData.uploadedImages ?? []) {
        const file = await imageStorage.getImage(photo.id);
        if (!file) continue;
        refs.push(await fileToReferenceDataUrl(file));
      }
      if (refs.length === 0) {
        setFullStatus("failed");
        setFullError("We couldn't find your uploaded photos to generate from.");
        return;
      }
      const res = await fetch("/api/generate/full", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: refs,
          gender: formData.gender,
          attire: formData.attire,
          background: formData.background,
          hairColor: formData.hairColor,
          hairType: formData.hairType,
          hairLength: formData.hairLength,
          count: fullCount,
          model: formData.imageModel,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.batchId) {
        setFullStatus("failed");
        setFullError(json?.error || `Request failed (${res.status})`);
        return;
      }
      if (typeof window !== "undefined")
        localStorage.setItem(batchKey, json.batchId);
      setFullStatus("generating");
      void startPolling(json.batchId);
    } catch {
      setFullStatus("failed");
      setFullError("Couldn't start generation. Please try again.");
    }
  };

  // Best-effort: persist the unlocked headshots to Supabase so they show up in
  // the dashboard later. Fully guarded + non-blocking — if Supabase isn't set
  // up or the user is anonymous, the action no-ops and the page is unaffected.
  useEffect(() => {
    const ids = formData.generatedPreviews ?? [];
    if (ids.length === 0) return;
    const key = `headshots-saved:${sessionId ?? "nosession"}`;
    if (typeof window !== "undefined" && sessionStorage.getItem(key)) return;

    let cancelled = false;
    const save = async () => {
      try {
        const images: { data: string }[] = [];
        for (const id of ids) {
          const file = await imageStorage.getImage(id);
          if (!file) continue;
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result as string);
            r.onerror = reject;
            r.readAsDataURL(file);
          });
          images.push({ data: dataUrl });
        }
        if (cancelled || images.length === 0) return;
        const res = await saveGeneratedHeadshots({
          sessionId: sessionId ?? undefined,
          plan: formData.selectedPlan,
          attire: formData.attire,
          background: formData.background,
          images,
        });
        if (res.success && typeof window !== "undefined") {
          sessionStorage.setItem(key, "1");
        }
      } catch (e) {
        // Never surface — this is an optional enhancement.
        console.warn("Headshot save (non-fatal):", e);
      }
    };
    void save();
    return () => {
      cancelled = true;
    };
  }, [
    formData.generatedPreviews,
    formData.selectedPlan,
    formData.attire,
    formData.background,
    sessionId,
  ]);

  // Best-effort: auto-email the unlocked headshots to the signed-in user once.
  // Guarded + non-blocking — no-ops if email/login isn't configured; the manual
  // "Email My Headshots" button stays available as a fallback / resend.
  useEffect(() => {
    const ids = formData.generatedPreviews ?? [];
    if (ids.length === 0) return;
    const key = `headshots-emailed:${sessionId ?? "nosession"}`;
    if (typeof window !== "undefined" && sessionStorage.getItem(key)) {
      setEmailed(true);
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const images: string[] = [];
        for (const id of ids) {
          const file = await imageStorage.getImage(id);
          if (!file) continue;
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result as string);
            r.onerror = reject;
            r.readAsDataURL(file);
          });
          images.push(dataUrl);
        }
        if (cancelled || images.length === 0) return;
        const res = await emailGeneratedHeadshots({
          images,
          plan: formData.selectedPlan,
          name: formData.name,
        });
        if (res.success) {
          if (!cancelled) setEmailed(true);
          if (typeof window !== "undefined") sessionStorage.setItem(key, "1");
        }
        // skipped/failed → stay silent; the manual button remains available.
      } catch (e) {
        console.warn("Auto email headshots (non-fatal):", e);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [formData.generatedPreviews, formData.selectedPlan, formData.name, sessionId]);

  const summaryRows = useMemo(() => {
    const rows: { label: string; value: string }[] = [];

    const pushIfPresent = (key: keyof typeof PRETTY_LABELS) => {
      const raw = (formData as unknown as Record<string, unknown>)[key];
      if (Array.isArray(raw)) {
        if (raw.length === 0) return;
        rows.push({
          label: PRETTY_LABELS[key],
          value: raw.map((v) => formatValue(String(v))).join(", "),
        });
      } else if (typeof raw === "string" && raw.length > 0) {
        rows.push({
          label: PRETTY_LABELS[key],
          value: key === "ageGroup" ? raw : formatValue(raw),
        });
      }
    };

    pushIfPresent("gender");
    pushIfPresent("ageGroup");
    pushIfPresent("ethnicity");
    pushIfPresent("bodyType");
    pushIfPresent("hairColor");
    pushIfPresent("hairLength");
    pushIfPresent("hairType");
    pushIfPresent("attire");
    pushIfPresent("background");
    pushIfPresent("glassesPreference");

    const uploaded = Array.isArray(formData.uploadedImages)
      ? formData.uploadedImages.length
      : 0;
    if (uploaded > 0) {
      rows.push({ label: "Selfies Uploaded", value: `${uploaded} photos` });
    }

    return rows;
  }, [formData]);

  // Bundle the unlocked (watermark-free) headshots into a ZIP and download it.
  // Self-contained: the images live in IndexedDB, so this needs no backend.
  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const ids = formData.generatedPreviews ?? [];
      const zip = new JSZip();
      // Name the folder + files after the user (e.g. "Jane-Doe-headshots/").
      const nameSlug = slugifyName(formData.name);
      const folderName = `${nameSlug}-headshots`;
      const folder = zip.folder(folderName) ?? zip;
      let added = 0;

      for (let i = 0; i < ids.length; i++) {
        const file = await imageStorage.getImage(ids[i]);
        if (!file) continue;
        const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
        folder.file(`${nameSlug}_headshot_${i + 1}.${ext}`, await file.arrayBuffer());
        added++;
      }

      if (added === 0) {
        toast.error("No headshots found to download.");
        return;
      }

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${folderName}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${added} headshot${added > 1 ? "s" : ""}.`);
    } catch (err) {
      console.error("Failed to build headshots ZIP", err);
      toast.error("Couldn't prepare your download. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  // Email the unlocked headshots (as attachments) to the signed-in user's email.
  // Best-effort: no-ops gracefully if email service / login isn't configured.
  const handleEmail = async () => {
    if (isEmailing) return;
    setIsEmailing(true);
    try {
      const ids = formData.generatedPreviews ?? [];
      const images: string[] = [];
      for (const id of ids) {
        const file = await imageStorage.getImage(id);
        if (!file) continue;
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result as string);
          r.onerror = reject;
          r.readAsDataURL(file);
        });
        images.push(dataUrl);
      }
      if (images.length === 0) {
        toast.error("No headshots found to email.");
        return;
      }

      const res = await emailGeneratedHeadshots({
        images,
        plan: formData.selectedPlan,
        name: formData.name,
      });
      if (res.success) {
        setEmailed(true);
        toast.success(`Sent to ${res.to}.`);
      } else if (res.reason === "not-configured") {
        toast.message(
          "Email delivery isn't set up yet (no email service configured). You can still download your headshots below.",
        );
      } else if (res.reason === "no-recipient") {
        toast.message(
          "We couldn't find an email to send to — please sign in first, then try again.",
        );
      } else if (res.skipped) {
        toast.message(
          "Email isn't available right now. You can still download your headshots below.",
        );
      } else {
        toast.error("Couldn't send the email. Please try again.");
      }
    } catch (err) {
      console.warn("Email headshots failed:", err);
      toast.error("Couldn't send the email. Please try again.");
    } finally {
      setIsEmailing(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-10 pb-28">
      {/* Success icon + title */}
      <div className="text-center space-y-4">
        <div className="flex justify-center">
          <span className="inline-flex size-20 sm:size-24 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2
              className="size-12 sm:size-14 text-emerald-600"
              strokeWidth={2.25}
            />
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-tight">
          Payment Successful!
        </h1>
        <p className="text-gray-600 text-base sm:text-lg">
          Thank you for your purchase. Your headshots are unlocked below.
        </p>
      </div>

      {/* Unlocked headshots — same previews, now WITHOUT the watermark */}
      {unlockedPreviews.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-center">
            Your headshots are unlocked
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {unlockedPreviews.map((src, i) => (
              <div
                key={`${src}-${i}`}
                className="relative aspect-4/5 rounded-xl overflow-hidden bg-gray-100 border border-gray-200"
              >
                <Image
                  src={src}
                  alt={`Headshot ${i + 1}`}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                  className="object-cover object-top"
                  unoptimized
                />
              </div>
            ))}
          </div>

          {/* Email my headshots — secondary action */}
          <div className="flex justify-center pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={handleEmail}
              disabled={isEmailing || emailed}
              className="gap-2"
            >
              {isEmailing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Sending…
                </>
              ) : emailed ? (
                <>
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  Emailed to you
                </>
              ) : (
                <>
                  <Mail className="size-4" />
                  Email My Headshots
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Generate the full paid set (40 / 100 / 150) via the Batch API */}
      <div className="space-y-4">
        <div className="text-center space-y-1">
          <h2 className="text-lg sm:text-xl font-bold">Your full headshot set</h2>
          <p className="text-sm text-gray-600">
            Generate all {fullCount} headshots included in your plan.
          </p>
        </div>

        {fullStatus === "done" ? (
          <div className="space-y-3">
            {/* Clear success banner once the full set has finished generating. */}
            <div className="flex flex-col items-center gap-1 rounded-2xl border border-green-200 bg-green-50 px-6 py-5 text-center">
              <CheckCircle2 className="size-7 text-green-600" />
              <p className="text-lg font-bold text-green-800">
                Generation Completed
              </p>
              <p className="text-sm text-green-700">
                All {fullImages.length} of your headshots are ready.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {fullImages.map((src, i) => (
                <div
                  key={`${src}-${i}`}
                  className="relative aspect-4/5 rounded-xl overflow-hidden bg-gray-100 border border-gray-200"
                >
                  <Image
                    src={src}
                    alt={`Headshot ${i + 1}`}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    className="object-cover object-top"
                    unoptimized
                  />
                </div>
              ))}
            </div>
            <p className="text-center text-sm text-gray-500">
              {fullImages.length} headshots saved to{" "}
              <a
                href="/my-headshots"
                className="font-medium text-blue-600 underline"
              >
                My Headshots
              </a>
              .
            </p>
          </div>
        ) : fullStatus === "generating" ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-6 py-10 text-center">
            <Loader2 className="size-6 animate-spin text-blue-500" />
            <p className="font-medium text-blue-800">
              Generating your {fullCount} headshots…
            </p>
            <p className="text-sm font-medium text-blue-700">
              {fullProgress?.status === "validating"
                ? "Queued for processing"
                : fullProgress?.status === "finalizing"
                  ? "Finalizing"
                  : "Processing"}
              {typeof fullProgress?.completed === "number" && fullProgress?.total
                ? ` — ${fullProgress.completed}/${fullProgress.total} ready`
                : ""}
            </p>
            <p className="max-w-md text-sm text-gray-600">
              This runs on {providerLabel}&apos;s Batch API and can take anywhere from a few
              minutes to a few hours (it starts in a queue, so progress can sit at
              0 for a while). You can safely leave this page — they&apos;ll be
              waiting in{" "}
              <a href="/my-headshots" className="underline">
                My Headshots
              </a>
              , and here when you return.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            {fullError && (
              <p className="max-w-md text-center text-sm text-red-500">
                {fullError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                onClick={handleGenerateMore}
                disabled={fullStatus === "submitting"}
                className="gap-2 bg-blue-500 hover:bg-blue-600 text-white"
              >
                {fullStatus === "submitting" ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Starting…
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" />
                    Generate More Headshots ({fullCount})
                  </>
                )}
              </Button>
              {/* Take the user to the dashboard gallery where ALL generated
                  headshots (previews + the full Batch set) are collected. */}
              <Button asChild variant="outline" className="gap-2">
                <Link href="/my-headshots">
                  <Images className="size-4" />
                  Go to My Headshots
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Order details card */}
      {selectedPlan && (
        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-emerald-600" strokeWidth={2.5} />
            <h2 className="text-lg font-bold">Order Details</h2>
          </div>

          <div className="flex items-baseline justify-between gap-3 flex-wrap">
            <p className="text-base sm:text-lg font-semibold text-gray-900">
              {selectedPlan.name} Plan
              <span className="text-gray-400 font-normal mx-2">·</span>
              <span className="font-normal text-gray-700">
                {selectedPlan.headshots} professional headshots
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 text-base">
            <span className="text-2xl font-bold text-gray-900">
              ${selectedPlan.price}
            </span>
            <span className="text-gray-400">·</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-emerald-500 text-white">
              Paid
            </span>
          </div>

          <div className="border-t border-emerald-200/70 pt-3 space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-x-2 text-gray-700">
              <span className="font-medium text-gray-600">Order ID:</span>
              <span className="font-mono font-semibold text-gray-900">
                {orderId}
              </span>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-gray-700">
              <Mail className="size-4 text-gray-500 shrink-0" />
              <span>Receipt sent to your email</span>
            </p>
          </div>
        </div>
      )}

      {/* Your selections card */}
      {summaryRows.length > 0 && (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold mb-4">Your Selections</h2>
          <ul className="divide-y divide-gray-100">
            {summaryRows.map((row) => (
              <li
                key={row.label}
                className="py-3 flex items-start justify-between gap-4 text-sm sm:text-base"
              >
                <span className="text-gray-600 font-medium">{row.label}</span>
                <span className="text-gray-900 text-right">{row.value}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Trust footer */}
      <p className="inline-flex items-center justify-center gap-2 w-full text-sm text-gray-600">
        <ShieldCheck className="size-4 text-emerald-600" />
        Your purchase is covered by our 100% Money-Back Guarantee
      </p>

      {/* Floating sticky CTA */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[90%] max-w-sm z-20">
        <Button
          type="button"
          onClick={handleDownload}
          disabled={isDownloading || unlockedPreviews.length === 0}
          className="w-full py-6 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white rounded-sm text-lg font-medium shadow-sm cursor-pointer disabled:cursor-not-allowed"
        >
          {isDownloading ? (
            <>
              <Loader2 className="size-5 animate-spin" />
              Preparing download…
            </>
          ) : (
            <>
              Download My Headshots
              <Download className="size-5" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
