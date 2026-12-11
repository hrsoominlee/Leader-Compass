// 홈 "오늘의 행동" 카드와 그 아래 2순위(이번 주 / 관찰 기록 / 유지 4주). 계획 상태마다 머리 줄·진행 칸·본문만 바뀌는 같은 틀.
import Link from "next/link";
import type { GrowData } from "@/lib/grow-screen";
import { RecordBox } from "./RecordBox";
import { CheckCard } from "./CheckCard";
import * as R from "@/lib/growth-rules";
import { cellOf, goalValue, levelSits, mdw, md } from "@/lib/grow-ui";

type Check = { checkId: string; round: number; newB: string; endedLabel: string; busy: boolean };

export function HomeToday({ g, check, last }: { g: GrowData | null; check: Check | null; last: { newB: string; text: string } | null }) {
  if (!g) {
    return (
      <>
        {check ? <CheckCard {...check} /> : (
          <section className="hero hero-empty" aria-labelledby="e-t">
            <div className="meta t14"><span className="strong">성장 계획</span><span>아직 시작 전</span></div>
            <h1 id="e-t" className="t22">바꿀 행동 하나를 골라 보세요</h1>
            <p className="t14 sit">내 진단과 설문에서 고른 후보가 준비돼 있어요. 3분이면 끝나요.</p>
            <Link className="btn lg wide" href="/me/grow">행동 고르기</Link>
          </section>
        )}
        {(check || last) && (
          <>
            {check && <section className="block" aria-labelledby="nx"><h2 id="nx" className="t18">다음 성장 계획</h2><p className="t16 sub">바꾸고 싶은 행동이 있으면 하나 골라 보세요.</p><Link className="btn lg wide" href="/me/grow">행동 고르기</Link></section>}
            {last && <section className="block list" aria-label="지난 계획"><Link className="list-row" href="/me/grow"><span className="t12 sub">지난 계획</span><span className="t16 strong">{last.newB}</span><span className="t14 sub num">{last.text}</span><i className="chev" /></Link></section>}
          </>
        )}
      </>
    );
  }
  const { h, v, today } = g;
  const st = h.state;
  const obs = st === "OBSERVE";
  const planning = st === "PLAN";
  const maint = st === "MAINTAIN";
  const legacy = st === "LEGACY";
  const scenes = v.observation?.scenes ?? 0;
  const mode = h.mode === "count" ? "count" : "day";
  const lvl = v.plan.level;
  const goalTxt = goalValue(g.goalNow);
  const mw = maint && h.maintDay != null ? R.maintWeekNo(h.maintDay, today) : 0;
  const nextStep = v.steps ? (!h.patternAt ? 3 : !h.planAt ? 4 : 5) : 3;
  const hasCard = !!(v.cards?.blocked || v.cards?.maintenance?.card || v.cards?.levelUp || (v.reward.open));
  const cardLink = v.cards?.blocked ? { t: "2주 동안 목표에 못 미쳤어요", s: "수준을 낮출지, 계기·결과를 고칠지 골라 주세요" }
    : v.cards?.maintenance?.card ? { t: "2주 연속 목표를 채웠어요", s: "유지 단계 시작하기" }
    : v.cards?.levelUp ? { t: "지난주 목표를 채웠어요", s: "다음 수준으로 올릴지 골라 주세요" }
    : v.reward.open ? { t: "보상을 받을 수 있어요", s: "지난주 목표를 채웠어요" } : null;

  return (
    <>
      {check && <CheckCard {...check} />}
      <section className="hero" aria-labelledby="t" id="today">
        <div className="meta t14">
          <span className="strong">{obs ? "관찰 중" : planning ? "계획 세우는 중" : maint ? "유지 단계" : "오늘의 행동"}</span>
          <span className="num">{obs ? `${today}일째 · ${mode === "count" && scenes > 5 ? `장면 ${scenes}건` : `장면 ${scenes}/5건`}` : planning ? "관찰 끝" : maint ? (mw === 0 ? "유지 시작 · 다음 주부터 1주째" : `유지 ${mw}주째 / 4주`) : `${today}일째${legacy ? "" : ` · ${v.week}주차`}`}</span>
        </div>
        {obs && <div className="pips" style={{ gridTemplateColumns: "repeat(5,1fr)" }} role="img" aria-label={`장면 5건 중 ${Math.min(5, scenes)}건`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= scenes ? "on" : ""} />)}</div>}
        {maint && <div className="pips" style={{ gridTemplateColumns: "repeat(4,1fr)" }} role="img" aria-label={`유지 4주 중 ${mw}주째`}>{[1, 2, 3, 4].map((i) => <i key={i} className={i <= mw ? "on" : ""} />)}</div>}
        <h1 id="t" className="t22" style={!obs && !maint ? { marginTop: "var(--s-8)" } : undefined}>{h.newB}</h1>
        {obs && <p className="t14 sit">상황: {h.situation}</p>}
        {!obs && !planning && !legacy && <p className="t14 sit">{maint ? `모든 상황 · 목표 ${goalTxt}` : `연습 수준 ${lvl} · ${levelSits(h, lvl)}`}</p>}
        {planning ? (
          <>
            <Link className="btn lg wide inv" style={{ marginTop: "var(--s-16)" }} href={`/me/grow?step=${nextStep}`}>{nextStep === 3 ? "3 패턴 찾기" : nextStep === 4 ? "4 계획 세우기" : "5 자기 계약"} 이어 하기</Link>
            <p className="t16 strong ask" style={{ marginTop: "var(--s-8)" }}>오늘 그 상황에서 어떻게 하셨나요?</p>
            <RecordBox habitId={h.id} mode={mode} phase="obs" variant="hero" counts={g.cntToday} points={null} />
          </>
        ) : (
          <>
            <p className="t16 strong ask">{obs ? (mode === "count" ? "그 상황이 올 때마다 눌러 주세요" : "오늘 그 상황에서 어떻게 하셨나요?") : mode === "count" ? "그 상황이 올 때마다 눌러 주세요" : legacy ? "오늘은 어땠나요?" : "오늘 이 상황에서 해 보셨나요?"}</p>
            {obs && <p className="t14 sit">바꾸려 하지 말고 있는 그대로 눌러 주세요.</p>}
            <RecordBox habitId={h.id} mode={mode} phase={obs ? "obs" : "run"} variant="hero" counts={g.cntToday} points={v.points.available} legacy={legacy} />
            {obs && <div className="foot-row t14"><span className="sit">어떤 장면이었는지 남겨 두면 패턴이 보여요</span><Link className="lnk strong" href="/me/grow/scene">장면 적기</Link></div>}
          </>
        )}
      </section>

      {hasCard && cardLink && (
        <Link className="opt" href="/me/grow" style={{ marginTop: "var(--s-12)", borderLeft: "4px solid var(--b-700)" }}>
          <span className="t16 strong">{cardLink.t}</span><span className="t14 sub">{cardLink.s}</span><i className="chev" />
        </Link>
      )}

      {(obs || planning) && (
        <section className="block" aria-labelledby="w">
          <div className="row-between"><h2 id="w" className="t18">관찰 기록</h2><Link className="t14 link" href="/me/grow">성장 계획</Link></div>
          <div className="week-cells">
            {Array.from({ length: 7 }, (_, i) => (obs ? Math.min(Math.max(today - 4, 1), 15) : 1) + i).map((d) => { const c = cellOf(g.lg(d), d, today, mode, true); return (
              <div key={d}><div className={c.cls} style={{ borderRadius: "50%" }} role="img" aria-label={`${d}일째 ${c.label}`} /><span className={`t12 num ${d === today ? "strong" : "sub"}`}>{d === today ? "오늘" : `${d}일`}</span></div>
            ); })}
          </div>
          <div className="legend t12 sub"><span><i className="cell round done" />새 행동이 나왔어요</span><span><i className="cell round miss" />예전처럼 했어요</span><span><i className="cell round na" />상황 없었어요</span></div>
          {obs && <p className="t14 sub">7일째가 지나고 장면이 5건 모이면 패턴 찾기가 열려요. 늦어도 {mdw(R.dayStartMs(h.startedAt, R.OBS_MAX_DAYS + 1))}.</p>}
        </section>
      )}

      {!obs && !planning && !maint && !legacy && <WeekBlock g={g} mode={mode} />}
      {maint && v.maint?.result && (
        <section className="block" aria-labelledby="m">
          <div className="row-between"><h2 id="m" className="t18">유지 4주</h2><Link className="t14 link" href="/me/grow?step=8">자세히</Link></div>
          <div className="lv">
            {v.maint.result.weeks.map((w) => {
              const cur = !w.ended && R.weekOf(today) === R.maintWeek(h.maintDay!, w.m);
              return (
                <div key={w.m} className="lv-row" style={{ gridTemplateColumns: "64px 1fr auto" }}>
                  <span className="t14 strong">{w.m}주째</span>
                  <span className="t14 sub num">{w.ended ? (w.judgedDays ? `판정 ${w.judgedDays}일` : "–") : cur ? "이번 주" : "–"}</span>
                  <span className={`t16 num ${w.judgment === "MET" ? "data strong" : "sub"}`} style={{ display: "inline-flex", gap: "var(--s-4)", alignItems: "center" }}>{w.ended && w.judgedDays >= 3 && w.rate != null ? `${w.rate}%` : "–"}{w.judgment === "MET" && <i className="ic s16 i-check" style={{ color: "var(--d-700)" }} aria-label="목표 채움" />}</span>
                </div>
              );
            })}
          </div>
          <p className="t14 sub">유지 단계에는 보상이 2주에 한 번, 기록 알림은 <span style={{ whiteSpace: "nowrap" }}>월·수·금</span>에만 와요.</p>
        </section>
      )}
      {legacy && <Link className="opt" href="/me/grow" style={{ marginTop: "var(--s-12)", borderLeft: "4px solid var(--b-700)" }}><span className="t16 strong">성장 계획이 8단계로 바뀌었어요</span><span className="t14 sub">새 방식으로 이어 할 수 있어요</span><i className="chev" /></Link>}
    </>
  );
}

