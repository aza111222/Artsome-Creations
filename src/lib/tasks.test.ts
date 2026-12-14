import { describe, expect, it } from "vitest";
import { basisFor, checkTask, emptyTask, storedHours, taskForm, taskPayload, typedHours } from "./tasks";

describe("tasks", () => {
  it("per-second hours are typed for 10 seconds", () => {
    expect(storedHours("second", "16")).toBe(1.6);
    expect(storedHours("second", "8")).toBe(0.8);
    expect(storedHours("second", "5.5")).toBe(0.55);
    expect(storedHours("second", "5.25")).toBeNull(); // 0.525 per second is not allowed
    expect(storedHours("second", "0")).toBeNull();
    expect(storedHours("second", "abc")).toBeNull();
  });
  it("items and orders are typed as they are", () => {
    expect(storedHours("item", "4")).toBe(4);
    expect(storedHours("order", "5.25")).toBe(5.25);
    expect(storedHours("order", "1001")).toBeNull();
  });
  it("shows stored hours back as typed", () => {
    expect(typedHours({ basis: "second", hours: 1.6 })).toBe("16");
    expect(typedHours({ basis: "second", hours: 0.55 })).toBe("5.5");
    expect(typedHours({ basis: "order", hours: 5 })).toBe("5");
  });
  it("form round trip and payload", () => {
    const form = taskForm({ id: "a", name: "Inking", nameUr: null, part: "character", basis: "second", hours: 0.8 });
    expect(form.hours).toBe("8");
    expect(taskPayload(form)).toEqual({ id: "a", name: "Inking", name_ur: null, part: "character", basis: "second", hours: 0.8, icon: null });
  });
  it("needs a name and hours", () => {
    expect(checkTask(emptyTask())).toEqual({ name: true, hours: true });
    expect(checkTask({ ...emptyTask(), name: "Coloring", hours: "5" })).toEqual({});
  });
  it("service unit picks the task kind", () => {
    expect(basisFor("second")).toBe("second");
    expect(basisFor("each")).toBe("item");
    expect(basisFor("minute")).toBe("item");
  });
});
