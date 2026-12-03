"use client";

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
  return (
    <LeadChat
      key={lead.id}
      leadId={lead.id}
      side={side}
      me={user.id}
      clientId={lead.client_id}
      title={side === "staff" ? lead.contact_name : data.brief?.project_name || t.chat.list.untitled}
      open={lead.stage !== "won" && lead.stage !== "lost"}
      hasClient={lead.client_id !== null}
      won={lead.stage === "won"}
      messages={data.messages}
      brief={data.brief}
      items={data.items}
    />
  );
}
