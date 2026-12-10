import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { fmtEUR } from "./shared.js";

export default function BudgetByBrand({ brands, refreshKey, onSelectBrand }) {
  const [spendByBrand, setSpendByBrand] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_invoices").select("brand_id,net,gross").eq("type", "Spend")
      .then(({ data }) => {
        if (cancelled) return;
        const totals = {};
        for (const r of data || []) {
          const t = totals[r.brand_id] || { net: 0, gross: 0 };
          t.net += Number(r.net || 0);
          t.gross += Number(r.gross || 0);
          totals[r.brand_id] = t;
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
        // Budget figures (both the per-brand ones here and the 150k total)
        // are VAT-inclusive, so the bar tracks gross spend — net is shown
        // alongside for reference, not as the bar's own basis.
        const spentGross = spendByBrand[b.id]?.gross || 0;
        const spentNet = spendByBrand[b.id]?.net || 0;
        const budget = Number(b.budget_2027 || 0);
        const pct = budget > 0 ? Math.min((spentGross / budget) * 100, 100) : spentGross > 0 ? 100 : 0;
        const over = budget > 0 && spentGross > budget;
        return (
          <button
            key={b.id}
            onClick={() => onSelectBrand(b.id)}
            style={{ textAlign: "left", background: "#fff", border: "1px solid #e4dfd6", borderRadius: 10, padding: "14px 18px", cursor: "pointer" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 15 }}>
              <span style={{ fontWeight: 600, color: navy[900] }}>{b.name}</span>
              <span style={{ color: over ? "#a3372f" : "#8a8074" }}>
                {fmtEUR(spentGross)} / {fmtEUR(budget)} <span style={{ color: "#a39a8d" }}>({fmtEUR(spentNet)} before VAT)</span>
              </span>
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
