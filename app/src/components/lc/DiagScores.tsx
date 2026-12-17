// 리더 "내 진단": HR이 확인한 진단의 척도 점수 시각화. 시안 docs/design/mockups-v2/leader-diagnostics.html
// 규칙(lc-score-visualization): 같은 축 위 위치, 점수 옆에 범위·규준·응답 수, 좋고 나쁨 색 없음, 가림은 "가림"으로(0으로 그리지 않음).
import type { LeaderDiag } from "@/lib/diag-scores";
import { SIGNAL_LABEL, OTHERS_PRIORITY, type Signal } from "@/lib/diag-signals";
import { defaultRange, getInstrument, scalesOf, SCORE_TYPES, type ScoreTypeKey } from "@/lib/instruments";

type S = LeaderDiag["scores"][number];
const WHO: Record<string, string> = { direct_reports: "팀원", all_others: "타인", peers: "동료", manager: "상사", manager_manager: "상사의 상사", customers: "고객", others: "기타" };
const pct = (v: number, a: number, b: number) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
const f1 = (n: number) => n.toFixed(1);
const fmtV = (s: S) => (s.value != null ? (s.scoreType === "rating" ? f1(s.value) : String(Math.round(s.value * 100) / 100)) : s.valueText ?? "");
export const monthKo = (t: string) => (/^\d{4}-\d{2}$/.test(t) ? `${t.slice(0, 4)}년 ${Number(t.slice(5))}월` : t);
const minus = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;

function Axis({ min, max, ticks, labels, pc }: { min: number; max: number; ticks: number[]; labels?: number[]; pc?: boolean }) {
  const lb = labels ?? ticks;
  const el = (
    <div className="dx-axis" aria-hidden="true">
      <div className="ruler"><div className="track" />{ticks.map((t) => <div key={t} className="tick" style={{ left: `${pct(t, min, max)}%` }} />)}</div>
      {lb.map((x) => <span key={x} className={`lab num ${x === min ? "edge0" : x === max ? "edge1" : ""}`} style={{ left: `${pct(x, min, max)}%` }}>{x}</span>)}
    </div>
  );
  return pc ? <div className="dx-axis-pc">{el}</div> : el;
}

const title = (d: LeaderDiag, extra: string[]) => (
  <div className="dx-head">
    <h2 id={`dg-${d.id}-t`} className="t18">{d.name}</h2>
    <p className="t12 sub">{[monthKo(d.takenOn), ...extra].filter(Boolean).join(" · ")}</p>
  </div>
);

export function DiagSection({ d, minRaters }: { d: LeaderDiag; minRaters: number }) {
  if (d.legacy) return <LegacySection d={d} />;
  const ins = getInstrument(d.instrument ?? "generic");
  const primary = d.scores.filter((s) => !s.parentScaleKey && s.raterGroup !== "norm");
  const kind = d.instrument === "mbti" ? "mbti" : ins.family === "multi_rater" || primary.some((s) => s.scoreType === "rating" && s.raterGroup !== "self") ? "rater" : primary.length && primary.every((s) => s.scoreType === "rank") ? "rank" : "rows";
  return (
    <section className="dx-sec" id={`dg-${d.id}`} aria-labelledby={`dg-${d.id}-t`}>
      {kind === "rater" && <RaterRows d={d} rows={primary} minRaters={minRaters} />}
      {kind === "mbti" && <Mbti d={d} rows={primary} />}
      {kind === "rank" && <Rank d={d} rows={primary} />}
      {kind === "rows" && <Scored d={d} rows={primary} />}
    </section>
  );
}

