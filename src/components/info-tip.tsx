"use client";

import { CircleHelp } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A small "?" that shows its text in a floating card on hover or focus (a tap on a phone keeps it open).
 * The card floats over the page: nothing below it moves.
 */
export function InfoTip({
  label,
  children,
  align = "left",
  size = 18,
  className = "",
}: {
  /** Accessible name of the button. */
  label: string;
  children: ReactNode;
  align?: "left" | "right";
  size?: number;
  className?: string;
}) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hover || pinned;
  useEffect(() => {
    if (!pinned) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setPinned(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setPinned(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [pinned]);
  return (
    <span ref={box} className={`relative inline-flex ${className}`} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        className="inline-flex items-center justify-center rounded-full text-muted hover:text-text"
        style={{ width: size + 12, height: size + 12 }}
        onClick={() => setPinned((v) => !v)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
      >
        <CircleHelp aria-hidden style={{ width: size, height: size }} />
      </button>
      {open ? (
        <span
          id={id}
          role="tooltip"
          className={`enter absolute top-full z-30 mt-1 block w-[min(20rem,calc(100vw-3rem))] rounded-xl border border-line bg-card p-3 text-left text-sm font-normal text-text normal-case shadow-lg ${align === "right" ? "right-0" : "left-0"}`}
        >
          {children}
        </span>
      ) : null}
    </span>
  );
}
