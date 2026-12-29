import { useState, type ReactNode } from "react";
import { cn } from "../utils/cn";

export function WithTabs({ labels, panes }: { labels: string[]; panes: ReactNode[] }) {
  const [i, setI] = useState(0);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="inline-flex shrink-0 self-start rounded-md border border-line-strong bg-white p-[3px]" role="tablist">
        {labels.map((l, k) => (
          <button key={l} role="tab" aria-selected={i === k} onClick={() => setI(k)} className={cn("h-7 rounded-[4px] px-3 text-[13px]", i === k ? "bg-brand-50 font-medium text-brand-700" : "text-ink-600 hover:bg-wash")}>
            {l}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{panes[i]}</div>
    </div>
  );
}