function WeekBlock({ g, mode }: { g: GrowData; mode: string }) {
  const { v, today } = g;
  const w1 = R.weekFirst(v.week);
  const pr0 = v.progress;
  const pr = { ...pr0, rate: pr0.judgedDays >= 3 ? pr0.rate : null };
  const cnt = pr.goal?.kind === "count";
  const goalV = pr.goal ? pr.goal.value : null;
  return (
    <section className="block" aria-labelledby="w">
      <div className="row-between"><h2 id="w" className="t18">이번 주</h2><Link className="t14 link" href="/me/grow">성장 계획</Link></div>
      <div className="week-cells">
        {Array.from({ length: 7 }, (_, i) => w1 + i).map((d) => { const c = cellOf(g.lg(d), d, today, mode, d < (g.h.runDay ?? 1)); return (
          <div key={d}><div className={c.cls} role="img" aria-label={`${d}일째 ${c.label}`}>{c.text}</div><span className={`t12 num ${d === today ? "strong" : "sub"}`}>{d === today ? "오늘" : d}</span></div>
        ); })}
      </div>
      <div className="legend t12 sub"><span><i className="cell done" />했어요</span><span><i className="cell miss" />못 했어요</span><span><i className="cell na" />상황 없었어요</span><span><i className="cell" />기록 없음</span></div>
      <div className="figs">
        <div><span className={`t28 big num ${(cnt ? true : pr.rate != null) ? "data" : "sub"}`}>{cnt ? pr.done : pr.rate ?? "–"}</span><span className="unit">{cnt ? "번" : pr.rate != null ? "%" : ""}</span><div className="t12 sub">{cnt ? "이번 주 했어요" : <>성공률 <span className="num">{pr.judgedDays >= 3 ? `${pr.done}/${pr.done + pr.miss}` : `판정 ${pr.judgedDays}일`}</span></>}</div></div>
        <div><span className="t28 big num sub">{goalV ?? "–"}</span><span className="unit">{cnt ? "번" : "%"}</span><div className="t12 sub">이번 주 목표</div></div>
      </div>
      <div className="ptsline t14"><span>포인트 <span className="strong num">{v.points.available}점</span></span><span className="sub num">{cnt ? `이번 주 목표까지 ${pr.left ?? 0}번` : `이번 주 ${pr.rate ?? "–"}${pr.rate != null ? "%" : ""} · 목표 ${goalV ?? "–"}%`}</span></div>
    </section>
  );
}
