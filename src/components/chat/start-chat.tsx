"use client";

import { MessageSquare, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MAX_MESSAGE, chatError } from "@/lib/chat";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

/** Client: start a conversation instead of the order form. */
export function StartChat() {
  const { t } = useLanguage();
  const s = t.chat.start;
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof t.chat.errors | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !text.trim()) return;
    if (!navigator.onLine) return setError("offline");
    setBusy(true);
    setError(null);
    try {
      const { data, error: failed } = await createClient().rpc("start_lead_chat", { p_body: text.trim() });
      if (failed) setError(chatError(failed));
      else {
        router.push(`/messages/${data as string}`);
        router.refresh();
        return;
      }
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-lg flex-col gap-4 py-10">
      <span className="flex size-12 items-center justify-center rounded-full bg-soft text-accent">
        <MessageSquare aria-hidden className="size-6" />
      </span>
      <div>
        <h2 className="text-2xl">{s.title}</h2>
        <p className="mt-1 text-muted">{s.body}</p>
      </div>
      <label>
        <span className="sr-only">{s.placeholder}</span>
        <textarea className="field min-h-32 py-3" value={text} maxLength={MAX_MESSAGE} placeholder={s.placeholder} onChange={(e) => setText(e.target.value)} />
      </label>
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {t.chat.errors[error]}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy || !text.trim()}>{busy ? t.chat.sending : s.send}</button>
        <Link href="/projects/new" className="font-semibold text-accent">{s.orForm}</Link>
      </div>
    </form>
  );
}
