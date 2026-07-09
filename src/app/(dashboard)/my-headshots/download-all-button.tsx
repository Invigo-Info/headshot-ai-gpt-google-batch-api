"use client";

import { useState } from "react";
import JSZip from "jszip";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

// "Download All" — fetch every signed headshot URL in the browser, bundle them
// into a single ZIP with JSZip, and trigger a download. Runs entirely
// client-side (same approach as the payment-success page); the signed URLs are
// valid for ~1h, so any that have expired are skipped rather than failing the
// whole download.
export function DownloadAllButton({ urls }: { urls: string[] }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  const handleDownload = async () => {
    if (busy || urls.length === 0) return;
    setBusy(true);
    setDone(0);
    try {
      const zip = new JSZip();
      const folder = zip.folder("my-headshots") ?? zip;
      const pad = urls.length >= 100 ? 3 : 2;
      let added = 0;
      let completed = 0;

      // Fetch a few at a time so 40–150 images don't fire all at once.
      const CONCURRENCY = 6;
      const queue = Array.from(urls.entries());
      const worker = async () => {
        for (;;) {
          const next = queue.shift();
          if (!next) return;
          const [i, url] = next;
          try {
            const res = await fetch(url);
            if (res.ok) {
              const blob = await res.blob();
              const ext = (blob.type.split("/")[1] || "png").replace(
                "jpeg",
                "jpg",
              );
              const name = `headshot_${String(i + 1).padStart(pad, "0")}.${ext}`;
              folder.file(name, blob);
              added++;
            }
          } catch {
            // Skip this image (e.g. an expired signed URL) and keep going.
          }
          completed++;
          setDone(completed);
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker),
      );

      if (added === 0) {
        toast.error(
          "Couldn't fetch your headshots. Please refresh the page and try again.",
        );
        return;
      }

      const outBlob = await zip.generateAsync({ type: "blob" });
      const href = URL.createObjectURL(outBlob);
      const a = document.createElement("a");
      a.href = href;
      a.download = "my-headshots.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);

      toast.success(
        added === urls.length
          ? `Downloaded ${added} headshot${added > 1 ? "s" : ""}.`
          : `Downloaded ${added} of ${urls.length} (some links expired — refresh to get the rest).`,
      );
    } catch (err) {
      console.error("Download all failed", err);
      toast.error("Couldn't prepare your download. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      onClick={handleDownload}
      disabled={busy || urls.length === 0}
      className="gap-2"
    >
      {busy ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          Preparing… {done}/{urls.length}
        </>
      ) : (
        <>
          <Download className="size-4" />
          Download All ({urls.length})
        </>
      )}
    </Button>
  );
}
