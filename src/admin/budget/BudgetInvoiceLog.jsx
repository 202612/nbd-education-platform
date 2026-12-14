import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Search, Download, ExternalLink, Trash2, Pencil, X, Check } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { CATEGORIES, STATUSES, fmtEUR, fmtDate, toCsv, deriveVat } from "./shared.js";

export default function BudgetInvoiceLog({ brands, refreshKey, onChanged, initialBrandId, onClearInitialBrand }) {
  const brandsById = useMemo(() => Object.fromEntries(brands.map((b) => [b.id, b])), [brands]);

  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [brandId, setBrandId] = useState(initialBrandId || "");
  const [month, setMonth] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);

  useEffect(() => {
    if (initialBrandId) { setBrandId(initialBrandId); onClearInitialBrand(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBrandId]);

  useEffect(() => {
    let cancelled = false;
    supabase.from("budget_invoices").select("*").order("invoice_date", { ascending: false })
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) { setError(err.message); setRows([]); return; }
        setRows(data || []);
      });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (brandId && r.brand_id !== brandId) return false;
      if (category && r.category !== category) return false;
      if (status === "Missing PO" ? !!r.po_number : status && r.status !== status) return false;
      if (month && (!r.invoice_date || new Date(r.invoice_date).getMonth() !== Number(month))) return false;
      if (q && ![r.supplier, r.po_number, r.invoice_no].some((v) => (v || "").toLowerCase().includes(q))) return false;
      return true;
    });
  }, [rows, brandId, category, status, month, query]);

  const totals = filtered.reduce((acc, r) => {
    acc.net += Number(r.net || 0); acc.vat += Number(r.vat || 0);
    acc.other += Number(r.other_charge || 0); acc.gross += Number(r.gross || 0);
    return acc;
  }, { net: 0, vat: 0, other: 0, gross: 0 });

  async function openFile(r) {
    if (!r.file_path) return;
    const { data, error: err } = await supabase.storage.from("invoices").createSignedUrl(r.file_path, 60);
    if (err || !data?.signedUrl) { setError(err?.message || "Couldn't open that file"); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function remove(id) {
    if (!window.confirm("Delete this invoice? This can't be undone.")) return;
    await supabase.from("budget_invoices").delete().eq("id", id);
    onChanged();
  }

  function startEdit(r) {
    setEditingId(r.id);
    setEditForm({ ...r, invoice_date: r.invoice_date || "" });
  }

  function editSet(field, value) {
    setEditForm((f) => ({ ...f, [field]: value }));
  }

  async function saveEdit() {
    const { id, ...patch } = editForm;
    const vat = deriveVat(patch.net, patch.gross, patch.other_charge);
    await supabase.from("budget_invoices").update({
      supplier: patch.supplier, invoice_no: patch.invoice_no, invoice_date: patch.invoice_date || null,
      po_number: patch.po_number, brand_id: patch.brand_id, category: patch.category,
      description: patch.description, status: patch.status, type: patch.type,
      net: Number(patch.net) || 0, vat, other_charge: Number(patch.other_charge) || 0, gross: Number(patch.gross) || 0,
      updated_at: new Date().toISOString(),
    }).eq("id", id);
    setEditingId(null);
    onChanged();
  }

  function downloadCsv() {
    const csv = toCsv(filtered, brandsById);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "budget-invoices.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const selectStyle = { padding: "8px 10px", border: "1px solid #d8d8d8", borderRadius: 6, fontSize: 14 };

  if (!rows) {
    return <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>;
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16, alignItems: "center" }}>
        <select style={selectStyle} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          <option value="">All brands</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select style={selectStyle} value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">All months</option>
          {["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
        <select style={selectStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select style={selectStyle} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          <option value="Missing PO">Missing PO</option>
        </select>
        <div style={{ position: "relative" }}>
          <Search size={14} style={{ position: "absolute", left: 9, top: 10, color: "#aaa" }} />
          <input placeholder="Search supplier, PO, invoice #" value={query} onChange={(e) => setQuery(e.target.value)} style={{ ...selectStyle, paddingLeft: 28, width: 220 }} />
        </div>
        <button onClick={downloadCsv} style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #d8d8d8", borderRadius: 6, padding: "8px 12px", fontSize: 14, cursor: "pointer" }}>
          <Download size={14} /> Export CSV
        </button>
      </div>

      {error && <div style={{ color: "#a3372f", fontSize: 14, marginBottom: 10 }}>{error}</div>}

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#8a8074", borderBottom: "1px solid #e4dfd6" }}>
              {["Date", "Supplier", "Invoice #", "PO", "Brand", "Category", "Net", "VAT", "Other", "Gross", "Status", ""].map((h) => (
                <th key={h} style={{ padding: "8px 10px", fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => editingId === r.id ? (
              <tr key={r.id} style={{ background: "#faf8f3" }}>
                <td colSpan={12} style={{ padding: 10 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <input type="date" value={editForm.invoice_date} onChange={(e) => editSet("invoice_date", e.target.value)} style={selectStyle} />
                    <input value={editForm.supplier || ""} onChange={(e) => editSet("supplier", e.target.value)} placeholder="Supplier" style={selectStyle} />
                    <input value={editForm.po_number || ""} onChange={(e) => editSet("po_number", e.target.value)} placeholder="PO" style={{ ...selectStyle, width: 100 }} />
                    <select value={editForm.brand_id || ""} onChange={(e) => editSet("brand_id", e.target.value)} style={selectStyle}>
                      <option value="">Brand…</option>
                      {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <select value={editForm.status} onChange={(e) => editSet("status", e.target.value)} style={selectStyle}>
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="number" step="0.01" title="Net" placeholder="Net" value={editForm.net} onChange={(e) => editSet("net", e.target.value)} style={{ ...selectStyle, width: 90 }} />
                    <input type="number" step="0.01" title="Other charges" placeholder="Other" value={editForm.other_charge || ""} onChange={(e) => editSet("other_charge", e.target.value)} style={{ ...selectStyle, width: 90 }} />
                    <input type="number" step="0.01" title="Gross" placeholder="Gross" value={editForm.gross} onChange={(e) => editSet("gross", e.target.value)} style={{ ...selectStyle, width: 90 }} />
                    <span style={{ fontSize: 13, color: "#8a8074" }}>VAT: {fmtEUR(deriveVat(editForm.net, editForm.gross, editForm.other_charge))}</span>
                    <button onClick={saveEdit} style={{ background: navy[900], color: "#fff", border: "none", borderRadius: 6, padding: "8px 10px", cursor: "pointer" }}><Check size={14} /></button>
                    <button onClick={() => setEditingId(null)} style={{ background: "#fff", border: "1px solid #d8d8d8", borderRadius: 6, padding: "8px 10px", cursor: "pointer" }}><X size={14} /></button>
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={r.id} style={{ borderBottom: "1px solid #f0ece3" }}>
                <td style={{ padding: "8px 10px" }}>{fmtDate(r.invoice_date)}</td>
                <td style={{ padding: "8px 10px" }}>{r.supplier || "—"}</td>
                <td style={{ padding: "8px 10px" }}>{r.invoice_no || "—"}</td>
                <td style={{ padding: "8px 10px", color: r.po_number ? navy[900] : "#a3372f" }}>{r.po_number || "Missing"}</td>
                <td style={{ padding: "8px 10px" }}>{brandsById[r.brand_id]?.name || "—"}</td>
                <td style={{ padding: "8px 10px" }}>{r.category || "—"}</td>
                <td style={{ padding: "8px 10px" }}>{fmtEUR(r.net)}</td>
                <td style={{ padding: "8px 10px" }}>{fmtEUR(r.vat)}</td>
                <td style={{ padding: "8px 10px" }}>{r.other_charge ? fmtEUR(r.other_charge) : "—"}</td>
                <td style={{ padding: "8px 10px", fontWeight: 600 }}>{fmtEUR(r.gross)}</td>
                <td style={{ padding: "8px 10px" }}>{r.status}</td>
                <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>
                  {r.file_path && <button onClick={() => openFile(r)} title="Open file" style={{ background: "none", border: "none", cursor: "pointer", color: "#8a8074", marginRight: 6 }}><ExternalLink size={15} /></button>}
                  <button onClick={() => startEdit(r)} title="Edit" style={{ background: "none", border: "none", cursor: "pointer", color: "#8a8074", marginRight: 6 }}><Pencil size={15} /></button>
                  <button onClick={() => remove(r.id)} title="Delete" style={{ background: "none", border: "none", cursor: "pointer", color: "#a3372f" }}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: "2px solid #e4dfd6", fontWeight: 700 }}>
              <td colSpan={6} style={{ padding: "10px" }}>Totals</td>
              <td style={{ padding: "10px" }}>{fmtEUR(totals.net)}</td>
              <td style={{ padding: "10px" }}>{fmtEUR(totals.vat)}</td>
              <td style={{ padding: "10px" }}>{fmtEUR(totals.other)}</td>
              <td style={{ padding: "10px" }}>{fmtEUR(totals.gross)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
        {filtered.length === 0 && <div style={{ color: "#a39a8d", fontSize: 15, padding: 20, textAlign: "center" }}>No invoices match these filters.</div>}
      </div>
    </div>
  );
}
