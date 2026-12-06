/**
 * Loading placeholders that sit exactly where the real page draws things:
 * each page skeleton reuses that page's own container, gaps, card and row sizes.
 */

export function Bone({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`bone ${className}`} />;
}

/** One line of text: the box is the line height, the bone is the ink height. */
export function Line({
  w,
  size = "base",
  className = "",
}: {
  w: string;
  size?: "xs" | "sm" | "base" | "xl" | "2xl" | "3xl";
  className?: string;
}) {
  const box = {
    xs: "h-4",
    sm: "h-5",
    base: "h-6",
    xl: "h-7",
    "2xl": "h-8",
    "3xl": "h-9",
  }[size];
  const ink = {
    xs: "h-2.5",
    sm: "h-3",
    base: "h-3.5",
    xl: "h-4",
    "2xl": "h-5",
    "3xl": "h-6",
  }[size];
  return (
    <span aria-hidden className={`flex ${box} items-center ${className}`}>
      <Bone className={`${ink} ${w}`} />
    </span>
  );
}

function Busy({
  children,
  className,
}: {
  children: React.ReactNode;
  className: string;
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">Loading</span>
      {children}
    </div>
  );
}

function LineTabs({ widths }: { widths: string[] }) {
  return (
    <div className="flex gap-7 border-b border-line">
      {widths.map((w, i) => (
        <span
          key={i}
          className="-mb-px flex min-h-11 items-center border-b-2 border-transparent"
        >
          <Bone className={`h-4 ${w}`} />
        </span>
      ))}
    </div>
  );
}

const RATE_GRID =
  "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-3 md:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))_minmax(0,1.15fr)_2.75rem] md:items-center";

/** Studio settings: section heading, then the section's own boxes. */
export function SettingsSkeleton({ section }: { section: "services" | "studio" | "costs" | "payments" | "access" }) {
  return (
    <Busy className="mx-auto flex max-w-4xl flex-col gap-4">
      <Line w="w-32" size="xl" />
      {section === "services" ? <ServicesBones /> : section === "studio" ? <StudioBones /> : section === "costs" ? <CostsBones /> : section === "payments" ? <PaymentBones /> : <AccessBones />}
    </Busy>
  );
}

