"use client";
import Link from "next/link";
import { useState } from "react";
import { addBankToSurvey, confirmBankQuestionsAction, deleteBankQuestionsAction, moveBankQuestionsAction } from "../actions";
import { dimLabel } from "@/lib/dims";
import { itemCheckLabel } from "@/lib/item-checks";

export type Row = { id: string; text: string; dim: string; origin: string; status: string; usedIn: number; date: string; checks: string[]; editHref: string };
type Menu = null | "move" | "survey" | "delete";
// 서버 동작 버튼의 name/value는 보내지지 않는 경우가 있어, 숨은 칸에 값을 넣고 보낸다.
const setField = (e: React.MouseEvent<HTMLButtonElement>, name: string, value: string) => { const el = e.currentTarget.form?.elements.namedItem(name); if (el instanceof HTMLInputElement) el.value = value; };
const ORIGIN = { SEED: "기본 문항", HR: "HR 작성", AI: "AI 생성" } as Record<string, string>;

export function BankTable({ rows, folders, drafts, back, q, folder }: { rows: Row[]; folders: { id: string; name: string; count: number }[]; drafts: { id: string; title: string }[]; back: string; q: string; folder: string }) {
  const [sel, setSel] = useState<string[]>([]);
  const [menu, setMenu] = useState<Menu>(null);
  const chosen = rows.filter((r) => sel.includes(r.id));
  const n = chosen.length;
  const used = chosen.filter((r) => r.usedIn > 0).length;
  const review = chosen.filter((r) => r.status === "REVIEW").length;
  const all = rows.length > 0 && n === rows.length;
  const toggle = (id: string) => { setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); setMenu(null); };
  const open = (m: Menu) => setMenu((c) => (c === m ? null : m));

  return (
    <>
      {n === 0 && (
        <div className="tools">
          <form className="find2" method="get" action="/hr/bank" role="search">
            {folder && <input type="hidden" name="folder" value={folder} />}
            <input type="text" name="q" defaultValue={q} placeholder="문구로 찾기" aria-label="문항 문구 검색" />
            <button className="btn gh">찾기</button>
          </form>
          {q && <Link className="btn ghost sm" href={folder ? `/hr/bank?folder=${folder}` : "/hr/bank"}>검색 지우기</Link>}
        </div>
      )}
      <form>
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="folder" defaultValue="" />
        <input type="hidden" name="id" defaultValue="" />
        {chosen.map((r) => <input key={r.id} type="hidden" name="bankq" value={r.id} />)}
        {n > 0 && (
          <div className="tools">
            <div className="selbar" role="toolbar" aria-label={`선택한 문항 ${n}개`}>
              <span className="strong num">{n}개 선택</span><span className="sp" />
              {review > 0 && <button className="btn gh sm" formAction={confirmBankQuestionsAction}><i className="ic s16 i-check" />사용 가능으로 확인</button>}
              <span className="mwrap">
                <button type="button" className="btn gh sm" aria-expanded={menu === "move"} onClick={() => open("move")}><i className="ic s16 i-move" />폴더로 옮기기</button>
                {menu === "move" && (
                  <div className="menu" role="menu" aria-label="옮길 폴더">
                    <div className="mi plain small sub">{n}개 문항을 옮길 폴더</div>
                    {folders.map((f) => <button key={f.id} role="menuitem" className="mi" onClick={(e) => setField(e, "folder", f.id)} formAction={moveBankQuestionsAction}><i className="ic s16 i-folder" />{f.name}<span className="n">{f.count}</span></button>)}
                    <hr /><button role="menuitem" className="mi" onClick={(e) => setField(e, "folder", "")} formAction={moveBankQuestionsAction}><i className="ic s16 i-folder" />분류 안 됨</button>
                  </div>
                )}
              </span>
              <span className="mwrap">
                <button type="button" className="btn gh sm" aria-expanded={menu === "survey"} onClick={() => open("survey")}><i className="ic s16 i-survey" />설문에 넣기</button>
                {menu === "survey" && (
                  <div className="menu" role="menu" aria-label="넣을 설문">
                    <div className="mi plain small sub">준비 중인 설문에 넣어요</div>
                    {drafts.length === 0 && <div className="mi plain">준비 중인 설문이 없어요.</div>}
                    {drafts.map((d) => <button key={d.id} role="menuitem" className="mi" onClick={(e) => setField(e, "id", d.id)} formAction={addBankToSurvey}><i className="ic s16 i-survey" />{d.title}</button>)}
                    <hr /><Link className="mi" href="/hr/surveys/new?source=HR" style={{ color: "var(--b-700)" }}><i className="ic s16 i-plus" />새 설문 만들어 넣기</Link>
                  </div>
                )}
              </span>
              <span className="mwrap">
                <button type="button" className="btn gh sm" aria-expanded={menu === "delete"} onClick={() => open("delete")}><i className="ic s16 i-trash" />삭제</button>
                {menu === "delete" && (
                  <div className="menu" role="group" aria-label="삭제 확인">
                    <div className="conf">
                      <span>{n}개 문항을 지울까요?</span>
                      {used > 0 && <label className="chkl" style={{ margin: 0 }}><input type="checkbox" name="confirm" required />설문에 쓴 문항 {used}개가 있어요. 지워도 이미 만든 설문은 바뀌지 않는 것을 확인했어요.</label>}
                      <button className="btn sm danger solid" formAction={deleteBankQuestionsAction}>{n}개 지우기</button>
                    </div>
                  </div>
                )}
              </span>
              <button type="button" className="btn gh ghost sm" onClick={() => { setSel([]); setMenu(null); }}>선택 해제</button>
            </div>
          </div>
        )}
        <table className="t">
          <thead><tr>
            <th className="cb"><input type="checkbox" aria-label="이 목록 전체 선택" checked={all} ref={(el) => { if (el) el.indeterminate = n > 0 && !all; }} onChange={() => { setSel(all ? [] : rows.map((r) => r.id)); setMenu(null); }} disabled={!rows.length} /></th>
            <th>문항</th><th>영역</th><th>출처</th><th className="r">쓴 설문</th><th className="r">고친 날</th><th className="more"><span className="sr" style={{ position: "absolute", left: -9999 }}>고치기</span></th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="empty">{q ? `'${q}'가 들어간 문항이 없어요.` : "이 폴더에 문항이 없어요. 문항 추가나 AI로 문항 만들기로 채워 보세요."}</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={sel.includes(r.id) ? "sel" : ""}>
                <td className="cb"><input type="checkbox" name="q" value={r.id} checked={sel.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`선택: ${r.text}`} /></td>
                <td className="qtext">{r.text}{r.status === "REVIEW" && <span className="tag ink">검토 전</span>}
                  {r.status === "REVIEW" && r.checks.length > 0 && <div className="chk-row">{r.checks.map((c) => <span key={c}>{itemCheckLabel(c)}</span>)}</div>}</td>
                <td>{dimLabel(r.dim)}</td>
                <td className="src">{ORIGIN[r.origin] ?? r.origin}</td>
                <td className={`r used${r.usedIn ? "" : " dim"}`}>{r.usedIn || "–"}</td>
                <td className="r num">{r.date}</td>
                <td className="more"><Link href={r.editHref} aria-label={`고치기: ${r.text}`}><i className="ic s16 i-edit" /></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </form>
      <div className="tfoot"><span>{n ? `${rows.length}개 중 ${n}개 선택` : `문항 ${rows.length}개`}</span><span className="fine">쓴 설문이 있는 문항을 고쳐도 이미 만든 설문은 바뀌지 않아요</span></div>
    </>
  );
}
