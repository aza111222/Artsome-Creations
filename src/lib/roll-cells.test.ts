import { describe, expect, it } from "vitest";
import { rollCells } from "@/lib/motion";

describe("rollCells: one digit at a time", () => {
  it("5 to 27", () => expect(rollCells("5", "27")).toEqual(["5", "4", "3", "2", "21", "22", "23", "24", "25", "26", "27"]));
  it("4 to 945", () =>
    expect(rollCells("4", "945")).toEqual(["4", "5", "6", "7", "8", "9", "91", "92", "93", "94", "941", "942", "943", "944", "945"]));
  it("1500 to 12", () => expect(rollCells("1500", "12")).toEqual(["1500", "14", "13", "12"]));
  it("3 to 500", () => expect(rollCells("3", "500")).toEqual(["3", "4", "5", "50", "500"]));
  it("blank", () => expect(rollCells("", "12")).toEqual(["", "12"]));
});