function ServicesBones() {
  return (
      <div className="flex flex-col gap-4 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <Bone className="h-[42px] w-[232px] rounded-[10px]" />
        <span className="min-w-0 flex-1 basis-56">
          <Line w="w-72 max-w-full" size="sm" />
        </span>
        <Bone className="h-11 w-[132px] rounded-[10px]" />
        <Bone className="h-11 w-[126px] rounded-[10px]" />
      </div>
      <div className="flex max-w-prose flex-col">
        {/* Body text line height (15px x 1.45). */}
        <Line w="w-full" className="!h-[21.75px]" />
        <Line w="w-[92%]" className="!h-[21.75px]" />
        <Line w="w-[95%] md:w-[55%]" className="!h-[21.75px]" />
        <Line w="w-[45%]" className="!h-[21.75px] md:hidden" />
      </div>
      <div className="flex items-start gap-4 rounded-[12px] border border-line bg-card px-4 py-3">
        <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-1.5 pt-2">
          <Line w="w-40" size="sm" />
          <Line w="w-24" size="sm" />
          <Line w="w-36" size="sm" />
          <span className="flex min-w-0 flex-1 basis-60 flex-col">
            <Line w="w-full" size="xs" />
            <Line w="w-1/2" size="xs" />
          </span>
        </div>
        <span className="flex min-h-9 items-center">
          <Bone className="h-3.5 w-8" />
        </span>
      </div>
      <div className="rounded-[14px] border border-line bg-card">
        <div
          className={`hidden border-b border-line px-4 py-3 text-sm md:grid ${RATE_GRID.replace("grid ", "")}`}
        >
          <Line w="w-14" size="sm" />
          <Line w="w-10" size="sm" />
          <Line w="w-16" size="sm" />
          <Line w="w-14" size="sm" />
          <span />
        </div>
        <div>
          {Array.from({ length: 7 }, (_, i) => (
            // Same cells as a real rate row (rates-tab), so every box lands where the real one will.
            <div
              key={i}
              className={`${RATE_GRID} border-t border-line px-4 py-3 first:border-t-0`}
            >
              <div className="col-span-2 flex min-w-0 flex-col md:col-span-1">
                <Line w={i % 2 ? "w-36" : "w-44"} />
                <Line w="w-16" size="sm" />
              </div>
              <div className="col-start-3 row-start-1 md:order-last md:col-start-auto md:row-start-auto">
                <span className="flex size-11 items-center justify-center">
                  <Bone className="h-1.5 w-5" />
                </span>
              </div>
              {[false, true].map((wide) => (
                <div
                  key={String(wide)}
                  className={`flex flex-col gap-1 ${wide ? "col-span-2 md:col-span-1" : ""}`}
                >
                  <Line w="w-14" size="sm" className="md:hidden" />
                  <Bone className="h-11 rounded-[10px]" />
                </div>
              ))}
              <div className="col-span-3 flex items-center md:col-span-1">
                <Line w="w-24 md:w-10" size="sm" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Office hours (WorkHoursForm): intro text, then the card. Phone rows wrap, so they get extra lines. */
function StudioBones() {
  // Office time (title, hint, days, from/hours/ends, min note) | shift (title, hint, steppers, note) | save.
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col">
        <Line w="w-full" className="!h-[22px]" />
        <Line w="w-1/2" className="!h-[22px] md:hidden" />
      </div>
      <div className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
        <div className="flex flex-col gap-0.5">
          <Line w="w-32" className="!h-[22px]" />
          <Line w="w-96 max-w-full" size="sm" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 7 }, (_, i) => (
            <Bone key={i} className="h-9 w-[52px] rounded-full" />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Bone className="h-10 w-40 rounded-[10px]" />
          <Bone className="h-[42px] w-44 rounded-[10px]" />
          <Line w="w-36" size="sm" />
        </div>
        <Line w="w-64" size="sm" className="-mt-2" />
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex flex-col gap-0.5">
            <Line w="w-16" className="!h-[22px]" />
            <Line w="w-full" size="sm" />
            <Line w="w-1/3" size="sm" />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Bone className="h-[42px] w-40 rounded-[10px]" />
            <Bone className="h-[42px] w-40 rounded-[10px]" />
            <Line w="w-40" size="sm" />
          </div>
          <Line w="w-80 max-w-full" size="sm" />
        </div>
        <Bone className="h-11 w-36 rounded-[10px]" />
      </div>
    </div>
  );
}

/** Kharcha (CostsTab): intro, the hour-cost card, then the costs and team lists. */
function CostsBones() {
  const rows = (n: number, round: string) =>
    Array.from({ length: n }, (_, i) => (
      <div key={i} className="flex items-center gap-3 px-2 py-2.5">
        <Bone className={`size-9 flex-none ${round}`} />
        <span className="flex min-w-0 flex-1 flex-col">
          <Line w={i % 2 ? "w-32" : "w-40"} className="!h-[22px]" />
          <Line w="w-56 max-w-full" size="sm" />
        </span>
        <Line w="w-20" />
      </div>
    ));
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col">
        <Line w="w-full" className="!h-[22px]" />
        <Line w="w-2/3" className="!h-[22px]" />
        <Line w="w-1/2" className="!h-[22px] sm:hidden" />
      </div>
      <div className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
        <div className="flex flex-col gap-1">
          <Line w="w-28" size="sm" />
          <Bone className="h-10 w-36" />
        </div>
        {/* On a phone the "how it was made" lines wrap under the number. */}
        <span className="-mt-2 flex flex-col gap-0.5 sm:hidden">
          <Line w="w-64" size="sm" />
          <Line w="w-48" size="sm" />
        </span>
        <div className="grid grid-cols-3 gap-3 border-t border-line pt-4">
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex flex-col gap-0.5">
              <Line w="w-16" size="sm" />
              <Line w="w-20" size="sm" />
            </span>
          ))}
        </div>
        <span className="flex flex-col">
          <Line w="w-full" size="sm" />
          <Line w="w-2/3" size="sm" className="sm:hidden" />
        </span>
        <span className="flex flex-col">
          <Line w="w-full" size="sm" />
          <Line w="w-1/2" size="sm" />
          <Line w="w-full" size="sm" className="sm:hidden" />
          <Line w="w-1/3" size="sm" className="sm:hidden" />
        </span>
      </div>
      {[5, 4].map((n, k) => (
        <div key={k} className="flex flex-col gap-2.5">
          <Line w="w-36" className="!h-[28px]" />
          <div className="-mx-2 flex flex-col">{rows(n, k ? "rounded-full" : "rounded-lg")}</div>
          <div className="flex items-center justify-between">
            <Bone className="h-11 w-36 rounded-[10px]" />
            <Line w="w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A switch's track inside its 44px tap box. */
function SwitchBone() {
  return (
    <span className="flex size-11 flex-none items-center justify-center">
      <Bone className="h-5 w-9 rounded-full" />
    </span>
  );
}

/** Payment methods list (PaymentsTab). */
function PaymentBones() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col">
        <Line w="w-full" />
        <Line w="w-1/2 max-md:w-full" />
      </div>
      <div className="flex flex-col gap-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
            <Bone className="size-9 flex-none rounded-lg" />
            <span className="flex min-w-0 flex-1 flex-col">
              <Line w="w-32" className="!h-[22px]" />
              <Line w="w-52 max-w-full" size="sm" />
            </span>
            <span className="flex size-11 flex-none items-center justify-center">
              <Bone className="size-4" />
            </span>
            <SwitchBone />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Role access switches (AccessTab): two settings today. */
function AccessBones() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col">
        <Line w="w-full max-w-[546px]" className="!h-[22px]" />
        <Line w="w-1/2 md:w-60" className="!h-[22px]" />
        <Line w="w-1/3" className="!h-[22px] md:hidden" />
      </div>
      <div className="rounded-[14px] border border-line bg-card">
        {[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-4 border-t border-line px-4 py-3.5 first:border-t-0">
            <span className="mr-auto flex min-w-0 flex-col">
              <Line w="w-48" />
              <Line w="w-60 max-w-full" size="sm" />
              {/* The second hint wraps on a phone. */}
              {i === 1 ? <Line w="w-24" size="sm" className="md:hidden" /> : null}
            </span>
            <Line w="w-6" size="sm" />
            <SwitchBone />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PaymentsSkeleton() {
  return (
    <Busy className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="mr-1 hidden md:block">
          <Line w="w-24" size="xl" />
        </span>
        <Bone className="h-[42px] w-[176px] rounded-[10px]" />
        <Bone className="ml-auto h-10 basis-full rounded-[10px] sm:basis-64" />
      </div>
      <LineTabs widths={["w-16", "w-16", "w-24"]} />
      <div className="flex flex-col">
        <Line w="w-96 max-w-full" size="sm" />
        <Line w="w-24" size="sm" className="sm:hidden" />
      </div>
      <div className="flex flex-col items-center rounded-[14px] border border-line bg-card px-6 py-12">
        <Line w="w-28" size="xl" />
        <Line w="w-80 max-w-full" className="mt-1" />
        <Line w="w-24" className="sm:hidden" />
      </div>
    </Busy>
  );
}

export function ProfileSkeleton() {
  return (
    <Busy className="mx-auto flex max-w-[760px] flex-col gap-4">
      <LineTabs widths={["w-12", "w-16"]} />
      <section className="flex items-center gap-4 rounded-[14px] border border-line bg-card p-5 md:p-6">
        <Bone className="size-[72px] flex-none rounded-2xl" />
        <div className="flex flex-col">
          <Line w="w-32" size="2xl" />
          <Line w="w-20" />
        </div>
      </section>
      {[3, 3].map((n, s) => (
        <section
          key={s}
          className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5 md:p-6"
        >
          <div className="flex items-center justify-between">
            <Line w="w-40" size="xl" />
            <Bone className="h-11 w-16 rounded-[10px]" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="flex flex-col">
                <Line w="w-14" size="sm" />
                <Line w="w-28" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </Busy>
  );
}

export function UsersSkeleton() {
  return (
    <Busy className="mx-auto flex max-w-6xl flex-col gap-4">
      <LineTabs widths={["w-16", "w-24"]} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Bone className="h-11 flex-[1_1_220px] rounded-[10px]" />
          <div className="flex gap-1.5">
            {["w-14", "w-16", "w-20", "w-16"].map((w, i) => (
              <Bone key={i} className={`h-11 ${w} rounded-full`} />
            ))}
          </div>
        </div>
        {/* Same table as the real list (users-page). */}
        <div className="overflow-hidden rounded-[14px] border border-line bg-card">
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="text-left text-sm">
                <th className="px-4 py-3">
                  <Line w="w-12" size="sm" />
                </th>
                <th className="hidden w-[34%] px-2 py-3 sm:table-cell">
                  <Line w="w-12" size="sm" />
                </th>
                <th className="w-[116px] px-2 py-3">
                  <Line w="w-16" size="sm" />
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-4 py-2">
                    <span className="flex min-h-11 flex-col justify-center">
                      <Line w={i % 2 ? "w-32" : "w-40"} />
                      <Line w="w-48 max-w-full" size="sm" />
                    </span>
                  </td>
                  <td className="hidden px-2 py-2 sm:table-cell">
                    <Bone className="h-5 w-20 rounded-md" />
                  </td>
                  <td className="px-2 py-2">
                    <span className="flex items-center gap-2">
                      <Bone className="h-6 w-10 rounded-full" />
                      <Bone className="h-3 w-10" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Busy>
  );
}

export function DashboardSkeleton() {
  return (
    <Busy className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-col">
        <Line w="w-72 max-w-full" size="3xl" />
        <Line w="w-56" />
      </div>
      <section className="flex flex-col gap-2 rounded-[14px] border border-line bg-card p-5">
        <Bone className="size-8 rounded-lg" />
        <Line w="w-28" size="2xl" />
        <Bone className="mt-1 h-11 w-[116px] rounded-[10px]" />
      </section>
    </Busy>
  );
}

const LEAD_GRID =
  "md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_120px_minmax(0,1.1fr)_minmax(0,1.2fr)_90px] md:items-center md:gap-3";

/** List view (the default), same toolbar, tabs and rows as leads-page. */
export function LeadsSkeleton() {
  return (
    <Busy className="flex h-full gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Bone className="h-[42px] w-[158px] rounded-[10px]" />
          <Bone className="ml-auto h-10 min-w-0 flex-1 rounded-[10px] sm:max-w-64" />
        </div>
        <div className="-mx-1 flex gap-1 overflow-hidden border-b border-line px-1">
          {["w-20", "w-10", "w-10", "w-20", "w-20", "w-14", "w-10", "w-10"].map(
            (w, i) => (
              <span
                key={i}
                className="-mb-px flex min-h-11 flex-none items-center border-b-2 border-transparent px-3"
              >
                <Bone className={`h-4 ${w}`} />
              </span>
            ),
          )}
        </div>
        <div className="flex flex-col">
          <span className="mb-3 flex flex-col">
            <Line w="w-96 max-w-full" size="sm" />
            <Line w="w-24" size="sm" className="sm:hidden" />
          </span>
          <div className="overflow-hidden rounded-[14px] border border-line bg-card">
            <div className={`hidden min-h-9 px-4 text-sm ${LEAD_GRID}`}>
              {["w-12", "w-16", "w-10", "w-12", "w-16"].map((w, i) => (
                <Bone key={i} className={`h-3 ${w}`} />
              ))}
              <Bone className="ml-auto h-3 w-14" />
            </div>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="border-t border-line first:border-t-0">
                <div
                  className={`flex min-h-16 w-full flex-col gap-1.5 px-4 py-3 md:py-0 ${LEAD_GRID}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Bone className="size-8 flex-none rounded-full" />
                    <span className="flex flex-col">
                      <Line w={i % 2 ? "w-28" : "w-24"} />
                      <Line w="w-20" size="sm" />
                    </span>
                  </span>
                  <Line w="w-16" className="hidden md:flex" />
                  <Line w="w-14" className="hidden md:flex" />
                  <span className="hidden flex-col md:flex">
                    <Line w="w-16" />
                    <Line w="w-20" size="sm" />
                  </span>
                  <Line w="w-24" className="hidden md:flex" />
                  <Line
                    w="w-16"
                    size="sm"
                    className="hidden justify-end md:flex"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Busy>
  );
}
