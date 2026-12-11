// 성장 계획 단계 본문(서버 컴포넌트). 입력이 있는 부분은 components/lc의 클라이언트 폼으로 넘긴다.
import Link from "next/link";
import type { GrowData } from "@/lib/grow-screen";
import * as R from "@/lib/growth-rules";
import { cellOf, goalValue, levelSits, md, mdw } from "@/lib/grow-ui";
import { RecordBox } from "@/components/lc/RecordBox";
import { PatternForm } from "@/components/lc/PatternForm";
import { PlanForm } from "@/components/lc/PlanForm";
import { ContractForm } from "@/components/lc/ContractForm";
import { LevelUpCard, BlockedCard, MaintCard } from "@/components/lc/CardActions";
import { GoalsSheet } from "@/components/lc/GoalsEditor";
import { RewardSheet } from "@/components/lc/RewardSheet";
import { RelapseForm, MaintPlanForm, MaintActions } from "@/components/lc/StepForms";

const check = <i className="ic s16 i-check" />;
const sitsOf = (g: GrowData) => [levelSits(g.h, 1), levelSits(g.h, 2), "모든 상황"];
type SupView = { name: string; role: string; hasEmail: boolean; mailOn: boolean; status: string; lastFailed: boolean } | null;
type Abc = Awaited<ReturnType<typeof import("@/lib/growth").abcList>>;

/* ───────── 잠긴 단계 ───────── */
export function LockedStep({ g, view }: { g: GrowData; view: number }) {
  const { h, v, today } = g;
  const sc = v.observation?.scenes ?? R.scenes(g.inp.logs);
  const late = mdw(R.dayStartMs(h.startedAt, R.OBS_MAX_DAYS + 1));
  const T: Record<number, [string, string]> = {
    3: [today < R.OBS_MIN_DAYS ? `관찰 7일째가 지나고 장면이 5건 모이면 열립니다 · 지금 ${sc}건` : `장면이 5건 모이면 열립니다 · 지금 ${sc}건`, `늦어도 ${late}에 열립니다.`],
    4: ["패턴을 확정하면 열립니다", "계기, 행동, 결과 중 무엇을 바꿀지 정하고 보상을 정해요."],
    5: ["계획을 마치면 열립니다", "정한 계획을 글로 적고 나에게 약속해요."],
    6: ["계약서에서 '이대로 시작하기'를 누르면 열립니다", "매일 기록하고, 했어요마다 점수를 모아요."],
    7: ["계약서에서 '이대로 시작하기'를 누르면 열립니다", "무너지기 쉬운 상황과 그때 할 행동을 미리 정해요."],
    8: ["연습 수준 3에서 2주 연속 목표를 채우면 열립니다", "유지 단계 4주를 거쳐 마쳐요."],
  };
  const [t, s] = T[view] ?? ["아직 열리지 않았어요", ""];
  const now = v.steps!.now;
  return (
    <section style={{ display: "grid", gap: "var(--s-12)", justifyItems: "start", marginTop: "var(--s-48)" }}>
      <i className="ic i-lock" style={{ width: 32, height: 32 }} />
      <h1 className="t22">{t}</h1><p className="t16 sub">{s}</p>
      <Link className="btn lg" href={`/me/grow?step=${now}`}>{now}단계로 돌아가기</Link>
    </section>
  );
}

