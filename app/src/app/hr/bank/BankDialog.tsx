"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { deleteBankQuestionsAction, saveBankQuestion } from "../actions";
import { itemCheckLabel } from "@/lib/item-checks";

type Q = { id: string; text: string; dim: string; folderId: string; usedIn: number; origin: string; status: string; goal: string; checks: string[] };

export function BankDialog({ back, folders, q, defaultFolder = "", dims, max }: { dims: { value: string; label: string }[]; max: number; back: string; folders: { id: string; name: string }[]; q?: Q; defaultFolder?: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveBankQuestion, null);
  const [text, setText] = useState(q?.text ?? "");
  const [dim, setDim] = useState(q?.dim ?? "");
  const [folder, setFolder] = useState(q?.folderId ?? defaultFolder);
  const [ack, setAck] = useState(false);
  const err = state?.errors ?? {};
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") router.push(back); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [router, back]);
  const len = text.replace(/\s+/g, " ").trim().length;
  const used = q?.usedIn ?? 0;

  return (
    <>
      <Link className="scrim" href={back} aria-label="닫기" tabIndex={-1} />
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
        <div className="dh"><h2 id="dlg-t" className="t18">{q ? "문항 고치기" : "문항 추가"}</h2><Link className="btn ghost sm" href={back} aria-label="닫기"><i className="ic s20 i-x" /></Link></div>
        <form id="save" action={action}>
          <input type="hidden" name="back" value={back} />
          {q && <input type="hidden" name="id" value={q.id} />}
          <div className="db">
            {err.form && <p className="alert">{err.form}</p>}
            <div>
              <label htmlFor="qt">문항</label>
              <textarea id="qt" name="text" rows={2} value={text} onChange={(e) => setText(e.target.value)} autoFocus aria-invalid={!!err.text} aria-describedby="qt-h" />
              <div className="hintrow" id="qt-h"><span className={err.text ? "err" : ""}>{err.text ?? "팀원이 리더를 떠올리며 답할 문장으로 써 주세요."}</span><span className="num">{len} / {max}자</span></div>
            </div>
            <div className="g2">
              <div>
                <label htmlFor="qd">영역</label>
                <select id="qd" name="dim" value={dim} onChange={(e) => setDim(e.target.value)} aria-invalid={!!err.dim}>
                  <option value="">영역을 골라 주세요</option>
                  {dims.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {err.dim && <div className="hintrow"><span className="err">{err.dim}</span></div>}
              </div>
              <div>
                <label htmlFor="qf">폴더</label>
                <select id="qf" name="folder" value={folder} onChange={(e) => setFolder(e.target.value)}>
                  <option value="">분류 안 됨</option>
                  {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                {err.folder && <div className="hintrow"><span className="err">{err.folder}</span></div>}
              </div>
            </div>
            {q && (
              <div>
                <span className="lb strong" style={{ display: "block", marginBottom: "var(--s-8)" }}>문항 점검 <span className="sub" style={{ fontWeight: 400 }}>{q.checks.length ? `확인할 것 ${q.checks.length}개 · 저장된 문구 기준` : "걸린 원칙 없음"}</span></span>
                {q.checks.length > 0 && <div className="checks">{q.checks.map((c) => <span key={c}><i className="ic s16 i-alert" />{itemCheckLabel(c)}</span>)}</div>}
                {q.goal && <p className="hint">측정 목표: {q.goal}</p>}
                {q.status === "REVIEW" && <p className="hint">AI가 만든 검토 전 문항이에요. 목록에서 &lsquo;사용 가능으로 확인&rsquo;을 누르면 설문에 고를 수 있어요.</p>}
              </div>
            )}
            {used > 0 && <p className="rule-line"><i className="ic s16 i-alert" />설문 {used}개에서 쓴 문항이에요. 고쳐도 이미 만든 설문은 바뀌지 않아요.</p>}
          </div>
        </form>
        {q && (
          <form id="del" action={deleteBankQuestionsAction}>
            <input type="hidden" name="back" value={back} /><input type="hidden" name="q" value={q.id} />
            {used > 0 && ack && <input type="hidden" name="confirm" value="on" />}
          </form>
        )}
        <div className="df">
          {q ? (
            <div className="row" style={{ gap: "var(--s-12)", flexWrap: "wrap" }}>
              <button className="btn ghost danger" form="del" disabled={used > 0 && !ack}><i className="ic s16 i-trash" />삭제</button>
              {used > 0 && <label className="chkl" style={{ margin: 0 }}><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />지워도 이미 만든 설문은 바뀌지 않는 것을 확인했어요</label>}
            </div>
          ) : <span />}
          <div className="row"><Link className="btn gh" href={back}>취소</Link><button className="btn primary" form="save" disabled={pending}>{pending ? "저장 중" : "저장"}</button></div>
        </div>
      </div>
    </>
  );
}
