-- Real invoices (e.g. a hotel abroad) can carry a VAT rate that doesn't
-- match the company default (10% Italian hotel VAT, not 23%), plus a
-- separate non-VAT charge like city tax. Rather than forcing one company
-- VAT rate onto every invoice, the entry form now takes net + gross + any
-- other (non-VAT) charges directly, and VAT is always the derived
-- remainder: vat = gross - net - other_charge.

alter table budget_invoices add column if not exists other_charge numeric not null default 0;
