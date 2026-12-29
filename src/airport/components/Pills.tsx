import { cn } from "../utils/cn";
export function Pills({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex overflow-hidden rounded-md border border-line-strong text-xs">
      {items.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)} className={cn("px-3 py-1", k === value ? "bg-navy-900 text-white" : "bg-white text-ink-700 hover:bg-wash")}>{label}</button>
      ))}
    </div>
  );
}
