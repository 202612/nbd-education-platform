// Shared constants and formatting helpers for the Education Budget section —
// kept in one place since all eight Budget* components need the same
// category list, month labels, and euro/date formatting.

export const CATEGORIES = [
  "Educator fees", "Venue hire", "Travel & accommodation", "Products & stock",
  "Models", "Catering", "Marketing & print", "Equipment", "Fuel / Petrol", "Other",
];

export const VAT_TREATMENTS = ["Excl. VAT", "Incl. VAT", "No VAT"];
export const STATUSES = ["Received", "Approved", "Paid"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtEUR(n) {
  return (n ?? 0).toLocaleString("en-IE", { style: "currency", currency: "EUR" });
}

export function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IE", { day: "2-digit", month: "short", year: "numeric" });
}

// Two-way net/VAT/gross recompute, shared by the Upload form and the Invoice
// log's inline edit — matches the brief: changing net recalculates VAT and
// gross; changing gross recalculates net and VAT. "No VAT" always zeroes VAT.
export function recomputeFromNet(net, vatRate, treatment) {
  const n = Number(net) || 0;
  if (treatment === "No VAT") return { net: n, vat: 0, gross: n };
  const vat = Math.round(n * (vatRate / 100) * 100) / 100;
  return { net: n, vat, gross: Math.round((n + vat) * 100) / 100 };
}

export function recomputeFromGross(gross, vatRate, treatment) {
  const g = Number(gross) || 0;
  if (treatment === "No VAT") return { net: g, vat: 0, gross: g };
  const net = Math.round((g / (1 + vatRate / 100)) * 100) / 100;
  return { net, vat: Math.round((g - net) * 100) / 100, gross: g };
}

export function toCsv(rows, brandsById) {
  const head = ["Date", "Supplier", "Invoice No", "PO", "Brand", "Category", "Description", "Type", "Net", "VAT", "Gross", "Status"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [
    fmtDate(r.invoice_date), r.supplier, r.invoice_no, r.po_number,
    brandsById[r.brand_id]?.name || "—", r.category, r.description, r.type,
    r.net, r.vat, r.gross, r.status,
  ].map(esc).join(","));
  return [head.map(esc).join(","), ...lines].join("\r\n");
}
