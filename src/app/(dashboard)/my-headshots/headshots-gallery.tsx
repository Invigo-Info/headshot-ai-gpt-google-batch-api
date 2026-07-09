"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import type { UserHeadshot, HeadshotProvider } from "@/actions/headshot-actions";
import { DownloadAllButton } from "./download-all-button";

type Filter = "all" | HeadshotProvider;

const PROVIDER_LABELS: Record<HeadshotProvider, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  other: "Other",
};

export function HeadshotsGallery({ headshots }: { headshots: UserHeadshot[] }) {
  const [filter, setFilter] = useState<Filter>("all");

  // Counts per provider — drives which tabs render (hide empty providers).
  const counts = useMemo(() => {
    const c: Record<HeadshotProvider, number> = { openai: 0, gemini: 0, other: 0 };
    for (const s of headshots) c[s.provider] += 1;
    return c;
  }, [headshots]);

  const visible = useMemo(
    () => (filter === "all" ? headshots : headshots.filter((s) => s.provider === filter)),
    [headshots, filter],
  );

  // "all" + only the providers that actually have headshots.
  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: headshots.length },
    ...(["openai", "gemini", "other"] as HeadshotProvider[])
      .filter((p) => counts[p] > 0)
      .map((p) => ({ key: p, label: PROVIDER_LABELS[p], count: counts[p] })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Provider tabs — only shown when there's more than one group. */}
        {tabs.length > 2 ? (
          <div className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  filter === t.key
                    ? "bg-white text-neutral-900 shadow-sm"
                    : "text-gray-600 hover:text-neutral-900",
                )}
              >
                {t.label}
                <span className="ml-1.5 text-xs text-gray-400">{t.count}</span>
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        {visible.length > 0 && (
          <DownloadAllButton urls={visible.map((s) => s.url)} />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {visible.map((shot) => (
          <a
            key={shot.id}
            href={shot.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative aspect-4/5 overflow-hidden rounded-xl border border-gray-200 bg-gray-100"
          >
            <Image
              src={shot.url}
              alt="Generated headshot"
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
              unoptimized
            />
          </a>
        ))}
      </div>
    </div>
  );
}
