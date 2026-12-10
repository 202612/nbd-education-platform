import React, { useEffect, useState } from "react";
import { LayoutDashboard, Upload, BarChart3, ListFilter, FileSearch, CalendarDays, Settings } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import BudgetOverview from "./BudgetOverview.jsx";
import BudgetByBrand from "./BudgetByBrand.jsx";
import BudgetUpload from "./BudgetUpload.jsx";
import BudgetInvoiceLog from "./BudgetInvoiceLog.jsx";
import BudgetReports from "./BudgetReports.jsx";
import BudgetMonthly from "./BudgetMonthly.jsx";
import BudgetSettings from "./BudgetSettings.jsx";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "upload", label: "Upload invoice", icon: Upload },
  { id: "byBrand", label: "Budget by brand", icon: BarChart3 },
  { id: "log", label: "Invoice log", icon: ListFilter },
  { id: "reports", label: "Reports", icon: FileSearch },
  { id: "monthly", label: "Monthly", icon: CalendarDays },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function BudgetDashboard() {
  const [tab, setTab] = useState("overview");
  // Shared across tabs: the brand list (so Upload/Log/Reports/Monthly don't
  // each fetch it separately) and a bump counter that any tab can call after
  // a write, so every other tab's data refetches on next render.
  const [brands, setBrands] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((k) => k + 1);
  // Set by clicking a bar in "Budget by brand" — jumps to the Invoice log
  // pre-filtered to that brand.
  const [brandFilter, setBrandFilter] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_brands").select("id,name,budget_2027,active").eq("active", true).order("name")
      .then(({ data }) => { if (!cancelled) setBrands(data || []); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  function goToBrand(brandId) {
    setBrandFilter(brandId);
    setTab("log");
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", borderBottom: "1px solid #e4dfd6", marginBottom: 22, paddingBottom: 10 }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 8, border: "none",
              background: tab === t.id ? navy[900] : "transparent", color: tab === t.id ? "#fff" : "#6b6155",
              fontSize: 15, fontWeight: tab === t.id ? 600 : 400, cursor: "pointer",
            }}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      {!brands ? (
        <div style={{ color: "#8a8074", fontSize: 16 }}>Loading…</div>
      ) : (
        <>
          {tab === "overview" && <BudgetOverview brands={brands} refreshKey={refreshKey} />}
          {tab === "upload" && <BudgetUpload brands={brands} onSaved={bump} />}
          {tab === "byBrand" && <BudgetByBrand brands={brands} refreshKey={refreshKey} onSelectBrand={goToBrand} />}
          {tab === "log" && <BudgetInvoiceLog brands={brands} refreshKey={refreshKey} onChanged={bump} initialBrandId={brandFilter} onClearInitialBrand={() => setBrandFilter(null)} />}
          {tab === "reports" && <BudgetReports brands={brands} refreshKey={refreshKey} />}
          {tab === "monthly" && <BudgetMonthly brands={brands} refreshKey={refreshKey} />}
          {tab === "settings" && <BudgetSettings brands={brands} onChanged={bump} />}
        </>
      )}
    </div>
  );
}
