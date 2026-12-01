import { redirect } from "next/navigation";
import { ProfilePage } from "@/components/profile/profile-page";
import { NO_DETAILS, type Details } from "@/lib/profile";
import { ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const id = auth.user.id;

  const [{ data: profile }, { data: own }, { data: assigned }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", id).maybeSingle(),
    supabase.from("profile_details").select("phone, address, city, country").eq("user_id", id).maybeSingle(),
    supabase.from("user_roles").select("role_key").eq("user_id", id),
  ]);
  const keys = new Set(assigned?.map((row) => row.role_key));

  return (
    <ProfilePage
      userId={id}
      name={profile?.display_name ?? ""}
      email={auth.user.email ?? ""}
      newEmail={auth.user.new_email ?? null}
      roles={ROLES.filter((role) => keys.has(role))}
      details={(own as Details | null) ?? NO_DETAILS}
    />
  );
}
