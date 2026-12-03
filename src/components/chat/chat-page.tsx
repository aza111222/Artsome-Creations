"use client";

import Link from "next/link";
import { LeadChat } from "@/components/chat/lead-chat";
import { useCurrentUser } from "@/components/current-user";
import type { BriefItem, ChatBrief, Message } from "@/lib/chat";
import { useLanguage } from "@/lib/i18n";

export type ChatData = {
  lead: { id: string; client_id: string | null; contact_name: string; stage: string };
  messages: Message[];
  brief: ChatBrief | null;
  items: BriefItem[];
};

/** Picks the side from the active role and hands the loaded data to the chat. */
export function ChatPage({ data }: { data: ChatData | null }) {
  const user = useCurrentUser();
  const { t } = useLanguage();
  if (!data) return <p className="py-16 text-center text-muted">{t.chat.loadError}</p>;
  const side = user.role === "client" ? "client" : "staff";
  const { lead } = data;
  // The project start shows in the chat; only people still in the chat see it.
  const started = data.messages.some((m) => m.kind === "project_started" || m.kind === "pm_joined");
  // After the start the Salesperson has left the chat; the PM has taken over.
  if (user.role === "salesperson" && lead.stage === "won") return <HandedOver name={lead.contact_name} />;
  return (
    <LeadChat
      key={lead.id}
      leadId={lead.id}
      side={side}
      me={user.id}
      clientId={lead.client_id}
      title={side === "staff" ? lead.contact_name : data.brief?.project_name || t.chat.list.untitled}
      open={lead.stage !== "lost" && (lead.stage !== "won" || started)}
      pm={user.role === "pm"}
      hasClient={lead.client_id !== null}
      won={lead.stage === "won"}
      messages={data.messages}
      brief={data.brief}
      items={data.items}
    />
  );
}

function HandedOver({ name }: { name: string }) {
  const { t } = useLanguage();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <p className="font-display text-xl font-semibold">{t.chat.handed.title.replace("{name}", name)}</p>
      <p className="text-muted">{t.chat.handed.body}</p>
      <Link href="/leads" className="btn-ghost">{t.chat.handed.back}</Link>
    </div>
  );
}
