"use client";

import { Check, ChevronDown, Info, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";

/**
 * Quote builder (design stage). One quote holds service sections; each section has lines,
 * a line holds items from the Brief, tasks to tick and (when needed) seconds.
 * It works on the values it is given and saves nothing: prices here are sample numbers.
 */
export type SvcKey = "emote" | "character" | "background" | "frame" | "video";
type TaskKey = "rough" | "ink" | "color" | "shade" | "sep" | "rig" | "smart" | "sfx" | "cam" | "vid" | "fRough" | "fInk" | "fColor" | "fShade";
export type BriefEntry = { name: string; svc: SvcKey; text: string; refs: string[] };
type Line = { id: string; items: string[]; off: TaskKey[]; secs: number; extra?: TaskKey[] };
type Section = { id: string; svc: SvcKey; lines: Line[] };

const SERVICES: SvcKey[] = ["emote", "character", "background", "frame", "video"];
/** Tasks per service and whether the task is priced per second of animation. */
const TASKS: Record<SvcKey, [TaskKey, boolean][]> = {
  character: [["rough", false], ["ink", false], ["color", false], ["shade", false], ["sep", false], ["smart", true], ["rig", false], ["sfx", true], ["cam", true], ["vid", true]],
  background: [["rough", false], ["ink", false], ["color", false], ["shade", false], ["smart", true], ["sfx", true], ["cam", true]],
  emote: [["rough", false], ["ink", false], ["color", false], ["shade", false], ["sep", false], ["smart", true], ["sfx", true]],
  frame: [["fRough", true], ["fInk", true], ["fColor", true], ["fShade", true]],
  video: [["sfx", true], ["cam", true], ["vid", true]],
};
/** Sample hours per item (or per second). Real numbers come from the Tasks library later. */
const HOURS: Record<SvcKey, Partial<Record<TaskKey, number>>> = {
  character: { rough: 5, ink: 2, color: 1.5, shade: 1.5, sep: 2, rig: 3, smart: 0.5, sfx: 0.2, cam: 0.1, vid: 0.2 },
  background: { rough: 8, ink: 4, color: 4, shade: 3, smart: 0.3, sfx: 0.2, cam: 0.1 },
  emote: { rough: 4, ink: 1.5, color: 1, shade: 1, sep: 1.5, smart: 0.5, sfx: 0.2 },
  frame: { fRough: 0.5, fInk: 0.8, fColor: 0.5, fShade: 0.8 },
  video: { sfx: 0.2, cam: 0.1, vid: 0.2 },
};
const RATE = 2000;

export const SAMPLE_BRIEF: BriefEntry[] = [
  { name: "Smile emote", svc: "emote", text: "Happy face, eyes close, small bounce. Loop, about 3 seconds. Flat colours like the reference.", refs: ["Video", "Image"] },
  { name: "Wink emote", svc: "emote", text: "Left eye winks, small star pops. Quick, 2 seconds.", refs: ["Image"] },
  { name: "Angry emote", svc: "emote", text: "Red face, steam from the ears, shaking. Loop.", refs: ["Video", "Image", "Image"] },
  { name: "Sleepy emote", svc: "emote", text: "Eyes drooping, Zzz floats up. Slow loop.", refs: ["Image"] },
  { name: "Crying emote", svc: "emote", text: "Big tears, no shading please. Simple flat style.", refs: ["Video"] },
  { name: "Forest", svc: "background", text: "Dark forest at night, leaves moving, slow camera move to the right. 5 seconds.", refs: ["Image", "Image", "Video"] },
];

/** Every task of the library with its sample hours and whether it is priced per second (for extra tasks). */
const LIBRARY: Record<string, { per: boolean; hours: number }> = {};
for (const svc of SERVICES) for (const [key, per] of TASKS[svc]) LIBRARY[key] ??= { per, hours: HOURS[svc][key] ?? 0 };
const ALL_TASKS = Object.keys(LIBRARY) as TaskKey[];
/** The tasks of a line: the service's own, then the extra ones the Salesperson added. */
const tasksOf = (svc: SvcKey, line: Line): [TaskKey, boolean][] => [...TASKS[svc], ...(line.extra ?? []).map((k): [TaskKey, boolean] => [k, LIBRARY[k].per])];
const taskCost = (svc: SvcKey, line: Line, key: TaskKey, perSecond: boolean) =>
  (HOURS[svc][key] ?? LIBRARY[key]?.hours ?? 0) * (perSecond ? line.secs : 1) * line.items.length * RATE;
const lineTotal = (svc: SvcKey, line: Line) =>
  tasksOf(svc, line).reduce((sum, [key, per]) => sum + (line.off.includes(key) ? 0 : taskCost(svc, line, key, per)), 0);

let counter = 0;
const uid = () => `n${++counter}`;

export function QuoteBuilder({ brief = SAMPLE_BRIEF, initialTab = "quote" }: { brief?: BriefEntry[]; initialTab?: "brief" | "quote" }) {
  const { t } = useLanguage();
  const f = t.quoteFlow;
  const [tab, setTab] = useState<"brief" | "quote">(initialTab);
  const [sent, setSent] = useState(false);
  // The one item whose Brief is open inside its line's "Brief details" toggle (closed by default).
  // The line whose "+ Add" list of remaining Brief items is open.
  const [addOpen, setAddOpen] = useState<string | null>(null);
  // The line whose "+ Add task" list is open.
  const [taskOpen, setTaskOpen] = useState<string | null>(null);
  const [peek, setPeek] = useState<{ line: string; name: string } | null>(null);
  const [sections, setSections] = useState<Section[]>(() => [
    { id: "s1", svc: "emote", lines: [{ id: "l1", items: ["Smile emote", "Wink emote", "Angry emote", "Sleepy emote"], off: [], secs: 3 }, { id: "l2", items: ["Crying emote"], off: ["shade"], secs: 3 }] },
    { id: "s2", svc: "background", lines: [{ id: "l3", items: ["Forest"], off: [], secs: 5 }] },
  ]);
  const pkr = (n: number) => formatMoney(n, "PKR");

  const quoted = useMemo(() => sections.flatMap((s) => s.lines.flatMap((l) => l.items)), [sections]);
  const freeFor = (svc: SvcKey) => brief.filter((b) => b.svc === svc && !quoted.includes(b.name)).map((b) => b.name);
  const total = sections.reduce((a, s) => a + s.lines.reduce((b, l) => b + lineTotal(s.svc, l), 0), 0);
  const hasEmptyLine = sections.some((s) => s.lines.some((l) => l.items.length === 0));
  const canSend = !hasEmptyLine && total > 0 && !sent;
  const missing = brief.filter((b) => !quoted.includes(b.name));

  const patchSection = (id: string, fn: (s: Section) => Section) => setSections((all) => all.map((s) => (s.id === id ? fn(s) : s)));
  const patchLine = (sid: string, lid: string, fn: (l: Line) => Line) => patchSection(sid, (s) => ({ ...s, lines: s.lines.map((l) => (l.id === lid ? fn(l) : l)) }));
  const svcName = (k: SvcKey) => f.services[k];

  return (
    <aside className="flex w-full max-w-[440px] flex-col gap-5 border-line bg-card p-5">
      <div className="flex items-center gap-2">
        <div role="tablist" className="mr-auto flex items-baseline gap-4">
          {(["brief", "quote"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`font-display text-xl font-semibold transition-colors duration-200 ${tab === key ? "text-btn" : "text-muted hover:text-text"}`}
              onClick={() => setTab(key)}
            >
              {key === "brief" ? t.quote.briefTab : t.quote.tab}
            </button>
          ))}
        </div>
      </div>

      {tab === "brief" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">{f.briefHint}</p>
          {brief.map((b) => (
            <div key={b.name} className="flex flex-col gap-2 rounded-xl border border-line p-4">
              <div className="flex items-center gap-2">
                <b className="mr-auto">{b.name}</b>
                <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold text-accent">{svcName(b.svc)}</span>
              </div>
              <p className="text-sm">{b.text}</p>
              <div className="flex flex-wrap gap-2">
                {b.refs.map((r, i) => (
                  <span key={i} className="flex h-12 w-16 items-center justify-center rounded-lg border border-line bg-inset text-[11px] text-muted">{r}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {sections.map((sec) => {
            const free = freeFor(sec.svc);
            const ofSvc = brief.filter((b) => b.svc === sec.svc).length;
            const inSec = sec.lines.reduce((a, l) => a + l.items.length, 0);
            return (
              <div key={sec.id} className="flex flex-col rounded-xl border border-line p-4">
                <select
                  className="field font-semibold"
                  aria-label={f.service}
                  value={sec.svc}
                  disabled={sent}
                  onChange={(e) => {
                    const svc = e.target.value as SvcKey;
                    if (svc === sec.svc) return;
                    patchSection(sec.id, (s) => ({ ...s, svc, lines: [{ id: uid(), items: [], off: [], secs: 3 }] }));
                  }}
                >
                  {SERVICES.map((k) => (
                    <option key={k} value={k}>{svcName(k)}</option>
                  ))}
                </select>
                <p className="mt-2 text-sm text-muted">{ofSvc ? f.inQuote.replace("{n}", String(inSec)).replace("{total}", String(ofSvc)) : f.noBrief}</p>

                {sec.lines.map((line, i) => {
                  const showSecs = tasksOf(sec.svc, line).some(([k, per]) => per && !line.off.includes(k));
                  return (
                    <div key={line.id} className={`mt-4 ${i > 0 ? "border-t border-line pt-4" : ""}`}>
                      <p className="mb-1.5 text-sm text-muted">{f.which}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {line.items.map((name) => (
                          <span key={name} className="inline-flex items-center rounded-full bg-soft text-sm font-semibold text-accent">
                            <button
                              type="button"
                              aria-label={f.details.replace("{name}", name)}
                              aria-expanded={peek?.line === line.id && peek.name === name}
                              className="flex min-h-9 items-center pl-3 pr-1.5"
                              onClick={() => setPeek(peek?.line === line.id && peek.name === name ? null : { line: line.id, name })}
                            >
                              <Info aria-hidden className="size-3.5" />
                            </button>
                            <span>{name}</span>
                            <button
                              type="button"
                              disabled={sent}
                              aria-label={f.removeItem.replace("{name}", name)}
                              className="flex min-h-9 items-center pl-1.5 pr-3"
                              onClick={() =>
                                patchSection(sec.id, (s) => {
                                  const lines = s.lines.map((l) => (l.id === line.id ? { ...l, items: l.items.filter((x) => x !== name) } : l));
                                  // A line that empties is dropped, unless it is the only one.
                                  return { ...s, lines: lines.length > 1 ? lines.filter((l) => l.items.length) : lines };
                                })
                              }
                            >
                              <X aria-hidden className="size-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                      {line.items.length > 0 ? (
                        <div className="mt-2">
                          {(() => {
                            const open = peek?.line === line.id && line.items.includes(peek.name);
                            const b = open ? brief.find((x) => x.name === peek.name) : undefined;
                            return (
                              <>
                                <button
                                  type="button"
                                  aria-expanded={open}
                                  className="flex min-h-9 items-center gap-1.5 text-sm font-semibold text-accent"
                                  onClick={() => setPeek(open ? null : { line: line.id, name: line.items[0] })}
                                >
                                  <ChevronDown aria-hidden className={`size-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                                  {f.briefDetails}
                                </button>
                                {open && b ? (
                                  <div className="mt-1 rounded-lg bg-inset px-3 py-2 text-sm" role="note">
                                    <b>{b.name}</b>
                                    <p>{b.text}</p>
                                    <p className="mt-1 text-muted">{b.refs.join(" · ")}</p>
                                  </div>
                                ) : null}
                              </>
                            );
                          })()}
                        </div>
                      ) : null}
                      {free.length > 0 && !sent ? (
                        <div className="mt-2">
                          <button
                            type="button"
                            aria-expanded={addOpen === line.id}
                            className="btn-ghost btn-compact"
                            onClick={() => setAddOpen(addOpen === line.id ? null : line.id)}
                          >
                            {f.addFromBrief}
                          </button>
                          {addOpen === line.id ? (
                            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={f.addFromBrief}>
                              {free.map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  className="min-h-9 rounded-full border border-line px-3 text-sm font-semibold hover:bg-soft"
                                  onClick={() => {
                                    patchLine(sec.id, line.id, (l) => ({ ...l, items: [...l.items, n] }));
                                    if (free.length <= 1) setAddOpen(null);
                                  }}
                                >
                                  + {n}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      {line.items.length === 0 ? (
                        <p role="alert" className="mt-2 flex items-center gap-1.5 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-text">
                          <TriangleAlert aria-hidden className="size-4 flex-none" />
                          {ofSvc > 0 ? f.emptyLine : f.noBrief}
                        </p>
                      ) : null}
                      {free.length > 1 && !sent ? (
                        <button type="button" className="btn-ghost btn-compact mt-2" onClick={() => patchLine(sec.id, line.id, (l) => ({ ...l, items: [...l.items, ...free] }))}>
                          {f.addAll.replace("{n}", String(free.length))}
                        </button>
                      ) : null}

                      {line.items.length > 0 ? (
                        <>
                          <p className="mt-4 mb-1 text-sm text-muted">{f.tasks}</p>
                          <ul>
                            {tasksOf(sec.svc, line).map(([key, per]) => {
                              const on = !line.off.includes(key);
                              return (
                                <li key={key}>
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={on}
                                    disabled={sent}
                                    className="flex min-h-11 w-full items-center gap-3 text-left"
                                    onClick={() =>
                                      patchLine(sec.id, line.id, (l) =>
                                        // An extra task is taken out again; a service task is only unticked.
                                        (l.extra ?? []).includes(key)
                                          ? { ...l, extra: (l.extra ?? []).filter((x) => x !== key) }
                                          : { ...l, off: on ? [...l.off, key] : l.off.filter((x) => x !== key) },
                                      )
                                    }
                                  >
                                    <span className={`flex size-[22px] flex-none items-center justify-center rounded-md border ${on ? "border-btn bg-btn text-on" : "border-line bg-card"}`}>
                                      {on ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : null}
                                    </span>
                                    <span className="flex-1">{f.tasksList[key]}</span>
                                    <span className="text-sm text-muted">{on ? pkr(taskCost(sec.svc, line, key, per)) : ""}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                          {!sent ? (
                            <div className="mt-1">
                              {(() => {
                                const more = ALL_TASKS.filter((k) => !tasksOf(sec.svc, line).some(([x]) => x === k));
                                if (more.length === 0) return null;
                                return (
                                  <>
                                    <button type="button" aria-expanded={taskOpen === line.id} className="btn-ghost btn-compact" onClick={() => setTaskOpen(taskOpen === line.id ? null : line.id)}>
                                      {f.addTask}
                                    </button>
                                    {taskOpen === line.id ? (
                                      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={f.addTask}>
                                        {more.map((k) => (
                                          <button
                                            key={k}
                                            type="button"
                                            className="min-h-9 rounded-full border border-line px-3 text-sm font-semibold hover:bg-soft"
                                            onClick={() => {
                                              patchLine(sec.id, line.id, (l) => ({ ...l, extra: [...(l.extra ?? []), k] }));
                                              if (more.length <= 1) setTaskOpen(null);
                                            }}
                                          >
                                            + {f.tasksList[k]}
                                          </button>
                                        ))}
                                      </div>
                                    ) : null}
                                  </>
                                );
                              })()}
                            </div>
                          ) : null}
                          {showSecs ? (
                            <div className="mt-1.5 flex items-center justify-between border-t border-line pt-3">
                              <span>{f.seconds}</span>
                              <div className="flex items-center gap-1.5">
                                <button type="button" className="btn-ghost !size-10 !min-w-0 !p-0 text-xl" aria-label="-" disabled={sent} onClick={() => patchLine(sec.id, line.id, (l) => ({ ...l, secs: Math.max(1, l.secs - 1) }))}>−</button>
                                <b className="min-w-8 text-center">{line.secs}</b>
                                <button type="button" className="btn-ghost !size-10 !min-w-0 !p-0 text-xl" aria-label="+" disabled={sent} onClick={() => patchLine(sec.id, line.id, (l) => ({ ...l, secs: l.secs + 1 }))}>+</button>
                              </div>
                            </div>
                          ) : null}
                        </>
                      ) : null}

                      <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                        <span>{f.quantity} <b>{line.items.length}</b></span>
                        <b className="text-lg">{pkr(lineTotal(sec.svc, line))}</b>
                      </div>
                      {sec.lines.length > 1 && !sent ? (
                        <div className="text-right">
                          <button type="button" className="min-h-9 text-sm font-semibold text-accent underline" onClick={() => patchSection(sec.id, (s) => ({ ...s, lines: s.lines.filter((l) => l.id !== line.id) }))}>
                            {f.remove}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}

                {free.length > 0 && !sent ? (
                  <div className="mt-4 border-t border-line pt-4">
                    <button type="button" className="btn-ghost btn-compact" onClick={() => patchSection(sec.id, (s) => ({ ...s, lines: [...s.lines, { id: uid(), items: [], off: [], secs: s.lines[0]?.secs ?? 3 }] }))}>
                      + {f.addLine}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}

          {missing.length > 0 ? (
            <p className="rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-text">
              {f.notInQuote}
              {missing.map((b) => b.name).join(", ")}
            </p>
          ) : null}

          {!sent ? (
            <div>
              <p className="mb-1.5 text-sm text-muted">{f.addService}</p>
              <select
                className="field"
                aria-label={f.addService}
                value=""
                onChange={(e) => {
                  const svc = e.target.value as SvcKey;
                  if (svc) setSections((all) => [...all, { id: uid(), svc, lines: [{ id: uid(), items: freeFor(svc), off: [], secs: 3 }] }]);
                }}
              >
                <option value="">{f.chooseService}</option>
                {SERVICES.map((k) => (
                  <option key={k} value={k}>{svcName(k)}</option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex items-baseline justify-between border-t border-line pt-3.5">
            <b>{f.total}</b>
            <b className="font-display text-3xl" aria-live="polite">{pkr(total)}</b>
          </div>
          {!canSend && !sent ? (
            <p className="text-sm text-muted">{hasEmptyLine ? f.needsLine : f.needsTotal}</p>
          ) : null}
          <button type="button" className="btn w-full" disabled={!canSend} onClick={() => setSent(true)}>
            {sent ? f.sent : f.send}
          </button>
          <p className="text-center text-xs text-muted">{f.previewNote}</p>
        </div>
      )}
    </aside>
  );
}