/* ───────── 1단계 ───────── */
export function Step1({ g }: { g: GrowData }) {
  const { h } = g;
  return (
    <section className="block" aria-labelledby="s1">
      <div className="row-between"><h2 id="s1" className="t18">정한 목표</h2><Link className="t14 link" href="/me/grow/goal">고치기</Link></div>
      <dl className="dlist t14" style={{ borderTop: "var(--line)" }}>
        <div><dt>상황</dt><dd>{h.situation}</dd></div><div><dt>새 행동</dt><dd className="t16 strong">{h.newB}</dd></div>
        <div><dt>예전 행동</dt><dd>{h.oldB}</dd></div><div><dt>기록 기준</dt><dd>{h.metric}</dd></div>
        <div><dt>기록 방식</dt><dd>{h.mode === "count" ? "하루 여러 번 · 올 때마다 +1" : "하루 한 번 이하"}<br /><span className="sub">시작한 뒤에는 바꿀 수 없어요.</span></dd></div>
        {g.v.plan.cueTimes.length > 0 && <div><dt>상황 시각</dt><dd className="num">{g.v.plan.cueTimes.map((c) => `${"일월화수목금토"[c.dow]} ${c.time}`).join(" · ")}</dd></div>}
      </dl>
    </section>
  );
}

/* ───────── 2단계 ───────── */
export function Step2({ g }: { g: GrowData }) {
  const { h, v, today } = g;
  const mode = h.mode === "count" ? "count" : "day";
  const o = v.observation;
  const sc = o?.scenes ?? 0;
  const ended = h.obsEndDay != null;
  const dayOk = today >= R.OBS_MIN_DAYS, scOk = sc >= R.OBS_MIN_SCENES;
  const late = mdw(R.dayStartMs(h.startedAt, R.OBS_MAX_DAYS + 1)), d7 = mdw(R.dayStartMs(h.startedAt, R.OBS_MIN_DAYS));
  const note = scOk && !dayOk ? <>장면은 다 모였어요. <span className="strong num" style={{ whiteSpace: "nowrap" }}>{d7}</span>까지 기록하면 다음 날 패턴 찾기가 열려요.</>
    : dayOk && !scOk ? <>장면이 {R.OBS_MIN_SCENES - sc}건 더 모이면 다음 날 열려요. 늦어도 <span className="strong num" style={{ whiteSpace: "nowrap" }}>{late}</span>.</>
    : <>두 가지가 모두 차면 다음 날 열려요. 장면이 적어도 <span className="strong num" style={{ whiteSpace: "nowrap" }}>{late}</span>에는 열려요.</>;
  const pct = (Math.min(today, 21) - 1) / 20 * 100;
  return (
    <>
      <section className="today" aria-labelledby="q">
        <h2 id="q" className="t18">{mode === "count" ? "그 상황이 올 때마다 눌러 주세요" : "오늘 그 상황에서 어떻게 하셨나요?"}</h2>
        {mode === "day" && <p className="t14 sub">바꾸려 하지 말고, 장면이 끝난 직후에 눌러 주세요.</p>}
        <RecordBox habitId={h.id} mode={mode} phase="obs" variant="light" counts={g.cntToday} ydayCounts={g.cntYday} ydayLabel={today > 1 ? `어제 ${md(g.ydayAt)}` : undefined} points={null} />
      </section>
      {ended ? (
        <section className="block" aria-labelledby="o">
          <h2 id="o" className="t18">관찰 정리</h2>
          <p className="t14 sub num">관찰 {o?.end}일 · 장면 {o?.scenes}건 · 새 행동 {(o as { done?: number } | null)?.done ?? 0}번 / 예전처럼 {(o as { miss?: number } | null)?.miss ?? 0}번</p>
          <div className="figs"><div><span className={`t28 big num ${h.baseline != null ? "data" : "sub"}`}>{h.baseline ?? "–"}</span>{h.baseline != null && <span className="unit">%</span>}<div className="t12 sub">{h.baseline != null ? "관찰 때 새 행동 비율" : "기준선 없음 · 관찰 기간에 그 상황이 기록되지 않았어요"}</div></div></div>
          {o?.few && <p className="note t14" role="status"><i className="ic s20 i-alert" /><span>관찰 장면 {o.scenes}건으로 패턴을 찾습니다. 기록이 적으면 패턴이 흐릴 수 있어요.</span></p>}
        </section>
      ) : (
        <section className="block" aria-labelledby="o">
          <div className="row-between"><h2 id="o" className="t18">패턴 찾기가 열리는 때</h2></div>
          <div className="obs">
            <div>
              <div className="cond t14"><span className="strong">관찰 7일 이상</span><span className={`num ${dayOk ? "okmark" : "sub"}`}>{dayOk ? <>{check}채움</> : `${today}일째 / 7일`}</span></div>
              <div className="daytrack" role="img" aria-label={`관찰 ${today}일째, 최소 7일, 최대 21일`}><span className="tr" /><span className="fl" style={{ width: `${pct}%` }} /><span className="mk" style={{ left: `${6 / 20 * 100}%` }} /><span className="nowd" style={{ left: `${pct}%` }} /></div>
              <div className="daylab t12 sub num"><span style={{ left: 0 }}>1일</span><span style={{ left: `${6 / 20 * 100}%`, transform: "translateX(-50%)" }}>7일</span><span style={{ right: 0 }}>21일 · 늦어도 여기서 끝</span></div>
            </div>
            <div>
              <div className="cond t14"><span className="strong">장면 5건</span><span className={`num ${scOk ? "okmark" : "sub"}`}>{scOk ? <>{check}{sc}건 모임</> : `${sc}건 / 5건`}</span></div>
              <div className="scenes" role="img" aria-label={`장면 ${sc}건`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= sc ? "on" : ""} />)}</div>
            </div>
            <p className="t14">{note}</p>
          </div>
        </section>
      )}
      <section className="block list" aria-label="더 보기">
        <Link className="list-row" href="/me/grow/scene"><span className="t16 strong">내 장면 기록 <span className="sub num" style={{ fontWeight: 400 }}>{v.abcCount}건</span></span><span className="t14 sub">계기, 한 행동, 바로 생긴 일</span><i className="chev" /></Link>
        <Link className="list-row" href="/me/grow/scene?new=1"><span className="t16 strong">장면 적기</span><span className="t14 sub">1분이면 돼요</span><i className="chev" /></Link>
      </section>
    </>
  );
}

