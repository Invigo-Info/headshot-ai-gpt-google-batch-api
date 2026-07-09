"use client";

import { useFormStore } from "@/store/form-store";
import { cn } from "@/lib/utils";

// TESTING-ONLY control to pick which image backend (OpenAI vs Gemini) generates
// the previews and the paid batch, so we can compare speed + quality. Gated
// behind NEXT_PUBLIC_ENABLE_MODEL_PICKER — renders nothing in production, where
// the flow uses a single model.
const MODEL_PICKER_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_MODEL_PICKER === "true";

const OPTIONS: { value: "openai" | "gemini"; label: string; sub: string }[] = [
  { value: "openai", label: "OpenAI", sub: "gpt-image-2" },
  { value: "gemini", label: "Gemini", sub: "nano banana" },
];

export function ModelPicker({ className }: { className?: string }) {
  const { formData, updateFormData } = useFormStore();
  if (!MODEL_PICKER_ENABLED) return null;

  const current = formData.imageModel || "openai";

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-sm rounded-xl border border-amber-300 bg-amber-50 p-3",
        className,
      )}
    >
      <p className="mb-2 text-center text-xs font-medium text-amber-700">
        Testing · choose the image model
      </p>
      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map((opt) => {
          const active = current === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateFormData({ imageModel: opt.value })}
              aria-pressed={active}
              className={cn(
                "flex flex-col items-center rounded-lg border px-3 py-2 text-sm transition-colors",
                active
                  ? "border-neutral-900 bg-white font-semibold text-neutral-900 shadow-sm"
                  : "border-transparent bg-white/50 text-neutral-500 hover:bg-white",
              )}
            >
              <span>{opt.label}</span>
              <span className="text-[11px] font-normal text-neutral-400">
                {opt.sub}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
