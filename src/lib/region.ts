import type { Currency } from "@/lib/order";

/** What the server sees of the client's network (Cloudflare adds it to every request). */
export type NetSignals = { country?: string; network?: string; datacenter?: boolean };
/** Everything the region guess uses. The database makes the decision (`region_guess`). */
export type RegionSignals = NetSignals & { tz?: string; lang?: string };

// Network names of hosting companies and VPN services. A client behind one of these may be hiding
// where they are, so the lead goes to USD and the Salesperson checks.
const HOSTING =
  /amazon|aws|google cloud|google llc|microsoft|azure|digitalocean|linode|akamai|ovh|hetzner|vultr|choopa|leaseweb|m247|datacamp|cdn77|oracle|contabo|scaleway|hostinger|ionos|cloudflare|zscaler|nord|express ?vpn|proton|mullvad|surfshark|private internet|tefincom|packethub|hosting|data ?center|vpn|proxy/i;

export const isDatacenter = (network?: string | null) => Boolean(network && HOSTING.test(network));

/** Country code and network company from Cloudflare. Empty when not behind Cloudflare (local dev). */
export function netSignals(country: string | null | undefined, network: string | null | undefined): NetSignals {
  const code = country?.trim().toUpperCase();
  const out: NetSignals = {};
  // XX = unknown, T1 = Tor.
  if (code && /^[A-Z]{2}$/.test(code) && code !== "XX") out.country = code;
  if (code === "T1") out.datacenter = true;
  if (network?.trim()) {
    out.network = network.trim().slice(0, 80);
    if (isDatacenter(network)) out.datacenter = true;
  }
  return out;
}

/** Adds what only the browser knows: its time zone and language. */
export function browserSignals(net: NetSignals): RegionSignals {
  let tz: string | undefined;
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    tz = undefined;
  }
  const lang = typeof navigator === "undefined" ? undefined : navigator.language;
  return { ...net, ...(tz ? { tz } : {}), ...(lang ? { lang: lang.slice(0, 20) } : {}) };
}

/** Rs for PKR, $ for USD: the little sign inside money boxes. */
export const sign = (cur: Currency) => (cur === "PKR" ? "Rs" : "$");

/** Network (asked from our server) plus browser signals, for a payment. Empty when offline or blocked. */
export async function currentSignals(): Promise<RegionSignals> {
  try {
    const res = await fetch("/api/net", { cache: "no-store" });
    return browserSignals(res.ok ? ((await res.json()) as NetSignals) : {});
  } catch {
    return browserSignals({});
  }
}