/* 척도 하나에 점 하나(백분위·원점수·표준점수 등). 범위를 알면 막대 위 위치, 모르면 숫자만. */
function Scored({ d, rows }: { d: LeaderDiag; rows: S[] }) {
  const types = [...new Set(rows.map((r) => r.scoreType))] as ScoreTypeKey[];
  const one = types.length === 1 ? types[0] : null;
  const rng = (r: S): [number, number] | null => (r.min != null && r.max != null ? [r.min, r.max] : defaultRange(d.instrument ?? "generic", r.scoreType));
  const ranges = rows.map(rng);
  const shared = ranges[0] && ranges.every((x) => x && x[0] === ranges[0]![0] && x[1] === ranges[0]![1]) ? ranges[0] : null;
  const band = (ins: ReturnType<typeof getInstrument>) => (ins.bands ?? []).find((b) => b.appliesTo === "primary");
  const ins = getInstrument(d.instrument ?? "generic");
  const bounds = shared && one === "percentile" ? band(ins)?.ranges.map((r) => r[0]).filter((x) => x > 0) ?? [] : [];
  const ticks = shared ? [shared[0], ...(bounds.length ? bounds : shared[1] - shared[0] === 100 ? [25, 50, 75] : []), shared[1]] : [];
  const flagKeys = new Set(d.signals.filter((s) => s.category === "pressure_watch").map((s) => s.scaleKey));
  const ko = (r: S) => scalesOf(d.instrument ?? "").find((x) => x.key === r.scaleKey)?.koLabel ?? "";
  const kinds = one ? SCORE_TYPES[one].label : "";
  const meta = [d.norm ? `${d.norm} 규준` : "", kinds, shared ? `${shared[0]}~${shared[1]}` : "", "결과지 순서"].filter(Boolean);
  return (
    <>
      {title(d, meta)}
      {shared && <div className="dx-head" style={{ marginTop: "calc(-1 * var(--s-8))" }}>{bounds.length > 0 && <p className="t12 sub">눈금: 구간 경계 {bounds.join(" · ")}</p>}</div>}
      {shared && <Axis min={shared[0]} max={shared[1]} ticks={ticks} labels={bounds.length ? ticks : undefined} pc />}
      <div className={`dx-rows${shared ? " dx-pc" : ""}`}>
        {rows.map((r) => {
          const range = rng(r);
          const k = ko(r);
          const flag = flagKeys.has(r.scaleKey);
          const label = k || r.scaleLabel;
          return (
            <div key={r.id} className={`dx-r${flag ? " flag" : ""}`}>
              <div className="name"><span className="t14 strong">{label}</span>{k && k !== r.scaleLabel && <span className="t12 sub dx-ell">{r.scaleLabel}</span>}</div>
              {r.hidden ? <span className="masked t12">가림</span>
                : r.value != null && range && shared ? <div className="ruler"><div className="track" />{ticks.map((t) => <div key={t} className="tick" style={{ left: `${pct(t, range[0], range[1])}%` }} />)}<div className="dot" style={{ left: `${pct(r.value, range[0], range[1])}%` }} /></div>
                : null}
              <div className="val">
                <span className="t18 num data">{fmtV(r) || "–"}</span>
                <span className="t12 sub dx-ell">{r.band ?? (!one ? SCORE_TYPES[r.scoreType as ScoreTypeKey]?.label ?? "" : "")}</span>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* 사내 360·다면: 본인(속 빈 점) · 타인(채운 점) · 상사(마름모). 차이 값은 타인 − 본인. */
function RaterRows({ d, rows, minRaters }: { d: LeaderDiag; rows: S[]; minRaters: number }) {
  const key = (r: S) => r.scaleKey ?? r.scaleLabel;
  const order: string[] = [];
  for (const r of rows) if (!order.includes(key(r))) order.push(key(r));
  const by = (k: string, g: string) => rows.find((r) => key(r) === k && r.raterGroup === g);
  const live = (g: string) => rows.some((r) => r.raterGroup === g && !r.hidden && r.value != null);
  const og = OTHERS_PRIORITY.find((g) => rows.some((r) => r.raterGroup === g)) ?? "";
  const hasMgr = rows.some((r) => r.raterGroup === "manager" && r.value != null);
  const lo = Math.min(...rows.map((r) => r.min ?? 1)), hi = Math.max(...rows.map((r) => r.max ?? 5));
  const ticks = hi - lo <= 6 ? Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) : [lo, Math.round((lo + hi) / 2), hi];
  const cnt = (g: string) => rows.find((r) => r.raterGroup === g && r.raterCount != null)?.raterCount ?? null;
  const gapKeys = new Set(d.signals.filter((s) => s.category === "perception_gap").map((s) => s.scaleKey ?? s.scaleLabel));
  const maskedGroups = [...new Set(rows.filter((r) => r.hidden).map((r) => r.raterGroup))];
  const lowN = og && (cnt(og) ?? 99) < 5;
  const other = (k: string) => rows.filter((r) => key(r) === k && !["self", "manager", "norm", og].includes(r.raterGroup) && !r.hidden && r.value != null);
  return (
    <>
      <div className="dx-head">
        <h2 id={`dg-${d.id}-t`} className="t18">{d.name}</h2>
        <p className="t12 sub">{[monthKo(d.takenOn), `${lo}~${hi}점 평균`, "결과지 순서"].filter(Boolean).join(" · ")}</p>
        <div className="dx-legend t12 sub">
          <span><i className="lg-dot hollow" />본인</span>
          {og && live(og) && <span><i className="lg-dot fill" />{WHO[og]}{cnt(og) ? ` ${cnt(og)}명` : ""}</span>}
          {hasMgr && <span><i className="lg-dia" />상사{cnt("manager") ? ` ${cnt("manager")}명` : ""}</span>}
          {og && live(og) && <span>숫자: {WHO[og]}−본인</span>}
        </div>
        {lowN && <p className="t12 sub">응답자가 적어 해석에 주의해 주세요.</p>}
      </div>
      <Axis min={lo} max={hi} ticks={ticks} />
      <div className="dx-rows">
        {order.map((k) => {
          const self = by(k, "self"), oth = og ? by(k, og) : undefined, mgr = by(k, "manager");
          const s = self?.value ?? null, t = oth && !oth.hidden ? oth.value : null, m = mgr && !mgr.hidden ? mgr.value : null;
          const name = (self ?? oth ?? mgr)!.scaleLabel;
          const hiddenOth = !!oth?.hidden;
          const d1 = s != null && t != null ? Math.round((t - s) * 10) / 10 : null;
          const parts = [s != null ? `본인 ${f1(s)}` : "", t != null ? `${WHO[og]} ${f1(t)}` : hiddenOth ? `${WHO[og]} 가림` : "", m != null ? `상사 ${f1(m)}` : "", ...other(k).map((r) => `${WHO[r.raterGroup] ?? r.raterGroup} ${f1(r.value!)}`)].filter(Boolean);
          const flag = gapKeys.has(k);
          const lo2 = s != null && t != null ? Math.min(s, t) : 0, hi2 = s != null && t != null ? Math.max(s, t) : 0;
          return (
            <div key={k} className={`dx-r${flag ? " flag" : ""}`}>
              <div className="name"><span className="t16 strong">{name}</span><span className="t12 sub num">{parts.join(" · ")}</span></div>
              <div className="val">{d1 != null && Math.abs(d1) >= 0.3 && <span className={`${Math.abs(d1) >= 0.8 ? "t18 big" : "t14 sub"} num`}>{minus(d1)}</span>}</div>
              <div className="ruler"><div className="track" />{ticks.map((x) => <div key={x} className="tick" style={{ left: `${pct(x, lo, hi)}%` }} />)}
                {d1 != null && <div className="link" style={{ left: `${pct(lo2, lo, hi)}%`, width: `${pct(hi2, lo, hi) - pct(lo2, lo, hi)}%` }} />}
                {m != null && <div className="dia" style={{ left: `${pct(m, lo, hi)}%` }} />}
                {t != null && <div className="dot compare" style={{ left: `${pct(t, lo, hi)}%` }} />}
                {s != null && <div className="dot hollow" style={{ left: `${pct(s, lo, hi)}%` }} />}
              </div>
            </div>
          );
        })}
      </div>
      {maskedGroups.map((g) => {
        const n = cnt(g) ?? rows.find((r) => r.raterGroup === g && r.hidden)?.raterCount;
        return <div key={g} className="masked" style={{ marginTop: "var(--s-12)" }}><i className="ic s16 i-lock" />{WHO[g] ?? g} 결과: 응답 {n != null ? `${n}명이라 ` : "이 적어 "}가려 뒀어요 ({minRaters}명부터)</div>;
      })}
    </>
  );
}

/* MBTI: 보고된 유형 글자와 선호 명확도(4단계, 숫자가 있으면 함께). 유형 설명은 쓰지 않는다. */
function Mbti({ d, rows }: { d: LeaderDiag; rows: S[] }) {
  const ins = getInstrument("mbti");
  const type = rows.find((r) => r.scaleKey === "type")?.valueText ?? "";
  const cats = ["Slight", "Moderate", "Clear", "Very Clear"];
  const poles = rows.filter((r) => ["ei", "sn", "tf", "jp"].includes(r.scaleKey ?? ""));
  const idx = (r: S) => ["ei", "sn", "tf", "jp"].indexOf(r.scaleKey ?? "");
  return (
    <>
      {title(d, [d.norm ? `${d.norm} 규준` : "", "선호 명확도 4단계"])}
      {type && <div className="dx-type"><span className="t28 big num data" style={{ letterSpacing: "var(--track-title)" }}>{type}</span><span className="t12 sub">결과지에 보고된 유형</span></div>}
      <div className="dx-rows">
        {poles.map((r) => {
          const cat = r.valueText ?? "";
          const level = cats.findIndex((c) => c.toLowerCase() === cat.toLowerCase()) + 1;
          const pole = r.subtype && /^[A-Z]$/.test(r.subtype) ? r.subtype : type[idx(r)] ?? "";
          const ko = scalesOf("mbti").find((x) => x.key === r.scaleKey)?.koLabel ?? r.scaleLabel;
          return (
            <div key={r.id} className="dx-r">
              <div className="name"><span className="t16 strong">{ko}</span><span className="t12 sub">{ins.scales?.find((x) => x.key === r.scaleKey)?.name ?? r.scaleLabel}</span></div>
              <div className="val"><span className="t18 num data">{pole || "–"}</span><span className="t12 sub num">{[cat, r.value != null ? fmtV({ ...r, valueText: null }) : ""].filter(Boolean).join(" · ")}</span></div>
              {level > 0 && <div className="ruler"><div className="track" />{[1, 2, 3, 4].map((t) => <div key={t} className="tick" style={{ left: `${pct(t, 1, 4)}%` }} />)}<div className="dot" style={{ left: `${pct(level, 1, 4)}%` }} /></div>}
            </div>
          );
        })}
      </div>
      <p className="t12 sub" style={{ marginTop: "var(--s-8)" }}>선호 명확도는 선호가 얼마나 분명한지이고, 능력이나 수준이 아닙니다.</p>
    </>
  );
}

/* 순위(CliftonStrengths 등): 1위부터 */
function Rank({ d, rows }: { d: LeaderDiag; rows: S[] }) {
  const sorted = [...rows].filter((r) => r.value != null).sort((a, b) => a.value! - b.value!);
  return (
    <>
      {title(d, ["순위", "결과지 순서"])}
      <div className="dx-rows">
        {sorted.map((r) => <div key={r.id} className="dx-r" style={{ gridTemplateColumns: "1fr" }}><div className="dx-rank"><span className="t18 num data">{r.value}위</span><span className="t16 strong">{r.scaleLabel}</span></div></div>)}
      </div>
    </>
  );
}

/* 이전 방식(줄글 요약) 진단: 숫자가 없으므로 요약만 */
function LegacySection({ d }: { d: LeaderDiag }) {
  const l = d.legacySummary;
  return (
    <section className="dx-sec" id={`dg-${d.id}`} aria-labelledby={`dg-${d.id}-t`}>
      {title(d, ["HR이 확인한 요약"])}
      {l && l.strengths.length > 0 && <><p className="t12 sub">강점</p><ul className="dx-list t14">{l.strengths.map((x) => <li key={x}>{x}</li>)}</ul></>}
      {l && l.devAreas.length > 0 && <><p className="t12 sub" style={{ marginTop: "var(--s-12)" }}>개발 영역</p><ul className="dx-list t14">{l.devAreas.map((x) => <li key={x}>{x}</li>)}</ul></>}
      {l && l.risks.length > 0 && <><p className="t12 sub" style={{ marginTop: "var(--s-12)" }}>압박 상황에서 나올 수 있는 행동</p><ul className="dx-list t14">{l.risks.map((x) => <li key={x}>{x}</li>)}</ul></>}
    </section>
  );
}

/* 주목 항목: 결과지가 스스로 구분한 것만(lib/diag-signals). 같은 진단·같은 종류의 강점·개발 영역은 한 줄로 묶는다. */
const ORDER = ["pressure_watch", "perception_gap", "development", "strength"];
export function Notables({ ds }: { ds: LeaderDiag[] }) {
  type Item = { key: string; cat: Signal["category"]; name: string; sub: string; fig: string; unit: string };
  const items: Item[] = [];
  for (const d of ds) {
    if (!d.signals.length) continue;
    const pt = d.scores.find((s) => s.scoreType === "percentile");
    const mx = Math.max(...d.scores.filter((s) => s.scoreType === "rating").map((s) => s.max ?? 5), 0);
    for (const cat of ORDER) {
      const sg = d.signals.filter((s) => s.category === cat);
      if (!sg.length) continue;
      if (cat === "strength" || cat === "development") {
        items.push({ key: `${d.id}:${cat}`, cat: cat as Signal["category"], name: sg.map((s) => s.scaleLabel).join(", "), sub: `${d.name} · ${sg.map((s) => s.evidence).join(", ")}`,
          fig: sg.map((s) => (d.instrument === "clifton_strengths" ? `${s.numbers[0]}위` : f1(s.numbers[0]))).join(" · "), unit: d.instrument === "clifton_strengths" ? "" : `${mx || 5}점 중` });
      } else {
        for (const s of sg) {
          const gap = cat === "perception_gap" && s.numbers.length === 2;
          const who = /\/ (팀원|타인) /.exec(s.evidence)?.[1] ?? "타인";
          items.push({ key: s.key + d.id, cat: s.category, name: s.scaleLabel, sub: `${d.name} · ${s.evidence}`,
            fig: gap ? minus(Math.round((s.numbers[1] - s.numbers[0]) * 10) / 10) : String(Math.round(s.numbers[0])), unit: gap ? `${who}−본인` : pt ? "백분위" : "" });
        }
      }
    }
  }
  items.sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat));
  if (!items.length) return null;
  return (
    <section className="dx-sec" id="notes" aria-labelledby="notes-t" style={{ paddingTop: "var(--s-24)" }}>
      <div className="dx-head"><h2 id="notes-t" className="t22">주목 항목</h2><p className="t14 sub">결과지가 직접 구분한 것만 모았어요.</p></div>
      <div className="dx-notes">
        {items.map((it) => (
          <div className="dx-nt" key={it.key}>
            <div className="what"><span className="badge outline">{SIGNAL_LABEL[it.cat]}</span><span className="t16 strong">{it.name}</span><span className="t12 sub num">{it.sub}</span></div>
            <div className="dxfig"><span className={`${it.fig.length > 5 ? "t16 strong" : "t22 big"} num data`}>{it.fig}</span>{it.unit && <div className="t12 sub">{it.unit}</div>}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
