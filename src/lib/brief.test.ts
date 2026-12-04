import { describe, expect, it } from "vitest";
import { briefArgs, emptyDraft, estimateArgs, filledLinks, formatEstimate, hasErrors, isWebLink, outputsFor, sendError, stepErrors, today } from "./brief";

const NOW = new Date(2026, 11, 3, 12, 0, 0);

describe("steps", () => {
  it("asks for at least one service", () => {
    expect(stepErrors(0, emptyDraft(), NOW)).toEqual({ services: "services" });
    expect(hasErrors(stepErrors(0, { ...emptyDraft(), services: ["gif"] }, NOW))).toBe(false);
  });

  it("needs a name and an idea, and only web links", () => {
    const draft = { ...emptyDraft(), projectName: "  ", overview: "" };
    expect(stepErrors(1, draft, NOW)).toEqual({ projectName: "projectName", overview: "overview" });
    const ok = { ...emptyDraft(), projectName: "Dino", overview: "A dino", links: ["https://youtu.be/x", " "] };
    expect(hasErrors(stepErrors(1, ok, NOW))).toBe(false);
    expect(stepErrors(1, { ...ok, links: ["javascript:alert(1)"] }, NOW)).toEqual({ link: "link" });
    expect(stepErrors(1, { ...ok, links: ["not a link"] }, NOW)).toEqual({ link: "link" });
    expect(stepErrors(1, { ...ok, links: Array(6).fill("https://a.example") }, NOW)).toEqual({ link: "link" });
  });

  it("accepts empty sizes and refuses nonsense", () => {
    expect(hasErrors(stepErrors(2, emptyDraft(), NOW))).toBe(false);
    const bad = { ...emptyDraft(), length: "0", scenes: "-1", characters: "abc" };
    expect(stepErrors(2, bad, NOW)).toEqual({ length: "number", scenes: "number", characters: "number" });
    expect(stepErrors(2, { ...emptyDraft(), length: "36001" }, NOW)).toEqual({ length: "number" });
  });

  it("does not accept a past date but accepts today", () => {
    expect(today(NOW)).toBe("2026-12-03");
    expect(stepErrors(2, { ...emptyDraft(), wantedBy: "2026-12-02" }, NOW)).toEqual({ wantedBy: "wantedBy" });
    expect(hasErrors(stepErrors(2, { ...emptyDraft(), wantedBy: "2026-12-03" }, NOW))).toBe(false);
  });

  it("checks budget and phone only when filled", () => {
    expect(hasErrors(stepErrors(3, emptyDraft(), NOW))).toBe(false);
    expect(stepErrors(3, { ...emptyDraft(), budget: "-5", phone: "call me" }, NOW)).toEqual({ budget: "budget", phone: "phone" });
    expect(hasErrors(stepErrors(3, { ...emptyDraft(), budget: "150.50", phone: "+92 300 0000000" }, NOW))).toBe(false);
  });
});

describe("links", () => {
  it("accepts only http and https", () => {
    expect(isWebLink("https://example.com/a?b=1")).toBe(true);
    expect(isWebLink("ftp://example.com")).toBe(false);
    expect(isWebLink("https://exa mple.com")).toBe(false);
    expect(filledLinks([" https://a.example ", "", "  "])).toEqual(["https://a.example"]);
  });
});

describe("outputs", () => {
  it("lists choices for the picked services without repeats", () => {
    expect(outputsFor(["gif", "frame_by_frame"])).toEqual(["MP4 video", "GIF", "PNG sequence", "WebM with transparency", "WebM"]);
    expect(outputsFor(["other"])).toEqual([]);
  });
});

describe("database arguments", () => {
  const draft = {
    ...emptyDraft(),
    services: ["gif" as const],
    projectName: " Dino ",
    overview: " Idea ",
    links: ["https://a.example", ""],
    length: "12",
    scenes: "",
    outputs: ["GIF", "PNG sequence"],
    budget: "150",
    phone: " ",
  };

  it("builds brief arguments and drops outputs of services that are no longer picked", () => {
    expect(briefArgs(draft)).toEqual({
      p_project_name: "Dino",
      p_overview: "Idea",
      p_services: ["gif"],
      p_length_seconds: 12,
      p_scenes: null,
      p_characters: null,
      p_output_formats: ["GIF"],
      p_wanted_by: null,
      p_links: ["https://a.example"],
      p_budget_usd: 150,
      p_phone: null,
      p_signals: null,
    });
  });

  it("builds estimate arguments", () => {
    expect(estimateArgs(draft)).toEqual({ p_services: ["gif"], p_length: 12, p_scenes: null, p_characters: null });
  });
});

describe("messages", () => {
  it("maps database errors to short messages", () => {
    expect(sendError({ message: "duplicate_brief" })).toBe("duplicate");
    expect(sendError({ message: "invalid_link" })).toBe("invalid");
    expect(sendError({ message: "not_allowed" })).toBe("notAllowed");
    expect(sendError({ message: "boom" })).toBe("unknown");
    expect(sendError({})).toBe("unknown");
  });

  it("formats the estimate", () => {
    expect(formatEstimate(180, 320)).toBe("USD 180");
    expect(formatEstimate(40, 40)).toBe("USD 40");
    expect(formatEstimate(1245, 1890)).toBe("USD 1,245");
    expect(formatEstimate(6000, 9000, "PKR")).toBe("Rs 6,000");
    expect(formatEstimate(0, 0)).toBeNull();
  });
});
