import { describe, expect, it } from "vitest";
import { rollCells } from "@/lib/motion";
describe("rollCells", () => {
  it("up", () => expect(rollCells("4", "945")).toEqual(["4","5","6","7","8","9","91","92","93","94","941","942","943","944","945"]));
  it("down", () => expect(rollCells("1500", "12")).toEqual(["1500","150","15","14","13","12"]));
  it("down 945 to 4", () => expect(rollCells("945", "4")).toEqual(["945","944","943","942","941","94","93","92","91","9","8","7","6","5","4"]));
  it("blank", () => expect(rollCells("", "12")).toEqual(["", "12"]));
  it("zeros", () => expect(rollCells("3", "500")).toEqual(["3","4","5","50","500"]));
});
