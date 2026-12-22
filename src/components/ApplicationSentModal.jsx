export default function ApplicationSentModal({ info, onClose }) {
  if (!info) return null;
  return (
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: "440px", background: "#ffffff", borderRadius: "16px", boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.28)", border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <div style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)", padding: "22px 24px", color: "#ffffff", display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{ width: "46px", height: "46px", borderRadius: "12px", background: "rgba(16, 185, 129, 0.2)", border: "1px solid rgba(52, 211, 153, 0.45)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          </div>
          <div>
            <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#93c5fd", marginBottom: "2px" }}>Public Employment Service Office</div>
            <h3 style={{ margin: 0, fontSize: "19px", fontWeight: 700, color: "#ffffff" }}>Application Sent</h3>
          </div>
        </div>
        <div style={{ padding: "22px 24px 24px" }}>
          <p style={{ margin: "0 0 16px", fontSize: "13.5px", lineHeight: 1.55, color: "#475569" }}>Your application has been officially logged in the PESO Employment Information System and queued for officer review.</p>
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px 16px", marginBottom: "20px", display: "grid", gap: "10px", fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><span style={{ color: "#64748b" }}>Position / Program</span><strong style={{ color: "#0f172a", textAlign: "right" }}>{info.jobTitle || "Job Seeker Application"}</strong></div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><span style={{ color: "#64748b" }}>Receiving Office</span><strong style={{ color: "#0f172a", textAlign: "right" }}>{info.employer || "PESO Agoo"}</strong></div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><span style={{ color: "#64748b" }}>Date Submitted</span><span style={{ color: "#334155", fontWeight: 600 }}>{info.submittedAt || "Just now"}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", paddingTop: "8px", borderTop: "1px dashed #cbd5e1" }}><span style={{ color: "#64748b" }}>Current Status</span><span style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontSize: "11.5px", fontWeight: 700, padding: "2px 10px", borderRadius: "999px" }}>Submitted - For Review</span></div>
          </div>
          <button type="button" onClick={onClose} style={{ width: "100%", padding: "11px 16px", borderRadius: "10px", border: "none", background: "#1e3a8a", color: "#ffffff", fontWeight: 600, fontSize: "14px", cursor: "pointer", boxShadow: "0 4px 12px rgba(30, 58, 138, 0.22)" }}>Continue to My Applications</button>
        </div>
      </div>
    </div>
  );
}
