import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { fmtEUR } from "./shared.js";

function Tile({ label, value, tone }) {
  return (
    <div style={{ background: "#fff", border: "1px solid #e4dfd6", borderRadius: 12, padding: "18px 20px", flex: "1 1 180px", minWidth: 180 }}>
      <div style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, color: "#8a8074", fontWeight: 700, marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: tone || navy[900] }}>{value}</div>
    </div>
  );
}

export default function BudgetOverview({ brands, refreshKey }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_invoices").select("type,net,vat,po_number")
      .then(({ data }) => { if (!cancelled) setRows(data || []); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  if (!rows) {
    return <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>;
  }

  const totalBudget = brands.reduce((s, b) => s + Number(b.budget_2027 || 0), 0);
  const spendRows = rows.filter((r) => r.type === "Spend");
  const fundsInRows = rows.filter((r) => r.type === "Funds in");
  const spendNet = spendRows.reduce((s, r) => s + Number(r.net || 0), 0);
  const vatTotal = spendRows.reduce((s, r) => s + Number(r.vat || 0), 0);
  const fundsInNet = fundsInRows.reduce((s, r) => s + Number(r.net || 0), 0);
  const remaining = totalBudget - spendNet;
  const missingPo = rows.filter((r) => !r.po_number).length;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
      <Tile label="Total budget (2027)" value={fmtEUR(totalBudget)} />
      <Tile label="Spent (ex VAT)" value={fmtEUR(spendNet)} />
      <Tile label="Remaining" value={fmtEUR(remaining)} tone={remaining < 0 ? "#a3372f" : navy[900]} />
      <Tile label="VAT on invoices" value={fmtEUR(vatTotal)} />
      <Tile label="Funds in" value={fmtEUR(fundsInNet)} />
      <Tile label="Invoices" value={`${rows.length}${missingPo ? ` · ${missingPo} missing PO` : ""}`} tone={missingPo ? "#a3372f" : navy[900]} />
    </div>
  );
}