/* ───────── 3단계 ───────── */
export function Step3({ g, abc }: { g: GrowData; abc: Abc | null }) {
  const { h, v } = g;
  const pat = abc?.pattern;
  const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  const opts = { a: uniq((abc?.rows ?? []).map((r) => r.a)), b: uniq((abc?.rows ?? []).map((r) => r.b)), c: uniq((abc?.rows ?? []).map((r) => r.c)) };
  const label = { a: "계기(A)", b: "행동(B)", c: "바로 생긴 일(C)" } as const;
  return (
    <>
      {v.observation?.few && <p className="note t14" role="status" style={{ marginTop: "var(--s-16)" }}><i className="ic s20 i-alert" /><span>관찰 장면 {v.observation.scenes}건으로 패턴을 찾습니다. 기록이 적으면 패턴이 흐릴 수 있어요.</span></p>}
      <section className="block" aria-labelledby="pt">
        <h2 id="pt" className="t18">내 패턴 <span className="sub t14" style={{ fontWeight: 400 }}>관찰 기록 {pat?.n ?? 0}건 기준</span></h2>
        <p className="t14 sub">예전 행동 바로 뒤에 좋은 일이 따라오면 그 행동은 계속 나와요. 바로 생긴 일(C)을 보면 무엇이 이 행동을 붙잡고 있는지 보여요.</p>
        {pat && pat.n > 0 ? (
          <div className="lv">
            {(["a", "b", "c"] as const).map((k) => pat[k].map((x) => (
              <div key={k + x.text} className="lv-row" style={{ gridTemplateColumns: "88px 1fr auto" }}><span className="t12 sub">{label[k]}</span><span className="t14">{x.text}</span><span className="t14 num data strong">{x.count}건</span></div>
            )))}
          </div>
        ) : <p className="t14">아직 적은 장면이 없어요. 장면을 적으면 되풀이되는 모습이 여기에 모여요.</p>}
        {pat && pat.n > 0 && <p className="t12 sub num">오전 {pat.when.am}건 · 오후 {pat.when.pm}건 · 저녁 {pat.when.eve}건</p>}
        <Link className="btn lg wide" href="/me/grow/scene?new=1">장면 기록하기</Link>
      </section>
      <section className="block" aria-labelledby="pf">
        <h2 id="pf" className="t18">{h.patternAt ? "패턴 고치기" : "패턴 확정하기"}</h2>
        <PatternForm habitId={h.id} opts={opts} init={{ a: h.patternA, b: h.patternB, c: h.patternC, chain: h.chain, breakAt: h.breakAt, breakAction: h.breakAction }} />
      </section>
    </>
  );
}

