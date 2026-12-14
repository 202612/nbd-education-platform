import React, { useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabaseClient.js";
import { navy, Badge } from "../lib/ui.jsx";

const PAGE_SIZE = 200;

function relativeTime(iso) {
  if (!iso) return "Never";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-IE", { day: "2-digit", month: "short", year: "numeric" });
}

export default function TeamTab() {
  const [admins, setAdmins] = useState(null);
  const [activity, setActivity] = useState(null);
  const [adminFilter, setAdminFilter] = useState("");
  const [days, setDays] = useState(7);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    supabase.from("admins").select("id,name,email,role,last_login_at").order("name")
      .then(({ data, error: err }) => { if (!cancelled) { if (err) setError(err.message); setAdmins(data || []); } });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let query = supabase
      .from("admin_activity")
      .select("id,action,detail,created_at,admins(name)")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (adminFilter) query = query.eq("admin_id", adminFilter);
    if (days) query = query.gte("created_at", new Date(Date.now() - days * 86400000).toISOString());
    query.then(({ data, error: err }) => {
      if (cancelled) return;
      if (err) { setError(err.message); setActivity([]); return; }
      setActivity(data || []);
    });
    return () => { cancelled = true; };
  }, [adminFilter, days, limit]);

  const selectStyle = { padding: "8px 10px", border: "1px solid #d8d8d8", borderRadius: 6, fontSize: 14 };

  return (
    <div>
      <h3 style={{ fontSize: 17, fontWeight: 600, color: navy[900], margin: "0 0 14px" }}>Team</h3>

      {!admins ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 32 }}>
          {admins.map((a) => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 12, background: "#fff", border: "1px solid #e4dfd6", borderRadius: 10, padding: "12px 16px" }}>
              <ShieldCheck size={16} color={navy[700]} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 500, fontSize: 16, color: navy[900] }}>{a.name}</div>
                <div style={{ fontSize: 14, color: "#8a8074" }}>{a.email}</div>
              </div>
              <Badge tone={a.role === "educator" ? "gold" : "navy"}>{a.role === "educator" ? "Educator" : "Admin"}</Badge>
              <div style={{ fontSize: 14, color: "#8a8074", minWidth: 110, textAlign: "right" }}>{relativeTime(a.last_login_at)}</div>
            </div>
          ))}
        </div>
      )}

      <h3 style={{ fontSize: 17, fontWeight: 600, color: navy[900], margin: "0 0 10px" }}>Activity log</h3>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <select style={selectStyle} value={adminFilter} onChange={(e) => { setAdminFilter(e.target.value); setLimit(PAGE_SIZE); }}>
          <option value="">Everyone</option>
          {(admins || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select style={selectStyle} value={days} onChange={(e) => { setDays(Number(e.target.value)); setLimit(PAGE_SIZE); }}>
          <option value={1}>Last 24 hours</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={0}>All time</option>
        </select>
      </div>

      {error && <div style={{ color: "#a3372f", fontSize: 14, marginBottom: 10 }}>{error}</div>}

      {!activity ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#8a8074", fontSize: 16 }}><Loader2 size={16} className="spin" /> Loading…</div>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {activity.map((e) => (
              <div key={e.id} style={{ display: "flex", gap: 10, fontSize: 14, padding: "8px 10px", borderBottom: "1px solid #f0ece3" }}>
                <span style={{ color: "#a39a8d", minWidth: 130 }}>{new Date(e.created_at).toLocaleString("en-IE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                <span style={{ fontWeight: 600, color: navy[900], minWidth: 120 }}>{e.admins?.name || "—"}</span>
                <span style={{ color: "#6b6155" }}>{e.action}</span>
                {e.detail && <span style={{ color: "#8a8074" }}>— {e.detail}</span>}
              </div>
            ))}
            {activity.length === 0 && <div style={{ color: "#a39a8d", fontSize: 15, padding: 16 }}>Nothing in this window yet.</div>}
          </div>
          {activity.length >= limit && (
            <button onClick={() => setLimit((l) => l + PAGE_SIZE)} style={{ marginTop: 14, background: "#fff", border: "1px solid #d8d8d8", borderRadius: 6, padding: "8px 16px", fontSize: 14, cursor: "pointer" }}>
              Load more
            </button>
          )}
        </>
      )}
    </div>
  );
}
