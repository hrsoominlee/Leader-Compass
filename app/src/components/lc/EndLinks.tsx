"use client";
// 맨 아래 링크: 다른 행동으로 바꾸기(항상), 여기서 마치기(시작한 뒤). 둘 다 시트에서 한 번 더 확인한다.
import { useState } from "react";
import { Sheet } from "./Sheet";
import { AForm, Submit } from "./AForm";
import { changePlanAction, finishAction } from "@/app/me/grow-actions";

export function EndLinks({ habitId, started, day, logCount }: { habitId: string; started: boolean; day: number; logCount: number }) {
  const [open, setOpen] = useState<null | "change" | "stop">(null);
  const close = () => setOpen(null);
  const lk = { background: "none", border: 0, font: "inherit", cursor: "pointer", minHeight: 44 } as const;
  return (
    <>
      <div className="endlinks t14" id="change-habit">
        <button type="button" className="link" style={lk} onClick={() => setOpen("change")}>다른 행동으로 바꾸기</button>
        {started && <button type="button" className="link" style={lk} onClick={() => setOpen("stop")}>여기서 마치기</button>}
      </div>
      <Sheet open={open === "change"} onClose={close} label="다른 행동으로 바꾸기">
        <span className="grab" />
        <h2 className="t22">다른 행동으로 바꿀까요?</h2>
        <p className="t16">지금 행동({day}일째, 기록 {logCount}일)을 끝내고 새 행동을 고르게 돼요. 지난 기록은 지워지지 않아요.</p>
        <AForm action={(f) => changePlanAction(f)} redirect="/me/grow" className="acts">
          <input type="hidden" name="id" value={habitId} />
          <Submit>행동 바꾸기</Submit>
          <button type="button" className="btn lg wide" onClick={close} style={{ marginTop: "var(--s-8)" }}>계속하기</button>
        </AForm>
      </Sheet>
      <Sheet open={open === "stop"} onClose={close} label="여기서 마치기">
        <span className="grab" />
        <h2 className="t22">여기서 마칠까요?</h2>
        <p className="t16">이번 계획의 기록은 그대로 남아요. 같은 행동이나 다른 행동을 언제든 다시 고를 수 있어요.</p>
        <AForm action={(f) => finishAction("STOP", f)} redirect="/me/grow" className="acts">
          <input type="hidden" name="id" value={habitId} />
          <Submit>여기서 마치기</Submit>
          <button type="button" className="btn lg wide" onClick={close} style={{ marginTop: "var(--s-8)" }}>계속하기</button>
        </AForm>
      </Sheet>
    </>
  );
}
