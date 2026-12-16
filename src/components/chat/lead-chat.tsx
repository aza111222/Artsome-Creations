"use client";

import { ArrowLeft, ArrowRight, Check, Clock, FileText, PanelRightOpen, Play, Plus, ReceiptText, Send, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import { BriefPanel } from "@/components/chat/brief-panel";
import { ScopePanel } from "@/components/chat/scope-panel";
import { useOrder } from "@/components/chat/client-order";
import { QuoteChatCard, ReplacedQuoteCard, useClientQuote } from "@/components/chat/client-quote";
import { useCompactMenu } from "@/components/shell/shell-layout";
import {
  BRIEF_COLUMNS,
  MAX_MESSAGE,
  MESSAGE_COLUMNS,
  briefStep,
  canEditBrief,
  chatError,
  mergeMessages,
  type BriefItem,
  type ChatBrief,
  type Message,
} from "@/lib/chat";
import { type LeadRegion } from "@/components/chat/region-box";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export type ChatErrorKey = ReturnType<typeof chatError> | "offline";

export type LeadChatProps = {
  leadId: string;
  side: "staff" | "client";
  me: string;
  /** The client's account, so staff can tell their lines apart. */
  clientId: string | null;
  /** Client's name for staff; project name (if any) for the client. */
  title: string;
  open: boolean;
  hasClient: boolean;
  won: boolean;
  /** The project's PM: sees the scope instead of the brief, and cannot edit sales things. */
  pm?: boolean;
  messages: Message[];
  brief: ChatBrief | null;
  items: BriefItem[];
};

/** One conversation about one lead. Staff build the brief beside it; the client sees the brief once it is sent. */
export function LeadChat(props: LeadChatProps) {
  const { leadId, side, me, title, open, hasClient, won, pm = false } = props;
  const { t } = useLanguage();
  const c = t.chat;
  const [messages, setMessages] = useState(props.messages);
  const [brief, setBrief] = useState(props.brief);
  const [items, setItems] = useState(props.items);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChatErrorKey | null>(null);
  // Wide screens show the brief beside the chat; phones open it on request.
  const [panelOpen, setPanelOpen] = useState(true);
  const [phonePanel, setPhonePanel] = useState(false);
  const openPanel = (value: boolean) => {
    setPanelOpen(value);
    setPhonePanel(value);
  };
  const { quote: sent, reload: reloadQuote } = useClientQuote(leadId, side === "client");
  const { order, reload: reloadOrder } = useOrder(leadId, side === "client");
  const refreshOrder = useCallback(async () => {
    await Promise.all([reloadQuote(), reloadOrder()]);
  }, [reloadQuote, reloadOrder]);
  // Counts live system lines (quote sent or accepted, advance received...), so open panels read the database again.
  const [liveTick, setLiveTick] = useState(0);
  const [focusQuote, setFocusQuote] = useState(0);
  const viewQuote = () => {
    openPanel(true);
    setFocusQuote((n) => n + 1);
  };
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [region, setRegion] = useState<LeadRegion | null>(null);
  const showPanel = side === "staff" || brief !== null;
  useCompactMenu(true);

  const refreshBrief = useCallback(async () => {
    const supabase = createClient();
    const [b, i, l] = await Promise.all([
      supabase.from("lead_briefs").select(BRIEF_COLUMNS).eq("lead_id", leadId).maybeSingle(),
      supabase.from("lead_brief_items").select("id, message_id, body").eq("lead_id", leadId).order("id"),
      // The client only needs the currency (their budget is in it), not what the guess saw.
      supabase.from("leads").select(side === "staff" ? "currency, region_signals, region_check" : "currency").eq("id", leadId).maybeSingle(),
    ]);
    if (!l.error && l.data) setRegion(l.data as unknown as LeadRegion);
    if (!b.error) setBrief((b.data as ChatBrief | null) ?? null);
    if (!i.error) setItems((i.data as BriefItem[]) ?? []);
  }, [leadId, side]);

  // Staff see which price list the lead is on and what the guess saw; the client only the currency.
  useEffect(() => {
    let live = true;
    void createClient()
      .from("leads")
      .select(side === "staff" ? "currency, region_signals, region_check" : "currency")
      .eq("id", leadId)
      .maybeSingle()
      .then(({ data }) => live && data && setRegion(data as unknown as LeadRegion));
    return () => {
      live = false;
    };
  }, [leadId, side]);

  const refreshMessages = useCallback(async () => {
    const { data, error: failed } = await createClient().from("lead_messages").select(MESSAGE_COLUMNS).eq("lead_id", leadId).order("id").limit(500);
    if (!failed && data) setMessages((current) => mergeMessages(current, data as Message[]));
  }, [leadId]);

  // New lines arrive live; the brief is read again when a brief card shows up.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`lead-chat-${leadId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lead_messages", filter: `lead_id=eq.${leadId}` }, (payload) => {
        const row = payload.new as Message;
        setMessages((current) => mergeMessages(current, [row]));
        if (row.kind !== "text") {
          void refreshBrief();
          setLiveTick((n) => n + 1);
          if (side === "client") void refreshOrder();
        }
      })
      .subscribe();
    const onFocus = () => {
      void refreshMessages();
      void refreshBrief();
      setLiveTick((n) => n + 1);
      if (side === "client") void refreshOrder();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [leadId, side, refreshBrief, refreshMessages, refreshOrder]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);

  /** Runs one database action and turns failures into a short message. */
  const act = useCallback(async (call: () => PromiseLike<{ error: { code?: string; message?: string } | null }>) => {
    if (!navigator.onLine) {
      setError("offline");
      return false;
    }
    setError(null);
    try {
      const { error: failed } = await call();
      if (failed) {
        setError(chatError(failed));
        return false;
      }
      return true;
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
      return false;
    }
  }, []);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const ok = await act(() => createClient().rpc("send_lead_message", { p_lead: leadId, p_body: body }));
    if (ok) {
      setText("");
      await refreshMessages();
    }
    setBusy(false);
  }

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  async function addToBrief(id: number) {
    setMenu(null);
    if (await act(() => createClient().rpc("add_to_brief", { p_message: id }))) await refreshBrief();
  }

  const kept = new Set(items.map((item) => item.message_id));
  const editable = side === "staff" && !pm && canEditBrief(brief) && open;
  const canWrite = open && hasClient;
  const step = briefStep(brief?.status ?? null, won);

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] min-h-0 md:-m-8 md:h-[calc(100%+4rem)]">
      <section aria-label={c.title} className={`flex min-w-0 flex-1 flex-col ${showPanel && phonePanel ? "max-lg:hidden" : ""}`}>
        <header className="flex flex-col gap-3 border-b border-line px-4 py-3 md:px-6">
          <div className="flex items-center gap-2">
            {side === "staff" ? (
              <Link href={pm ? "/projects" : "/leads"} className="btn-icon -ml-2" aria-label={c.back} title={c.back}>
                <ArrowLeft aria-hidden className="size-5" />
              </Link>
            ) : null}
            <h2 className="mr-auto truncate text-lg">{title}</h2>
            {showPanel ? (
              <button type="button" className={`btn-ghost !min-h-10 ${panelOpen ? "lg:hidden" : ""} ${phonePanel ? "max-lg:hidden" : ""}`} onClick={() => openPanel(true)} aria-expanded={false}>
                <PanelRightOpen aria-hidden className="size-5" />
                {pm ? t.scope.title : c.brief.open}
              </button>
            ) : null}
          </div>
          {side === "staff" && !pm ? <Stepper step={step} /> : null}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6" aria-live="polite">
          {messages.length === 0 ? <p className="py-10 text-center text-muted">{c.empty}</p> : null}
          <ol className="flex flex-col gap-3">
            {messages.map((m) => {
              const mine = m.sender_id === me;
              if (side === "client" && m.kind === "quote_sent" && sent) {
                if (m.body === `Quote ${sent.version}`) return <QuoteChatCard key={m.id} quote={sent} onView={viewQuote} />;
                return <ReplacedQuoteCard key={m.id} name={m.body} latest={sent.version} />;
              }
              if (m.kind !== "text") return <SystemCard key={m.id} message={m} side={side} />;
              const who = mine ? c.you : side === "staff" && m.sender_id === props.clientId ? title : c.team;
              const canAdd = editable && !kept.has(m.id);
              return (
                <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    onContextMenu={(event: MouseEvent) => {
                      if (!canAdd) return;
                      event.preventDefault();
                      setMenu({ id: m.id, x: event.clientX, y: event.clientY });
                    }}
                    className={`max-w-[78%] rounded-[14px] px-3.5 py-2.5 ${mine ? "bg-soft" : "border border-line bg-card"}`}
                  >
                    <span className="text-xs font-semibold text-muted">{who}</span>
                    <p className="break-words whitespace-pre-wrap">{m.body}</p>
                    {side === "staff" && kept.has(m.id) ? (
                      <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-muted">
                        <Check aria-hidden className="size-3.5" />
                        {c.inBrief}
                      </span>
                    ) : canAdd ? (
                      <button type="button" onClick={() => void addToBrief(m.id)} className="mt-1 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-accent">
                        <Plus aria-hidden className="size-3.5" />
                        {c.addToBrief}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
          <div ref={bottom} />
        </div>

        <div className="border-t border-line px-4 py-3 md:px-6">
          {error ? (
            <p role="alert" className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-accent">
              <TriangleAlert aria-hidden className="size-4 flex-none" />
              {c.errors[error]}
            </p>
          ) : null}
          {!open ? (
            <p className="text-muted">{c.closed}</p>
          ) : !hasClient ? (
            <p className="text-muted">{c.noAccount}</p>
          ) : (
            <form onSubmit={send} className="flex items-end gap-2.5">
              <label className="min-w-0 flex-1">
                <span className="sr-only">{c.message}</span>
                <textarea
                  className="field max-h-40 min-h-11 resize-none py-2.5"
                  rows={1}
                  value={text}
                  maxLength={MAX_MESSAGE}
                  placeholder={c.placeholder}
                  disabled={!canWrite}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={onKey}
                />
              </label>
              <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy || !text.trim()}>
                <Send aria-hidden className="size-4" />
                {busy ? c.sending : c.send}
              </button>
            </form>
          )}
        </div>
      </section>

      {pm ? (
        <ScopePanel
          className={`${panelOpen ? "lg:flex" : "lg:hidden"} ${phonePanel ? "max-lg:flex" : "max-lg:hidden"}`}
          leadId={leadId}
          onClose={() => openPanel(false)}
        />
      ) : showPanel ? (
        <BriefPanel
          className={`${panelOpen ? "lg:flex" : "lg:hidden"} ${phonePanel ? "max-lg:flex" : "max-lg:hidden"}`}
          leadId={leadId}
          side={side}
          region={region}
          brief={brief}
          items={items}
          editable={editable}
          onClose={() => openPanel(false)}
          act={act}
          onChanged={async () => {
            await refreshBrief();
            await refreshMessages();
          }}
          error={error}
          leadOpen={open}
          sent={sent}
          order={order}
          onOrderChange={async () => {
            await refreshOrder();
            await refreshMessages();
          }}
          focusQuote={focusQuote}
          refreshKey={liveTick}
        />
      ) : null}

      {menu ? (
        <div role="menu" style={{ left: menu.x, top: menu.y }} className="fixed z-30 w-52 rounded-xl border border-line bg-card p-1 shadow-lg">
          <button type="button" role="menuitem" autoFocus className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left font-semibold hover:bg-soft" onClick={() => void addToBrief(menu.id)}>
            <Plus aria-hidden className="size-4" />
            {c.addToBrief}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SystemCard({ message, side }: { message: Message; side: "staff" | "client" }) {
  const { t } = useLanguage();
  const cards = side === "client" ? t.chat.clientCards : t.chat.cards;
  const kind = message.kind as Exclude<Message["kind"], "text">;
  const Icon =
    kind === "brief_confirmed" || kind === "advance_received" || kind === "quote_accepted"
      ? Check
      : kind === "quote_sent" || kind === "advance_sent"
        ? ReceiptText
        : kind === "project_started" || kind === "pm_joined"
          ? Play
          : FileText;
  // Cards that show what the person wrote (a change request, why a payment was not found).
  const withNote = kind === "brief_changes" || kind === "advance_rejected";
  const text = withNote ? cards[kind] : cards[kind].replace("{name}", message.body);
  // The project start is a turning point in the chat, so it gets a line across.
  if (kind === "pm_joined")
    return (
      <li className="flex items-center gap-2 py-1 text-xs text-muted">
        <span aria-hidden className="h-px flex-1 bg-line" />
        <span className="flex items-center gap-1.5 text-center">
          <Play aria-hidden className="size-3.5 text-accent" />
          {text}
        </span>
        <span aria-hidden className="h-px flex-1 bg-line" />
      </li>
    );
  return (
    <li className="flex justify-center">
      <div className="flex max-w-[90%] items-start gap-2 rounded-xl bg-soft px-3.5 py-2.5 text-sm">
        <Icon aria-hidden className="mt-0.5 size-4 flex-none text-accent" />
        <span>
          {text}
          {withNote ? <span className="mt-0.5 block font-semibold">{message.body}</span> : null}
        </span>
      </div>
    </li>
  );
}

/** Tick = done, icon = now, empty circle = later. No numbers. */
function Stepper({ step }: { step: number }) {
  const { t } = useLanguage();
  const icons = [FileText, Clock, Clock, ArrowRight];
  return (
    <ol aria-label={t.chat.progress} className="flex">
      {t.chat.steps.map((label, i) => {
        const done = i < step;
        const now = i === step;
        const Icon = icons[i];
        return (
          <li key={label} aria-current={now ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {i > 0 ? <span aria-hidden className={`absolute top-[13px] right-1/2 h-0.5 w-full ${i <= step ? "bg-btn" : "bg-line"}`} /> : null}
            <span
              aria-hidden
              className={`relative z-[1] flex size-7 items-center justify-center rounded-full border-2 ${
                done ? "border-btn bg-btn text-on" : now ? "border-btn bg-soft text-accent" : "border-line bg-card"
              }`}
            >
              {done ? <Check className="size-4" /> : now ? <Icon className="size-4" /> : null}
            </span>
            <span className={`text-xs ${now ? "font-bold" : done ? "" : "text-muted"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

