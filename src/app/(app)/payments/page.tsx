import { redirect } from "next/navigation";
import { PaymentsPage, type PaymentRow } from "@/components/payments/payments-page";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const { data: session } = await supabase.from("session_roles").select("role_key").eq("user_id", auth?.claims?.sub ?? "").maybeSingle();
  // Accountant and Owner check payments. The database refuses anyone else too.
  if (session?.role_key !== "accountant" && session?.role_key !== "owner") redirect("/dashboard");
  const { data, error } = await supabase.rpc("payments_list", { p_status: "submitted" });
  return <PaymentsPage initial={error ? null : ((data as PaymentRow[]) ?? [])} />;
}
