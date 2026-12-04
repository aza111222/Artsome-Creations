"use client";

import { Check, Plus, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useCurrentUser } from "@/components/current-user";
import {
  MAX_LINKS,
  SERVICE_KEYS,
  STEPS,
  briefArgs,
  emptyDraft,
  estimateArgs,
  formatEstimate,
  hasErrors,
  isWebLink,
  outputsFor,
  sendError,
  stepErrors,
  today,
  type Draft,
  type FieldError,
  type ServiceKey,
  type StepErrors,
} from "@/lib/brief";
import { useLanguage } from "@/lib/i18n";
import type { Currency } from "@/lib/order";
import {
  browserSignals,
  sign,
  type NetSignals,
  type RegionSignals,
} from "@/lib/region";
import { createClient } from "@/lib/supabase/client";
import { hintOf, nameOf, offered, useServices } from "@/lib/services";

/** One question group at a time. The price guide updates while the client chooses. */
export function BriefWizard({ net }: { net: NetSignals }) {
  const user = useCurrentUser();
  const router = useRouter();
  const { t } = useLanguage();
  const b = t.brief;
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<StepErrors>({});
  const [failed, setFailed] = useState<FieldError | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const region = useRegion(net, draft.phone);
  const estimate = useEstimate(draft, region.currency);

  // Only a client sends a brief. Anyone else goes back to the dashboard.
  useEffect(() => {
    if (user.role !== "client") router.replace("/dashboard");
  }, [user.role, router]);
  if (user.role !== "client") return null;

  const change = (patch: Partial<Draft>, clear: (keyof StepErrors)[] = []) => {
    setDraft((current) => ({ ...current, ...patch }));
    if (clear.length)
      setErrors((current) =>
        Object.fromEntries(
          Object.entries(current).filter(
            ([key]) => !clear.includes(key as keyof StepErrors),
          ),
        ),
      );
    setFailed(null);
  };

  const go = (to: number) => {
    setStep(to);
    setErrors({});
    setFailed(null);
    // Move focus to the new heading so keyboard and screen reader users start at the top.
    requestAnimationFrame(() => heading.current?.focus());
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = stepErrors(step, draft);
    if (hasErrors(found)) {
      setErrors(found);
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
      );
      return;
    }
    if (step < STEPS - 1) return go(step + 1);

    if (!navigator.onLine) return setFailed("offline");
    setBusy(true);
    try {
      const { error } = await createClient().rpc(
        "create_brief",
        briefArgs(draft, region.signals),
      );
      if (error) setFailed(sendError(error));
      else setSent(draft.projectName.trim());
    } catch {
      setFailed(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  if (sent !== null) {
    return (
      <div className="enter mx-auto flex max-w-md flex-col items-center gap-3 py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-soft text-accent">
          <Check aria-hidden className="size-7" />
        </span>
        <h2 className="text-3xl" tabIndex={-1} ref={(node) => node?.focus()}>
          {b.doneTitle}
        </h2>
        <p className="text-muted">{b.doneBody.replace("{name}", sent)}</p>
        <Link href="/projects" className="btn btn-compact mt-2">
          {b.doneProjects}
        </Link>
        <button
          type="button"
          className="min-h-11 font-semibold text-accent"
          onClick={() => {
            setDraft(emptyDraft());
            setStep(0);
            setSent(null);
          }}
        >
          {b.doneAnother}
        </button>
      </div>
    );
  }

  const titles = [b.s1Title, b.s2Title, b.s3Title, b.s4Title];
  const intros = [b.s1Intro, b.s2Intro, b.s3Intro, b.s4Intro];

  return (
    <form noValidate onSubmit={submit} className="flex min-h-full flex-col">
      <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-6 pb-8">
        <div
          role="progressbar"
          aria-label={b.progress}
          aria-valuemin={1}
          aria-valuemax={STEPS}
          aria-valuenow={step + 1}
          className="flex gap-1.5"
        >
          {Array.from({ length: STEPS }, (_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${i <= step ? "bg-btn" : "bg-line"}`}
            />
          ))}
        </div>
        <div>
          <p className="text-sm text-muted">
            {b.stepOf
              .replace("{n}", String(step + 1))
              .replace("{total}", String(STEPS))}
          </p>
          <h2
            ref={heading}
            tabIndex={-1}
            className="mt-1 text-3xl outline-none"
          >
            {titles[step]}
          </h2>
          <p className="mt-1.5 text-muted">{intros[step]}</p>
        </div>

        <div key={step} className="enter flex flex-col gap-5">
          {step === 0 ? (
            <ServiceStep
              draft={draft}
              error={errors.services}
              onChange={change}
              hidden={region.missing}
            />
          ) : null}
          {step === 1 ? (
            <IdeaStep draft={draft} errors={errors} onChange={change} />
          ) : null}
          {step === 2 ? (
            <SizeStep draft={draft} errors={errors} onChange={change} />
          ) : null}
          {step === 3 ? (
            <MoneyStep
              draft={draft}
              errors={errors}
              onChange={change}
              currency={region.currency}
            />
          ) : null}
        </div>
      </div>

      {/* Stays at the bottom of the window, so Next is always in reach. */}
      <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-col gap-2 border-t border-line bg-card px-4 pt-3 pb-7 md:-bottom-8 md:-mx-8 md:-mb-8 md:px-8 md:pb-11">
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-2">
          {failed ? <Alert>{b.errors[failed]}</Alert> : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Estimate state={estimate} />
            <div className="ml-auto flex gap-2.5">
              {step > 0 ? (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => go(step - 1)}
                >
                  {b.back}
                </button>
              ) : null}
              <button
                type="submit"
                className="btn btn-compact disabled:opacity-60"
                disabled={busy}
              >
                {step < STEPS - 1 ? b.next : busy ? b.sending : b.send}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}

type StepProps = {
  draft: Draft;
  errors: StepErrors;
  onChange: (patch: Partial<Draft>, clear?: (keyof StepErrors)[]) => void;
};

function ServiceStep({
  draft,
  error,
  onChange,
  hidden,
}: {
  draft: Draft;
  error?: FieldError;
  onChange: StepProps["onChange"];
  /** Services with no price in the client's currency yet. */
  hidden: string[];
}) {
  const { t, language } = useLanguage();
  const list = useServices();
  const keys = list ? offered(list).map((s) => s.key) : [...SERVICE_KEYS];
  const toggle = (key: ServiceKey) =>
    onChange(
      {
        services: draft.services.includes(key)
          ? draft.services.filter((s) => s !== key)
          : [...draft.services, key],
      },
      ["services"],
    );
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">{t.brief.s1Title}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {keys.filter((key) => !hidden.includes(key)).map((key) => {
          const on = draft.services.includes(key);
          const row = list?.find((s) => s.key === key);
          const text = { name: nameOf(key, list, language, t), hint: row ? hintOf(row, language, t) : (t.brief.services[key as keyof typeof t.brief.services]?.hint ?? "") };
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(key)}
              className={`flex min-h-[84px] items-start gap-3 rounded-[14px] border p-4 text-left transition-colors ${on ? "border-btn bg-soft" : "border-line bg-card hover:bg-soft"}`}
            >
              <span
                aria-hidden
                className={`mt-0.5 flex size-[22px] flex-none items-center justify-center rounded-md border text-on ${on ? "border-btn bg-btn" : "border-line bg-card"}`}
              >
                {on ? <Check className="size-3.5" /> : null}
              </span>
              <span>
                <span className="block font-semibold">{text.name}</span>
                <span className="text-sm text-muted">{text.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
      {error ? <Alert>{t.brief.errors[error]}</Alert> : null}
    </fieldset>
  );
}

function IdeaStep({ draft, errors, onChange }: StepProps) {
  const { t } = useLanguage();
  const b = t.brief;
  const setLink = (index: number, value: string) =>
    onChange(
      { links: draft.links.map((link, i) => (i === index ? value : link)) },
      ["link"],
    );
  return (
    <>
      <Labeled label={b.projectName} error={errors.projectName}>
        {(props) => (
          <input
            {...props}
            className="field"
            value={draft.projectName}
            maxLength={120}
            placeholder={b.projectNamePh}
            autoComplete="off"
            onChange={(e) =>
              onChange({ projectName: e.target.value }, ["projectName"])
            }
          />
        )}
      </Labeled>
      <Labeled label={b.overview} error={errors.overview}>
        {(props) => (
          <textarea
            {...props}
            className="field min-h-32 py-3"
            value={draft.overview}
            maxLength={4000}
            placeholder={b.overviewPh}
            onChange={(e) =>
              onChange({ overview: e.target.value }, ["overview"])
            }
          />
        )}
      </Labeled>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-semibold">
          {b.links}{" "}
          <span className="font-normal text-muted">({t.brief.optional})</span>
        </legend>
        {draft.links.map((link, index) => (
          <div key={index} className="flex gap-2">
            <input
              className="field"
              type="url"
              inputMode="url"
              aria-label={`${b.links} ${index + 1}`}
              aria-invalid={
                errors.link && link.trim() !== "" && !isWebLink(link.trim())
                  ? true
                  : undefined
              }
              value={link}
              placeholder="https://"
              autoComplete="off"
              onChange={(e) => setLink(index, e.target.value)}
            />
            {draft.links.length > 1 ? (
              <button
                type="button"
                className="btn-icon"
                aria-label={b.removeLink}
                onClick={() =>
                  onChange(
                    { links: draft.links.filter((_, i) => i !== index) },
                    ["link"],
                  )
                }
              >
                <X aria-hidden className="size-5" />
              </button>
            ) : null}
          </div>
        ))}
        {errors.link ? (
          <Alert>{b.errors[errors.link]}</Alert>
        ) : (
          <p className="text-sm text-muted">{b.linksHint}</p>
        )}
        {draft.links.length < MAX_LINKS ? (
          <button
            type="button"
            className="btn-ghost self-start"
            onClick={() => onChange({ links: [...draft.links, ""] })}
          >
            <Plus aria-hidden className="size-5" />
            {b.addLink}
          </button>
        ) : null}
      </fieldset>
    </>
  );
}

function SizeStep({ draft, errors, onChange }: StepProps) {
  const { t } = useLanguage();
  const b = t.brief;
  const choices = outputsFor(draft.services, useServices());
  const number = (
    key: "length" | "scenes" | "characters",
    label: string,
    error?: FieldError,
  ) => (
    <Labeled label={label} error={error} optional>
      {(props) => (
        <input
          {...props}
          className="field"
          inputMode="numeric"
          value={draft[key]}
          autoComplete="off"
          onChange={(e) => onChange({ [key]: e.target.value }, [key])}
        />
      )}
    </Labeled>
  );
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        {number("length", b.length, errors.length)}
        {number("scenes", b.scenes, errors.scenes)}
        {number("characters", b.characters, errors.characters)}
      </div>
      <Labeled
        label={b.wantedBy}
        error={errors.wantedBy}
        hint={b.wantedByHint}
        optional
      >
        {(props) => (
          <input
            {...props}
            className="field sm:max-w-60"
            type="date"
            min={today()}
            value={draft.wantedBy}
            onChange={(e) =>
              onChange({ wantedBy: e.target.value }, ["wantedBy"])
            }
          />
        )}
      </Labeled>
      <fieldset className="flex flex-col">
        <legend className="mb-1 font-semibold">
          {b.outputs}{" "}
          <span className="font-normal text-muted">({t.brief.optional})</span>
        </legend>
        {choices.length === 0 ? (
          <p className="text-muted">{b.outputsNone}</p>
        ) : null}
        {choices.map((choice) => (
          <label key={choice} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-[var(--btn)]"
              checked={draft.outputs.includes(choice)}
              onChange={(e) =>
                onChange({
                  outputs: e.target.checked
                    ? [...draft.outputs, choice]
                    : draft.outputs.filter((o) => o !== choice),
                })
              }
            />
            {choice}
          </label>
        ))}
      </fieldset>
    </>
  );
}

function MoneyStep({
  draft,
  errors,
  onChange,
  currency,
}: StepProps & { currency: Currency }) {
  const { t } = useLanguage();
  const b = t.brief;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Labeled
        label={b.budget.replace("{cur}", currency)}
        error={errors.budget}
        hint={b.budgetHint}
        optional
      >
        {(props) => (
          <span className="relative block">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted"
            >
              {sign(currency)}
            </span>
            <input
              {...props}
              className={`field ${currency === "PKR" ? "!pl-10" : "!pl-7"}`}
              inputMode="decimal"
              value={draft.budget}
              autoComplete="off"
              onChange={(e) => onChange({ budget: e.target.value }, ["budget"])}
            />
          </span>
        )}
      </Labeled>
      <Labeled label={b.phone} error={errors.phone} hint={b.phoneHint} optional>
        {(props) => (
          <input
            {...props}
            className="field"
            type="tel"
            value={draft.phone}
            placeholder="+92 300 0000000"
            maxLength={20}
            autoComplete="tel"
            onChange={(e) => onChange({ phone: e.target.value }, ["phone"])}
          />
        )}
      </Labeled>
    </div>
  );
}

type ControlProps = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/** Label, field, hint and error tied together for screen readers. */
function Labeled({
  label,
  error,
  hint,
  optional,
  children,
}: {
  label: string;
  error?: FieldError;
  hint?: string;
  optional?: boolean;
  children: (props: ControlProps) => ReactNode;
}) {
  const { t } = useLanguage();
  const id = useId();
  const note = error ? `${id}-note` : hint ? `${id}-note` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {label}{" "}
        {optional ? (
          <span className="font-normal text-muted">({t.brief.optional})</span>
        ) : null}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": note,
      })}
      {error ? (
        <Alert id={note}>{t.brief.errors[error]}</Alert>
      ) : hint ? (
        <p id={note} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Alert({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-center gap-1.5 text-sm font-semibold text-accent"
    >
      <TriangleAlert aria-hidden className="size-4 flex-none" />
      {children}
    </p>
  );
}

type EstimateState = { key: string; text: string | null } | null;

type Region = { currency: Currency; missing: string[]; signals: RegionSignals };

/**
 * The client's currency, decided by the database from signals the client never picks: network
 * country (server), time zone and language (browser) and the phone code. USD until it answers.
 */
function useRegion(net: NetSignals, phone: string): Region {
  const [signals] = useState(() => browserSignals(net));
  const [answer, setAnswer] = useState<{
    currency: Currency;
    missing: string[];
  }>({ currency: "USD", missing: [] });
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await createClient().rpc("brief_setup", {
          p_signals: signals,
          p_phone: phone.trim() || null,
        });
        if (live && data)
          setAnswer(data as { currency: Currency; missing: string[] });
      } catch {
        // Keep the last answer.
      }
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [signals, phone]);
  return { ...answer, signals };
}

/** Asks the database for a guide price a moment after the client stops typing. */
function useEstimate(draft: Draft, currency: Currency) {
  const args = { ...estimateArgs(draft), p_currency: currency };
  const key = JSON.stringify(args);
  const [result, setResult] = useState<EstimateState>(null);

  useEffect(() => {
    if (args.p_services.length === 0) return;
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await createClient().rpc(
          "estimate_brief",
          args,
        );
        const row = data?.[0] as { low: number; high: number } | undefined;
        setResult({
          key,
          text:
            error || !row
              ? null
              : formatEstimate(Number(row.low), Number(row.high), currency),
        });
      } catch {
        setResult({ key, text: null });
      }
    }, 350);
    return () => clearTimeout(timer);
    // The key stands for every value in args.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (args.p_services.length === 0) return "none" as const;
  return result?.key === key ? result.text : ("loading" as const);
}

function Estimate({ state }: { state: string | null }) {
  const { t } = useLanguage();
  const b = t.brief;
  return (
    <div className="min-w-0" aria-live="polite">
      <p className="text-sm text-muted">{b.estimate}</p>
      <p className="font-display text-xl font-bold">
        {state === "none" ? (
          <span className="text-base font-normal text-muted">
            {b.estimateNone}
          </span>
        ) : state === "loading" ? (
          "…"
        ) : (
          (state ?? "-")
        )}
      </p>
      {state && state !== "none" && state !== "loading" ? (
        <p className="sr-only">{b.estimateNote}</p>
      ) : null}
    </div>
  );
}
