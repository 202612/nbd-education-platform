import React, { useRef, useState } from "react";
import { Loader2, Upload as UploadIcon, Check, X } from "lucide-react";
import { supabase } from "../../lib/supabaseClient.js";
import { navy } from "../../lib/ui.jsx";
import { CATEGORIES, VAT_TREATMENTS, STATUSES, recomputeFromNet, recomputeFromGross } from "./shared.js";

const BLANK = {
  supplier: "", invoice_no: "", invoice_date: "", po_number: "",
  brand_id: "", category: CATEGORIES[0], description: "",
  type: "Spend", vat_treatment: "Excl. VAT", status: "Received",
  net: "", vat: "", gross: "",
};

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Attaching a file triggers read-invoice (supabase/functions/read-invoice)
// automatically — Claude reads the supplier/PO/brand/amounts and prefills
// the form below for Chloe/staff to check and correct. Nothing is ever
// saved until "Save invoice" is clicked; a failed or stopped read just
// leaves the form blank for manual entry, same as before this existed.
export default function BudgetUpload({ brands, onSaved }) {
  const [file, setFile] = useState(null);
  const [vatRate, setVatRate] = useState(23);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  const abortRef = useRef(null);

  React.useEffect(() => {
    supabase.from("budget_settings").select("vat_rate").single()
      .then(({ data }) => { if (data) setVatRate(Number(data.vat_rate)); });
  }, []);

  async function handleFileSelect(selectedFile) {
    setFile(selectedFile);
    setReadError("");
    if (!selectedFile) return;

    setReading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const base64 = await fileToBase64(selectedFile);
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/read-invoice`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType: selectedFile.type,
          brandNames: brands.map((b) => b.name),
          categories: CATEGORIES,
        }),
        signal: controller.signal,
      });
      const result = await res.json();
      if (!res.ok || result.error) {
        setReadError(result.error || "Couldn't read that invoice — fill it in manually below.");
        return;
      }
      const brandMatch = brands.find((b) => b.name.toLowerCase() === String(result.brand || "").toLowerCase());
      setForm((f) => ({
        ...f,
        supplier: result.supplier || f.supplier,
        invoice_no: result.invoiceNo || f.invoice_no,
        invoice_date: result.date || f.invoice_date,
        po_number: result.po || f.po_number,
        brand_id: brandMatch ? brandMatch.id : f.brand_id,
        category: CATEGORIES.includes(result.category) ? result.category : f.category,
        description: result.description || f.description,
        net: result.net ?? f.net,
        vat: result.vat ?? f.vat,
        gross: result.gross ?? f.gross,
      }));
    } catch (err) {
      if (err.name !== "AbortError") setReadError("Couldn't read that invoice — fill it in manually below.");
    } finally {
      setReading(false);
      abortRef.current = null;
    }
  }

  function stopReading() {
    abortRef.current?.abort();
    setReading(false);
  }

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function onNetChange(value) {
    const r = recomputeFromNet(value, vatRate, form.vat_treatment);
    setForm((f) => ({ ...f, net: value, vat: r.vat, gross: r.gross }));
  }
  function onGrossChange(value) {
    const r = recomputeFromGross(value, vatRate, form.vat_treatment);
    setForm((f) => ({ ...f, net: r.net, vat: r.vat, gross: value }));
  }
  function onTreatmentChange(treatment) {
    const r = recomputeFromNet(form.net || 0, vatRate, treatment);
    setForm((f) => ({ ...f, vat_treatment: treatment, vat: r.vat, gross: r.gross }));
  }

  const missingPo = !form.po_number.trim();
  const missingBrand = !form.brand_id;

  async function submit(e) {
    e.preventDefault();
    if (!form.supplier.trim() || !form.net) {
      setError("At least a supplier and a net amount are needed.");
      return;
    }
    setBusy(true);
    setError("");

    const { data: inserted, error: insErr } = await supabase.from("budget_invoices").insert({
      supplier: form.supplier.trim(),
      invoice_no: form.invoice_no.trim() || null,
      invoice_date: form.invoice_date || null,
      po_number: form.po_number.trim() || null,
      brand_id: form.brand_id || null,
      category: form.category,
      description: form.description.trim() || null,
      type: form.type,
      vat_treatment: form.vat_treatment,
      status: form.status,
      net: Number(form.net) || 0,
      vat: Number(form.vat) || 0,
      gross: Number(form.gross) || 0,
    }).select().single();

    if (insErr) { setBusy(false); setError(insErr.message); return; }

    if (file) {
      const path = `${inserted.id}/${file.name}`;
      const { error: upErr } = await supabase.storage.from("invoices").upload(path, file);
      if (!upErr) {
        await supabase.from("budget_invoices").update({ file_path: path }).eq("id", inserted.id);
      }
    }

    setBusy(false);
    setSaved(true);
    setForm(BLANK);
    setFile(null);
    onSaved();
    setTimeout(() => setSaved(false), 2500);
  }

  const labelStyle = { fontSize: 14, color: "#8a8074", display: "block", marginBottom: 4, fontWeight: 600 };
  const inputStyle = { width: "100%", padding: "10px 12px", border: "1px solid #d8d8d8", borderRadius: 6, fontSize: 15, boxSizing: "border-box", fontFamily: "inherit" };

  return (
    <form onSubmit={submit} style={{ maxWidth: 640 }}>
      <div style={{ border: "2px dashed #d8d8d8", borderRadius: 10, padding: 20, textAlign: "center", marginBottom: 20, background: "#fff" }}>
        {reading ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <Loader2 size={22} className="spin" color="#8a8074" />
            <span style={{ fontSize: 15, color: "#8a8074" }}>Reading invoice…</span>
            <button
              type="button"
              onClick={stopReading}
              style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #d8d8d8", borderRadius: 6, padding: "6px 14px", fontSize: 14, cursor: "pointer" }}
            >
              <X size={13} /> Stop
            </button>
          </div>
        ) : (
          <label style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <UploadIcon size={22} color="#8a8074" />
            <span style={{ fontSize: 15, color: "#8a8074" }}>
              {file ? file.name : "Attach the invoice (optional) — Claude reads it automatically, or fill in the details below with none"}
            </span>
            <input type="file" accept=".pdf,image/*" style={{ display: "none" }} onChange={(e) => handleFileSelect(e.target.files?.[0] || null)} />
          </label>
        )}
        {readError && <div style={{ color: "#a3372f", fontSize: 14, marginTop: 10 }}>{readError}</div>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div>
          <label style={labelStyle}>Supplier</label>
          <input style={inputStyle} value={form.supplier} onChange={(e) => set("supplier", e.target.value)} required />
        </div>
        <div>
          <label style={labelStyle}>Invoice no.</label>
          <input style={inputStyle} value={form.invoice_no} onChange={(e) => set("invoice_no", e.target.value)} />
        </div>
        <div>
          <label style={labelStyle}>Date</label>
          <input type="date" style={inputStyle} value={form.invoice_date} onChange={(e) => set("invoice_date", e.target.value)} />
        </div>
        <div>
          <label style={labelStyle}>PO / order number {missingPo && <span style={{ color: "#a3372f", fontWeight: 400 }}>(none yet)</span>}</label>
          <input style={inputStyle} value={form.po_number} onChange={(e) => set("po_number", e.target.value)} />
        </div>
        <div>
          <label style={labelStyle}>Brand {missingBrand && <span style={{ color: "#a3372f", fontWeight: 400 }}>(required)</span>}</label>
          <select style={inputStyle} value={form.brand_id} onChange={(e) => set("brand_id", e.target.value)} required>
            <option value="">Pick a brand…</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Category</label>
          <select style={inputStyle} value={form.category} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Type</label>
          <select style={inputStyle} value={form.type} onChange={(e) => set("type", e.target.value)}>
            <option value="Spend">Spend</option>
            <option value="Funds in">Funds in</option>
          </select>
        </div>
        <div>
          <label style={labelStyle}>Status</label>
          <select style={inputStyle} value={form.status} onChange={(e) => set("status", e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <label style={labelStyle}>Description</label>
          <input style={inputStyle} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        <div>
          <label style={labelStyle}>VAT treatment</label>
          <select style={inputStyle} value={form.vat_treatment} onChange={(e) => onTreatmentChange(e.target.value)}>
            {VAT_TREATMENTS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div />
        <div>
          <label style={labelStyle}>Net</label>
          <input type="number" step="0.01" style={inputStyle} value={form.net} onChange={(e) => onNetChange(e.target.value)} disabled={form.vat_treatment === "Incl. VAT"} />
        </div>
        <div>
          <label style={labelStyle}>VAT</label>
          <input type="number" step="0.01" style={{ ...inputStyle, background: "#f8f8f8" }} value={form.vat} readOnly />
        </div>
        <div>
          <label style={labelStyle}>Gross</label>
          <input type="number" step="0.01" style={inputStyle} value={form.gross} onChange={(e) => onGrossChange(e.target.value)} disabled={form.vat_treatment !== "Incl. VAT"} />
        </div>
      </div>

      {error && <div style={{ color: "#a3372f", fontSize: 14, marginTop: 14 }}>{error}</div>}

      <button
        type="submit"
        disabled={busy}
        style={{ marginTop: 20, display: "flex", alignItems: "center", gap: 8, background: navy[900], color: "#fff", border: "none", borderRadius: 8, padding: "12px 20px", fontSize: 15, fontWeight: 600, cursor: "pointer", opacity: busy ? 0.7 : 1 }}
      >
        {busy ? <Loader2 size={15} className="spin" /> : saved ? <Check size={15} /> : null}
        {saved ? "Saved" : "Save invoice"}
      </button>
    </form>
  );
}
