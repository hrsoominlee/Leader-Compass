"use client";
// S4 보상 메뉴(점수 + 보상 + 종류 선택) + 예시에서 담기 두 묶음. 업무와 엮인 예시는 쓰지 않는다. 종류를 고르지 않아도 저장된다.
import { useState } from "react";

export type RewardRow = { points: number; label: string; kind?: string | null };
const KIND: Record<string, string> = { GIFT: "선물", ENJOY: "즐기는 일" };
const EX = [
  { name: "나에게 주는 작은 선물", kind: "GIFT", items: ["좋아하는 원두 한 봉", "맛집에서 점심", "사고 싶던 책"] },
  { name: "목표를 채운 뒤로 미뤄 둔 즐거움", kind: "ENJOY", items: ["보고 싶던 드라마 몰아 보기", "주말 골프·운동", "취미 시간"] },
];

export function RewardEditor({ init }: { init: RewardRow[] }) {
  const [m, setM] = useState<RewardRow[]>(init);
  const [open, setOpen] = useState<number | null>(null);
  const upd = (i: number, r: Partial<RewardRow>) => setM(m.map((x, j) => (j === i ? { ...x, ...r } : x)));
  const add = (r: RewardRow) => { setM([...m, r]); setOpen(m.length); };
  return (
    <div>
      <input type="hidden" name="rewardMenu" value={JSON.stringify(m.map((r) => (r.kind ? r : { points: r.points, label: r.label })))} />
      <div className="lv" aria-label="내 보상 메뉴">
        {m.length === 0 && <p className="t14 sub" style={{ padding: "var(--s-16) 0" }}>아직 보상이 없어요. 아래 예시를 담거나 직접 적어 보세요.</p>}
        {m.map((r, i) => {
          const edit = open === i;
          return (
            <div key={i} className={`lv-row rw${edit ? " edit" : ""}`}>
              <button type="button" aria-expanded={edit} aria-label={`${r.label || "새 보상"} ${r.points}점 고치기`} onClick={() => setOpen(edit ? null : i)}
                style={{ gridColumn: "1 / span 2", display: "grid", gridTemplateColumns: "1fr auto", gap: "var(--s-4) var(--s-12)", alignItems: "center", background: "none", border: 0, padding: 0, font: "inherit", textAlign: "left", cursor: "pointer", color: "inherit", minHeight: "var(--touch)" }}>
                <span className="t16 strong">{r.label || "새 보상"}</span><span className="val" style={{ color: edit ? "var(--b-700)" : undefined }}>{r.points}점</span>
                {!edit && <span className="t14 sub" style={{ gridColumn: "1 / span 2" }}>{r.kind ? KIND[r.kind] : "종류 안 고름"}</span>}
              </button>
              {edit && (
                <div className="editbox">
                  <div className="field"><label htmlFor={`rw-l${i}`}>보상</label><input id={`rw-l${i}`} className="inp" value={r.label} maxLength={60} onChange={(e) => upd(i, { label: e.target.value })} /></div>
                  <div className="field"><span className="lb">점수</span>
                    <div className="stepper"><button type="button" aria-label="1점 낮추기" disabled={r.points <= 1} onClick={() => upd(i, { points: r.points - 1 })}>−</button><span className="v" role="status">{r.points}점</span><button type="button" aria-label="1점 올리기" disabled={r.points >= 200} onClick={() => upd(i, { points: r.points + 1 })}>+</button></div></div>
                  <div className="field"><span className="lb">종류 <span className="opt-l">선택</span></span>
                    <div className="kind t14" role="radiogroup" aria-label="종류">
                      {Object.entries(KIND).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={r.kind === k} className={r.kind === k ? "on" : ""} onClick={() => upd(i, { kind: r.kind === k ? null : k })}>{l}</button>)}
                    </div></div>
                  <div className="rw-acts"><button type="button" className="btn text" onClick={() => { setM(m.filter((_, j) => j !== i)); setOpen(null); }}>지우기</button><button type="button" className="btn" onClick={() => setOpen(null)}>닫기</button></div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <section className="ex" aria-labelledby="ex">
        <h3 id="ex" className="t14 strong">예시에서 담기</h3>
        {EX.map((g) => (
          <div className="exg" key={g.name}><span className="t12 sub">{g.name}</span>
            <div className="exl">{g.items.map((t) => m.some((x) => x.label === t)
              ? <span key={t} className="exchip in" aria-disabled="true"><i className="ic s16 i-check" />{t}</span>
              : <button key={t} type="button" className="exchip" onClick={() => add({ points: 5, label: t, kind: g.kind })}>{t}</button>)}</div></div>
        ))}
        <button type="button" className="btn lg wide" onClick={() => add({ points: 5, label: "", kind: null })}>직접 적어 추가</button>
      </section>
      {m.length === 1 && m[0].points >= 50 && <p className="t14 sub" style={{ marginTop: "var(--s-8)" }}>더 작은 보상을 하나 더 두면 좋아요.</p>}
    </div>
  );
}
