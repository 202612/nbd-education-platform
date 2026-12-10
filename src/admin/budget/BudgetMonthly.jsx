import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { MONTHS, fmtEUR } from "./shared.js";

export default function BudgetMonthly({ brands, refreshKey }) {
  const [grid, setGrid] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_invoices").select("brand_id,invoice_date,net").eq("type", "Spend")
      .then(({ data }) => {
        if (cancelled) return;
        const g = {};
        for (const r of data || []) {
          if (!r.invoice_date) continue;
          const m = new Date(r.invoice_date).getMonth();
          g[r.brand_id] = g[r.brand_id] || Array(12).fill(0);
          g[r.brand_id][m] += Number(r.net || 0);
        }
        setGrid(g);
      });
    return () => { cancelled = true; };
  }, [refreshKey]);

  if (!grid) {
    return <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>;
  }

  const monthTotals = Array(12).fill(0);
  let grandTotal = 0;
  for (const b of brands) {
    const row = grid[b.id] || Array(12).fill(0);
    row.forEach((v, i) => { monthTotals[i] += v; });
    grandTotal += row.reduce((s, v) => s + v, 0);
  }

  const cell = { padding: "8px 10px", textAlign: "right", fontSize: 13 };

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: 900 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid #e4dfd6" }}>
            <th style={{ ...cell, textAlign: "left", color: "#8a8074" }}>Brand</th>
            {MONTHS.map((m) => <th key={m} style={{ ...cell, color: "#8a8074" }}>{m}</th>)}
            <th style={{ ...cell, color: "#8a8074", fontWeight: 700 }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {brands.map((b) => {
            const row = grid[b.id] || Array(12).fill(0);
            const rowTotal = row.reduce((s, v) => s + v, 0);
            return (
              <tr key={b.id} style={{ borderBottom: "1px solid #f0ece3" }}>
                <td style={{ ...cell, textAlign: "left", fontWeight: 600, color: navy[900] }}>{b.name}</td>
                {row.map((v, i) => <td key={i} style={cell}>{v ? fmtEUR(v) : "—"}</td>)}
                <td style={{ ...cell, fontWeight: 700 }}>{fmtEUR(rowTotal)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ borderTop: "2px solid #e4dfd6", fontWeight: 700 }}>
            <td style={{ ...cell, textAlign: "left" }}>Total</td>
            {monthTotals.map((v, i) => <td key={i} style={cell}>{fmtEUR(v)}</td>)}
            <td style={cell}>{fmtEUR(grandTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
