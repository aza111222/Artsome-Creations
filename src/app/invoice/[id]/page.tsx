import { notFound } from "next/navigation";
import { InvoicePrint } from "@/components/invoice-print";
import type { OrderData } from "@/lib/order";
import { createClient } from "@/lib/supabase/server";

/** A clean page for the invoice; it opens the print dialog so the client can save it as a PDF. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: row } = await supabase.from("orders").select("lead_id").eq("id", id).maybeSingle();
  if (!row) notFound();
  const [{ data: order }, { data: lead }] = await Promise.all([
    supabase.rpc("order_status", { p_lead: row.lead_id }),
    supabase.from("leads").select("contact_name, lead_briefs(project_name)").eq("id", row.lead_id).maybeSingle(),
  ]);
  const o = order as OrderData | null;
  if (!o?.invoice) notFound();
  const brief = lead && (Array.isArray(lead.lead_briefs) ? lead.lead_briefs[0] : lead.lead_briefs);
  return <InvoicePrint order={o} client={lead?.contact_name ?? ""} project={(brief as { project_name?: string } | null)?.project_name ?? o.code} />;
}
