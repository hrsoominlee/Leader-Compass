"use client";
import { HelpLabel } from "./FieldHelp";
import Link from "next/link";
import { useState } from "react";
import { AForm, FieldErr, Submit } from "./AForm";
import { restartSameAction } from "@/app/me/grow-actions";

export function RestartForm({ checkId, levels }: { checkId: string; levels: { lv: number; name: string; sub: string }[] }) {
  const [lv, setLv] = useState(1), [ok, setOk] = useState(false);
  return (
    <AForm action={restartSameAction} redirect="/me/grow?step=6" className="form">
      <input type="hidden" name="checkId" value={checkId} />
      <fieldset className="field" style={{ border: 0, padding: 0 }}><HelpLabel k="restartLevel" as="legend" name="어느 수준부터 다시 할까요" className="t14 strong">어느 수준부터 다시 할까요?</HelpLabel>
        <div style={{ display: "grid", gap: "var(--s-8)" }}>
          {levels.map((l) => (
            <label key={l.lv} className="choice"><input type="radio" name="level" value={l.lv} checked={lv === l.lv} onChange={() => setLv(l.lv)} /><span className="bx" /><span><span className="t16 strong">{l.name}</span><br /><span className="t14 sub">{l.sub}</span></span></label>
          ))}
        </div><FieldErr name="level" />
      </fieldset>
      <label className="check t14"><input type="checkbox" name="agree" value="1" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span className="bx" /><span>위 내용대로 하겠습니다</span></label>
      <FieldErr name="agree" />
      <div style={{ display: "grid", gap: "var(--s-8)", gridTemplateColumns: "1fr 2fr" }}><Link className="btn lg" href="/me">취소</Link><Submit className="btn primary lg" disabled={!ok}>같은 계획으로 다시 시작</Submit></div>
    </AForm>
  );
}
