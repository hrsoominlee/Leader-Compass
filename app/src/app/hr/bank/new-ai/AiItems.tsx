"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { confirmBankQuestionsAction, generateBankItems, type GenState } from "../../actions";
import { dimLabel } from "@/lib/dims";
import { itemCheckLabel } from "@/lib/item-checks";

type Items = NonNullable<NonNullable<GenState>["items"]>;

function Results({ state }: { state: NonNullable<GenState> }) {
  const items = state.items ?? [];
  const [sel, setSel] = useState<string[]>(() => items.filter((i) => i.checks.length === 0).map((i) => i.id));
  const folder = state.folderId ?? "";
  const back = `/hr/bank?folder=${folder}`;
  const goals = [...new Map(items.map((i) => [i.goal, i.goalText])).entries()];
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const group = (g: number): Items => items.filter((i) => i.goal === g);
  return (
    <form action={confirmBankQuestionsAction}>
      <input type="hidden" name="back" value={back} />
      <p className="okbox" style={{ marginTop: "var(--s-24)" }}>문항 {items.length}개를 &lsquo;검토 전&rsquo;으로 문항 은행에 저장했어요. 읽어 보고 쓸 문항을 골라 확인하면 설문에서 고를 수 있어요.</p>
      {goals.map(([g, goalText]) => {
        const list = group(g);
        const passed = list.filter((i) => i.checks.length === 0).length;
        return (
          <section key={g} aria-label={goalText}>
            <div className="grp-h"><h2>{goalText}</h2><span className="sub num">{list.length}개 중 {passed}개 통과</span></div>
            <table className="t">
              <thead><tr><th className="cb"><span className="sr" style={{ position: "absolute", left: -9999 }}>선택</span></th><th>만든 문항</th><th>영역</th><th>문항 점검</th><th className="more"><span className="sr" style={{ position: "absolute", left: -9999 }}>고치기</span></th></tr></thead>
              <tbody>
                {list.map((i) => (
                  <tr key={i.id} className={`${sel.includes(i.id) ? "sel" : ""}${i.checks.length ? " flag" : ""}`}>
                    <td className="cb"><input type="checkbox" name="q" value={i.id} checked={sel.includes(i.id)} onChange={() => toggle(i.id)} aria-label={`선택: ${i.text}`} /></td>
                    <td>{i.text}</td>
                    <td className="src" style={{ whiteSpace: "nowrap" }}>{dimLabel(i.dim)}</td>
                    <td>{i.checks.length === 0 ? <span className="okc"><i className="ic s16 i-check" />통과</span> : <span className="fix" style={{ margin: 0 }}><i className="ic s16 i-alert" />{i.checks.map(itemCheckLabel).join(" · ")}</span>}</td>
                    <td className="more"><Link href={`/hr/bank?folder=${folder}&edit=${i.id}`} aria-label={`고치기: ${i.text}`}><i className="ic s16 i-edit" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      {state.skipped && state.skipped.length > 0 && <SkippedList skipped={state.skipped} />}
      <div className="savebar">
        <span><span className="strong num">{sel.length}개</span> <span className="sub">선택</span></span>
        <span className="fine">고르지 않은 문항은 문항 은행에 &lsquo;검토 전&rsquo;으로 남아요. 점검에 걸린 문항은 고친 뒤 확인하세요.</span>
        <button className="btn primary right" disabled={!sel.length}>사용 가능으로 확인</button>
      </div>
    </form>
  );
}

function SkippedList({ skipped }: { skipped: NonNullable<NonNullable<GenState>["skipped"]> }) {
  return (
    <div className="skipped">
      <h2>만들지 않은 목표</h2>
      <ul style={{ margin: 0, paddingLeft: "var(--s-16)" }}>{skipped.map((s) => <li key={s.goal}><b>{s.goalText}</b> — {s.reason}</li>)}</ul>
    </div>
  );
}

export function AiItems({ folders, ready, hasPrinciples, defaultFolder, maxLines, maxLen }: { folders: { id: string; name: string }[]; ready: boolean; hasPrinciples: boolean; defaultFolder: string; maxLines: number; maxLen: number }) {
  const [state, action, pending] = useActionState(generateBankItems, null);
  const [folder, setFolder] = useState("");
  const done = !!state?.ok;
  return (
    <>
      <div className="stepsbar">
        <span className={done ? "d" : "n"}><b>1</b>측정할 것</span>
        <span className={done ? "n" : ""}><b>2</b>문항 확인</span>
        <span><b>3</b>사용 가능으로 확인</span>
      </div>
      {!ready && <p className="alert" style={{ marginBottom: "var(--s-16)" }}>AI 연결이 설정되지 않아 문항을 만들 수 없어요. 문항 은행에서 &lsquo;문항 추가&rsquo;로 직접 넣어 주세요.</p>}
      {state && !state.ok && state.error && <p className="alert" role="alert" style={{ marginBottom: "var(--s-16)" }}>{state.error}</p>}
      <form className="ask" action={action} aria-label="측정할 것">
        <div>
          <label htmlFor="goals">무엇을 재고 싶으세요?</label>
          <textarea id="goals" name="goals" rows={3} required placeholder={"한 줄에 하나씩 적어 주세요\n예: 팀원 의견을 듣는 회의 운영\n예: 일을 맡길 때 기준을 먼저 말하기"} aria-invalid={!!state?.fieldErrors?.goals} aria-describedby="goals-h" />
          <div className="hintrow" id="goals-h"><span className={state?.fieldErrors?.goals ? "err" : ""}>{state?.fieldErrors?.goals ?? `${maxLines}줄까지, 줄마다 ${maxLen}자 이하. 사람 이름이나 회사 기밀은 적지 마세요.`}</span></div>
        </div>
        <div className="opts">
          <span className="lbl"><label htmlFor="per" style={{ margin: 0, fontWeight: 400 }}>목표마다</label><select id="per" name="per" defaultValue="3">{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}개</option>)}</select></span>
          <label className="chkl" style={{ margin: 0 }}><input type="checkbox" name="open" defaultChecked />주관식 1개 함께 만들기</label>
          {hasPrinciples && <label className="chkl" style={{ margin: 0 }}><input type="checkbox" name="principles" defaultChecked />회사가 바라는 리더상 반영</label>}
          <span className="lbl"><label htmlFor="folder" style={{ margin: 0, fontWeight: 400 }}>저장할 폴더</label>
            <select id="folder" name="folder" value={folder} onChange={(e) => setFolder(e.target.value)}>
              <option value="">새 폴더 ({defaultFolder})</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select></span>
        </div>
        <div className="row"><button className="btn primary" disabled={pending || !ready}><i className="ic s16 i-gen" />{pending ? "문항을 만드는 중이에요" : done ? "다시 만들기" : "문항 만들기"}</button>{pending && <span className="sub" role="status">30초쯤 걸려요.</span>}</div>
      </form>
      {state && !state.ok && state.skipped && state.skipped.length > 0 && <SkippedList skipped={state.skipped} />}
      {state?.ok && state.items && state.items.length > 0 && <Results key={state.items.map((i) => i.id).join()} state={state} />}
      {state?.ok && !(state.items && state.items.length) && (
        <>
          <p className="alert" style={{ marginTop: "var(--s-24)" }}>입력한 목표로는 만든 문항이 없어요. 아래 이유를 보고 목표를 바꿔 주세요.</p>
          {state.skipped && state.skipped.length > 0 && <SkippedList skipped={state.skipped} />}
        </>
      )}
    </>
  );
}
