import { describe, expect, it } from "vitest";
import { accessChanged } from "./access-changed";
import type { Role } from "./roles";

const shown: { role: Role; roles: Role[] } = { role: "client", roles: ["client", "artist"] };

describe("access check", () => {
  it("stays put when nothing changed", () => {
    expect(accessChanged(shown, { status: "active", role: "client", roles: ["artist", "client"] })).toBe(false);
  });

  it("notices a disabled account", () => {
    expect(accessChanged(shown, { status: "disabled", role: null, roles: [] })).toBe(true);
  });

  it("notices removed, added or switched roles", () => {
    expect(accessChanged(shown, { status: "active", role: null, roles: ["artist"] })).toBe(true);
    expect(accessChanged(shown, { status: "active", role: "client", roles: ["client", "artist", "pm"] })).toBe(true);
    expect(accessChanged(shown, { status: "active", role: "artist", roles: ["client", "artist"] })).toBe(true);
  });
});
