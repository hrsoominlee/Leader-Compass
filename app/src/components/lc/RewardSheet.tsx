"use client";
// S6 보상 받기 시트: 점수 안에서 보상 하나를 골라 받는다(충족한 주 하나당 1번).
import { useState } from "react";
import { Sheet } from "./Sheet";
import { AForm, FieldErr, Submit } from "./AForm";
import { claimRewardAction } from "@/app/me/grow-actions";
import { useToast, Toast } from "./Toast";

const KIND: Record<string, string> = { GIFT: "선물", ENJOY: "즐기는 일" };
export function RewardSheet({ habitId, menu, available, until }: { habitId: string; menu: { points: number; label: string; kind?: string }[]; available: number; until: string }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [toast, show] = useToast();
  const items = menu.map((m, index) => ({ ...m, index })).sort((a, b) => a.points - b.points || a.index - b.index);
  const sel = pick != null ? menu[pick] : null;
  return (
    <>
      <button type="button" className="btn primary lg wide" onClick={() => setOpen(true)}>보상 받기</button>
      <Sheet open={open} onClose={() => setOpen(false)} label="보상 받기">
        <span className="grab" />
        <div><h2 className="t22">보상 받기</h2><p className="t14 sub">지난주 목표를 채웠어요. {until}까지 받을 수 있어요.</p></div>
        <p className="t14">쓸 수 있는 점수 <span className="strong num">{available}점</span></p>
        <AForm action={claimRewardAction} after={() => { show({ text: `${sel?.label ?? "보상"}을(를) 받았어요` }); setOpen(false); }}>
          <input type="hidden" name="id" value={habitId} /><input type="hidden" name="index" value={pick ?? ""} />
          <div className="choices" role="radiogroup" aria-label="보상">
            {items.map((m) => {
              const off = m.points > available;
              return (
                <label key={m.index} className={`choice${off ? " off" : ""}`}>
                  <input type="radio" name="pick" checked={pick === m.index} disabled={off} onChange={() => setPick(m.index)} /><span className="rd" style={off ? { borderColor: "var(--n-300)" } : undefined} />
                  <span className={`t16 ${off ? "sub" : "strong"}`}>{m.label}</span>
                  <span className="t14 sub num">{m.points}점{m.kind ? ` · ${KIND[m.kind]}` : ""}{off ? ` · ${m.points - available}점 더 모으면 고를 수 있어요` : ""}</span>
                </label>
              );
            })}
          </div>
          <FieldErr name="index" />
          <div className="acts" style={{ marginTop: "var(--s-16)" }}>
            <Submit disabled={pick == null}>{sel ? `${sel.label} 받기` : "보상을 골라 주세요"}</Submit>
            {sel && <p className="t12 sub" style={{ textAlign: "center", marginTop: "var(--s-8)" }}>받으면 {available - sel.points}점이 남아요.</p>}
          </div>
        </AForm>
      </Sheet>
      <Toast t={toast} />
    </>
  );
}
