import { describe, expect, it } from "vitest";
import { isDatacenter, netSignals } from "./region";

describe("region signals", () => {
  it("spots hosting and VPN networks", () => {
    expect(isDatacenter("DigitalOcean, LLC")).toBe(true);
    expect(isDatacenter("M247 Europe SRL")).toBe(true);
    expect(isDatacenter("Pakistan Telecommuication company limited")).toBe(false);
    expect(isDatacenter("Jazz")).toBe(false);
    expect(isDatacenter(null)).toBe(false);
  });

  it("reads the Cloudflare country and network", () => {
    expect(netSignals("pk", "PTCL")).toEqual({ country: "PK", network: "PTCL" });
    expect(netSignals("XX", null)).toEqual({});
    expect(netSignals("T1", null)).toEqual({ datacenter: true });
    expect(netSignals("US", "Amazon.com, Inc.")).toEqual({ country: "US", network: "Amazon.com, Inc.", datacenter: true });
    expect(netSignals(null, undefined)).toEqual({});
  });
});
