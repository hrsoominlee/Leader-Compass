"use client";
import { AForm, FieldErr, Submit, useFormState } from "./AForm";
import { startRunAction } from "@/app/me/grow-actions";
import { useState } from "react";

// S5: "위 내용대로 하겠습니다" 체크 + "이대로 시작하기"(한 번만). 체크 전에는 눌리지 않는다.
export function ContractForm({ habitId }: { habitId: string }) {
  const [on, setOn] = useState(false);
  return (
    <AForm action={startRunAction} redirect="/me/grow?step=6">
      <input type="hidden" name="id" value={habitId} />
      <label className="check t16" style={{ marginTop: "var(--s-24)" }}><input type="checkbox" name="agree" value="1" checked={on} onChange={(e) => setOn(e.target.checked)} /><span className="bx" /><span>위 내용대로 하겠습니다</span></label>
      <FieldErr name="agree" />
      <Submit style={{ marginTop: "var(--s-16)" }} disabled={!on}>이대로 시작하기</Submit>
      <p className="t14 sub" style={{ marginTop: "var(--s-12)" }}>한 번만 눌러요. 시작 뒤 고친 내용은 날짜와 함께 계약서 아래에 붙어요.</p>
    </AForm>
  );
}
export { useFormState };
