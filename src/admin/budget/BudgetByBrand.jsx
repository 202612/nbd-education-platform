import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { fmtEUR } from "./shared.js";

export default function BudgetByBrand({ brands, refreshKey, onSelectBrand }) {
  const [spendByBrand, setSpendByBrand] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_invoices").select("brand_id,net").eq("type", "Spend")
      .then(({ data }) => {
        if (cancelled) return;
        const totals = {};
        for (const r of data || []) {
          totals[r.brand_id] = (totals[r.brand_id] || 0) + Number(r.net || 0);
        }
        setSpendByBrand(totals);
      });
    return () => { cancelled = true; };
  }, [refreshKey]);

  if (!spendByBrand) {
    return <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {brands.map((b) => {
        const spent = spendByBrand[b.id] || 0;
        const budget = Number(b.budget_2027 || 0);
        const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : spent > 0 ? 100 : 0;
        const over = budget > 0 && spent > budget;
        return (
          <button
            key={b.id}
            onClick={() => onSelectBrand(b.id)}
            style={{ textAlign: "left", background: "#fff", border: "1px solid #e4dfd6", borderRadius: 10, padding: "14px 18px", cursor: "pointer" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 15 }}>
              <span style={{ fontWeight: 600, color: navy[900] }}>{b.name}</span>
              <span style={{ color: over ? "#a3372f" : "#8a8074" }}>{fmtEUR(spent)} / {fmtEUR(budget)}</span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: "#f0ece3", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${pct}%`, background: over ? "#a3372f" : navy[700], borderRadius: 999 }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}
