import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse, type NextRequest } from "next/server";
import { netSignals } from "@/lib/region";

/** The caller's network as Cloudflare sees it (country, company). Nothing is stored here. */
export function GET(request: NextRequest) {
  let org: string | undefined;
  try {
    org = (getCloudflareContext().cf as { asOrganization?: string } | undefined)?.asOrganization;
  } catch {
    // Not on Cloudflare (local dev).
  }
  return NextResponse.json(netSignals(request.headers.get("cf-ipcountry"), org), { headers: { "Cache-Control": "no-store" } });
}
