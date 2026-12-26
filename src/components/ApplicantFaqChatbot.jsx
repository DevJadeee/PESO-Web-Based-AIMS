import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const FAQ_ITEMS = [
  {
    id: "apply",
    a: "To apply for a job or PESO program:\n1. Open Job Openings or PESO Programs in your dashboard.\n2. Select an opening that fits your profile.\n3. Attach or confirm your resume.\n4. Click Submit Application to get your reference number (e.g., #APP-2026-0001).",
    keys: ["apply", "how to apply", "paano mag apply", "mag-apply", "application", "submit application", "reference number"],
  },
  {
    id: "nsrp",
    a: "To complete or update your NSRP Form 1: open the Profile / NSRP Form 1 tab in your Applicant Dashboard, fill out your personal details, education, skills, and preferred work location, then save. A complete NSRP profile improves your job matches.",
    keys: ["nsrp", "form 1", "profile", "register", "registration", "skills", "personal details", "education", "update profile", "paano mag register"],
  },
  {
    id: "revision",
    a: "'Returned for Revision' means a PESO officer reviewed your application and needs corrections or missing documents. Open Application Tracking, click 'Revise / Resubmit' on the returned card, update the requested details, and submit — it moves back to Under Review.",
    keys: ["revise", "revision", "returned", "resubmit", "correction", "missing document", "edit application", "binalik"],
  },
  {
    id: "statuses",
    a: "Application tracking statuses:\n• Submitted — Logged in PESO\n• Under Review — Verified by PESO staff\n• Returned for Revision — Needs your update\n• Endorsed — Forwarded to employer\n• Hired / Placed — Selected for the role\n• Closed — Position filled or not selected",
    keys: ["status", "track", "tracking", "endorsed", "under review", "hired", "placed", "closed", "submitted", "ano ibig sabihin"],
  },
  {
    id: "programs",
    a: "PESO Agoo offers:\n• SPES — Special Program for Employment of Students & OSY\n• GIP — Government Internship Program for graduates\n• TUPAD — Emergency community employment\n• Local & overseas job referrals",
    keys: ["spes", "gip", "tupad", "program", "programs", "intern", "internship", "student", "graduate", "youth", "referral"],
  },
  {
    id: "resume",
    a: "Accepted resume formats are PDF, DOC, DOCX, JPG, or PNG up to 5 MB. You can upload a file or scan with the Resume Camera. For GIP applications, upload a clear 2x2 or ID photo (JPG, PNG, or WebP, up to 5 MB).",
    keys: ["resume", "cv", "upload", "pdf", "docx", "doc", "photo", "2x2", "file", "size", "mb", "format", "camera", "scan"],
  },
  {
    id: "password",
    a: "To reset your password, click 'Forgot Password' on the Login page, enter your registered email address, and follow the reset code sent to your inbox. You can also manage your account in Applicant Settings.",
    keys: ["password", "forgot password", "reset", "login", "account", "settings", "sign in", "nakalimutan"],
  },
  {
    id: "office",
    a: "PESO Agoo is located at the Municipal Hall Compound, Agoo, La Union. Walk-in assistance is available Monday to Friday, 8:00 AM – 5:00 PM (excluding holidays).",
    keys: ["office", "agoo", "location", "address", "hours", "open", "schedule", "contact", "where", "walk-in", "municipal hall", "saan", "oras"],
  },
];

function formatTime() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isApplicationStatusQuery(input) {
  const q = input.toLowerCase();
  const hasPersonalScope = /\b(my|mine|me|i have|ko|akin|pending)\b/.test(q);
  const hasStatusTopic = /(status|application|applications|revision|revisions|returned|track|submitted|endorsed|hired|resubmit|update|progress)/.test(q);
  return hasPersonalScope && hasStatusTopic;
}

function isJobListQuery(input) {
  const q = input.toLowerCase();
  return (
    /(available|open|active|current|list|show|what|how many|count|ilang|ano|mga)\b/.test(q) &&
    /(job|jobs|vacancy|vacancies|opening|openings|hiring|position|positions|trabaho)/.test(q)
  );
}