/* ───────── 4단계 ───────── */
export function Step4({ g, abc, sup }: { g: GrowData; abc: Abc | null; sup: SupView }) {
  const { h, v } = g;
  const high = v.recommend.high;
  const aOpts = [...new Set((abc?.rows ?? []).filter((r) => r.kind === "OBS").map((r) => r.a.trim()).filter(Boolean))].slice(0, 12);
  const supText = !sup ? "내가 고른 한 사람에게 매주 지난주 성공률만 보내요" : sup.status === "SENDING" ? `${sup.name} · 보내는 중` : sup.status === "WAITING" ? `${sup.name} · 확인 기다리는 중` : `${sup.name} · 보내지 않음`;
  return (
    <section style={{ marginTop: "var(--s-8)" }}>
      <PlanForm p={{
        habitId: h.id, newB: h.newB, started: h.runDay != null, mode: h.mode, baseline: h.baseline, scenesN: v.observation?.scenes ?? 0, high, startLevel: h.startLevel,
        cues: h.cues, selfTalk: h.selfTalk, incompatible: h.incompatible, breakAction: h.breakAction, rehearsal: h.rehearsal, level1Sits: h.level1Sits, level2Sits: h.level2Sits,
        goals: g.goals.map((x) => ({ kind: x.kind, value: x.value })), rec: g.rec.map((x) => ({ kind: x.kind, value: x.value })),
        rewardMenu: v.plan.rewardMenu.map((r) => ({ points: r.points, label: r.label, kind: r.kind ?? null })), selfPraise: h.selfPraise, favorite: h.favorite, teamResult: h.teamResult, aOpts, supporterText: supText,
      }} />
    </section>
  );
}

