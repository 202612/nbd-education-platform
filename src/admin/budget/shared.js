// Shared constants and formatting helpers for the Education Budget section —
// kept in one place since all eight Budget* components need the same
// category list, month labels, and euro/date formatting.

export const CATEGORIES = [
  "Educator fees", "Venue hire", "Travel & accommodation", "Products & stock",
  "Models", "Catering", "Marketing & print", "Equipment", "Fuel / Petrol", "Other",
];

export const STATUSES = ["Received", "Approved", "Paid"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtEUR(n) {
  return (n ?? 0).toLocaleString("en-IE", { style: "currency", currency: "EUR" });
}

export function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IE", { day: "2-digit", month: "short", year: "numeric" });
}

// VAT is always the derived remainder, never picked from a fixed company
// rate — a real invoice (a hotel abroad, say) can carry a VAT rate that
// doesn't match the company default, plus a separate non-VAT charge like
// city tax. Net, gross, and any other (non-VAT) charges are what actually
// get typed in; VAT = gross - net - otherCharge falls out automatically.
export function deriveVat(net, gross, otherCharge) {
  const n = Number(net) || 0;
  const g = Number(gross) || 0;
  const o = Number(otherCharge) || 0;
  return Math.round((g - n - o) * 100) / 100;
}

export function toCsv(rows, brandsById) {
  const head = ["Date", "Supplier", "Invoice No", "PO", "Brand", "Category", "Description", "Type", "Net", "VAT", "Other charge", "Gross", "Status"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [
    fmtDate(r.invoice_date), r.supplier, r.invoice_no, r.po_number,
    brandsById[r.brand_id]?.name || "—", r.category, r.description, r.type,
    r.net, r.vat, r.other_charge, r.gross, r.status,
  ].map(esc).join(","));
  return [head.map(esc).join(","), ...lines].join("\r\n");
}
