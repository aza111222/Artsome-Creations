import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "./i18n/en";
import urLatn from "./i18n/ur-latn";
import { navigation } from "./navigation";
import { toggleTheme } from "./theme";

function flatten(value: object, prefix = ""): [string, string][] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === "string" ? [[prefix + key, child] as [string, string]] : flatten(child, `${prefix}${key}.`),
  );
}

describe("translations", () => {
  it("have the same keys in both languages", () => {
    expect(flatten(urLatn).map(([key]) => key)).toEqual(flatten(en).map(([key]) => key));
  });

  it("have no empty text", () => {
    for (const [key, text] of [...flatten(en), ...flatten(urLatn)]) expect(text.trim(), key).not.toBe("");
  });
});

describe("theme toggle", () => {
  it("remembers a choice that differs from the device", () => {
    expect(toggleTheme("dark", "dark")).toEqual({ next: "light", stored: "light" });
  });

  it("goes back to following the device", () => {
    expect(toggleTheme("light", "dark")).toEqual({ next: "dark", stored: null });
  });
});

describe("navigation", () => {
  it("only links to pages that exist", () => {
    for (const item of Object.values(navigation).flat()) {
      if (!item.href) continue;
      expect(existsSync(`src/app/(app)${item.href}/page.tsx`), item.href).toBe(true);
    }
  });
});
