"use client";
import { useState, useTransition } from "react";
import { refreshSuggestionsAction } from "@/app/me/grow-actions";

// "다시 제안받기": 진단 결과로 제안을 새로 만든다(하루 한도 있음).
export function RefreshSuggestions() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div style={{ margin: "var(--s-8) 0 var(--s-16)" }}>
      <button type="button" className="btn" disabled={pending} onClick={() => start(async () => { const r = await refreshSuggestionsAction(); setMsg(r.status === "ok" ? "" : "message" in r ? r.message : ""); })}>
        {pending ? "새 제안을 만들고 있어요…" : "다시 제안받기"}
      </button>
      {msg && <p className="t12 sub" role="status" style={{ marginTop: "var(--s-8)" }}>{msg}</p>}
    </div>
  );
}
