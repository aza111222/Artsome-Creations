import { LeadsPage } from "@/components/leads/leads-page";
import { LEAD_COLUMNS, normalize, type LeadRow } from "@/lib/leads";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createClient();
  // Row level security returns only the leads this person may see.
  const { data, error } = await supabase.from("leads").select(LEAD_COLUMNS).order("created_at", { ascending: false }).limit(500);
  return <LeadsPage leads={error ? null : (data as unknown as LeadRow[]).map(normalize)} />;
}
