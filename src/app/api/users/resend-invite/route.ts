import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { serviceKey } from "@/lib/supabase/service-key";
import { createClient } from "@/lib/supabase/server";

const reply = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Owner or Admin sends the invite again to someone who never signed in.
 * A new invite replaces the old link. If the account was made before invites existed,
 * the person gets the normal "set or reset password" email instead.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) return reply({ error: "unknown" }, 400);

  const key = serviceKey();
  if (!key) return reply({ error: "notSetUp" }, 503);

  const supabase = await createClient();
  const { error: denied } = await supabase.rpc("admin_list_users");
  if (denied) return reply({ error: "notAllowed" }, 403);

  const invite = await fetch(`${supabaseUrl}/auth/v1/invite`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (invite.ok) return reply({ ok: true }, 200);

  const recover = await fetch(`${supabaseUrl}/auth/v1/recover`, {
    method: "POST",
    headers: { apikey: supabaseKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return recover.ok ? reply({ ok: true }, 200) : reply({ error: "unknown" }, 502);
}
