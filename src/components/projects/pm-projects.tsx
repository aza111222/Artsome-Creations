"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n";

export type PmProject = { id: string; contact_name: string; project_name: string | null };

/** The PM's projects. Each opens the project chat with the scope beside it. */
export function PmProjects({ projects }: { projects: PmProject[] | null }) {
  const { t } = useLanguage();
  const p = t.pmProjects;
  if (!projects) return <p role="alert" className="text-muted">{p.loadFailed}</p>;
  if (projects.length === 0)
    return (
      <div className="mx-auto max-w-3xl rounded-[14px] border border-line bg-card px-6 py-12 text-center">
        <p className="font-display text-xl font-semibold">{p.emptyTitle}</p>
        <p className="mt-1 text-muted">{p.empty}</p>
      </div>
    );
  return (
    <ul className="mx-auto max-w-3xl overflow-hidden rounded-[14px] border border-line bg-card">
      {projects.map((x) => (
        <li key={x.id} className="border-t border-line first:border-t-0">
          <Link href={`/leads/${x.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-bg/70">
            <span className="min-w-0 flex-1">
              <b className="block truncate">{x.project_name || p.untitled}</b>
              <span className="block truncate text-sm text-muted">{x.contact_name}</span>
            </span>
            <ChevronRight aria-hidden className="size-5 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
