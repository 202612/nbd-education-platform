// Reads an uploaded invoice (PDF or photo) with Claude and pulls out the
// supplier, invoice number, PO, date, brand, category and amounts — the
// frontend (src/admin/budget/BudgetUpload.jsx) shows these in the review
// form for Chloe/staff to check and edit before anything is saved; this
// function never writes to the database itself.
//
// Needs one secret set before it'll do anything:
//   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
// The key lives only here, never in the browser.
//
// Requires a real sign-in (verify_jwt defaults to true — no entry needed in
// supabase/config.toml, unlike send-training-reminders which turns it off).
// On top of that, this checks the caller is actually staff (admin or
// educator) via the service-role client, since any authenticated customer
// could otherwise spend Chloe's Claude usage by calling this directly.

import { createClient } from "npm:@supabase/supabase-js@2";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (!ANTHROPIC_API_KEY) {
    return json({ error: "Invoice reading isn't configured yet — set ANTHROPIC_API_KEY as a function secret first." }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Not signed in." }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData?.user) return json({ error: "Not signed in." }, 401);

  const { data: staffRow } = await admin.from("admins").select("id").eq("auth_id", userData.user.id).maybeSingle();
  if (!staffRow) return json({ error: "Staff only." }, 403);

  let body: { fileBase64?: string; mimeType?: string; brandNames?: string[]; categories?: string[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }

  const { fileBase64, mimeType, brandNames = [], categories = [] } = body;
  if (!fileBase64 || !mimeType) return json({ error: "Missing file." }, 400);

  const isPdf = mimeType === "application/pdf";
  const contentBlock = isPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: fileBase64 } }
    : { type: "image", source: { type: "base64", media_type: mimeType, data: fileBase64 } };

  const instructions = `You are reading a supplier invoice for a hair/beauty distributor's education budget. Return ONLY valid JSON, no markdown fences, no commentary, matching exactly this shape:
{"supplier":"","invoiceNo":"","date":"YYYY-MM-DD","po":"","brand":"","category":"","description":"","net":0,"otherCharge":0,"vat":0,"gross":0}

Rules:
- "brand": pick the closest match from this exact list, written exactly as shown, or "" if none fit: ${JSON.stringify(brandNames)}
- "category": pick the closest match from this exact list, written exactly as shown, or "" if none fit: ${JSON.stringify(categories)}
- "po": fill in only if the invoice itself shows a PO number, order number, or "your ref" — leave "" otherwise, never guess one.
- "date": the invoice date, as YYYY-MM-DD. If you can't find one, use "".
- Amounts are plain numbers in euro (no currency symbols, no commas).
- Do not assume a fixed VAT rate — rates vary by country and item (e.g. a hotel abroad may charge 10% rather than 23%). Work VAT out from what the invoice itself actually shows.
- "otherCharge": any additional charge on the invoice that is NOT VAT — city tax, tourist tax, local/municipal fees, service charges, etc. Sum these separately here. Leave as 0 if there are none.
- "net": the core amount before VAT and before otherCharge.
- "gross": the final total actually charged, i.e. net + vat + otherCharge.
- "vat": the actual VAT amount shown. If only a VAT-inclusive total is given with no separate net/VAT breakdown and no way to tell the rate, do your best estimate from what's visible rather than leaving it blank.
- If you genuinely can't read a field, use "" (or 0 for amounts) rather than guessing wildly.`;

  const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-sonnet-5",
      max_tokens: 1024,
      messages: [
        { role: "user", content: [contentBlock, { type: "text", text: instructions }] },
      ],
    }),
  });

  if (!anthropicRes.ok) {
    const text = await anthropicRes.text();
    console.error("Anthropic API error", anthropicRes.status, text);
    return json({ error: "Couldn't read that invoice — try again, or fill it in manually." }, 502);
  }

  const result = await anthropicRes.json();
  const text = result?.content?.[0]?.text || "";
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    console.error("Couldn't parse Claude's response as JSON:", text);
    return json({ error: "Got an unreadable response — try again, or fill it in manually." }, 502);
  }

  return json(parsed);
});
