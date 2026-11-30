import { describe, expect, it } from "vitest";
import { authMessage } from "./auth-errors";

describe("auth error messages", () => {
  it("explains a wrong password and an unconfirmed email", () => {
    expect(authMessage({ code: "invalid_credentials" })).toBe("wrongLogin");
    expect(authMessage({ code: "email_not_confirmed" })).toBe("notConfirmed");
  });

  it("explains an expired link and a server that cannot be reached", () => {
    expect(authMessage({ name: "AuthSessionMissingError" })).toBe("linkInvalid");
    expect(authMessage({ name: "AuthRetryableFetchError" })).toBe("offline");
  });

  it("never shows raw server text for anything else", () => {
    expect(authMessage({ code: "something_new" })).toBe("unknown");
  });
});
