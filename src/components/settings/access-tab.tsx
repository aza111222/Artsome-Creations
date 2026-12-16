"use client";

import { Collapse, toast } from "@/lib/motion";
import { useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { useLanguage } from "@/lib/i18n";
import { SETTING_KEYS, type SettingKey } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";

type Message = { ok: true } | { error: "not_allowed" | "unknown" } | null;

export function AccessTab({ settings }: { settings: Record<SettingKey, boolean> }) {
  const { t } = useLanguage();
  const s = t.settings;
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState<SettingKey | null>(null);
  const [message, setMessage] = useState<Message>(null);

  async function flip(key: SettingKey) {
    if (saving) return;
    const next = !values[key];
    // Shows the new position at once; goes back if the save fails.
    setValues((all) => ({ ...all, [key]: next }));
    setSaving(key);
    setMessage(null);
    try {
      const { error } = await createClient().rpc("save_studio_setting", { p_key: key, p_enabled: next });
      if (error) {
        setValues((all) => ({ ...all, [key]: !next }));
        setMessage({ error: error.message?.includes("not_allowed") ? "not_allowed" : "unknown" });
      } else toast(s.saved);
    } catch {
      setValues((all) => ({ ...all, [key]: !next }));
      setMessage({ error: "unknown" });
    }
    setSaving(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <InfoTip label={t.common.aboutPage}>{s.accessIntro}</InfoTip>
      </div>
      <Collapse show={message !== null && "error" in message} gap={16}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">{message && "error" in message ? s.errors[message.error] : null}</p>
      </Collapse>
      <ul className="rounded-[14px] border border-line bg-card">
        {SETTING_KEYS.map((key) => (
          <li key={key} className="flex items-center gap-4 border-t border-line px-4 py-3.5 first:border-t-0">
            <div className="mr-auto min-w-0">
              <p id={`${key}-label`} className="font-bold">{s[key]}</p>
              <p id={`${key}-hint`} className="text-sm text-muted">{s[`${key}Hint`]}</p>
            </div>
            <span className="text-sm text-muted" aria-hidden>{values[key] ? s.on : s.off}</span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={values[key]}
              aria-labelledby={`${key}-label`}
              aria-describedby={`${key}-hint`}
              aria-busy={saving === key}
              disabled={saving !== null}
              onClick={() => flip(key)}
            >
              <span />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
