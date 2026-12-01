import { redirect } from "next/navigation";
import { UsersPage } from "@/components/users/users-page";
import { createClient } from "@/lib/supabase/server";
import type { Details } from "@/lib/profile";
import type { UserRow } from "@/lib/users";

export default async function Page() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users");
  // The database decides who may see this list.
  if (error?.code === "42501") redirect("/dashboard");

  // Phone and address: Owner and Admin may read them (row level security decides).
  const { data: details } = await supabase.from("profile_details").select("user_id, phone, address, city, country");
  const byUser = Object.fromEntries((details ?? []).map(({ user_id, ...rest }) => [user_id, rest as Details]));

  return <UsersPage users={error ? null : (data as UserRow[])} details={byUser} />;
}
