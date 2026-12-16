"use client";

import { Check, PanelRightClose, Pencil, TriangleAlert, X } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { ChatErrorKey } from "@/components/chat/lead-chat";
import { ClientOrder } from "@/components/chat/client-order";
import { ClientQuote, type ClientQuoteData } from "@/components/chat/client-quote";
import type { Currency, OrderData } from "@/lib/order";
import type { LeadRegion } from "@/components/chat/region-box";
import { QuotePanel } from "@/components/chat/quote-panel";
import { FormatPicker } from "@/components/brief/format-picker";
import { useCurrentUser } from "@/components/current-user";
import { SERVICE_KEYS, formatEstimate, outputsFor } from "@/lib/brief";
import { offered, refreshServices, useServiceName, useServices, type Service } from "@/lib/services";
import { briefArgs, briefComplete, formFrom, type BriefForm, type BriefItem, type ChatBrief } from "@/lib/chat";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

type Act = (call: () => PromiseLike<{ error: { code?: string; message?: string } | null }>) => Promise<boolean>;

type Props = {
  leadId: string;
  side: "staff" | "client";
  /** Which price list the lead is on (null while loading). */
  region?: LeadRegion | null;
  brief: ChatBrief | null;
  items: BriefItem[];
  editable: boolean;
  onClose: () => void;
  act: Act;
  onChanged: () => Promise<void>;
  error: ChatErrorKey | null;
  /** The lead is not won or lost. */
  leadOpen: boolean;
  /** Client only: their latest sent quote, and a counter that opens the Quote tab when it changes. */
  sent?: ClientQuoteData | null;
  order?: OrderData | null;
  onOrderChange?: () => Promise<void>;
  focusQuote?: number;
  /** Goes up when a live line (quote accepted, advance received...) arrives, so the Quote tab reads again. */
  refreshKey?: number;
  className?: string;
};

