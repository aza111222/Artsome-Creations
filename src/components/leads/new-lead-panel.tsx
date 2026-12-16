"use client";

import { PanelRightClose, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LEAD_SOURCES, actionError, type LeadSource } from "@/lib/leads";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

const EMAIL = /^[^ @]+@[^ @]+\.[^ @]+$/;
const PHONE = /^[0-9 +()-]{6,20}$/;

/** Add a lead by hand (Salesperson, Sale Lead): who it is and where it came from. Same right panel as the lead details. */
export function NewLeadPanel({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const { t } = useLanguage();
  const l = t.leads;
  const n = l.newLead;
  const heading = useRef<HTMLHeadingElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<LeadSource | null>(null);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof l.errors | null>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const mail = email.trim();
  const tel = phone.trim();
  const problems = {
    name: name.trim() === "" ? n.errName : null,
    contact: mail === "" && tel === "" ? n.errContact : null,
    email: mail !== "" && !EMAIL.test(mail) ? n.errEmail : null,
    phone: tel !== "" && !PHONE.test(tel) ? n.errPhone : null,
    source: source === null ? n.errSource : null,
  };
  const bad = Object.values(problems).some(Boolean);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (bad || busy) return;
    if (!navigator.onLine) return setError("offline");
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await createClient().rpc("create_manual_lead", {
        p_name: name.trim(),
        p_email: mail,
        p_phone: tel,
        p_source: source,
        p_note: note.trim(),
      });
      if (failed) setError(actionError(failed));
      else onAdded();
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  const show = (text: string | null) =>
    tried && text ? <span className="text-sm font-bold text-accent">{text}</span> : null;

  return (
    <aside aria-label={n.title} className="enter flex w-full flex-none flex-col gap-4 overflow-y-auto max-md:fixed max-md:inset-0 max-md:z-20 max-md:bg-card max-md:p-4 md:w-[380px] md:rounded-[14px] md:border md:border-line md:bg-card md:p-5">
      <div className="flex items-center gap-3">
        <h2 ref={heading} tabIndex={-1} className="mr-auto text-xl outline-none">{n.title}</h2>
        <button type="button" className="btn-icon" onClick={onClose} aria-label={n.collapse} title={n.collapse}>
          <PanelRightClose aria-hidden className="size-5" />
        </button>
      </div>

      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {n.name}
          <input className="field font-normal" value={name} maxLength={80} aria-invalid={tried && Boolean(problems.name)} onChange={(e) => setName(e.target.value)} />
          {show(problems.name)}
        </label>

        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {n.email}
            <input className="field font-normal" type="email" inputMode="email" autoComplete="off" value={email} maxLength={254} aria-invalid={tried && Boolean(problems.email || problems.contact)} onChange={(e) => setEmail(e.target.value)} />
            {show(problems.email)}
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {n.phone}
            <input className="field font-normal" type="tel" inputMode="tel" autoComplete="off" value={phone} maxLength={20} aria-invalid={tried && Boolean(problems.phone || problems.contact)} onChange={(e) => setPhone(e.target.value)} />
            {show(problems.phone)}
          </label>
          {tried && problems.contact ? show(problems.contact) : <span className="text-xs text-muted">{n.contactHint}</span>}
        </div>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">{n.source}</legend>
          <div className="flex flex-wrap gap-2">
            {LEAD_SOURCES.map((key) => {
              const on = source === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSource(key)}
                  className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors ${on ? "border-btn bg-soft font-semibold" : "border-line text-muted hover:bg-soft"}`}
                >
                  {l.leadSources[key]}
                </button>
              );
            })}
          </div>
          {show(problems.source)}
        </fieldset>

        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {n.note}
          <textarea className="field min-h-24 font-normal" value={note} maxLength={500} placeholder={n.notePlaceholder} onChange={(e) => setNote(e.target.value)} />
        </label>

        {error ? (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
            <TriangleAlert aria-hidden className="size-4 flex-none" />
            {l.errors[error]}
          </p>
        ) : null}

        <div className="mt-auto flex gap-2 pt-2">
          <button type="submit" className="btn disabled:opacity-60" disabled={busy}>{busy ? n.saving : n.save}</button>
          <button type="button" className="btn-ghost" onClick={onClose}>{n.cancel}</button>
        </div>
      </form>
    </aside>
  );
}
