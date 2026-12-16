import { Search } from "lucide-react";
import type { ReactNode } from "react";

export type ToolbarChip<K extends string> = { key: K; label: string; count: number };

/**
 * The one toolbar every list page uses (Services, Tasks, Leads): search on the left, filter chips next to it,
 * the main buttons on the right. A view switch (Cards / List, Services / Tasks) sits in its own row above.
 */
export function ListToolbar<K extends string>({
  search,
  chips,
  active,
  onPick,
  chipsLabel,
  lead,
  children,
}: {
  search: { value: string; onChange: (value: string) => void; placeholder: string; label?: string };
  chips?: ToolbarChip<K>[];
  active?: K;
  onPick?: (key: K) => void;
  chipsLabel?: string;
  /** Something small before the search box (a help icon on phones). */
  lead?: ReactNode;
  /** Buttons on the right. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {lead}
      <label className="relative min-w-0 max-w-xs flex-1 max-sm:max-w-none max-sm:basis-full">
        <span className="sr-only">{search.label ?? search.placeholder}</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input className="field w-full !pl-9" type="search" value={search.value} placeholder={search.placeholder} onChange={(e) => search.onChange(e.target.value)} />
      </label>
      {chips && onPick ? <FilterChips chips={chips} active={active} onPick={onPick} label={chipsLabel} /> : null}
      <span className="flex-1" />
      {children}
    </div>
  );
}

/** The round filter chips (selected = dark, with counts). Also used on their own, e.g. the Leads stages. */
export function FilterChips<K extends string>({
  chips,
  active,
  onPick,
  label,
}: {
  chips: ToolbarChip<K>[];
  active?: K;
  onPick: (key: K) => void;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {chips.map((chip) => {
        const on = active === chip.key;
        return (
          <button
            key={chip.key}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(chip.key)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${on ? "bg-text text-card" : "bg-inset text-muted hover:text-text"}`}
          >
            {chip.label}
            <span className="font-normal tabular-nums opacity-70">{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}
