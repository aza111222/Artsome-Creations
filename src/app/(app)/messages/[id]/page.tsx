import { redirect } from "next/navigation";
import { ChatPage } from "@/components/chat/chat-page";
import { loadChat } from "@/lib/chat-server";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const data = await loadChat((await params).id);
  if (data === "missing") redirect("/messages");
  return <ChatPage data={data} />;
}
