"use client";

import { Crown, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

type Lists = { me: string; pms: { id: string; name: string; running: number }[] };

/** Owner only: who leads a started project. The Owner can give it to a PM or take it himself, whenever he wants. */
export function OwnerLead({ orderId, leadName, onChanged }: { orderId: string; leadName: string | null; onChanged: () => Promise<void> }) {
  const { t } = useLanguage();
  const l = t.staffOrder.lead;
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<Lists | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || lists) return;
    let live = true;
    void createClient()
      .rpc("projects_needing_pm")
      .then(({ data, error: failed }) => {
        if (!live || failed || !data) return;
        const d = data as { me: string; pms: { id: string; name: string; running: number }[] };
        setLists({ me: d.me, pms: d.pms ?? [] });
      });
    return () => {
      live = false;
    };
  }, [open, lists]);

  async function give(id: string) {
    if (busy) return;
    setBusy(id);
    setError(null);
    const { error: failed } = await createClient().rpc("assign_pm", { p_order: orderId, p_pm: id });
    if (failed) setError(failed.message?.includes("pm_already_set") ? l.same : l.failed);
    else {
      setOpen(false);
      await onChanged();
    }
    setBusy(null);
  }

  const row = "flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line px-3.5 text-left text-sm font-semibold hover:bg-soft disabled:opacity-60";
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-muted">{l.title}</span>
          <b>{leadName ?? l.none}</b>
        </span>
        <button type="button" className="btn-ghost !min-h-10" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? l.close : l.change}
        </button>
      </div>
      {open ? (
        <div className="flex flex-col gap-2 pt-1">
          {lists ? (
            <>
              <button type="button" className={row} disabled={busy !== null} onClick={() => void give(lists.me)}>
                <span className="flex items-center gap-2">
                  <Crown aria-hidden className="size-4 text-accent" />
                  {l.me}
                </span>
              </button>
              {lists.pms.map((pm) => (
                <button key={pm.id} type="button" className={row} disabled={busy !== null || pm.name === leadName} onClick={() => void give(pm.id)}>
                  <span className="flex items-center gap-2">
                    <Users aria-hidden className="size-4 text-accent" />
                    {pm.name}
                  </span>
                  <span className="font-normal text-muted">{pm.name === leadName ? l.current : l.running.replace("{n}", String(pm.running))}</span>
                </button>
              ))}
            </>
          ) : (
            <p className="text-muted" role="status">{t.quote.loading}</p>
          )}
          {error ? <p role="alert" className="font-semibold text-accent">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
