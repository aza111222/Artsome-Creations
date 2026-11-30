import { createClient } from "@/lib/supabase/client";

/** Signs out this browser only, then reloads on the login page. */
export async function signOut() {
  try {
    await createClient().auth.signOut({ scope: "local" });
  } finally {
    // Full page load on purpose: the server must re-read the session cookie.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }
}
