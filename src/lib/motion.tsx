"use client";

/**
 * One motion system for the whole app (GSAP). Small hover/press effects stay in CSS.
 * Every helper respects "reduce motion": durations become 0.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);
// A slow frame (the page is busy drawing) must not make a slide skip ahead: count it as one normal frame.
gsap.ticker.lagSmoothing(33, 16);

export { gsap, useGSAP };

/** Strong ease-out for UI: fast start, soft landing. */
export const EASE = "power3.out";
/** Seconds: quick (toggles, tabs), base (panels), slow (number rolls). */
export const DUR = { quick: 0.24, base: 0.3, slow: 0.7 } as const;

export function reduced(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Duration, or 0 when the person asked for less motion. */
export const d = (seconds: number) => (reduced() ? 0 : seconds);

/**
 * Sliding marker for a toggle pill or a line of tabs.
 * Markup: the group has data-slide="pill" | "line" and a first child <span className="slide-mark" aria-hidden />;
 * the chosen button has aria-pressed="true".
 */
export function useSlide(ref: RefObject<HTMLElement | null>, active: unknown) {
  const first = useRef(true);
  // Where the marker should sit for the chosen button.
  const target = (box: HTMLElement) => {
    const on = box.querySelector<HTMLElement>(':scope > [aria-pressed="true"], :scope > [aria-selected="true"]');
    if (!on) return null;
    return box.dataset.slide === "line"
      ? { x: on.offsetLeft, width: on.offsetWidth }
      : { x: on.offsetLeft, y: on.offsetTop, width: on.offsetWidth, height: on.offsetHeight };
  };

  // Slide when the choice changes. The first time it is only placed, no motion.
  useGSAP(
    () => {
      const box = ref.current;
      const mark = box?.querySelector<HTMLElement>(":scope > .slide-mark");
      if (!box || !mark) return;
      const to = target(box);
      if (!to) return void gsap.set(mark, { opacity: 0 });
      if (first.current) {
        first.current = false;
        gsap.set(mark, { ...to, opacity: 1 });
        box.dataset.slideReady = "";
        return;
      }
      gsap.to(mark, { ...to, opacity: 1, duration: d(0.28), ease: "power2.out", overwrite: true });
    },
    { dependencies: [active] },
  );

  // One size watcher for the life of the group: only real resizes move the marker, never a running slide.
  useEffect(() => {
    const box = ref.current;
    const mark = box?.querySelector<HTMLElement>(":scope > .slide-mark");
    if (!box || !mark) return;
    let last = box.offsetWidth;
    const watch = new ResizeObserver(() => {
      if (box.offsetWidth === last) return;
      last = box.offsetWidth;
      const to = target(box);
      if (to && !gsap.isTweening(mark)) gsap.set(mark, to);
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, [ref]);
}

/**
 * Text that rolls in when it changes: up for a bigger number, down for a smaller one.
 * dir forces the direction (e.g. a clock going 12 to 1 still moves forward).
 */
export function Roll({ value, className = "", dir }: { value: string | number; className?: string; dir?: "up" | "down" }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useGSAP(
    () => {
      if (prev.current === value) return;
      const up = dir ? dir === "up" : typeof value === "number" && typeof prev.current === "number" ? value > prev.current : true;
      prev.current = value;
      gsap.fromTo(ref.current, { yPercent: up ? 70 : -70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: d(DUR.quick), ease: EASE, overwrite: true });
    },
    { dependencies: [value] },
  );
  return (
    <span className="inline-flex overflow-hidden align-bottom">
      <span ref={ref} className={`inline-block ${className}`}>
        {value}
      </span>
    </span>
  );
}

/** Close a native dialog with motion: a side sheet slides out, a small box shrinks and fades. */
export function closeDialog(dialog: HTMLDialogElement | null) {
  if (!dialog?.open || dialog.dataset.closing !== undefined) return;
  if (reduced()) return dialog.close();
  dialog.dataset.closing = "";
  const sheet = dialog.classList.contains("sheet");
  const fromBottom = dialog.classList.contains("menu-sheet");
  gsap.to(dialog, {
    ...(sheet ? { xPercent: 100 } : fromBottom ? { yPercent: 100 } : { scale: 0.96, opacity: 0 }),
    duration: sheet || fromBottom ? 0.22 : 0.15,
    ease: "power2.in",
    onComplete: () => {
      dialog.close();
      gsap.set(dialog, { clearProps: "transform,opacity" });
      delete dialog.dataset.closing;
    },
  });
}

/**
 * Open a native dialog. The dialog itself takes the focus, not its first control: a sheet that opens by
 * itself must not show the orange focus ring on whichever row happens to be first (owner, 8 Dec).
 * Give the dialog element `tabIndex={-1}` for this.
 */
export function openDialog(dialog: HTMLDialogElement | null) {
  if (!dialog || dialog.open) return;
  dialog.showModal();
  dialog.focus({ preventScroll: true });
}

/** Escape key on a dialog: close it with motion instead of at once. */
export function onDialogCancel(event: React.SyntheticEvent<HTMLDialogElement>) {
  event.preventDefault();
  closeDialog(event.currentTarget);
}

/** Small side-to-side shake for a field or box that has a problem; scrolls it into view first. */
export function shake(el: Element | null) {
  if (!el) return;
  el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
  if (reduced()) return;
  gsap.fromTo(el, { x: 0 }, { keyframes: { x: [-6, 6, -4, 4, -2, 0] }, duration: 0.4, ease: "none", clearProps: "x" });
}

/**
 * Count numbers from their old value to the new one, one row after another.
 * set(i, value) is called on every frame; the last call gives the exact target.
 */
export function rollNumbers(from: number[], to: number[], set: (values: number[]) => void, onDone?: () => void) {
  if (reduced() || from.length === 0) {
    set(to);
    onDone?.();
    return;
  }
  const state = { t: 0 };
  const stagger = 0.06;
  const each = DUR.slow;
  const total = each + stagger * (from.length - 1);
  return gsap.to(state, {
    t: total,
    duration: total,
    ease: "none",
    onUpdate: () => {
      set(
        from.map((a, i) => {
          const p = Math.min(1, Math.max(0, (state.t - i * stagger) / each));
          const eased = 1 - Math.pow(1 - p, 3);
          return Math.round(a + (to[i] - a) * eased);
        }),
      );
    },
    onComplete: () => {
      set(to);
      onDone?.();
    },
  });
}

/** A toggle pill ("pill") or a row of line tabs ("line") whose marker slides to the chosen button. */
export function SlideGroup({
  kind,
  active,
  className,
  children,
  ...rest
}: { kind: "pill" | "line"; active: unknown; className?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useSlide(ref, active);
  return (
    <div ref={ref} data-slide={kind} className={className} {...rest}>
      <span className="slide-mark" aria-hidden />
      {children}
    </div>
  );
}

/* ---------- Toast: short "saved" notes that float above the page and never push content. ---------- */

const TOAST_EVENT = "artsome:toast";

/** Show a short success note at the top of the screen. */
export function toast(text: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: text }));
}

/**
 * One per page (root layout). Newest note replaces the old one.
 * Sits at the bottom, centred over the page content (not the sidebar), and above a sticky save bar if one is showing.
 */
export function Toaster() {
  const [note, setNote] = useState<{ text: string; id: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const follow = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    const show = (event: Event) => setNote({ text: (event as CustomEvent<string>).detail, id: Date.now() });
    window.addEventListener(TOAST_EVENT, show);
    return () => window.removeEventListener(TOAST_EVENT, show);
  }, []);

  useGSAP(
    () => {
      const el = box.current;
      clearTimeout(timer.current);
      clearInterval(follow.current);
      if (!note || !el) return;
      // Centre over the page content; sit above a sticky save bar, even one that shows up a moment later.
      const spot = () => {
        const main = document.querySelector("main")?.getBoundingClientRect();
        const bar = document.querySelector("[data-savebar]")?.getBoundingClientRect();
        return {
          left: main ? main.left + main.width / 2 : window.innerWidth / 2,
          bottom: bar && bar.height > 0 ? window.innerHeight - bar.top + 12 : 24,
        };
      };
      let at = spot();
      gsap.set(el, { ...at, xPercent: -50 });
      gsap.fromTo(el, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: d(0.3), ease: EASE, overwrite: "auto" });
      follow.current = setInterval(() => {
        const next = spot();
        if (Math.abs(next.bottom - at.bottom) > 1 || Math.abs(next.left - at.left) > 1) {
          at = next;
          gsap.to(el, { ...next, duration: d(0.25), ease: EASE, overwrite: "auto" });
        }
      }, 120);
      timer.current = setTimeout(() => {
        clearInterval(follow.current);
        gsap.to(el, { y: 12, opacity: 0, duration: d(0.2), ease: "power2.in", overwrite: "auto", onComplete: () => setNote(null) });
      }, 2800);
    },
    { dependencies: [note?.id] },
  );
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearInterval(follow.current);
    },
    [],
  );

  return (
    <div role="status" aria-live="polite">
      {note ? (
        <div
          ref={box}
          key={note.id}
          className="pointer-events-none fixed z-[60] flex w-max max-w-[calc(100vw-32px)] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 font-semibold shadow-lg"
        >
          <span aria-hidden className="grid size-6 flex-none place-items-center rounded-full bg-ok-soft text-ok">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          {note.text}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Collapse: content that opens and closes by height, so things below slide instead of jumping. ---------- */

/** gap: the parent's flex gap in px, so the gap opens and closes with the content instead of jumping. */
export function Collapse({ show, children, className = "", gap = 0 }: { show: boolean; children: React.ReactNode; className?: string; gap?: number }) {
  const [mounted, setMounted] = useState(show);
  const [kept, setKept] = useState<React.ReactNode>(children);
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  if (show && !mounted) setMounted(true);
  if (show && kept !== children) setKept(children);

  useGSAP(
    () => {
      const wasFirst = first.current;
      first.current = false;
      const el = ref.current;
      // No motion on the first paint: only real changes animate.
      if (!el || wasFirst) return;
      if (show) {
        gsap.fromTo(el, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: d(DUR.base), ease: EASE, overwrite: true, clearProps: "height,opacity" });
      } else {
        gsap.to(el, { height: 0, opacity: 0, duration: d(0.22), ease: "power2.inOut", overwrite: true, onComplete: () => setMounted(false) });
      }
    },
    { dependencies: [show] },
  );

  if (!mounted) return null;
  return (
    <div ref={ref} className={`overflow-hidden ${className}`} style={gap ? { marginTop: -gap } : undefined}>
      <div style={gap ? { paddingTop: gap } : undefined}>{show ? children : kept}</div>
    </div>
  );
}

/* ---------- Slot roll: the whole number rolls like a counter, rows land one after another (a wave). ---------- */

/**
 * The numbers shown while rolling from `from` to `to`, both ends included.
 * One digit at a time, left to right: each digit counts straight to its target, then the next one starts.
 * 5 -> 27: 5, 4, 3, 2, 21, 22 ... 27.   4 -> 945: 4, 5 ... 9, 91 ... 94, 941 ... 945.   1500 -> 12: 1500, 14, 13, 12.
 */
export function rollCells(from: string, to: string): string[] {
  const whole = (x: string) => /^\d+$/.test(x);
  if (!whole(from) || !whole(to) || from === to) return [from, to];
  const out = [from];
  const push = (x: string) => {
    if (x !== out[out.length - 1]) out.push(x);
  };
  for (let i = 0; i < to.length; i++) {
    const head = to.slice(0, i);
    const target = Number(to[i]);
    // Keep counting from the old digit while the digits before it already match; otherwise a new digit starts at 1.
    const carry = i === 0 || (i < from.length && from.slice(0, i) === head);
    let digit = carry ? Number(from[i]) : target === 0 ? 0 : 1;
    // A carried digit is already on screen; a new digit appears at its start value.
    if (!carry) push(head + digit);
    while (digit !== target) {
      digit += digit < target ? 1 : -1;
      push(head + digit);
    }
  }
  push(to);
  return out;
}

/**
 * Counts from `from` to `to` in steps (see rollCells): each step slides in, from below when the number grows,
 * from above when it shrinks. Starts after `delay` seconds; the whole count takes at most ~0.6 s.
 */
export function SlotText({
  from,
  to,
  delay = 0,
  wave = 0,
  waveFrom,
  onDone,
  className = "",
  format,
}: {
  from: string;
  to: string;
  delay?: number;
  /**
   * Seconds the wave takes from the top of the screen to the bottom. The start depends on where this sits on
   * screen, so 5 or 50 rows take the same time; off screen it just switches, no count.
   */
  wave?: number;
  /** Screen y where the wave begins (e.g. the top of the list); defaults to the top of the screen. */
  waveFrom?: () => number;
  onDone?: () => void;
  className?: string;
  /** How each step is written (e.g. 2000 -> "2,000"); the count itself works on the plain digits. */
  format?: (text: string) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const show = (x: string) => (format ? format(x) : x);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const cells = rollCells(from, to);
      const box = el.getBoundingClientRect();
      const onScreen = box.bottom > 0 && box.top < window.innerHeight;
      if (reduced() || cells.length < 2 || !onScreen) {
        el.textContent = show(to);
        return void onDone?.();
      }
      const step = Math.min(0.07, 0.6 / (cells.length - 1));
      const origin = Math.max(0, Math.min(window.innerHeight - 1, waveFrom?.() ?? 0));
      const start = delay + wave * Math.min(1, Math.max(0, (box.top - origin) / (window.innerHeight - origin)));
      const tl = gsap.timeline({ delay: start, onComplete: onDone });
      cells.slice(1).forEach((text, k) => {
        const grows = Number(text) >= Number(cells[k]);
        tl.call(() => void (el.textContent = show(text)), undefined, k * step);
        tl.fromTo(el, { yPercent: grows ? 60 : -60, opacity: 0.4 }, { yPercent: 0, opacity: 1, duration: step, ease: "power2.out", immediateRender: false }, k * step);
      });
    },
    { scope: ref },
  );
  return (
    <span aria-hidden className={`inline-block overflow-hidden align-bottom leading-[1.25em] tabular-nums ${className}`}>
      <span ref={ref} className="inline-block whitespace-pre">
        {show(from)}
      </span>
    </span>
  );
}

/* ---------- Reels: every digit is its own reel, like a slot machine. ---------- */

/**
 * All reels start spinning together and stop one after another, left to right, with a small settle.
 * Same `delay` / `wave` / `waveFrom` / `onDone` as SlotText.
 */
export function ReelText({
  from,
  to,
  delay = 0,
  wave = 0,
  waveFrom,
  onDone,
  className = "",
}: {
  from: string;
  to: string;
  delay?: number;
  wave?: number;
  waveFrom?: () => number;
  onDone?: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const len = Math.max(from.length, to.length);
  const a = from.padEnd(len, " ");
  const b = to.padEnd(len, " ");
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const strips = el.querySelectorAll<HTMLElement>("[data-reel]");
      const box = el.getBoundingClientRect();
      const onScreen = box.bottom > 0 && box.top < window.innerHeight;
      if (reduced() || from === to || !onScreen || strips.length === 0) {
        strips.forEach((s) => gsap.set(s, { yPercent: (-100 * (s.children.length - 1)) / s.children.length }));
        return void onDone?.();
      }
      const origin = Math.max(0, Math.min(window.innerHeight - 1, waveFrom?.() ?? 0));
      const start = delay + wave * Math.min(1, Math.max(0, (box.top - origin) / (window.innerHeight - origin)));
      const tl = gsap.timeline({ delay: start, onComplete: onDone });
      strips.forEach((strip, i) => {
        const n = strip.children.length;
        tl.fromTo(strip, { yPercent: 0 }, { yPercent: (-100 * (n - 1)) / n, duration: 0.45 + i * 0.12, ease: "back.out(1.1)" }, 0);
      });
    },
    { scope: ref },
  );
  return (
    <span ref={ref} aria-hidden className={`inline-flex tabular-nums ${className}`}>
      {Array.from(b, (target, i) => {
        const start = a[i];
        // Old digit, a run of spinning digits (longer for later reels), then the new digit.
        const spin = Array.from({ length: 8 + i * 2 }, (_, k) => String((k * 7 + i * 3 + 1) % 10));
        const cells = start === target && !/\d/.test(target) ? [target] : [start, ...spin, target];
        return (
          <span key={i} className="inline-block h-[1.25em] overflow-hidden leading-[1.25em]">
            <span data-reel className="flex flex-col">
              {cells.map((c, k) => (
                <span key={k} className="h-[1.25em] whitespace-pre text-center">
                  {c}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
