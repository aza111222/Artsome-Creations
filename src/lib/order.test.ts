import { describe, expect, it } from "vitest";
import { groupIban, orderError, proofPath, proofProblem, PROOF_MAX } from "./order";

const ORDER = "66666666-6666-4666-8666-666666666666";
// Same rule as submit_advance in the database.
const dbRule = new RegExp(`^${ORDER}/[A-Za-z0-9._-]{1,200}$`);

describe("payment proof", () => {
  it("makes a path the database accepts", () => {
    expect(proofPath(ORDER, "Screenshot 2026-12-04 at 10.18 (1).PNG", 1)).toBe(`${ORDER}/1-Screenshot-2026-12-04-at-10-18-1.png`);
    expect(dbRule.test(proofPath(ORDER, "رسید.jpg"))).toBe(true);
    expect(dbRule.test(proofPath(ORDER, ".hidden"))).toBe(true);
  });
  it("checks type and size", () => {
    expect(proofProblem({ type: "image/png", size: 1000 })).toBeNull();
    expect(proofProblem({ type: "image/gif", size: 1000 })).toBe("type");
    expect(proofProblem({ type: "application/pdf", size: PROOF_MAX + 1 })).toBe("size");
  });
  it("groups an IBAN and reads errors", () => {
    expect(groupIban("PK36MEZN0000001123456702")).toBe("PK36 MEZN 0000 0011 2345 6702");
    expect(orderError({ message: "quote_expired" })).toBe("quote_expired");
    expect(orderError({ code: "42501", message: "x" })).toBe("not_allowed");
  });
});
