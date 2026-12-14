import { supabase } from "../lib/supabaseClient.js";

// Fire-and-forget by design: never awaited by callers, never surfaces an
// error. Logging what an admin/educator just did must not be able to slow
// down or break the screen it's recording — if it fails, it just fails
// quietly.
export function logActivity(action, detail) {
  // supabase.rpc(...) is thenable but not a real Promise (no .catch), so
  // it has to be wrapped before chaining .catch — calling .catch directly
  // on it throws synchronously, which inside a useEffect gets caught by
  // the app's error boundary and reads as the whole admin section crashing.
  Promise.resolve(supabase.rpc("log_admin_activity", { p_action: action, p_detail: detail ?? null })).catch(() => {});
}
