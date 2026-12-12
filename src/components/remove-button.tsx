import { X } from "lucide-react";

/**
 * The X that removes a row. The tap area is 44 px; the visible circle is 28 px and turns soft red on hover or focus.
 */
export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="group inline-flex size-11 flex-none items-center justify-center text-muted outline-none"
    >
      <span className="inline-flex size-7 items-center justify-center rounded-full transition-colors group-hover:bg-danger/10 group-hover:text-danger group-focus-visible:bg-danger/10 group-focus-visible:text-danger group-focus-visible:ring-2 group-focus-visible:ring-btn/40 group-active:bg-danger/15">
        <X aria-hidden className="size-4" strokeWidth={1.6} />
      </span>
    </button>
  );
}
