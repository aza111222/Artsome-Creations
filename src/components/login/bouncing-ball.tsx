// Frame positions along the bounce: x, y, horizontal radius, vertical radius.
const FRAMES = [
  [30, 40, 16, 16],
  [75, 62, 16, 16],
  [112, 108, 16, 17],
  [140, 190, 22, 12],
  [172, 112, 16, 17],
  [212, 78, 16, 16],
  [255, 70, 16, 16],
  [298, 92, 16, 16],
  [334, 138, 16, 17],
  [362, 192, 22, 12],
  [396, 130, 16, 17],
  [440, 104, 17, 17],
] as const;

/** Onion-skin drawing of a bouncing ball, played once frame by frame. */
export function BouncingBall({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 480 220" role="img" aria-label={label} className="h-auto w-full max-w-[520px]">
      <path
        d="M30 40 C75 50 120 100 140 190 C165 80 215 70 255 70 C305 75 345 130 362 192 C385 130 410 108 440 104"
        fill="none"
        stroke="var(--muted)"
        strokeDasharray="3 6"
        opacity="0.6"
      />
      <path d="M10 206 H470" stroke="var(--line)" strokeWidth="2" />
      {FRAMES.map(([x, y, rx, ry], index) => {
        const last = index === FRAMES.length - 1;
        return (
          <ellipse
            key={x}
            className="frame"
            style={{ animationDelay: `${index * 90}ms` }}
            cx={x}
            cy={y}
            rx={rx}
            ry={ry}
            fill={last ? "var(--btn)" : "none"}
            stroke="var(--btn)"
            strokeWidth="2"
            // Older frames are fainter, as on an animator's light table.
            strokeOpacity={0.2 + (0.8 * index) / (FRAMES.length - 1)}
          />
        );
      })}
    </svg>
  );
}
