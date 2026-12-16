"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { closeDialog, onDialogCancel, openDialog } from "@/lib/motion";

/**
 * Right side panel (full screen on a phone), the same `sheet` the Studio settings use.
 * `children` gets `close`, which slides the panel out; `onClosed` runs once it is gone.
 */
export function SideSheet({ label, onClosed, children }: { label: string; onClosed: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    openDialog(ref.current);
  }, []);
  // Looked up by id when clicked, so no ref is read while rendering.
  const close = () => closeDialog(document.getElementById(id) as HTMLDialogElement | null);
  return (
    <dialog id={id} tabIndex={-1} ref={ref} className="sheet" aria-label={label} onCancel={onDialogCancel} onClose={onClosed} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="flex min-h-full flex-col gap-4 p-5">{children(close)}</div>
    </dialog>
  );
}