/* ───────── 5단계 ───────── */
export function Step5({ g, name, sup }: { g: GrowData; name: string; sup: SupView }) {
  const { h, v, today } = g;
  const started = h.runDay != null;
  const start = R.dayStartMs(h.startedAt, h.runDay ?? today);
  const gs = g.goals;
  const KIND: Record<string, string> = { GIFT: "선물", ENJOY: "즐기는 일" };
  return (
    <>
      <article className="contract" aria-labelledby="c">
        <h1 id="c" className="t22">나와의 계약</h1>
        <p className="t16">나 {name}은(는) {md(start)}부터 {h.situation}에서, &quot;{h.newB}&quot;을(를) 하겠습니다.</p>
        <p className="t16">그 장면이 있을 때마다 기록합니다. 했어요 1번에 1점, 주간 목표를 채운 주에는 점수로 나에게 보상을 줍니다.</p>
        <hr />
        <dl className="dlist t14" style={{ borderTop: 0 }}>
          <div><dt>수준별 목표</dt><dd className="num">{gs.map((x, i) => `${i + 1} · ${goalValue(x)}`).join("   ")}</dd></div>
          <div><dt>보상</dt><dd className="num">{v.plan.rewardMenu.map((r) => <span key={r.label} style={{ display: "block" }}>{r.points}점 {r.label} {r.kind && <span className="sub">{KIND[r.kind]}</span>}</span>)}</dd></div>
          {h.selfTalk && <div><dt>그 순간 할 말</dt><dd>&quot;{h.selfTalk}&quot;</dd></div>}
          {h.selfPraise && <div><dt>칭찬 한 줄</dt><dd>&quot;{h.selfPraise}&quot;<br /><span className="sub">했어요를 누르면 보여요</span></dd></div>}
          {sup && <div><dt>지지자</dt><dd>{sup.name}{sup.role ? `(${sup.role})` : ""}{sup.status === "SENDING" ? " · 매주 지난주 성공률 메일" : sup.status === "WAITING" ? " · 받는 분이 받기를 누르면 시작" : " · 메일 보내지 않음"}</dd></div>}
        </dl>
        <p className="t16">목표에 못 미친 주는 나를 탓하지 않고 계획을 고칩니다. 2주 연속 못 미치면 수준을 낮추거나 계기·결과를 고칩니다.</p>
        <p className="t16">연습 수준 3에서 2주 연속 목표를 채우면 유지 단계 4주를 거쳐 마칩니다.</p>
      </article>
      {started ? (
        <section className="block" aria-labelledby="ch">
          <p className="t14 sub num">{md(start)} 시작</p>
          {v.plan.contractChanges.length > 0 && (<><h2 id="ch" className="t18">바뀐 줄</h2><div className="lv">{v.plan.contractChanges.map((c, i) => <div key={i} className="lv-row" style={{ gridTemplateColumns: "1fr" }}><span className="t14 num">{c.line}</span></div>)}</div></>)}
        </section>
      ) : <ContractForm habitId={h.id} />}
    </>
  );
}

