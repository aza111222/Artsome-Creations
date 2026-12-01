import { describe, expect, it } from "vitest";
import { initials, profileError } from "./profile";

describe("profile helpers", () => {
  it("makes initials from one or more words", () => {
    expect(initials("Aza")).toBe("A");
    expect(initials("  sara  khan ")).toBe("SK");
    expect(initials("")).toBe("?");
  });

  it("explains database refusals without raw text", () => {
    expect(profileError({ message: "phone_invalid" })).toBe("phoneInvalid");
    expect(profileError({ message: "boom" })).toBe("unknown");
  });
});
