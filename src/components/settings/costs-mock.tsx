"use client";

// DESIGN MOCK ONLY (Kharcha section). Sample data, nothing is saved. Real code comes after the Owner's OK.
import { AppWindow, Home, Minus, Plus, Receipt, Wifi, X, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { closeDialog, onDialogCancel } from "@/lib/motion";

type Cost = { name: string; icon: LucideIcon; amount: number; cur: "PKR" | "USD"; every: "month" | "year"; kind: string; kindUr: string };
type Person = { name: string; role: string; salary: number; artist: boolean; hours: number; days: number; pay: "fixed" | "contract" | "piece"; until?: string };

const USD = 280;
const COSTS: Cost[] = [
  { name: "Office rent", icon: Home, amount: 60000, cur: "PKR", every: "month", kind: "Rent", kindUr: "Kiraya" },
  { name: "Electricity", icon: Zap, amount: 25000, cur: "PKR", every: "month", kind: "Bills", kindUr: "Bills" },
  { name: "Internet", icon: Wifi, amount: 5000, cur: "PKR", every: "month", kind: "Bills", kindUr: "Bills" },
  { name: "Adobe After Effects", icon: AppWindow, amount: 23, cur: "USD", every: "month", kind: "Software", kindUr: "Software" },
  { name: "Moho Pro", icon: AppWindow, amount: 120, cur: "USD", every: "year", kind: "Software", kindUr: "Software" },
];
const TEAM: Person[] = [
  { name: "Ali Raza", role: "Artist", salary: 60000, artist: true, hours: 8, days: 6, pay: "fixed" },
  { name: "Sara Khan", role: "Artist", salary: 55000, artist: true, hours: 8, days: 6, pay: "contract", until: "30 Jun 2027" },
  { name: "Usman Tariq", role: "PM", salary: 70000, artist: false, hours: 8, days: 6, pay: "fixed" },
  { name: "Hina Malik", role: "Salesperson", salary: 40000, artist: false, hours: 8, days: 6, pay: "fixed" },
  { name: "Bilal Ahmed", role: "Artist", salary: 600, artist: true, hours: 0, days: 0, pay: "piece" },
];

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;
const monthly = (c: Cost) => (c.cur === "USD" ? c.amount * USD : c.amount) / (c.every === "year" ? 12 : 1);
// Work days in a month = days a week × 52 ÷ 12.
const monthHours = (p: Person) => Math.round((p.hours * p.days * 52) / 12);

export function CostsMock() {
  const { language } = useLanguage();
  const ur = language === "ur-Latn";
  const [sheet, setSheet] = useState<"cost" | "person" | null>(null);

  const costTotal = COSTS.reduce((s, c) => s + monthly(c), 0);
  const monthlyTeam = TEAM.filter((p) => p.pay !== "piece");
  const teamTotal = monthlyTeam.reduce((s, p) => s + p.salary, 0);
  const artists = monthlyTeam.filter((p) => p.artist);
  const allHours = artists.reduce((s, p) => s + monthHours(p), 0);
  const workHours = allHours;
  const perHour = (costTotal + teamTotal) / workHours;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="max-w-prose text-muted">
        {ur
          ? "Sirf Owner. Mahine ka kharcha aur team se studio ke ek ghante ki qeemat khud nikalti hai. Services ka munafa isi se."
          : "Owner only. Your monthly costs and team work out what one work hour costs the studio. Services use it for profit."}
      </p>

      {/* The answer first: one big number, then how it was made. */}
      <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">{ur ? "Studio ka 1 ghanta" : "One studio hour costs"}</span>
            <b className="font-display text-4xl tabular-nums">{rs(perHour)}</b>
          </div>
          <span className="text-sm text-muted tabular-nums">
            {rs(costTotal + teamTotal)} {ur ? "mahina" : "a month"} ÷ {workHours} {ur ? "kaam ke ghante" : "work hours"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
          <Stat label={ur ? "Kharche" : "Costs"} value={rs(costTotal)} />
          <Stat label={ur ? "Tankhwahen" : "Salaries"} value={rs(teamTotal)} />
          <Stat label={ur ? `${artists.length} artists ke ghante` : `${artists.length} artists' hours`} value={`${allHours} h`} />
        </div>
        <p className="text-sm text-muted">
          {ur
            ? "Abhi yeh andaza hai. Task timer aane ke baad har mahine ka asal number bhi yahan dikhega."
            : "This is an estimate for now. Once the task timer is in, each month's real number shows here too."}
        </p>
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-lg">{ur ? "Mahine ke kharche" : "Monthly costs"}</h3>
          <span className="text-sm text-muted tabular-nums">{rs(costTotal)}</span>
        </div>
        <ul className="-mx-2 flex flex-col">
          {COSTS.map((c) => (
            <li key={c.name}>
              <button type="button" onClick={() => setSheet("cost")} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left transition-colors hover:bg-soft">
                <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-lg bg-inset text-muted">
                  <c.icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-semibold">{c.name}</b>
                  <span className="block truncate text-sm text-muted">
                    {ur ? c.kindUr : c.kind}
                    {c.cur === "USD" || c.every === "year"
                      ? ` · ${c.cur === "USD" ? `$${c.amount}` : rs(c.amount)} ${c.every === "year" ? (ur ? "saal ka" : "a year") : ur ? "mahina" : "a month"}`
                      : ""}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{rs(monthly(c))}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn-ghost btn-compact self-start" onClick={() => setSheet("cost")}>
          <Plus aria-hidden className="size-4" />
          {ur ? "Kharcha add karein" : "Add cost"}
        </button>
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-lg">{ur ? "Team" : "Team"}</h3>
          <span className="text-sm text-muted tabular-nums">{rs(teamTotal)}</span>
        </div>
        <ul className="-mx-2 flex flex-col">
          {TEAM.map((p) => (
            <li key={p.name}>
              <button type="button" onClick={() => setSheet("person")} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left transition-colors hover:bg-soft">
                <span aria-hidden className={`flex size-9 flex-none items-center justify-center rounded-full text-sm font-bold ${p.artist && p.pay !== "piece" ? "bg-soft text-accent" : "bg-inset text-muted"}`}>
                  {p.name.split(" ").map((w) => w[0]).join("")}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-semibold">
                    {p.name} <span className="font-normal text-muted">· {p.role}</span>
                  </b>
                  <span className="block truncate text-sm text-muted tabular-nums">
                    {p.pay === "piece"
                      ? ur
                        ? "Freelancer: har kaam ki fixed price, us order ke kharche mein"
                        : "Freelancer: fixed price per job, added to that order's cost"
                      : p.pay === "contract"
                        ? (ur ? `Contract ${p.until} tak · ` : `Contract until ${p.until} · `) + (ur ? `9 − 1 break = 8 × ${p.days} din = ${monthHours(p)} ghante` : `${p.hours} h × ${p.days} days = ${monthHours(p)} h a month`)
                        : p.artist
                      ? ur
                        ? `9 ghante shift − 1 break = 8 × ${p.days} din = ${monthHours(p)} kaam ke ghante`
                        : `${p.hours} h × ${p.days} days a week = ${monthHours(p)} h a month`
                      : ur
                        ? "Timer nahi: tankhwah sirf kharche mein"
                        : "Not an artist: counted in costs only"}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{p.pay === "piece" ? (ur ? "Har order" : "Per order") : rs(p.salary)}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn-ghost btn-compact self-start" onClick={() => setSheet("person")}>
          <Plus aria-hidden className="size-4" />
          {ur ? "Banda add karein" : "Add person"}
        </button>
      </section>

      {sheet === "cost" ? <CostSheet ur={ur} onClose={() => setSheet(null)} /> : null}
      {sheet === "person" ? <PersonSheet ur={ur} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-muted">{label}</span>
      <b className="font-semibold tabular-nums">{value}</b>
    </span>
  );
}

function useSheet() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return ref;
}

function Pills({ items, on }: { items: string[]; on: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((x, i) => (
        <button key={x} type="button" aria-pressed={i === on}
          className={`min-h-9 rounded-full border px-3.5 text-sm font-semibold ${i === on ? "border-btn bg-soft text-accent" : "border-line"}`}>
          {x}
        </button>
      ))}
    </div>
  );
}

function SheetFrame({ title, ur, onClose, children, remove }: { title: string; ur: boolean; onClose: () => void; children: React.ReactNode; remove: string }) {
  const ref = useSheet();
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={onDialogCancel} onClose={onClose}
      onClick={(e) => e.target === ref.current && closeDialog(ref.current)}>
      <form onSubmit={(e) => (e.preventDefault(), closeDialog(ref.current))} className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl">{title}</h2>
          <button type="button" className="btn-icon min-h-11 text-muted" aria-label="Close" onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {children}
        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
          <button type="button" className="mr-auto min-h-11 text-sm font-semibold text-danger underline underline-offset-2">{remove}</button>
          <button type="button" className="btn-ghost btn-compact" onClick={() => closeDialog(ref.current)}>Cancel</button>
          <button type="submit" className="btn btn-compact">Save</button>
        </div>
      </form>
    </dialog>
  );
}

function CostSheet({ ur, onClose }: { ur: boolean; onClose: () => void }) {
  return (
    <SheetFrame title={ur ? "Kharcha edit karein" : "Edit cost"} ur={ur} onClose={onClose} remove={ur ? "Kharcha hatayen" : "Remove cost"}>
      <label className="flex flex-col gap-1.5 font-bold">
        {ur ? "Naam" : "Name"}
        <input className="field font-normal" defaultValue="Moho Pro" />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{ur ? "Qism" : "Type"}</span>
        <Pills items={ur ? ["Kiraya", "Bills", "Software", "Saman", "Aur"] : ["Rent", "Bills", "Software", "Equipment", "Other"]} on={2} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-1 flex-col gap-1.5 font-bold">
          {ur ? "Raqam" : "Amount"}
          <span className="relative">
            <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-normal text-muted">$</span>
            <input className="field !pl-8 font-normal tabular-nums" defaultValue="120" inputMode="decimal" />
          </span>
        </label>
        <div className="pb-1"><Pills items={["PKR", "USD"]} on={1} /></div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{ur ? "Kitni dafa" : "How often"}</span>
        <Pills items={ur ? ["Har mahina", "Har saal"] : ["Every month", "Every year"]} on={1} />
      </div>
      <p className="rounded-[10px] bg-inset px-4 py-3 text-sm">
        {ur ? "Mahine ka hissa: " : "Each month: "}
        <b className="tabular-nums">Rs 2,800</b>
        <span className="text-muted"> ($120 × Rs {USD} ÷ 12)</span>
      </p>
    </SheetFrame>
  );
}

function PersonSheet({ ur, onClose }: { ur: boolean; onClose: () => void }) {
  return (
    <SheetFrame title={ur ? "Team member" : "Team member"} ur={ur} onClose={onClose} remove={ur ? "Team se hatayen" : "Remove from team"}>
      <label className="flex flex-col gap-1.5 font-bold">
        {ur ? "Kaun" : "Who"}
        <input className="field font-normal" defaultValue="Sara Khan" />
        <span className="text-sm font-normal text-muted">
          {ur ? "App ke users mein se chunein, ya naam likhein (account na ho to bhi)." : "Pick from the app's users, or type a name (no account needed)."}
        </span>
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{ur ? "Kaise kaam karta hai" : "How they work"}</span>
        <Pills items={ur ? ["Pakki naukri", "Contract", "Freelancer"] : ["Permanent", "Contract", "Per job"]} on={1} />
        <span className="text-sm text-muted">
          {ur
            ? "Freelancer: mahana tankhwah nahi. Kaam dete waqt us kaam ki fixed price likhi jayegi, woh seedha us order ke kharche mein."
            : "Per job: no monthly salary, paid when given work (per hour). Added to that order's cost."}
        </span>
      </div>
      <label className="flex flex-col gap-1.5 font-bold">
        {ur ? "Contract kab tak" : "Contract until"}
        <input className="field font-normal" defaultValue="30 Jun 2027" />
        <span className="text-sm font-normal text-muted">{ur ? "Is tareekh ke baad khud hisab se nikal jata hai." : "Drops out of the numbers by itself after this date."}</span>
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        {ur ? "Tankhwah (mahina)" : "Salary (a month)"}
        <span className="relative">
          <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-normal text-muted">Rs</span>
          <input className="field !pl-10 font-normal tabular-nums" defaultValue="55,000" inputMode="numeric" />
        </span>
      </label>
      <label className="flex items-start gap-3">
        <button type="button" role="switch" aria-checked className="switch mt-0.5 flex-none"><span aria-hidden /></button>
        <span>
          <b>{ur ? "Artist hai" : "Artist"}</b>
          <span className="block text-sm text-muted">
            {ur ? "Art banata hai, is ke ghante studio ke kaam ke ghante hain." : "Makes the art. Their hours are the studio's work hours."}
          </span>
        </span>
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{ur ? "Shift" : "Shift"}</span>
        <Pills items={ur ? ["Studio wali: 9 ghante, 1 break", "Alag (part time)"] : ["Studio's: 9 h, 1 h break", "Different (part time)"]} on={0} />
        <span className="text-sm text-muted">{ur ? "Shift aur break Kaam ke ghante mein ek dafa set hote hain. Sirf part time walon ke liye alag." : "Shift and break are set once in Working hours. Change only for part-timers."}</span>
      </div>
      <Stepper label={ur ? "Hafte mein din" : "Days a week"} value={6} />
      <p className="rounded-[10px] bg-inset px-4 py-3 text-sm">
        {ur ? "Mahine mein " : "In a month "}
        <b className="tabular-nums">{ur ? "208 kaam ke ghante" : "208 work hours"}</b>
        <span className="text-muted"> ((9 − 1) × 6 din × 52 ÷ 12)</span>
      </p>
    </SheetFrame>
  );
}

function Stepper({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-bold">{label}</span>
      <div className="inline-flex items-center self-start rounded-[10px] border border-line bg-card">
        <button type="button" className="inline-flex size-10 items-center justify-center text-muted" aria-label="Less"><Minus aria-hidden className="size-4" /></button>
        <output className="min-w-10 text-center font-semibold tabular-nums">{value}</output>
        <button type="button" className="inline-flex size-10 items-center justify-center text-muted" aria-label="More"><Plus aria-hidden className="size-4" /></button>
      </div>
    </div>
  );
}

export const COSTS_ICON = Receipt;