/* ───────── 6단계 ───────── */
export function Step6({ g }: { g: GrowData }) {
  const { h, v, today } = g;
  const mode = h.mode === "count" ? "count" : "day";
  const lvl = v.plan.level ?? 1;
  const sits = sitsOf(g);
  const goals = g.goals.map((x) => ({ kind: x.kind, value: x.value })), rec = g.rec.map((x) => ({ kind: x.kind, value: x.value }));
  const cards = v.cards;
  const wk = (w: number) => v.weeks.find((x) => x.week === w);
  const pr = v.progress;
  const cnt = pr.goal?.kind === "count";
  const rate = pr.judgedDays >= 3 ? pr.rate : null;
  const goalV = pr.goal?.value ?? null;
  const title = lvl >= 3 || mode === "count" ? (mode === "count" ? "그 상황이 올 때마다 눌러 주세요" : "오늘, 그 상황이 오면 해 보세요") : `오늘, ${levelSits(h, lvl)}에서 해 보세요`;
  const untilTxt = mdw(R.dayStartMs(h.startedAt, R.weekLast(v.week)));
  const takenRow = h.rewards.find((r) => r.week === v.reward.week);
  const maintNo = h.maintDay != null ? R.maintWeekNo(h.maintDay, today) : null;
  const next = lvl + 1;
  return (
    <>
      {cards?.blocked ? (
        <BlockedCard habitId={h.id} level={cards.blocked.level} goals={goals} rec={rec} sits={sits} mode={h.mode}
          weeks={cards.blocked.weeks.map((w) => ({ w, shown: wk(w)?.goal?.kind === "count" ? `${wk(w)?.done}번` : `${wk(w)?.rate}%`, goal: goalValue(wk(w)?.goal) }))}
          lowerText={cards.blocked.level > 1 ? `수준 ${cards.blocked.level} → ${cards.blocked.level - 1} · ${levelSits(h, cards.blocked.level - 1)}, 목표 ${goalValue(goals[cards.blocked.level - 2])}` : `지금 목표 ${goalValue(goals[0])}보다 낮게 정해요`} />
      ) : cards?.maintenance?.card ? <MaintCard habitId={h.id} />
      : cards?.levelUp ? <LevelUpCard habitId={h.id} shown={cards.levelUp.shown} goalText={goalValue(wk(cards.levelUp.week)?.goal)} judged={wk(cards.levelUp.week)?.judgedDays ?? 0} next={{ level: next, sits: next === 3 ? "모든 상황" : `${levelSits(h, next)}`, goal: goalValue(goals[next - 1]) }} />
      : null}

      <section className="today" aria-labelledby="q">
        <h2 id="q" className="t18">{title}</h2>
        {h.selfTalk && <p className="t14 sub">그 순간 나에게 할 말: &quot;{h.selfTalk}&quot;</p>}
        <RecordBox habitId={h.id} mode={mode} phase="run" variant="light" counts={g.cntToday} ydayCounts={g.cntYday} ydayLabel={today > 1 ? `어제 ${md(g.ydayAt)}` : undefined} points={v.points.available} />
      </section>

      {h.state === "MAINTAIN" && v.maint?.result?.ended && <p className="note t14" style={{ marginTop: "var(--s-16)" }}><i className="ic s20 i-alert" /><span>유지 4주가 끝났어요. <Link className="link" href="/me/grow?step=8">8단계</Link>에서 마무리를 골라 주세요.</span></p>}

      <section className="kpi" aria-labelledby="k">
        <div className="row-between"><h2 id="k" className="t14 strong">이번 주 성공률</h2><GoalsSheet habitId={h.id} goals={goals} rec={rec} sits={sits} mode={h.mode} trigger="목표 고치기" /></div>
        <div className="kpi-nums">
          <div>{cnt ? <><span className="t40 num data">{pr.done}</span><span className="unit">번</span></> : rate == null ? <span className="t40 num sub" aria-label="판정 보류">–</span> : <><span className="t40 num data">{rate}</span><span className="unit">%</span></>}</div>
          <div className="t14 sub num" style={{ textAlign: "right" }}>{mode === "count" ? <>했어요 {pr.done}번 / 판정 장면 {pr.done + pr.miss}번</> : <>했어요 {pr.done}번 / 판정 {pr.judgedDays}일</>}{h.baseline != null && <><br />관찰 때 {h.baseline}%</>}</div>
        </div>
        {cnt ? <p className="t14 sub">목표까지 {pr.left}번 · 목표 {goalV}번</p>
          : rate == null ? <p className="t14 sub">했어요·못 했어요가 3일 쌓이면 계산돼요. 목표 {goalV ?? "–"}%.</p>
          : <><div className="kbar" role="img" aria-label={`${rate}%, 목표 ${goalV}%`}><div className="fill" style={{ width: `${rate}%` }} /><div className="goal" style={{ left: `${goalV}%` }} /></div><div className="bar-lab t12 sub num"><span style={{ left: `${goalV}%` }}>목표 {goalV}%</span></div></>}
      </section>

      <section className="pts-card" aria-labelledby="p">
        <div className="row-between"><h2 id="p" className="t18">포인트</h2><span className="t14 sub">했어요 1번 = 1점</span></div>
        <div><span className="t28 big num">{v.points.available}</span><span className="unit">점</span></div>
        {v.reward.open ? (<><p className="t14">지난주 목표를 채웠어요. 보상을 받을 수 있어요.</p><RewardSheet habitId={h.id} menu={v.plan.rewardMenu.map((r) => ({ points: r.points, label: r.label, kind: r.kind }))} available={v.points.available} until={untilTxt} /></>)
          : takenRow ? <p className="t14">이번 주 보상: {takenRow.label} · {md(takenRow.createdAt.getTime())} 받음</p>
          : <><button type="button" className="btn lg wide" disabled>보상 받기</button><p className="t14 sub">{maintNo != null ? "유지 2주째와 4주째에 목표를 채우면 다음 주에 받아요." : "이번 주 목표를 채우면 다음 주에 보상을 받을 수 있어요."}</p></>}
      </section>

      <Calendar g={g} mode={mode} />

      <section className="block list" aria-label="더 보기">
        <Link className="list-row" href="/me/grow/scene"><span className="t16 strong">내 장면 기록 <span className="sub num" style={{ fontWeight: 400 }}>{v.abcCount}건</span></span><span className="t14 sub">계기, 한 행동, 바로 생긴 일</span><i className="chev" /></Link>
        <Link className="list-row" href="/me/grow?step=7"><span className="t16 strong">무너지기 쉬운 상황 대비</span><span className="t14 sub">{(h.relapse as unknown[]).length ? `${(h.relapse as unknown[]).length}개 정해 둠` : "아직 정하지 않았어요"}</span><i className="chev" /></Link>
        <Link className="list-row" href="/me/grow?step=7#log"><span className="t16 strong">계획 수정 기록</span><span className="t14 sub num">{v.events.length ? `${v.events[v.events.length - 1].line}` : "아직 없어요"}</span><i className="chev" /></Link>
      </section>
    </>
  );
}

