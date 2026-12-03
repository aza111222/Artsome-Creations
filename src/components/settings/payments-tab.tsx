"use client";

import { useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export type Bank = { title: string; bank: string; iban: string };
type Message = { ok: true } | { error: "invalid" | "not_allowed" | "unknown" } | null;

const IBAN = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{8,30}$/;
export const cleanIban = (text: string) => text.replace(/\s/g, "").toUpperCase();

/** Studio bank account that clients see when they pay the advance. */
export function PaymentsTab({ bank }: { bank: Bank }) {
  const { t } = useLanguage();
  const s = t.settings;
  const [form, setForm] = useState(bank);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const ibanOk = IBAN.test(cleanIban(form.iban));
  const ready = form.title.trim() && form.bank.trim() && ibanOk;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const { error } = await createClient().rpc("save_bank_details", { p_title: form.title, p_bank: form.bank, p_iban: form.iban });
      if (!error) {
        setForm((f) => ({ ...f, iban: cleanIban(f.iban) }));
        setMessage({ ok: true });
      } else setMessage({ error: error.message?.includes("not_allowed") ? "not_allowed" : error.message?.includes("invalid_bank") ? "invalid" : "unknown" });
    } catch {
      setMessage({ error: "unknown" });
    }
    setSaving(false);
  }

  const field = (key: keyof Bank, label: string, hint?: string) => (
    <label className="flex flex-col gap-1.5 font-bold">
      {label}
      <input
        className="field font-normal"
        value={form[key]}
        maxLength={key === "iban" ? 44 : 120}
        aria-invalid={key === "iban" && form.iban.trim() !== "" && !ibanOk}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
      {hint ? <span className="text-sm font-normal text-muted">{hint}</span> : null}
    </label>
  );

  return (
    <form onSubmit={save} className="flex max-w-xl flex-col gap-4">
      <p className="max-w-prose text-muted">{s.paymentsIntro}</p>
      <div role="status" className="empty:hidden">
        {message ? <p className="enter rounded-[10px] bg-soft p-3.5">{"ok" in message ? s.saved : s.bankErrors[message.error]}</p> : null}
      </div>
      <div className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
        {field("title", s.accountTitle)}
        {field("bank", s.bankName)}
        {field("iban", s.iban, s.ibanHint)}
        {form.iban.trim() !== "" && !ibanOk ? <p className="text-sm font-semibold text-accent">{s.bankErrors.invalid}</p> : null}
      </div>
      <p className="text-sm text-muted">{s.onlineLater}</p>
      <button type="submit" className="btn self-start" disabled={!ready || saving}>
        {s.saveBank}
      </button>
    </form>
  );
}
