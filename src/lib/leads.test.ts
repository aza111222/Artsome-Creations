import { describe, expect, it } from "vitest";
import { actionError, belowEstimate, countTab, filterLeads, inTab, needsMe, nextStep, normalize, sortLeads, type Lead, type LeadRow } from "./leads";

const NOW = Date.parse("2026-12-03T10:00:00Z");
const h = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();
const make = (patch: Partial<LeadRow> = {}): Lead =>
  normalize({
    id: "1", contact_name: "Bilal Ahmed", contact_email: "b@x.com", contact_phone: null, source: "brief", stage: "contacted",
    stage_changed_at: h(-48), lost_reason: null, next_step: null, next_step_at: null, respond_by: null, created_at: h(-72),
    lead_briefs: { project_name: "Wolf pack", services: ["gif"], length_seconds: null, wanted_by: null, budget_usd: 150, estimate_low: 180, estimate_high: 320 },
    ...patch,
  });

describe("quote approval", () => {
  it("puts a waiting quote first in Needs me", () => {
    const lead = make({ stage: "interested", quotes: [{ status: "needs_approval" }] });
    expect(lead.approval).toBe(true);
    expect(needsMe(lead, NOW)).toBe(true);
    expect(nextStep(lead, NOW)).toEqual({ kind: "approval" });
    expect(make({ quotes: [{ status: "sent" }] }).approval).toBe(false);
  });
});

describe("needs me", () => {
  it("is true for a new lead, a late reply and a due follow up", () => {
    expect(needsMe(make({ stage: "new" }), NOW)).toBe(true);
    expect(needsMe(make({ respond_by: h(-1) }), NOW)).toBe(true);
    expect(needsMe(make({ next_step_at: h(5) }), NOW)).toBe(true);
  });
  it("is false for a calm lead and for closed leads", () => {
    expect(needsMe(make({ next_step_at: h(72) }), NOW)).toBe(false);
    expect(needsMe(make({ stage: "won", respond_by: h(-5) }), NOW)).toBe(false);
    expect(needsMe(make({ stage: "lost" }), NOW)).toBe(false);
  });
});

describe("tabs and sorting", () => {
  const leads = [make({ id: "a", stage: "won" }), make({ id: "b", stage: "new", respond_by: h(2) }), make({ id: "c", next_step_at: h(100) }), make({ id: "d", stage: "new", respond_by: h(-3) })];
  it("filters by tab and counts", () => {
    expect(countTab(leads, "all", NOW)).toBe(4);
    expect(countTab(leads, "needs_me", NOW)).toBe(2);
    expect(inTab(leads[0], "won", NOW)).toBe(true);
    expect(countTab(leads, "lost", NOW)).toBe(0);
  });
  it("puts the most urgent first and closed last", () => {
    expect(sortLeads(leads, NOW).map((l) => l.id)).toEqual(["d", "b", "c", "a"]);
  });
  it("searches name, project and email", () => {
    expect(filterLeads(leads, "wolf")).toHaveLength(4);
    expect(filterLeads(leads, "nobody")).toHaveLength(0);
    expect(filterLeads(leads, "  ")).toHaveLength(4);
  });
});

describe("details", () => {
  it("flags a budget below the estimate", () => {
    expect(belowEstimate(make())).toBe(true);
    expect(belowEstimate(make({ lead_briefs: null }))).toBe(false);
  });
  it("reads a brief given as an object or a list", () => {
    const row = { ...make(), brief: undefined } as unknown as LeadRow;
    expect(normalize({ ...row, lead_briefs: [{ project_name: "A", services: [], length_seconds: null, wanted_by: null, budget_usd: null, estimate_low: null, estimate_high: null }] }).brief?.project_name).toBe("A");
  });
  it("describes the next step", () => {
    expect(nextStep(make({ respond_by: h(3) }), NOW)).toEqual({ kind: "reply", hours: 3 });
    expect(nextStep(make({ respond_by: h(-1) }), NOW)).toEqual({ kind: "late" });
    expect(nextStep(make({ next_step_at: h(100), next_step: "Call" }), NOW)).toMatchObject({ kind: "follow", due: false, note: "Call" });
    expect(nextStep(make({ stage: "lost" }), NOW)).toEqual({ kind: "none" });
  });
  it("maps database errors to messages", () => {
    expect(actionError({ message: "lead_closed" })).toBe("closed");
    expect(actionError({ message: "lead_not_found" })).toBe("gone");
    expect(actionError({ message: "invalid_follow_up" })).toBe("followUp");
    expect(actionError({ code: "42501" })).toBe("notAllowed");
    expect(actionError({})).toBe("unknown");
  });
});
