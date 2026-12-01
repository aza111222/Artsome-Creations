import { redirect } from "next/navigation";
import { UsersPage } from "@/components/users/users-page";
import { createClient } from "@/lib/supabase/server";
import type { UserRow } from "@/lib/users";

export default async function Page() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users");
  // The database decides who may see this list.
  if (error?.code === "42501") redirect("/dashboard");

  return <UsersPage users={error ? null : (data as UserRow[])} />;
}
