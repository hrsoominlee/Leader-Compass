import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { leaderProfile } from "@/lib/profile";
import { HABITS } from "@/lib/habits";
import { DIM_KEYS } from "@/lib/dims";
import { logHabit, startHabit, stopHabit } from "../actions";
import { LogButtons, LOG_LABEL } from "@/components/LogButtons";
import { dayStatus, planDay } from "@/lib/growth-rules";

export default async function Grow() {
  const u = await requireLeader();
  const h = await db.habit.findFirst({ where: { orgId: u.orgId, leaderId: u.id, active: true }, include: { logs: { orderBy: { day: "asc" } } } });
  if (!h) {
    const p = await leaderProfile(u.id);
    const order = p.dev.length ? [...p.dev.map((d) => d.dim), ...DIM_KEYS.filter((d) => !p.dev.some((x) => x.dim === d))] : DIM_KEYS;
    const cands = order.flatMap((d) => HABITS[d].map((x) => ({ ...x, dim: d }))).slice(0, 4);
    return (
      <>
        <h1>성장 계획</h1>
        <p className="sub" style={{ margin: "6px 0 12px" }}>90일 동안 바꿀 행동 하나를 고르세요. {p.empty ? "결과가 들어오면 내 개발 영역에 맞춰 순서가 바뀝니다." : "내 개발 영역 순서로 골랐어요."}</p>
        {cands.map((c, i) => (
          <form key={i} action={startHabit} className="card">
            <input type="hidden" name="old" value={c.old} /><input type="hidden" name="nw" value={c.nw} /><input type="hidden" name="metric" value={c.metric} />
            <p className="mute" style={{ textDecoration: "line-through" }}>{c.old}</p>
            <h3 style={{ margin: "4px 0 8px" }}>→ {c.nw}</h3>
            {i === 0 && !p.empty && <span className="chip">추천</span>}
            <button className="btn gh sm" style={{ marginTop: 10, display: "flex" }}>이 행동으로 시작</button>
          </form>
        ))}
      </>
    );
  }
  // 임시(새 화면 전): 날짜는 새 규칙(한국 날짜), 기록은 했어요·못 했어요 수에서 한 글자 상태로 바꿔 보여 준다.
  const day = planDay(h.startedAt, Date.now(), h.state === "LEGACY");
  const today = h.logs.find((l) => l.day === day);
  const todayS = dayStatus(today);
  const recent = h.logs.filter((l) => l.day > day - 7 && l.done + l.miss > 0);
  const rate = recent.length ? Math.round((recent.reduce((a, l) => a + l.done, 0) / recent.reduce((a, l) => a + l.done + l.miss, 0)) * 100) : null;
  return (
    <>
      <h1>성장 계획</h1>
      <div className="card" style={{ marginTop: 12 }}>
        <span className="chip">{Math.min(day, 90)}일째 / 90일</span>
        <p className="mute" style={{ marginTop: 8, textDecoration: "line-through" }}>{h.oldB}</p>
        <h3>→ {h.newB}</h3>
        <p className="mute">기록 기준: {h.metric}</p>
      </div>
      <div className="card">
        <h3>오늘 어땠나요?</h3>
        {todayS && <p className="okbox" style={{ marginBottom: 10 }}>오늘 기록: {LOG_LABEL[todayS]}</p>}
        <form action={logHabit} className="stack">
          <input type="hidden" name="id" value={h.id} />
          <textarea name="note" rows={2} placeholder="어떤 장면이었는지 한 줄 (선택)" defaultValue={today?.note} />
          <LogButtons today={todayS} />
        </form>
      </div>
      <div className="card">
        <h3>최근 7일 {rate != null && <span className="chip">성공률 {rate}%</span>}</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6 }}>
          {Array.from({ length: 7 }, (_, i) => day - 6 + i).map((d) => {
            const l = h.logs.find((x) => x.day === d);
            const st = dayStatus(l);
            const bg = !st ? "#EEF0F3" : st === "s" ? "var(--g2)" : st === "f" ? "#E8590C" : "#CDD3DB";
            return <div key={d} title={`${d}일째`} style={{ height: 34, borderRadius: 8, background: d < 1 ? "transparent" : bg }} />;
          })}
        </div>
        <p className="mute" style={{ marginTop: 8 }}>초록: 했어요 · 주황: 못 했어요 · 회색: 상황 없음</p>
      </div>
      {/* 바꾸기는 되돌릴 수 없으니 화면 안에서 한 번 더 묻는다. 보조 링크로 맨 아래에 둔다. */}
      <details className="confirm" id="change-habit">
        <summary className="linkbtn">다른 행동으로 바꾸기</summary>
        <form action={stopHabit} className="box">
          <input type="hidden" name="id" value={h.id} />
          <p>지금 행동({Math.min(day, 90)}일째, 기록 {h.logs.length}일)을 끝내고 새 행동을 고를까요? 지난 기록은 지워지지 않습니다.</p>
          <div className="row" style={{ justifyContent: "flex-start", gap: 8 }}>
            <button className="btn gh">행동 바꾸기</button>
            <a className="btn" href="/me/grow">계속하기</a>
          </div>
        </form>
      </details>
    </>
  );
}