function Calendar({ g, mode }: { g: GrowData; mode: string }) {
  const { h, v, today } = g;
  const run1 = h.runDay ?? 1;
  const showWeeks = Math.max(2, v.week + 1);
  const w1 = R.weekOf(run1);
  return (
    <section className="block" aria-labelledby="gg">
      <div className="row-between"><h2 id="gg" className="t18">기록 달력</h2><span className="t12 sub">{mode === "count" ? "칸: 했어요 / 판정 장면" : "줄 끝: 주간 성공률"}</span></div>
      {mode === "count"
        ? <div className="legend t12 sub"><span><i className="cell ct" style={{ width: 20 }} />그날 횟수</span><span><i className="cell na" />상황 없었어요</span><span><i className="cell" />기록 없음</span><span><i className="cell round" />관찰 기록</span></div>
        : <div className="legend t12 sub"><span><i className="cell done" />했어요</span><span><i className="cell miss" />못 했어요</span><span><i className="cell na" />상황 없었어요</span><span><i className="cell" />기록 없음</span><span><i className="cell round done" />관찰 기록</span></div>}
      <div className="grid90" role="img" aria-label="주별 기록 달력">
        {Array.from({ length: showWeeks }, (_, i) => i + 1).map((w) => {
          const obsRow = R.weekLast(w) < run1;
          const j = v.weeks.find((x) => x.week === w);
          const curRun = w === v.week && w >= w1;
          let pc: React.ReactNode = "";
          if (!obsRow && R.weekFirst(w) <= today) {
            if (j) pc = j.judgedDays >= 3 && j.rate != null ? <>{j.rate}%{j.judgment === "MET" && <i className="ic s16 i-check" aria-label="목표 채움" />}</> : "–";
            else if (curRun) { const p = v.progress; pc = p.judgedDays >= 3 && p.rate != null ? <span className="sub">{p.rate}%</span> : "–"; }
          }
          return (
            <div key={w} className={`gw${obsRow ? " obs" : ""}${w === w1 && w > 1 ? " sep" : ""}`}>
              <span className="wk num">{obsRow ? (w === 1 ? "관찰" : "") : `${w}주`}</span>
              {Array.from({ length: 7 }, (_, k) => R.weekFirst(w) + k).map((d) => {
                const c = cellOf(g.lg(d), d, today, mode, d < run1);
                return <div key={d} className={c.cls} style={d < run1 && !c.cls.includes("ct") ? { borderRadius: "50%" } : undefined} aria-label={`${d}일째 ${c.label}${c.text ? ` ${c.text}` : ""}`}>{c.text}</div>;
              })}
              <span className="pc">{pc}</span>
            </div>
          );
        })}
      </div>
      <p className="t12 sub more-weeks">기록하는 동안 주 줄이 이어져요</p>
    </section>
  );
}

