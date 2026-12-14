import { supabase } from "../lib/supabaseClient.js";

// Fire-and-forget by design: never awaited by callers, never surfaces an
// error. Logging what an admin/educator just did must not be able to slow
// down or break the screen it's recording — if it fails, it just fails
// quietly.
export function logActivity(action, detail) {
  supabase.rpc("log_admin_activity", { p_action: action, p_detail: detail ?? null }).catch(() => {});
}