function matchFaq(input) {
  const q = input.toLowerCase().trim();
  if (!q) return null;
  let best = null;
  let maxSc = 0;
  for (const item of FAQ_ITEMS) {
    let sc = 0;
    for (const k of item.keys) {
      if (q.includes(k)) sc += k.includes(" ") ? 3 : 2;
    }
    if (sc > maxSc) {
      maxSc = sc;
      best = item;
    }
  }
  return maxSc > 0 ? best : null;
}

export default function ApplicantFaqChatbot() {
  const [pesoOffice, setPesoOffice] = useState(null);
  useEffect(() => { fetch('/api/public/peso-profile').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setPesoOffice(d) }).catch(() => {}) }, []);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(() => ({
    x: typeof window !== "undefined" ? Math.max(16, window.innerWidth - 404) : 24,
    y: typeof window !== "undefined" ? Math.max(16, window.innerHeight - 568) : 100,
  }));
  const [btnPos, setBtnPos] = useState(() => ({
    x: typeof window !== "undefined" ? Math.max(16, window.innerWidth - 190) : 24,
    y: typeof window !== "undefined" ? Math.max(16, window.innerHeight - 78) : 520,
  }));
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      sender: "bot",
      time: formatTime(),
      text: "Magandang araw! I'm your PESO Agoo Virtual Assistant. Ask me about available jobs, your application status or revisions, how to apply, NSRP Form 1, or PESO programs. Anything unanswered is automatically forwarded to the PESO Agoo Help Desk.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const dragRef = useRef(null), movedRef = useRef(false), endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open, sending]);

  const startDrag = (mode, cx, cy) => {
    const cur = mode === "panel" ? pos : btnPos;
    dragRef.current = { mode, ox: cx - cur.x, oy: cy - cur.y };
    movedRef.current = false;
    const onMove = (e) => {
      if (!dragRef.current) return;
      const pt = e.touches ? e.touches[0] : e;
      movedRef.current = true;
      const mx = window.innerWidth - (dragRef.current.mode === "panel" ? 388 : 176);
      const my = window.innerHeight - (dragRef.current.mode === "panel" ? 548 : 62);
      const nx = Math.min(Math.max(8, pt.clientX - dragRef.current.ox), Math.max(8, mx));
      const ny = Math.min(Math.max(8, pt.clientY - dragRef.current.oy), Math.max(8, my));
      if (dragRef.current.mode === "panel") setPos({ x: nx, y: ny });
      else setBtnPos({ x: nx, y: ny });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onUp);
  };

  const getAuthHeaders = () => {
    const tk = localStorage.getItem("peso_token") || localStorage.getItem("token") || "";
    return {
      Accept: "application/json",
      ...(tk ? { Authorization: "Bearer " + tk } : {}),
    };
  };

  const fetchLiveApplicationStatusReply = async (question) => {
    try {
      const res = await fetch("/api/applicant/dashboard", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const apps = Array.isArray(data?.applications)
        ? data.applications
        : Array.isArray(data?.submissions)
          ? data.submissions
          : Array.isArray(data?.data?.applications)
            ? data.data.applications
            : Array.isArray(data?.data)
              ? data.data
              : [];

      if (apps.length === 0) {
        return "You don't have any submitted applications yet. Visit Job Openings or PESO Programs to submit your first application.";
      }

      const asksRevisionsOnly = /(revision|revisions|returned|resubmit|binalik)/i.test(question);
      const revisions = apps.filter((a) =>
        /revision|returned/i.test(String(a.status || a.applicationStatus || ""))
      );

      if (asksRevisionsOnly) {
        if (revisions.length === 0) {
          return `Good news! You have no applications currently Returned for Revision (out of ${apps.length} total application${apps.length === 1 ? "" : "s"}).`;
        }
        const list = revisions.slice(0, 5).map((a) => {
          const title = a.jobTitle || a.position || a.program || a.title || "Application";
          const ref = a.referenceNumber || a.refNo || a.id || "";
          const note = a.revisionNotes || a.remarks || a.feedback || "";
          return `• ${title}${ref ? ` (${ref})` : ""}${note ? ` — ${note}` : ""}`;
        });
        return `You have ${revisions.length} application${revisions.length === 1 ? "" : "s"} needing revision:\n${list.join("\n")}\n\nOpen Application Tracking and click 'Revise / Resubmit' to update.`;
      }

      const preview = apps.slice(0, 5).map((a) => {
        const title = a.jobTitle || a.position || a.program || a.title || "Application";
        const ref = a.referenceNumber || a.refNo || "";
        const status = a.status || a.applicationStatus || "Submitted";
        return `• ${title}${ref ? ` (${ref})` : ""}: ${status}`;
      });
      const revLine =
        revisions.length > 0
          ? `\n\nNote: ${revisions.length} application${revisions.length === 1 ? " needs" : "s need"} revision. Check Application Tracking to resubmit.`
          : "";
      const more = apps.length > 5 ? `\n...and ${apps.length - 5} more in your dashboard.` : "";

      return `You have ${apps.length} application${apps.length === 1 ? "" : "s"}:\n${preview.join("\n")}${more}${revLine}`;
    } catch {
      return null;
    }
  };

  const fetchLiveJobsReply = async (question) => {
    try {
      const res = await fetch("/api/applicant/job-matches", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const jobs = Array.isArray(data)
        ? data
        : Array.isArray(data?.jobs)
          ? data.jobs
          : Array.isArray(data?.matches)
            ? data.matches
            : Array.isArray(data?.data)
              ? data.data
              : [];

      if (jobs.length === 0) {
        return "There are currently no available job openings listed in your matched feed right now. Check back soon or ask the PESO Agoo Help Desk about upcoming vacancies.";
      }

      const asksCount = /(how many|count|ilang|number of|total)/i.test(question);
      const preview = jobs.slice(0, 6).map((j) => {
        const title = j.title || j.jobTitle || j.position || "Job Opening";
        const company = j.company || j.companyName || j.employerName || "";
        return company ? `• ${title} (${company})` : `• ${title}`;
      });
      const more = jobs.length > 6 ? `\n...and ${jobs.length - 6} more in your Job Openings tab.` : "";

      if (asksCount) {
        return `There are currently ${jobs.length} available job opening${jobs.length === 1 ? "" : "s"} in the system:\n${preview.join("\n")}${more}`;
      }
      return `Here are the currently available jobs (${jobs.length} total):\n${preview.join("\n")}${more}`;
    } catch {
      return null;
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const t = input.trim();
    if (!t || sending) return;
    setInput("");
    setMessages((p) => [...p, { id: "u-" + Date.now(), sender: "user", time: formatTime(), text: t }]);

    setSending(true);
    try {
      if (isApplicationStatusQuery(t)) {
        const statusReply = await fetchLiveApplicationStatusReply(t);
        if (statusReply) {
          setMessages((p) => [...p, { id: "b-" + (Date.now() + 1), sender: "bot", time: formatTime(), text: statusReply }]);
          return;
        }
      }

      if (isJobListQuery(t)) {
        const liveReply = await fetchLiveJobsReply(t);
        if (liveReply) {
          setMessages((p) => [...p, { id: "b-" + (Date.now() + 1), sender: "bot", time: formatTime(), text: liveReply }]);
          return;
        }
      }

      if (/contact|email|phone|number|call|reach|telephone|mobile|hotline/i.test(t) && pesoOffice) {
        const parts = [];
        if (pesoOffice.email) parts.push('email us at ' + pesoOffice.email);
        if (pesoOffice.phone) parts.push('call ' + pesoOffice.phone);
        const reply = parts.length ? 'You can reach ' + (pesoOffice.name || 'PESO Agoo') + ': ' + parts.join(' or ') + '. You can also visit our Facebook page: https://web.facebook.com/peso.agoo' : 'You can visit ' + (pesoOffice.name || 'PESO Agoo') + ' at ' + (pesoOffice.address || 'Municipal Hall Compound, Agoo, La Union') + '.';
        setMessages((p) => [...p, { id: 'b-' + (Date.now() + 1), sender: 'bot', time: formatTime(), text: reply }]);
        return;
      }
      if (/facebook|\bfb\b|social media|messenger|fb page|page/i.test(t)) {
        setMessages((p) => [...p, { id: 'b-' + (Date.now() + 1), sender: 'bot', time: formatTime(), text: 'You can follow and message PESO Agoo on Facebook: https://web.facebook.com/peso.agoo' }]);
        return;
      }
      const m = matchFaq(t);
      if (m && /hours|schedule|open|located|location|address|where|place|walk-in|office/i.test(t) && pesoOffice) { m.a = (pesoOffice.name || 'PESO Agoo') + ' is located at ' + (pesoOffice.address || 'Municipal Hall Compound, Agoo, La Union') + '. Walk-in assistance is available ' + (pesoOffice.hours || 'Monday to Friday, 8:00 AM - 5:00 PM') + '.'; }
      if (m) {
        setMessages((p) => [...p, { id: "b-" + (Date.now() + 1), sender: "bot", time: formatTime(), text: m.a }]);
        return;
      }

      const res = await fetch("/api/applicant/messages", {
        credentials: "include",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          threadId: "peso-helpdesk",
          text: "[FAQ Chatbot] " + t,
        }),
      });
      setMessages((p) => [
        ...p,
        {
          id: "b-" + (Date.now() + 1),
          sender: "bot",
          time: formatTime(),
          text: res.ok
            ? "I don't have an exact answer for that yet, so I automatically forwarded your question to the PESO Agoo Help Desk. A PESO Admin has received it and will reply in your Messages!"
            : "I don't have an exact answer for that, and I couldn't forward it right now. Please open the Messages / Help Desk icon to send it directly to PESO Agoo Admin.",
        },
      ]);
    } catch {
      setMessages((p) => [
        ...p,
        {
          id: "b-" + (Date.now() + 1),
          sender: "bot",
          time: formatTime(),
          text: "I couldn't reach the server right now. Please open the Messages / Help Desk icon to send your question directly to PESO Agoo Admin.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return createPortal(
      <button
        type="button"
        title="Drag to move · Click to open PESO FAQs"
        onMouseDown={(e) => startDrag("btn", e.clientX, e.clientY)}
        onTouchStart={(e) => e.touches[0] && startDrag("btn", e.touches[0].clientX, e.touches[0].clientY)}
        onClick={() => {
          if (!movedRef.current) {
            setPos({
              x: Math.min(Math.max(8, btnPos.x - 205), Math.max(8, window.innerWidth - 388)),
              y: Math.min(Math.max(8, btnPos.y - 476), Math.max(8, window.innerHeight - 548)),
            });
            setOpen(true);
          }
        }}
        style={{
          position: "fixed",
          left: btnPos.x,
          top: btnPos.y,
          zIndex: 2147483647,
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "11px 18px 11px 14px",
          borderRadius: "999px",
          border: "1px solid rgba(255,255,255,0.22)",
          background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%)",
          color: "#ffffff",
          fontFamily: "Inter, system-ui, -apple-system, sans-serif",
          fontWeight: 600,
          fontSize: "13.5px",
          letterSpacing: "0.01em",
          cursor: "grab",
          boxShadow: "0 12px 28px rgba(15, 23, 42, 0.28), 0 2px 6px rgba(30, 58, 138, 0.24)",
          userSelect: "none",
          transition: "transform 160ms ease, box-shadow 160ms ease",
        }}
      >
        <span
          style={{
            width: "26px",
            height: "26px",
            borderRadius: "50%",
            background: "rgba(255,255,255,0.16)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </span>
        <span>PESO Help & FAQs</span>
      </button>,
      document.body
    );
  }

  return createPortal(
    <div
      role="dialog"
      aria-label="PESO Agoo Virtual Assistant"
      style={{
        position: "fixed",
        left: pos.x,
        top: pos.y,
        width: "380px",
        maxWidth: "calc(100vw - 16px)",
        height: "540px",
        maxHeight: "calc(100vh - 16px)",
        zIndex: 2147483647,
        display: "flex",
        flexDirection: "column",
        borderRadius: "20px",
        background: "#ffffff",
        border: "1px solid rgba(15, 23, 42, 0.1)",
        boxShadow: "0 24px 60px rgba(15, 23, 42, 0.22), 0 6px 18px rgba(15, 23, 42, 0.08)",
        fontFamily: "Inter, system-ui, -apple-system, sans-serif",
        overflow: "hidden",
      }}
    >
      <style>{`
        @keyframes pesoPulseDot {
          0%, 80%, 100% { transform: scale(0.7); opacity: 0.45; }
          40% { transform: scale(1); opacity: 1; }
        }
      `}</style>

      {/* Header */}
      <div
        onMouseDown={(e) => startDrag("panel", e.clientX, e.clientY)}
        onTouchStart={(e) => e.touches[0] && startDrag("panel", e.touches[0].clientX, e.touches[0].clientY)}
        style={{
          padding: "14px 16px",
          background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 65%, #1d4ed8 100%)",
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "grab",
          userSelect: "none",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "11px" }}>
          <div
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "12px",
              background: "rgba(255,255,255,0.14)",
              border: "1px solid rgba(255,255,255,0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 8V4H8" />
              <rect width="16" height="12" x="4" y="8" rx="2" />
              <path d="M2 14h2" />
              <path d="M20 14h2" />
              <path d="M15 13v2" />
              <path d="M9 13v2" />
            </svg>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: "14.5px", lineHeight: 1.2, letterSpacing: "-0.01em" }}>
              PESO Agoo Assistant
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "3px", fontSize: "11.5px", color: "#cbd5e1" }}>
              <span
                style={{
                  width: "7px",
                  height: "7px",
                  borderRadius: "50%",
                  background: "#34d399",
                  boxShadow: "0 0 0 2px rgba(52, 211, 153, 0.25)",
                  display: "inline-block",
                }}
              />
              <span>Online · Live Jobs & Help Desk</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-label="Minimize FAQ Chatbot"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => setOpen(false)}
          style={{
            background: "rgba(255,255,255,0.12)",
            border: "1px solid rgba(255,255,255,0.16)",
            color: "#ffffff",
            width: "32px",
            height: "32px",
            borderRadius: "10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Message Feed */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px 14px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          background: "#f8fafc",
        }}
      >
        {messages.map((m) => {
          const isUser = m.sender === "user";
          return (
            <div
              key={m.id}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: isUser ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  maxWidth: "86%",
                  padding: "10px 13px",
                  borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                  background: isUser ? "linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)" : "#ffffff",
                  color: isUser ? "#ffffff" : "#1e293b",
                  fontSize: "13px",
                  lineHeight: 1.5,
                  whiteSpace: "pre-line",
                  boxShadow: isUser
                    ? "0 2px 8px rgba(30, 58, 138, 0.22)"
                    : "0 1px 3px rgba(15, 23, 42, 0.06)",
                  border: isUser ? "none" : "1px solid #e2e8f0",
                }}
              >
                {String(m.text || '').split(/(https?:\/\/[^\s]+)/g).map((part, idx) => (/^https?:\/\//.test(part) ? <a key={idx} href={part} target="_blank" rel="noopener noreferrer" style={{ color: "#2563eb", textDecoration: "underline", wordBreak: "break-all" }}>{part}</a> : part))}
              </div>
              {m.time && (
                <span style={{ fontSize: "10.5px", color: "#94a3b8", marginTop: "4px", padding: "0 4px" }}>
                  {isUser ? "You" : "Assistant"} · {m.time}
                </span>
              )}
            </div>
          );
        })}

        {sending && (
          <div style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "5px", padding: "10px 14px", borderRadius: "16px 16px 16px 4px", background: "#ffffff", border: "1px solid #e2e8f0" }}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: "#64748b",
                  animation: `pesoPulseDot 1.2s infinite ease-in-out ${i * 0.16}s`,
                }}
              />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Area */}
      <div style={{ padding: "10px 12px 12px", background: "#ffffff", borderTop: "1px solid #e2e8f0" }}>
        <form
          onSubmit={handleSend}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "5px 6px 5px 12px",
            borderRadius: "14px",
            background: "#f8fafc",
            border: inputFocused ? "1.5px solid #2563eb" : "1.5px solid #cbd5e1",
            transition: "border-color 150ms ease",
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            placeholder="Ask about jobs, status, or FAQs..."
            disabled={sending}
            style={{
              flex: 1,
              border: "none",
              background: "transparent",
              fontSize: "13px",
              color: "#0f172a",
              outline: "none",
              padding: "6px 0",
            }}
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "10px",
              border: "none",
              background: sending || !input.trim() ? "#cbd5e1" : "linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: sending || !input.trim() ? "not-allowed" : "pointer",
              flexShrink: 0,
              transition: "background 150ms ease",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m22 2-7 20-4-9-9-4Z" />
              <path d="M22 2 11 13" />
            </svg>
          </button>
        </form>
        <div style={{ textAlign: "center", fontSize: "10.5px", color: "#94a3b8", marginTop: "6px" }}>
          Unanswered questions are auto-forwarded to PESO Agoo Help Desk
        </div>
      </div>
    </div>,
    document.body
  );
}