import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "./config";

/** Browser client. The session is kept in cookies so the server can read it too. */
export function createClient() {
  return createBrowserClient(supabaseUrl, supabaseKey);
}
