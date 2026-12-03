import { BRIEF_COLUMNS, MESSAGE_COLUMNS, type BriefItem, type ChatBrief, type Message } from "@/lib/chat";
import type { ChatData } from "@/components/chat/chat-page";
import { createClient } from "@/lib/supabase/server";

/** Loads one lead's chat. Row level security decides what comes back; null means not visible. */
export async function loadChat(id: string): Promise<ChatData | null | "missing"> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return "missing";
  const supabase = await createClient();
  const [lead, messages, brief, items] = await Promise.all([
    supabase.from("leads").select("id, client_id, contact_name, stage").eq("id", id).maybeSingle(),
    supabase.from("lead_messages").select(MESSAGE_COLUMNS).eq("lead_id", id).order("id").limit(500),
    supabase.from("lead_briefs").select(BRIEF_COLUMNS).eq("lead_id", id).maybeSingle(),
    supabase.from("lead_brief_items").select("id, message_id, body").eq("lead_id", id).order("id"),
  ]);
  if (lead.error || messages.error) return null;
  if (!lead.data) return "missing";
  return {
    lead: lead.data as ChatData["lead"],
    messages: (messages.data ?? []) as Message[],
    brief: (brief.data as ChatBrief | null) ?? null,
    items: (items.data ?? []) as BriefItem[],
  };
}
