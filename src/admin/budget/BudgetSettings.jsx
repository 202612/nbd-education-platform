import React, { useEffect, useState } from "react";
import { Loader2, Check, Plus, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";

export default function BudgetSettings({ brands, onChanged }) {
  const [vatRate, setVatRate] = useState(23);
  const [vatSaved, setVatSaved] = useState(false);
  const [newBrand, setNewBrand] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwSaved, setPwSaved] = useState(false);
  const [pwError, setPwError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("budget_settings").select("vat_rate").single()
      .then(({ data }) => { if (data) setVatRate(Number(data.vat_rate)); });
  }, []);

  async function saveVatRate() {
    setBusy(true);
    await supabase.from("budget_settings").update({ vat_rate: Number(vatRate) }).eq("id", true);
    setBusy(false);
    setVatSaved(true);
    setTimeout(() => setVatSaved(false), 2000);
  }

  async function saveBudget(brandId, value) {
    await supabase.from("budget_brands").update({ budget_2027: Number(value) || 0 }).eq("id", brandId);
    onChanged();
  }

  async function renameBrand(brandId, name) {
    await supabase.from("budget_brands").update({ name }).eq("id", brandId);
    onChanged();
  }

  async function deactivateBrand(brandId) {
    if (!window.confirm("Remove this brand from the budget tracker? Its past invoices stay, but it drops off the active lists.")) return;
    await supabase.from("budget_brands").update({ active: false }).eq("id", brandId);
    onChanged();
  }

  async function addBrand(e) {
    e.preventDefault();
    if (!newBrand.trim()) return;
    await supabase.from("budget_brands").insert({ name: newBrand.trim() });
    setNewBrand("");
    onChanged();
  }

  async function changePassword(e) {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) { setPwError("At least 6 characters."); return; }
    setBusy(true);
    setPwError("");
    const { error } = await supabase.rpc("set_budget_password", { p_password: newPassword });
    setBusy(false);
    if (error) { setPwError(error.message); return; }
    setNewPassword("");
    setPwSaved(true);
    setTimeout(() => setPwSaved(false), 2000);
  }

  const inputStyle = { padding: "8px 10px", border: "1px solid #d8d8d8", borderRadius: 6, fontSize: 14, fontFamily: "inherit" };

  return (
    <div style={{ maxWidth: 640, display: "flex", flexDirection: "column", gap: 32 }}>
      <div>
        <h3 style={{ fontSize: 17, fontWeight: 600, color: navy[900], margin: "0 0 10px" }}>VAT rate</h3>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="number" step="0.1" style={{ ...inputStyle, width: 90 }} value={vatRate} onChange={(e) => setVatRate(e.target.value)} />
          <span style={{ color: "#8a8074" }}>%</span>
          <button onClick={saveVatRate} disabled={busy} style={{ display: "flex", alignItems: "center", gap: 6, background: navy[900], color: "#fff", border: "none", borderRadius: 6, padding: "8px 14px", cursor: "pointer" }}>
            {busy ? <Loader2 size={14} className="spin" /> : vatSaved ? <Check size={14} /> : null} Save
          </button>
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: 17, fontWeight: 600, color: navy[900], margin: "0 0 4px" }}>Brands &amp; 2027 budgets</h3>
        <p style={{ fontSize: 13, color: "#8a8074", margin: "0 0 10px" }}>Enter each figure VAT-inclusive — Overview and Reports check spend against these as gross totals.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {brands.map((b) => (
            <div key={b.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input style={{ ...inputStyle, flex: 1 }} defaultValue={b.name} onBlur={(e) => e.target.value !== b.name && renameBrand(b.id, e.target.value)} />
              <span style={{ color: "#8a8074" }}>€</span>
              <input type="number" step="0.01" style={{ ...inputStyle, width: 120 }} defaultValue={b.budget_2027} onBlur={(e) => saveBudget(b.id, e.target.value)} />
              <button onClick={() => deactivateBrand(b.id)} title="Remove" style={{ background: "none", border: "none", cursor: "pointer", color: "#a3372f" }}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        <form onSubmit={addBrand} style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input style={{ ...inputStyle, flex: 1 }} placeholder="New brand name" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} />
          <button type="submit" style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #d8d8d8", borderRadius: 6, padding: "8px 14px", cursor: "pointer" }}>
            <Plus size={14} /> Add brand
          </button>
        </form>
      </div>

      <div>
        <h3 style={{ fontSize: 17, fontWeight: 600, color: navy[900], margin: "0 0 10px" }}>Change budget password</h3>
        <form onSubmit={changePassword} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="password" style={{ ...inputStyle, width: 220 }} placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <button type="submit" disabled={busy} style={{ display: "flex", alignItems: "center", gap: 6, background: navy[900], color: "#fff", border: "none", borderRadius: 6, padding: "8px 14px", cursor: "pointer" }}>
            {pwSaved ? <Check size={14} /> : null} Set password
          </button>
        </form>
        {pwError && <div style={{ color: "#a3372f", fontSize: 14, marginTop: 8 }}>{pwError}</div>}
      </div>
    </div>
  );
}
