"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { ConversationList } from "@/components/chat/conversation-list";
import { SettingsNav } from "@/components/settings/settings-nav";
import { useLanguage } from "@/lib/i18n";

const FILTERS = {
  messages: [],
  projects: ["all", "review", "progress", "completed"],
} as const;

/** Second sidebar: search and filters. Real rows arrive with the database. */
export function ListPane({ kind }: { kind: keyof typeof FILTERS | "settings" }) {
  if (kind === "settings") return <SettingsNav />;
  return <SearchList kind={kind} />;
}

function SearchList({ kind }: { kind: keyof typeof FILTERS }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const searchLabel = kind === "messages" ? t.chat.list.search : t.lists.searchProjects;
  const emptyText = kind === "messages" ? t.lists.messagesEmpty : t.lists.projectsEmpty;

  return (
    <aside aria-label={searchLabel} className="enter flex h-full w-full flex-col gap-3 overflow-y-auto p-3 md:w-[299px]">
      <label className="relative block">
        <span className="sr-only">{searchLabel}</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          name="search"
          autoComplete="off"
          className="field w-full !pl-9"
          placeholder={searchLabel}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {kind === "messages" ? <ConversationList query={query} /> : null}
      {FILTERS[kind].length ? (
      <div role="group" aria-label={t.lists.filters} className="flex flex-wrap gap-2">
        {FILTERS[kind].map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
            className="inline-flex min-h-9 items-center rounded-full bg-inset px-3.5 text-sm font-semibold text-muted transition-colors hover:text-text aria-pressed:bg-text aria-pressed:text-card"
          >
            {t.lists[name]}
          </button>
        ))}
      </div>
      ) : null}
      {kind === "projects" ? (
        <p role="status" className="px-2 py-6 text-muted">
          {query.trim() ? t.lists.noResults : emptyText}
        </p>
      ) : null}
    </aside>
  );
}
