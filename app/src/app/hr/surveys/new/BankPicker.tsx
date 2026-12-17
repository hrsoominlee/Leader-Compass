"use client";
import { useMemo, useState } from "react";
import { dimLabel } from "@/lib/dims";

type Item = { id: string; text: string; dim: string; open: boolean; status: string; usedIn: number; selectable: boolean; folderId: string | null };
type Data = { folders: { id: string; name: string; questions: Item[] }[]; unfiled: Item[] };

// 문항 은행에서 설문 문항 고르기(시안 survey-pick). 고른 문항은 폴더 순·폴더 안 순으로 설문에 들어간다(서버 규칙). 번호도 그 순서로 보여 준다.
export function BankPicker({ data }: { data: Data }) {
  const [folder, setFolder] = useState("all");
  const [q, setQ] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const groups = useMemo(() => [...data.folders.map((f) => ({ key: f.id, name: f.name, items: f.questions })), ...(data.unfiled.length ? [{ key: "none", name: "분류 안 됨", items: data.unfiled }] : [])], [data]);
  const flat = useMemo(() => groups.flatMap((g) => g.items.map((i) => ({ ...i, folderName: g.name }))), [groups]);
  const total = flat.length;
  const cur = groups.find((g) => g.key === folder);
  const shown = (cur ? cur.items : flat).filter((i) => !q.trim() || i.text.includes(q.trim()));
  const chosen = flat.filter((i) => ids.includes(i.id));
  const add = (list: Item[]) => setIds((s) => [...s, ...list.filter((i) => i.selectable && !s.includes(i.id)).map((i) => i.id)]);
  const has = (id: string) => ids.includes(id);
  const addable = shown.filter((i) => i.selectable && !has(i.id)).length;
  const meta = (i: Item) => `${dimLabel(i.dim)} · ${i.usedIn ? `설문 ${i.usedIn}개에서 사용` : "쓰인 적 없음"}`;

  return (
    <div className="pick">
      {chosen.map((c) => <input key={c.id} type="hidden" name="bankq" value={c.id} />)}
      <nav aria-label="문항 은행 폴더">
        <div className="colh"><span className="strong">문항 은행</span></div>
        <button type="button" className={`fd${folder === "all" ? " on" : ""}`} onClick={() => setFolder("all")} aria-pressed={folder === "all"}>모든 문항<span className="n">{total}</span></button>
        {groups.map((g) => <button type="button" key={g.key} className={`fd${folder === g.key ? " on" : ""}`} onClick={() => setFolder(g.key)} aria-pressed={folder === g.key}>{g.name}<span className="n">{g.items.length}</span></button>)}
        <p className="fine" style={{ marginTop: "var(--s-16)" }}>검토 전 AI 문항은 고를 수 없어요. 문항 은행에서 확인하면 고를 수 있어요.</p>
      </nav>
      <section aria-labelledby="av">
        <div className="colh"><span id="av" className="strong">{cur ? cur.name : "모든 문항"}</span><span className="sub">문항 {shown.length}개</span></div>
        <div className="row" style={{ gap: "var(--s-8)", marginBottom: "var(--s-8)" }}>
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이 목록에서 문구 찾기" aria-label="문구 찾기" onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
          <button type="button" className="btn gh sm" disabled={!addable} onClick={() => add(shown)} style={{ whiteSpace: "nowrap" }}>{cur ? "이 폴더 전부 넣기" : "보이는 문항 전부 넣기"}</button>
        </div>
        {shown.length === 0 && <p className="sub" style={{ padding: "var(--s-24) 0" }}>{q ? "찾는 문구가 없어요." : "이 폴더에 문항이 없어요."}</p>}
        {shown.map((i) => (
          <div key={i.id} className={`pitem${has(i.id) ? " in" : ""}${!i.selectable ? " off" : ""}`}>
            <div>{i.text}<div className="pm">{i.selectable ? meta(i) : <>{dimLabel(i.dim)} · <span className="tag">검토 전</span></>}</div></div>
            {!i.selectable ? <span className="small sub">고를 수 없어요</span>
              : has(i.id) ? <span className="row small"><i className="ic s16 i-check" />넣음</span>
              : <button type="button" className="btn gh sm" onClick={() => add([i])}><i className="ic s16 i-plus" />넣기</button>}
          </div>
        ))}
      </section>
      <section className="chosen" aria-labelledby="cs">
        <div className="colh"><span id="cs" className="strong">이 설문의 문항</span><span className="num sub"><b style={{ color: "var(--n-900)" }}>{chosen.length}</b>개</span></div>
        {chosen.map((c, n) => (
          <div key={c.id} className="ch"><span className="o">{n + 1}</span>
            <div>{c.text}<div className="fine" style={{ marginTop: "var(--s-4)" }}>{c.folderName} · {dimLabel(c.dim)}</div></div>
            <button type="button" className="btn ghost sm" aria-label={`빼기: ${c.text}`} onClick={() => setIds((s) => s.filter((x) => x !== c.id))}><i className="ic s16 i-x" /></button></div>
        ))}
        {chosen.length === 0 && <div className="slot">왼쪽에서 문항을 넣어 주세요</div>}
        <p className="fine" style={{ marginTop: "var(--s-16)" }}>설문에는 폴더 순서대로 들어가요. 만든 뒤에도 문항을 고치거나 더할 수 있어요.</p>
        <button className="btn primary full" style={{ marginTop: "var(--s-16)" }} disabled={!chosen.length}>이 문항으로 시작{chosen.length ? ` (${chosen.length}개)` : ""}</button>
      </section>
    </div>
  );
}
