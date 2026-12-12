"use client";

import { CircleX } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

const BLOCK = 84; // width of the soft-red block
const GAP = 12; // space between the row and the block
const OPEN = BLOCK + GAP;

/**
 * A row that a thumb can swipe left (phone) to show a soft-red "Remove" block, flush to the right edge,
 * with a 12 px gap from the row. Tap the block to remove. On a computer the row's own X button is used.
 */
export function SwipeRow({ label, onRemove, children }: { label: string; onRemove: () => void; children: ReactNode }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; base: number; mode: "none" | "side" | "scroll" } | null>(null);

  const small = () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;

  function down(event: React.PointerEvent) {
    if (event.pointerType !== "touch" || !small()) return;
    drag.current = { x: event.clientX, y: event.clientY, base: x, mode: "none" };
  }
  function move(event: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (d.mode === "none") {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      d.mode = Math.abs(dx) > Math.abs(dy) ? "side" : "scroll";
      if (d.mode === "side") {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // The pointer ended already; the drag simply carries on.
        }
        setDragging(true);
      }
    }
    if (d.mode === "side") setX(Math.min(0, Math.max(-OPEN, d.base + dx)));
  }
  function up() {
    const d = drag.current;
    drag.current = null;
    if (!d || d.mode !== "side") return;
    setDragging(false);
    setX((now) => (now < -OPEN / 2 ? -OPEN : 0));
  }

  return (
    <div className="relative overflow-hidden rounded-[10px]">
      <button
        type="button"
        aria-label={label}
        tabIndex={x === 0 ? -1 : 0}
        onClick={onRemove}
        style={{ width: BLOCK, opacity: Math.min(1, -x / 24) }}
        className="absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-1 rounded-[10px] bg-danger/10 text-danger md:hidden"
      >
        <CircleX aria-hidden className="size-5" strokeWidth={1.6} />
        <span className="text-xs font-semibold">{label}</span>
      </button>
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{
          transform: `translateX(${x}px)`,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.23, 1, 0.32, 1)",
          touchAction: "pan-y",
        }}
      >
        {children}
      </div>
    </div>
  );
}
