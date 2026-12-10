import React, { useState } from "react";
import { Lock, Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy, PasswordField } from "../../lib/ui.jsx";
import BudgetDashboard from "./BudgetDashboard.jsx";

// A second gate on top of the normal admin login — this is financial data
// Chloe wants extra-protected even from other admins sharing the regular
// login. check_budget_password runs server-side (security definer) so the
// password hash is never sent to the browser. Unlocking persists for the
// rest of this browser session (sessionStorage, not localStorage) so it
// doesn't re-prompt on every click but still re-locks on a fresh visit.
const SESSION_KEY = "nbd-budget-unlocked";

export default function BudgetGate() {
  const [unlocked, setUnlocked] = useState(() => {
    try { return sessionStorage.getItem(SESSION_KEY) === "1"; } catch { return false; }
  });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError("");
    const { data: ok, error: err } = await supabase.rpc("check_budget_password", { p_password: password });
    setBusy(false);
    if (err) { setError(err.message); return; }
    if (!ok) { setError("Wrong password."); return; }
    try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* ignore */ }
    setUnlocked(true);
  }

  if (unlocked) return <BudgetDashboard />;

  return (
    <div style={{ maxWidth: 380, margin: "60px auto", textAlign: "center" }}>
      <div style={{ width: 52, height: 52, borderRadius: 14, background: `${navy[900]}10`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}>
        <Lock size={22} color={navy[900]} />
      </div>
      <h2 style={{ fontSize: 22, fontWeight: 600, color: navy[900], margin: "0 0 6px" }}>Education Budget</h2>
      <p style={{ fontSize: 15, color: "#8a8074", margin: "0 0 24px" }}>This area is password-protected separately from your admin login.</p>
      <form onSubmit={submit} style={{ textAlign: "left" }}>
        <PasswordField value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Budget password" autoComplete="off" />
        {error && <div style={{ color: "#a3372f", fontSize: 14, marginTop: 10 }}>{error}</div>}
        <button
          type="submit"
          disabled={busy}
          style={{ width: "100%", marginTop: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: navy[900], color: "#fff", border: "none", borderRadius: 8, padding: "12px 16px", fontSize: 16, fontWeight: 600, cursor: "pointer", opacity: busy ? 0.7 : 1 }}
        >
          {busy && <Loader2 size={15} className="spin" />}
          Unlock
        </button>
      </form>
    </div>
  );
}
