import { StartChat } from "@/components/chat/start-chat";
import { PickFromList } from "@/components/pages";
import { createClient } from "@/lib/supabase/server";

export default async function MessagesPage() {
  const supabase = await createClient();
  // A client with no open chat sees the start form; otherwise they pick one from the list.
  const { count } = await supabase.from("leads").select("id", { count: "exact", head: true }).eq("source", "chat").not("stage", "in", "(won,lost)");
  return count ? <PickFromList kind="messages" /> : <StartChat />;
}
