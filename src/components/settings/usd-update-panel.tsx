"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { closeDialog, onDialogCancel, openDialog } from "@/lib/motion";

export type UsdChange = {
  key: string;
  name: string;
  price: { from: number; to: number };
  min: { from: number; to: number };
};

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

/**
 * "Update USD prices": a side panel that lists every service whose USD no longer matches PKR + abroad %.
 * Update on a line fills only that service's USD boxes; Update all fills every line. The list bar's Save keeps them.
 */
export function UsdUpdatePanel({
  changes,
  onUpdate,
  onUpdateAll,
  onClose,
}: {
  changes: UsdChange[];
  onUpdate: (key: string) => void;
  onUpdateAll: (keys: string[]) => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const u = t.rates.usdPanel;
  const ref = useRef<HTMLDialogElement>(null);
  // The list is fixed when the panel opens; a line only flips to "Updated" so nothing jumps around.
  const [items] = useState(changes);
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    openDialog(ref.current);
  }, []);

  const left = items.filter((c) => !done.has(c.key));
  const mark = (keys: string[]) => setDone((d) => new Set([...d, ...keys]));

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="sheet"
      aria-labelledby="usd-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && closeDialog(ref.current)}
    >
      <div className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="usd-title" className="text-xl">
              {u.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{items.length === 0 ? u.none : u.intro.replace("{n}", String(items.length))}</p>
          </div>
          <button type="button" className="btn-icon min-h-11 flex-none text-muted" aria-label={u.close} onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        {items.length > 0 ? (
          <ul className="thin-scroll -mr-2 flex-1 overflow-y-auto pr-2">
            {items.map((c) => {
              const ok = done.has(c.key);
              return (
                <li key={c.key} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="mt-0.5 text-sm tabular-nums">
                      <span className="text-muted">{u.price} </span>
                      <span className="text-muted">{usd(c.price.from)}</span>
                      <span className="mx-1.5 text-muted">→</span>
                      <b>{usd(c.price.to)}</b>
                    </p>
                    <p className="text-sm tabular-nums">
                      <span className="text-muted">{u.min} </span>
                      <span className="text-muted">{usd(c.min.from)}</span>
                      <span className="mx-1.5 text-muted">→</span>
                      <b>{usd(c.min.to)}</b>
                    </p>
                  </div>
                  {ok ? (
                    <span className="flex-none text-sm font-semibold text-ok">{u.updated}</span>
                  ) : (
                    <button
                      type="button"
                      className="btn-ghost btn-compact flex-none"
                      onClick={() => {
                        onUpdate(c.key);
                        mark([c.key]);
                      }}
                    >
                      {u.update}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex-1" />
        )}

        <p className="text-xs text-muted">{u.note}</p>
        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <button type="button" className="btn-ghost btn-compact" onClick={() => closeDialog(ref.current)}>
            {u.close}
          </button>
          <button
            type="button"
            className="btn btn-compact"
            disabled={left.length === 0}
            onClick={() => {
              const keys = left.map((c) => c.key);
              onUpdateAll(keys);
              mark(keys);
              closeDialog(ref.current);
            }}
          >
            {u.updateAll.replace("{n}", String(left.length))}
          </button>
        </div>
      </div>
    </dialog>
  );
}
