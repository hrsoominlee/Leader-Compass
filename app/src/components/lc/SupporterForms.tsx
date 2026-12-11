"use client";
// 지지자(선택): 입력 → 동의 → 상태. 회사 메일은 경고만(막지 않음), HR 계정은 서버가 거부. 발송은 꺼져 있다(lib/supporter.ts SUPPORTER_SENDING).
import Link from "next/link";
import { useState } from "react";
import { AForm, FieldErr, Submit, useFormState } from "./AForm";
import { saveSupporterAction, supporterMailAction } from "@/app/me/grow-actions";

function EmailInput({ init, myDomain }: { init: string; myDomain: string }) {
  const { field } = useFormState();
  const [v, setV] = useState(init);
  const [edited, setEdited] = useState(false); // 서버가 돌려준 오류는 고쳐 쓰기 시작하면 걷는다(회사 메일 경고가 가려지지 않게)
  const company = !!myDomain && v.includes("@") && v.trim().toLowerCase().endsWith("@" + myDomain);
  const bad = field === "email" && !edited;
  return (
    <div className="field"><label htmlFor="sup-email">이메일</label>
      <input id="sup-email" name="email" type="email" className={`inp${bad ? " err" : company ? " warn" : ""}`} aria-invalid={bad} value={v} onChange={(e) => { setV(e.target.value); setEdited(true); }} maxLength={200} autoComplete="off" />
      <FieldErr name="email" />
      {company && !bad && <div className="note warn t14" role="status"><i className="ic s20 i-alert" /><div>회사 메일은 회사가 볼 수 있어요. 개인 메일을 권해요.</div></div>}
    </div>
  );
}

export function SupporterInput({ habitId, init, myDomain }: { habitId: string; init: { name: string; role: string; email: string }; myDomain: string }) {
  return (
    <AForm action={saveSupporterAction} redirect="/me/grow/supporter?view=consent" className="form">
      <input type="hidden" name="id" value={habitId} />
      <div className="field"><label htmlFor="sup-name">부르는 이름 <span className="opt-l">20자까지</span></label><input id="sup-name" className="inp" name="name" defaultValue={init.name} maxLength={20} /><FieldErr name="name" /></div>
      <div className="field"><label htmlFor="sup-role">관계 <span className="opt-l">선택</span></label><input id="sup-role" className="inp" name="role" defaultValue={init.role} maxLength={20} /></div>
      <EmailInput init={init.email} myDomain={myDomain} />
      <div><Submit>주간 메일 보내기 설정</Submit><p className="t14 sub" style={{ marginTop: "var(--s-12)" }}>HR은 지지자가 있는지 알 수 없어요. 하지 않아도 괜찮아요.</p></div>
    </AForm>
  );
}

export function ConsentForm({ habitId, who }: { habitId: string; who: string }) {
  const [a, setA] = useState(false), [b, setB] = useState(false);
  return (
    <AForm action={(f) => supporterMailAction(true, f)} redirect="/me/grow/supporter" style={{ display: "grid", gap: "var(--s-16)", marginTop: "var(--s-8)" }}>
      <input type="hidden" name="id" value={habitId} />
      <h1 className="t22">지지자에게 주간 소식 보내기 <span className="t14 sub" style={{ fontWeight: 400 }}>선택</span></h1>
      <dl className="dlist t14">
        <div><dt>받는 분</dt><dd>{who}</dd></div>
        <div><dt>보내는 것</dt><dd>매주 한 번, 지난주 성공률 숫자 하나와 내 이름</dd></div>
        <div><dt>보내지 않는 것</dt><dd>행동 이름, 기록, 진단 결과, 코칭 대화, 회사 이름</dd></div>
        <div><dt>시작</dt><dd>받는 분이 첫 메일에서 &apos;받기&apos;를 눌러야 시작해요. 14일 안에 누르지 않으면 정보를 지워요.</dd></div>
        <div><dt>국외 전송</dt><dd>메일 발송을 위해 내 이름·성공률, 받는 분 이름·이메일이 Resend(미국)로 가요.</dd></div>
        <div><dt>끝</dt><dd>계획을 마치거나 멈추면 받는 분 정보를 바로 지워요. 받은 메일은 받는 분 메일함에 남아요.</dd></div>
        <div><dt>회사</dt><dd>HR은 지지자가 있는지도 알 수 없어요. 하지 않아도 불이익이 없어요.</dd></div>
      </dl>
      <p className="t14 sub">상사나 인사 평가에 관여하는 분은 권하지 않아요.</p>
      <label className="check t14" style={{ paddingTop: 0 }}><input type="checkbox" name="informed" value="1" checked={a} onChange={(e) => setA(e.target.checked)} /><span className="bx" /><span>받는 분께 미리 말씀드렸고, 받는 분은 만 14세 이상이에요.</span></label>
      <label className="check t14" style={{ paddingTop: 0 }}><input type="checkbox" name="agree" value="1" checked={b} onChange={(e) => setB(e.target.checked)} /><span className="bx" /><span>위 내용에 동의해요.</span></label>
      <FieldErr name="agree" /><FieldErr name="email" />
      <div style={{ display: "grid", gap: "var(--s-8)", gridTemplateColumns: "1fr 2fr", marginTop: "var(--s-8)" }}>
        <Link className="btn lg" href="/me/grow/supporter">취소</Link><Submit className="btn primary lg" disabled={!(a && b)}>초대 메일 보내기</Submit>
      </div>
    </AForm>
  );
}

export function SupporterStatusActions({ habitId, on }: { habitId: string; on: boolean }) {
  return (
    <div style={{ display: "flex", gap: "var(--s-8)", flexWrap: "wrap" }}>
      <Link className="btn" href="/me/grow/supporter?edit=1">다른 사람으로 바꾸기</Link>
      {on ? (
        <AForm action={(f) => supporterMailAction(false, f)}><input type="hidden" name="id" value={habitId} /><Submit className="btn text">보내기 멈추기</Submit></AForm>
      ) : <Link className="btn text" href="/me/grow/supporter?view=consent">다시 보내기 설정</Link>}
    </div>
  );
}
