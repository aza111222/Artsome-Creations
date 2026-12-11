"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A number or line of text that blinks in the logo colour when its value changes after a save,
 * so the eye can find what moved. The first render never flashes.
 */
export function Flash({ value, className = "", children }: { value: string | number | null; className?: string; children: ReactNode }) {
  const now = String(value);
  const el = useRef<HTMLSpanElement>(null);
  const prev = useRef(now);

  useEffect(() => {
    if (prev.current === now) return;
    prev.current = now;
    const node = el.current;
    if (!node) return;
    // Restart the animation even when the same blink class is still there.
    node.classList.remove("value-flash");
    void node.offsetWidth;
    node.classList.add("value-flash");
  }, [now]);

  return (
    <span ref={el} className={className}>
      {children}
    </span>
  );
}
