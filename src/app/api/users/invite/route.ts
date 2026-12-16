import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse, type NextRequest } from "next/server";
import { parseInvite, type InviteError } from "@/lib/invite";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const fail = (error: InviteError, status: number) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** The secret lives only on the server (Cloudflare secret). It is never sent to the browser. */
function serviceKey() {
  try {
    const fromEnv = (getCloudflareContext().env as Record<string, unknown>).SUPABASE_SERVICE_ROLE_KEY;
    if (typeof fromEnv === "string" && fromEnv) return fromEnv;
  } catch {
    // Not on Cloudflare (local dev).
  }
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

/**
 * Owner or Admin adds a person: make the account, give the roles, email a link to choose a password.
 * Who may do this is decided by the database (the same check as the Users list), not by this route.
 */
export async function POST(request: NextRequest) {
  const parsed = parseInvite(await request.json().catch(() => null));
  if (!parsed.ok) return fail(parsed.error, 400);
  const { email, name, roles } = parsed.value;

  const key = serviceKey();
  if (!key) {
    // Names only (never values), to see which settings this Worker really has.
    let names: string[] = [];
    try {
      names = Object.keys(getCloudflareContext().env as Record<string, unknown>).filter((k) => /SUPABASE|SERVICE/i.test(k));
    } catch {
      // Not on Cloudflare.
    }
    console.error("invite: service key missing; matching setting names:", names.join(",") || "(none)");
    return NextResponse.json({ error: "notSetUp", seen: names }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  // The caller's own session. Only an active Owner or Admin gets past this.
  const supabase = await createClient();
  const { error: denied } = await supabase.rpc("admin_list_users");
  if (denied) return fail("notAllowed", 403);

  const created = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, email_confirm: true, user_metadata: { full_name: name } }),
  });
  if (!created.ok) {
    const detail = (await created.json().catch(() => ({}))) as { error_code?: string };
    return fail(detail.error_code === "email_exists" ? "emailTaken" : "unknown", created.status === 422 ? 409 : 502);
  }
  const { id } = (await created.json()) as { id: string };

  // The same function the Users panel uses, so the Owner-role and last-Owner rules still apply.
  const { error: roleError } = await supabase.rpc("admin_set_user_roles", { p_user: id, p_roles: roles });
  if (roleError) {
    return fail(roleError.message === "owner_role_needs_owner" ? "ownerOnly" : "rolesNotSaved", 409);
  }

  // Standard "choose a password" email (the same link as Forgot password).
  const mail = await fetch(`${supabaseUrl}/auth/v1/recover`, {
    method: "POST",
    headers: { apikey: supabaseKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return NextResponse.json({ ok: true, mailSent: mail.ok, id }, { headers: { "Cache-Control": "no-store" } });
}
