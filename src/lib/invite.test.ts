import { describe, expect, it } from "vitest";
import { parseInvite } from "./invite";

describe("parseInvite", () => {
  it("accepts a good form and drops repeats and unknown roles", () => {
    const result = parseInvite({ email: " Ali@Example.com ", name: " Ali ", roles: ["pm", "pm", "boss"] });
    expect(result).toEqual({ ok: true, value: { email: "ali@example.com", name: "Ali", roles: ["pm"] } });
  });
  it("rejects a bad email, empty name or no roles", () => {
    expect(parseInvite({ email: "x", name: "A", roles: ["pm"] })).toEqual({ ok: false, error: "emailInvalid" });
    expect(parseInvite({ email: "a@b.co", name: " ", roles: ["pm"] })).toEqual({ ok: false, error: "nameRequired" });
    expect(parseInvite({ email: "a@b.co", name: "A", roles: ["boss"] })).toEqual({ ok: false, error: "rolesRequired" });
    expect(parseInvite(null)).toEqual({ ok: false, error: "emailInvalid" });
  });
});
