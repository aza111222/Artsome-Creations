"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";

/**
 * File types to deliver: tick from the services' lists, or type another one.
 * A typed one counts straight away; a Sale Lead can put it on the list later.
 */
export function FormatPicker({ choices, value, onChange, compact = false }: { choices: string[]; value: string[]; onChange: (next: string[]) => void; compact?: boolean }) {
  const { t } = useLanguage();
  const b = t.brief;
  const [typed, setTyped] = useState("");
  const extra = value.filter((v) => !choices.some((c) => c.toLowerCase() === v.toLowerCase()));
  const all = [...choices, ...extra];
  const toggle = (item: string, on: boolean) => onChange(on ? [...value, item] : value.filter((v) => v !== item));

  function add() {
    const text = typed.trim().slice(0, 40);
    if (!text) return;
    const known = all.find((c) => c.toLowerCase() === text.toLowerCase());
    if (!value.includes(known ?? text) && value.length < 20) onChange([...value, known ?? text]);
    setTyped("");
  }

  return (
    <div className="flex flex-col">
      {all.map((choice) => (
        <label key={choice} className={`flex items-center gap-3 ${compact ? "min-h-9 text-sm" : "min-h-11"}`}>
          <input
            type="checkbox"
            className={`${compact ? "size-4" : "size-5"} accent-[var(--btn)]`}
            checked={value.includes(choice)}
            onChange={(e) => toggle(choice, e.target.checked)}
          />
          {choice}
        </label>
      ))}
      <div className="mt-1.5 flex gap-2">
        <input
          className={`field min-w-0 flex-1 ${compact ? "font-normal" : ""}`}
          value={typed}
          maxLength={40}
          placeholder={b.otherFormatPh}
          aria-label={b.otherFormat}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn-ghost btn-compact flex-none" disabled={!typed.trim()} onClick={add}>
          <Plus aria-hidden className="size-4" />
          {b.addFormat}
        </button>
      </div>
    </div>
  );
}