/* ───────── 7단계 ───────── */
export function Step7({ g }: { g: GrowData }) {
  const { h, v } = g;
  const pairs = h.relapse as { situation: string; action: string }[];
  return (
    <>
      <section className="block" aria-labelledby="r">
        <h2 id="r" className="t18">무너지기 쉬운 상황을 미리 정해요</h2>
        <p className="t14 sub">하루 놓친 것은 한 번의 실수예요. 계획을 놓게 만드는 건 &quot;어차피 틀렸다&quot;는 생각이에요. 놓친 다음 날 할 일을 미리 정해 두세요.</p>
        <RelapseForm habitId={h.id} init={pairs} afterMiss={h.afterMiss} />
      </section>
      <section className="block" aria-labelledby="lg" id="log">
        <h2 id="lg" className="t18">계획 수정 기록</h2>
        {v.events.length === 0 ? <p className="t14 sub">아직 고친 기록이 없어요.</p> : (
          <div className="lv">{[...v.events].reverse().map((e, i) => <div key={i} className="lv-row" style={{ gridTemplateColumns: "1fr" }}><span className="t14 num">{e.line}</span></div>)}</div>
        )}
      </section>
    </>
  );
}

/* ───────── 8단계 ───────── */
export function Step8({ g }: { g: GrowData }) {
  const { h, v, today } = g;
  const maint = v.maint?.result;
  const offer = v.cards?.maintenance;
  const open2 = v.cards ? R.stage8Eligible(g.inp, today, h.stage8From) : null;
  const row = (key: string | number, a: string, b: string, p: string, met: boolean) => <div key={key} className="lv-row" style={{ gridTemplateColumns: "64px 1fr auto" }}><span className="t14 strong">{a}</span><span className="t14 sub num">{b}</span><span className={`t16 num ${met ? "data strong" : "sub"}`} style={{ display: "inline-flex", gap: "var(--s-4)", alignItems: "center" }}>{p}{met && <i className="ic s16 i-check" style={{ color: "var(--d-700)" }} aria-label="목표 채움" />}</span></div>;
  return (
    <>
      {!maint && (
        <section className="block" aria-labelledby="e8">
          <h2 id="e8" className="t18">열리게 한 두 주</h2>
          {open2 ? <div className="lv">{open2.weeks.map((w) => row(w.week, `${w.week}주차`, `판정 ${w.judgedDays}일 · 목표 ${goalValue(w.goal)}`, `${w.rate}%`, true))}</div> : <p className="t14 sub">연습 수준 3에서 2주 연속 목표를 채우면 유지 단계를 시작할 수 있어요.</p>}
          {offer && <MaintActions habitId={h.id} kind="start" />}
        </section>
      )}
      {maint && (
        <section className="block" aria-labelledby="m8">
          <h2 id="m8" className="t18">유지 4주</h2>
          <div className="lv">{maint.weeks.map((w) => row(w.m, `${w.m}주째`, w.ended ? (w.judgedDays ? `판정 ${w.judgedDays}일 · 목표 ${goalValue(w.goal)}` : "–") : R.weekOf(today) === R.maintWeek(h.maintDay!, w.m) ? "이번 주" : "–", w.ended && w.judgedDays >= 3 && w.rate != null ? `${w.rate}%` : "–", w.judgment === "MET"))}</div>
          <p className="t14 sub">유지 단계에는 보상이 2주에 한 번, 상황 직전 알림은 쉬고, 기록 알림은 월·수·금이에요.</p>
          {maint.ended && <MaintActions habitId={h.id} kind={maint.reached ? "reached" : "retry"} met={maint.met} judged={maint.judged} />}
          <h2 className="t18" style={{ marginTop: "var(--s-24)" }}>유지 계획</h2>
          <MaintPlanForm habitId={h.id} cues={h.cues} dropCues={h.dropCues} naturalResult={h.naturalResult} />
        </section>
      )}
    </>
  );
}
