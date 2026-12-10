import React, { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { CATEGORIES, MONTHS, fmtEUR, fmtDate } from "./shared.js";

export default function BudgetReports({ brands, refreshKey }) {
  const brandsById = useMemo(() => Object.fromEntries(brands.map((b) => [b.id, b])), [brands]);
  const [rows, setRows] = useState(null);
  const [brandId, setBrandId] = useState("");
  const [month, setMonth] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_invoices").select("*").order("invoice_date", { ascending: false })
      .then(({ data }) => { if (!cancelled) setRows(data || []); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const matching = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) => {
      if (brandId && r.brand_id !== brandId) return false;
      if (category && r.category !== category) return false;
      if (month !== "" && (!r.invoice_date || new Date(r.invoice_date).getMonth() !== Number(month))) return false;
      return true;
    });
  }, [rows, brandId, category, month]);

  if (!rows) {
    return <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>;
  }

  const spend = matching.filter((r) => r.type === "Spend");
  const fundsIn = matching.filter((r) => r.type === "Funds in");
  const net = spend.reduce((s, r) => s + Number(r.net || 0), 0);
  const gross = spend.reduce((s, r) => s + Number(r.gross || 0), 0);
  const fundsInTotal = fundsIn.reduce((s, r) => s + Number(r.net || 0), 0);
  const budget = brandId ? Number(brandsById[brandId]?.budget_2027 || 0) : brands.reduce((s, b) => s + Number(b.budget_2027 || 0), 0);
  // Budget is VAT-inclusive, so remaining is checked against gross — net is
  // still shown as its own tile above.
  const remaining = budget - gross;

  const selectStyle = { padding: "8px 10px", border: "1px solid #d8d8d8", borderRadius: 6, fontSize: 14 };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        <select style={selectStyle} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          <option value="">All brands</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select style={selectStyle} value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">All months</option>
          {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
        <select style={selectStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginBottom: 24 }}>
        {[
          ["Budget (incl. VAT)", fmtEUR(budget)],
          ["Spend (ex VAT)", fmtEUR(net)],
          ["Spend (incl. VAT)", fmtEUR(gross)],
          ["Funds in", fmtEUR(fundsInTotal)],
          ["Remaining (incl. VAT)", fmtEUR(remaining), remaining < 0 ? "#a3372f" : navy[900]],
        ].map(([label, value, color]) => (
          <div key={label} style={{ background: "#fff", border: "1px solid #e4dfd6", borderRadius: 10, padding: "14px 18px", minWidth: 150 }}>
            <div style={{ fontSize: 12, textTransform: "uppercase", color: "#8a8074", fontWeight: 700, marginBottom: 6 }}>{label}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: color || navy[900] }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 15, fontWeight: 600, color: navy[900], marginBottom: 10 }}>{matching.length} matching invoice{matching.length === 1 ? "" : "s"}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {matching.map((r) => (
          <div key={r.id} style={{ display: "flex", justifyContent: "space-between", background: "#fff", border: "1px solid #e4dfd6", borderRadius: 8, padding: "10px 14px", fontSize: 14 }}>
            <span>{fmtDate(r.invoice_date)} · {r.supplier || "—"} · {brandsById[r.brand_id]?.name || "—"} · {r.category}</span>
            <span style={{ fontWeight: 600 }}>{fmtEUR(r.net)}</span>
          </div>
        ))}
        {matching.length === 0 && <div style={{ color: "#a39a8d", fontSize: 15, padding: 16 }}>Nothing matches this selection.</div>}
      </div>
    </div>
  );
}
