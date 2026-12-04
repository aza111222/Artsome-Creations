import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { BriefWizard } from "@/components/brief/brief-wizard";
import { netSignals } from "@/lib/region";

/** Where the client's network is: read on the server, the client never sees or picks it. */
async function network() {
  const head = await headers();
  let org: string | undefined;
  try {
    const cf = getCloudflareContext().cf as { asOrganization?: string } | undefined;
    org = cf?.asOrganization;
  } catch {
    // Not running on Cloudflare (local dev): no network signals.
  }
  return netSignals(head.get("cf-ipcountry"), org);
}

export default async function NewBriefPage() {
  return <BriefWizard net={await network()} />;
}
