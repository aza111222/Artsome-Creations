"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

type Row = { id: string; title: string | null; last: string | null; at: string };

/** Client: one row per lead they have with us, newest first. */
export function ConversationList({ query }: { query: string }) {
  const { t } = useLanguage();
  const l = t.chat.list;
  const pathname = usePathname();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const supabase = createClient();
      const [leads, messages] = await Promise.all([
        supabase.from("leads").select("id, created_at, lead_briefs(project_name)").order("created_at", { ascending: false }).limit(100),
        supabase.from("lead_messages").select("lead_id, body, kind, created_at").order("id", { ascending: false }).limit(300),
      ]);
      if (!live) return;
      if (leads.error) return setFailed(true);
      const last = new Map<string, { body: string; at: string }>();
      for (const m of messages.data ?? []) if (!last.has(m.lead_id) && m.kind === "text") last.set(m.lead_id, { body: m.body, at: m.created_at });
      setRows(
        (leads.data ?? [])
          .map((lead) => {
            const brief = Array.isArray(lead.lead_briefs) ? lead.lead_briefs[0] : lead.lead_briefs;
            const m = last.get(lead.id);
            return { id: lead.id, title: (brief as { project_name?: string } | null)?.project_name || null, last: m?.body ?? null, at: m?.at ?? lead.created_at };
          })
          .sort((a, b) => b.at.localeCompare(a.at)),
      );
    })();
    return () => {
      live = false;
    };
  }, [pathname]);

  if (failed) return <p role="alert" className="px-2 py-6 text-muted">{t.chat.loadError}</p>;
  if (!rows) return <div aria-busy="true" className="flex flex-col gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-soft" />)}</div>;

  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => `${r.title ?? l.untitled} ${r.last ?? ""}`.toLowerCase().includes(q)) : rows;
  if (shown.length === 0) return <p role="status" className="px-2 py-6 text-muted">{q ? l.noMatch : l.empty}</p>;

  return (
    <ul className="flex flex-col gap-1">
      {shown.map((row) => {
        const on = pathname === `/messages/${row.id}`;
        return (
          <li key={row.id}>
            <Link
              href={`/messages/${row.id}`}
              aria-current={on ? "page" : undefined}
              className={`flex flex-col rounded-xl px-3 py-2.5 transition-colors hover:bg-soft ${on ? "bg-soft" : ""}`}
            >
              <b className="truncate">{row.title ?? l.untitled}</b>
              <span className="truncate text-sm text-muted">{row.last ?? "-"}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
