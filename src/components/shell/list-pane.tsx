"use client";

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
      <input
        type="search"
        name="search"
        autoComplete="off"
        className="field"
        aria-label={searchLabel}
        placeholder={searchLabel}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {kind === "messages" ? <ConversationList query={query} /> : null}
      {FILTERS[kind].length ? (
      <div role="group" aria-label={t.lists.filters} className="flex flex-wrap gap-1">
        {FILTERS[kind].map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
            className="min-h-11 rounded-full px-3.5 text-sm font-semibold text-muted transition-colors hover:text-text aria-pressed:bg-soft aria-pressed:text-accent"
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