/** Staff build and send the brief here. The client reads it and confirms or asks for changes. */
export function BriefPanel({ leadId, side, region = null, brief, items, editable, onClose, act, onChanged, error, leadOpen, sent = null, order = null, onOrderChange, focusQuote = 0, refreshKey = 0, className = "" }: Props) {
  const { t } = useLanguage();
  const p = t.chat.brief;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"save" | "send" | "confirm" | "changes" | null>(null);
  const [askChanges, setAskChanges] = useState(false);
  const [note, setNote] = useState("");
  // Staff get a Quote tab; it opens first once the client has confirmed the brief.
  const [tab, setTab] = useState<"brief" | "quote">(brief?.status === "confirmed" ? "quote" : "brief");
  useEffect(() => {
    // The chat's "View details" asks for the Quote tab.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (focusQuote > 0) setTab("quote");
  }, [focusQuote]);
  // The client gets a Quote tab once a quote has been sent to them.
  const tabs = side === "staff" || sent !== null;
  const quote = side === "staff" && tab === "quote";
  const clientQuote = side === "client" && sent !== null && tab === "quote" ? sent : null;
  const clientOrder = clientQuote && order ? order : null;
  const [pill, setPill] = useState<string | null>(null);

  async function run(kind: NonNullable<typeof busy>, call: Parameters<Act>[0], after?: () => void) {
    if (busy) return;
    setBusy(kind);
    if (await act(call)) {
      after?.();
      await onChanged();
    }
    setBusy(null);
  }

  const status = brief?.status ?? "draft";

  return (
    <aside aria-label={p.title} className={`enter w-full flex-none flex-col ${className} gap-5 overflow-y-auto border-line bg-card p-5 lg:w-[360px] lg:border-l`}>
      <div className="flex items-center gap-2">
        {tabs ? (
          <div role="tablist" aria-label={p.title} className="mr-auto flex items-baseline gap-4">
            {(["brief", "quote"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`font-display text-xl font-semibold transition-colors duration-200 ${tab === key ? "" : "text-muted hover:text-text"}`}
                onClick={() => setTab(key)}
              >
                {key === "brief" ? t.quote.briefTab : side === "client" && order ? t.order.tab : t.quote.tab}
              </button>
            ))}
          </div>
        ) : (
          <h2 className="mr-auto text-xl">{p.clientTitle}</h2>
        )}
        {quote && pill ? <span className="rounded-full bg-soft px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-accent">{pill}</span> : null}
        {editable && !editing && !quote && !clientQuote ? (
          <button type="button" className="btn-ghost !min-h-10 !border-0 text-accent" onClick={() => setEditing(true)}>
            <Pencil aria-hidden className="size-4" />
            {p.edit}
          </button>
        ) : null}
        <button type="button" className="btn-icon" onClick={onClose} aria-label={p.collapse} title={p.collapse}>
          <PanelRightClose aria-hidden className="size-5" />
        </button>
      </div>

      {side === "client" && !clientQuote ? <p className="-mt-3 text-sm text-muted">{p.clientIntro}</p> : null}

      {quote ? (
        <QuotePanel leadId={leadId} brief={brief} leadOpen={leadOpen} onPill={setPill} refreshKey={refreshKey} />
      ) : clientOrder ? (
        <div className="flex flex-col gap-5">
          <ClientOrder order={clientOrder} reload={onOrderChange ?? (async () => {})} />
          <details className="group rounded-xl border border-line px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold">{t.quote.client.title}</summary>
            <div className="pt-4">
              <ClientQuote quote={clientQuote!} />
            </div>
          </details>
        </div>
      ) : clientQuote ? (
        <ClientQuote quote={clientQuote} onAccepted={onOrderChange} />
      ) : (
        <>

          {editing ? (
            <EditForm
              currency={region?.currency ?? "USD"}
              brief={brief}
              busy={busy === "save"}
              onCancel={() => setEditing(false)}
              onSave={(form) => {
                const args = briefArgs(leadId, form);
                if (!args) return false;
                void run("save", () => createClient().rpc("save_brief", args), () => setEditing(false));
                return true;
              }}
            />
          ) : (
            <>
              <Summary brief={brief} side={side} currency={region?.currency ?? "USD"} />
            </>
          )}

          {side === "staff" ? (
            <Section title={p.fromChat}>
              {items.length === 0 ? <span className="text-sm text-muted">{p.fromChatEmpty}</span> : null}
              <ul className="flex flex-col gap-2">
                {items.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 rounded-xl bg-soft px-3 py-2">
                    <span className="min-w-0 flex-1 text-sm break-words whitespace-pre-wrap">{item.body}</span>
                    {editable ? (
                      <button
                        type="button"
                        className="-my-1 -mr-2 flex size-8 flex-none items-center justify-center text-muted hover:text-accent"
                        aria-label={p.remove}
                        title={p.remove}
                        onClick={() => void run("save", () => createClient().rpc("remove_brief_item", { p_item: item.id }))}
                      >
                        <X aria-hidden className="size-4" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <div className="mt-auto flex flex-col gap-2 pt-2">
            {error ? (
              <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
                <TriangleAlert aria-hidden className="size-4 flex-none" />
                {t.chat.errors[error]}
              </p>
            ) : null}

            {side === "staff" ? (
              status === "sent" ? (
                <Note>{p.sentNote}</Note>
              ) : status === "confirmed" ? (
                <Note tick>{p.confirmedNote}</Note>
              ) : (
                <>
                  {status === "changes_requested" && brief?.change_note ? (
                    <div className="rounded-xl bg-soft p-3 text-sm">
                      {p.changesNote}
                      <span className="mt-0.5 block font-semibold">{brief.change_note}</span>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className="btn disabled:opacity-60"
                    disabled={!editable || editing || busy !== null || !briefComplete(brief)}
                    onClick={() => void run("send", () => createClient().rpc("send_brief_to_client", { p_lead: leadId }))}
                  >
                    {p.sendToClient}
                  </button>
                  <span className="text-center text-sm text-muted">{briefComplete(brief) ? p.draftNote : p.missing}</span>
                </>
              )
            ) : status === "confirmed" ? (
              <Note tick>{p.confirmedClient}</Note>
            ) : askChanges ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  void run("changes", () => createClient().rpc("respond_to_brief", { p_lead: leadId, p_confirm: false, p_note: note.trim() }), () => {
                    setAskChanges(false);
                    setNote("");
                  });
                }}
              >
                <label className="flex flex-col gap-1.5 font-semibold">
                  {p.changesLabel}
                  <textarea className="field min-h-24 py-2.5 font-normal" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} autoFocus />
                </label>
                <div className="flex gap-2">
                  <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy !== null || !note.trim()}>{p.sendChanges}</button>
                  <button type="button" className="btn-ghost" onClick={() => setAskChanges(false)}>{p.cancel}</button>
                </div>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  className="btn disabled:opacity-60"
                  disabled={busy !== null}
                  onClick={() => void run("confirm", () => createClient().rpc("respond_to_brief", { p_lead: leadId, p_confirm: true, p_note: null }))}
                >
                  {p.confirm}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setAskChanges(true)}>{p.askChanges}</button>
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function Summary({ brief, side, currency }: { brief: ChatBrief | null; side: "staff" | "client"; currency: Currency }) {
  const { t } = useLanguage();
  const p = t.chat.brief;
  const dash = <span className="text-muted">{p.empty}</span>;
  const name = useServiceName();
  const services = (brief?.services ?? []).map(name).join(", ");
  const size = [
    brief?.length_seconds ? `${brief.length_seconds} s` : null,
    brief?.scenes ? `${p.scenes}: ${brief.scenes}` : null,
    brief?.characters ? `${p.characters}: ${brief.characters}` : null,
    brief?.wanted_by ? `${p.wantedBy}: ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(brief.wanted_by))}` : null,
  ].filter(Boolean).join(" · ");
  const estimate = brief?.estimate_low != null && brief.estimate_high != null ? formatEstimate(Number(brief.estimate_low), Number(brief.estimate_high), currency) : null;
  const below = side === "staff" && brief?.budget_usd != null && brief.estimate_low != null && Number(brief.budget_usd) < Number(brief.estimate_low);

  return (
    <>
      <Section title={p.project}>{brief?.project_name || dash}</Section>
      <Section title={p.overview}>{brief?.overview ? <span className="whitespace-pre-wrap text-muted">{brief.overview}</span> : dash}</Section>
      <Section title={p.services}>{services || dash}</Section>
      <Section title={p.specs}>{size || dash}</Section>
      {brief?.output_formats?.length ? (
        <Section title={p.files}>
          <Files brief={brief} />
        </Section>
      ) : null}
      {brief?.links?.length ? (
        <Section title={t.brief.links}>
          <ul className="flex flex-col gap-1">
            {brief.links.map((link) => (
              <li key={link} className="truncate">
                <a className="text-accent underline" href={link} target="_blank" rel="noopener noreferrer nofollow">{link}</a>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section title={p.budget.replace("{cur}", currency)}>
        <span>{brief?.budget_usd != null ? p.clientBudget.replace("{cur}", currency === "PKR" ? "Rs" : "USD").replace("{n}", Number(brief.budget_usd).toLocaleString("en-US")) : <span className="text-muted">{p.noBudget}</span>}</span>
        {estimate ? <span className="text-muted">{p.estimate.replace("{range}", estimate)}</span> : null}
        {below ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#8a5a00] dark:text-[#e0b04a]">
            <span aria-hidden className="size-1.5 rounded-full bg-[#d89a00]" />
            {p.below}
          </span>
        ) : null}
      </Section>
    </>
  );
}

/** File types; one typed by the client or Salesperson can go on a service's list (Sale Lead, Owner). */
function Files({ brief }: { brief: ChatBrief }) {
  const { t } = useLanguage();
  const p = t.chat.brief;
  const { role } = useCurrentUser();
  const list = useServices();
  const name = useServiceName();
  const mine = (list ?? []).filter((s) => brief.services.includes(s.key));
  const known = (f: string) => mine.some((s) => s.outputs.some((o) => o.toLowerCase() === f.toLowerCase()));
  const canAdd = role === "sales_lead" || role === "owner";
  return (
    <ul className="flex flex-col gap-1.5">
      {(brief.output_formats ?? []).map((f) =>
        list === null || known(f) ? (
          <li key={f}>{f}</li>
        ) : (
          <li key={f} className="flex flex-col gap-1">
            <span>
              {f} <span className="text-xs text-muted">· {p.notOnList}</span>
            </span>
            {canAdd ? <AddToList text={f} services={mine.filter((s) => !s.outputs.some((o) => o.toLowerCase() === f.toLowerCase()))} name={name} /> : null}
          </li>
        ),
      )}
    </ul>
  );
}

function AddToList({ text, services, name }: { text: string; services: Service[]; name: (key: string) => string }) {
  const { t } = useLanguage();
  const p = t.chat.brief;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(text);
  const [key, setKey] = useState(services[0]?.key ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (services.length === 0) return null;
  if (!open)
    return (
      <button type="button" className="self-start text-sm font-semibold text-accent underline underline-offset-2" onClick={() => setOpen(true)}>
        {p.addToList}
      </button>
    );
  return (
    <form
      className="enter flex flex-wrap items-center gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!value.trim() || !key || busy) return;
        setBusy(true);
        const { error } = await createClient().rpc("add_service_output", { p_key: key, p_text: value.trim() });
        setBusy(false);
        if (error) return setFailed(true);
        setOpen(false);
        refreshServices();
      }}
    >
      {/* The spelling can be fixed before it goes on the list. */}
      <input className="field min-w-0 flex-1 basis-32 font-normal" value={value} maxLength={40} aria-label={p.addToList} onChange={(e) => setValue(e.target.value)} />
      {services.length > 1 ? (
        <select className="field bg-card font-normal" value={key} aria-label={p.services} onChange={(e) => setKey(e.target.value)}>
          {services.map((s) => (
            <option key={s.key} value={s.key}>{name(s.key)}</option>
          ))}
        </select>
      ) : null}
      <button type="submit" className="btn btn-compact" disabled={busy}>
        {services.length > 1 ? p.addToList : p.addToListOf.replace("{name}", name(services[0].key))}
      </button>
      {failed ? <p className="basis-full text-sm font-semibold text-accent">{p.addListFailed}</p> : null}
    </form>
  );
}

function EditForm({ brief, busy, onCancel, onSave, currency }: { currency: Currency; brief: ChatBrief | null; busy: boolean; onCancel: () => void; onSave: (form: BriefForm) => boolean }) {
  const { t } = useLanguage();
  const p = t.chat.brief;
  const [form, setForm] = useState(() => formFrom(brief));
  const [bad, setBad] = useState(false);
  const set = (patch: Partial<BriefForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setBad(false);
  };
  const toggle = (key: string) => set({ services: form.services.includes(key) ? form.services.filter((s) => s !== key) : [...form.services, key] });
  const name = useServiceName();
  const list = useServices();
  // Services on offer, plus any already in this brief (even if hidden since).
  const pickable = [...new Set([...(list ? offered(list).map((s) => s.key) : SERVICE_KEYS), ...form.services])];
  const field = (label: string, input: ReactNode) => (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {label}
      {input}
    </label>
  );

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!onSave(form)) setBad(true);
      }}
    >
      {field(p.project, <input className="field font-normal" value={form.projectName} maxLength={120} onChange={(e) => set({ projectName: e.target.value })} />)}
      {field(p.overview, <textarea className="field min-h-24 py-2.5 font-normal" value={form.overview} maxLength={4000} onChange={(e) => set({ overview: e.target.value })} />)}
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">{p.services}</legend>
        {pickable.map((key) => (
          <label key={key} className="flex min-h-9 items-center gap-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--btn)]" checked={form.services.includes(key)} onChange={() => toggle(key)} />
            {name(key)}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-3 items-end gap-2">
        {field(p.length, <input className="field font-normal" inputMode="numeric" value={form.length} onChange={(e) => set({ length: e.target.value })} />)}
        {field(p.scenes, <input className="field font-normal" inputMode="numeric" value={form.scenes} onChange={(e) => set({ scenes: e.target.value })} />)}
        {field(p.characters, <input className="field font-normal" inputMode="numeric" value={form.characters} onChange={(e) => set({ characters: e.target.value })} />)}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">{p.files}</legend>
        <FormatPicker compact choices={outputsFor(form.services, list)} value={form.outputs} onChange={(outputs) => set({ outputs })} />
      </fieldset>
      <div className="grid grid-cols-2 items-end gap-2">
        {field(p.wantedBy, <input className="field font-normal" type="date" value={form.wantedBy} onChange={(e) => set({ wantedBy: e.target.value })} />)}
        {field(p.budget.replace("{cur}", currency), <input className="field font-normal" inputMode="decimal" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />)}
      </div>
      {bad ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {p.numbers}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy}>{busy ? p.saving : p.save}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>{p.cancel}</button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <b className="text-sm">{title}</b>
      {children}
    </section>
  );
}

function Note({ children, tick }: { children: ReactNode; tick?: boolean }) {
  return (
    <p className="flex items-center justify-center gap-1.5 rounded-xl bg-soft p-3 text-center text-sm font-semibold">
      {tick ? <Check aria-hidden className="size-4 text-accent" /> : null}
      {children}
    </p>
  );
}
