import { describe, expect, it } from "vitest";
import { briefArgs, briefComplete, briefStep, canEditBrief, chatError, formFrom, mergeMessages, type ChatBrief, type Message } from "./chat";

const msg = (id: number): Message => ({ id, lead_id: "l", sender_id: "u", kind: "text", body: `m${id}`, created_at: "2026-12-03T10:00:00Z" });
const brief = (patch: Partial<ChatBrief> = {}): ChatBrief => ({
  project_name: "Wolf", overview: "Overlay", services: ["gif"], length_seconds: 12, scenes: null, characters: null,
  wanted_by: null, links: [], budget_usd: 150, estimate_low: 100, estimate_high: 200, status: "draft", change_note: null, ...patch,
});

describe("chat", () => {
  it("merges messages without doubles, in order", () => {
    expect(mergeMessages([msg(1), msg(3)], [msg(2), msg(3)]).map((m) => m.id)).toEqual([1, 2, 3]);
  });
  it("places the stepper", () => {
    expect(briefStep(null, false)).toBe(0);
    expect(briefStep("changes_requested", false)).toBe(0);
    expect(briefStep("sent", false)).toBe(1);
    expect(briefStep("confirmed", false)).toBe(2);
    expect(briefStep("confirmed", true)).toBe(3);
  });
  it("knows when a brief can be sent and edited", () => {
    expect(briefComplete(brief())).toBe(true);
    expect(briefComplete(brief({ services: [] }))).toBe(false);
    expect(briefComplete(null)).toBe(false);
    expect(canEditBrief(brief({ status: "sent" }))).toBe(false);
    expect(canEditBrief(brief({ status: "changes_requested" }))).toBe(true);
  });
  it("turns the form into call arguments and rejects bad numbers", () => {
    const f = formFrom(brief());
    expect(briefArgs("l", f)).toMatchObject({ p_length_seconds: 12, p_budget_usd: 150, p_scenes: null });
    expect(briefArgs("l", { ...f, scenes: "2.5" })).toBeNull();
    expect(briefArgs("l", { ...f, budget: "99.999" })).toBeNull();
    expect(briefArgs("l", { ...f, budget: "99.50" })).toMatchObject({ p_budget_usd: 99.5 });
  });
  it("maps database errors", () => {
    expect(chatError({ message: "brief_incomplete" })).toBe("brief_incomplete");
    expect(chatError({ code: "42501", message: "x" })).toBe("not_allowed");
    expect(chatError({})).toBe("unknown");
  });
});
