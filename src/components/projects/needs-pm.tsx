"use client";

import { TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { shortDate } from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";

type Waiting = { order_id: string; lead_id: string; code: string; client: string; project: string | null; deadline: string | null };
type Data = { projects: Waiting[]; pms: { id: string; name: string }[] };

/** Owner's dashboard: started projects that still need a PM. Hidden when there are none. */
export function NeedsPm() {
  const { t } = useLanguage();
  const n = t.needsPm;
  const [data, setData] = useState<Data | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: result, error } = await createClient().rpc("projects_needing_pm");
    if (!error) setData(result as Data);
  }, []);
  useEffect(() => {
    // Loading from the database is the effect's job; state is set when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!data || (data.projects.length === 0 && !done)) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <h3 className="text-xl">{n.title}</h3>
        {data.projects.length ? (
          <span className="rounded-full bg-soft px-2.5 py-1 text-xs font-bold text-accent">{n.count.replace("{n}", String(data.projects.length))}</span>
        ) : null}
      </div>
      <div role="status" className="empty:hidden">
        {done ? <p className="enter rounded-[10px] bg-soft p-3.5">{done}</p> : null}
      </div>
      {data.projects.map((p) => (
        <Pick
          key={p.order_id}
          project={p}
          pms={data.pms}
          onDone={async (pm) => {
            setDone(n.done.replace("{project}", p.project || p.code).replace("{pm}", pm));
            await load();
          }}
        />
      ))}
    </section>
  );
}

function Pick({ project, pms, onDone }: { project: Waiting; pms: Data["pms"]; onDone: (pm: string) => Promise<void> }) {
  const { t } = useLanguage();
  const n = t.needsPm;
  const [pm, setPm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const chosen = pms.find((x) => x.id === pm);

  async function give() {
    if (!pm || busy) return;
    setBusy(true);
    setError(false);
    const { error: failed } = await createClient().rpc("assign_pm", { p_order: project.order_id, p_pm: pm });
    if (failed) setError(true);
    else await onDone(chosen?.name ?? "");
    setBusy(false);
  }

  return (
    <article className="flex flex-col gap-3 rounded-[14px] border border-line bg-card p-5">
      <div>
        <b>{project.project || project.code}</b>
        <p className="text-sm text-muted">
          {project.client} · {project.code}
          {project.deadline ? ` · ${n.delivery.replace("{date}", shortDate(project.deadline))}` : ""}
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">{n.pick}</legend>
        {pms.map((x) => (
          <label
            key={x.id}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 transition-colors ${pm === x.id ? "border-btn bg-soft" : "border-line hover:border-muted"}`}
          >
            <input type="radio" name={`pm-${project.order_id}`} className="size-4 accent-[var(--btn)]" checked={pm === x.id} onChange={() => setPm(x.id)} />
            {x.name}
          </label>
        ))}
      </fieldset>
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4" />
          {n.error}
        </p>
      ) : null}
      <button type="button" className="btn btn-compact self-start" disabled={!pm || busy} onClick={() => void give()}>
        {chosen ? n.give.replace("{name}", chosen.name) : n.giveEmpty}
      </button>
    </article>
  );
}
