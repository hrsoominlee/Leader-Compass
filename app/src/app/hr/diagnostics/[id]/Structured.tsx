// 구조화 진단(척도별 점수 줄) HR 확인 화면. 시안: docs/design/mockups-v2/hr-diag-review.html
// 서버 함수: lib/diag-scores.ts hrDiagnostic·confirmBlockers, 서버 액션 hr/actions.ts(saveScoreRow, resolveScoreRow, addScoreRow, deleteScoreRow, saveDiagnostic, confirmDiagnostic).
import Link from "next/link";
import { db } from "@/lib/db";
import { confirmBlockers, type hrDiagnostic } from "@/lib/diag-scores";
import { SIGNAL_LABEL } from "@/lib/diag-signals";
import { defaultRange, getInstrument, RATER_GROUPS, scalesOf, SCORE_TYPES, type ScoreTypeKey } from "@/lib/instruments";
import { addScoreRow, confirmDiagnostic, deleteDiagnostic, deleteScoreRow, resolveScoreRow, saveDiagnostic, saveScoreRow } from "../../actions";

type D = NonNullable<Awaited<ReturnType<typeof hrDiagnostic>>>;
type Row = D["scores"][number];

// 신뢰도 낮음 이유(스키마 lowConfidenceRules 코드)의 짧은 말
const REASON: Record<string, string> = {
  chart_reading: "그래프 읽기", out_of_range: "범위 밖 값", label_fuzzy: "이름 다름", conflict: "두 값이 다름", band_mismatch: "구간 불일치",
  subscale_sum: "하위척도 수 다름", scan_image: "스캔 이미지", missing_expected: "빠진 척도", rater_count_missing: "응답 수 없음",
};
const isBlank = (r: Row) => r.value == null && !r.valueText;
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const monthKo = (t: string) => (/^\d{4}-\d{2}$/.test(t) ? `${t.slice(0, 4)}년 ${Number(t.slice(5))}월` : t);

export async function StructuredReview({ d, filter }: { d: D; filter: string }) {
  const done = d.status === "CONFIRMED";
  const ins = getInstrument(d.instrument);
  const editable = d.kind === "FILE";
  const b = d.blockers ?? confirmBlockers(d.instrument, d.scores);
  const multi = d.scores.some((r) => r.raterGroup !== "self");

  // 같은 결과지에서 나온 다른 진단(탭)
  const sibs = d.fileName
    ? await db.diagnostic.findMany({
        where: { orgId: d.orgId, leaderId: d.leaderId, fileName: d.fileName, legacy: false, NOT: { instrument: "" } },
        select: { id: true, name: true, status: true, instrument: true, scores: { select: { scaleKey: true, scaleLabel: true, parentScaleKey: true, value: true, valueText: true, confidence: true, confidenceReasons: true, resolved: true, scoreType: true, min: true, max: true } } },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const tabs = sibs.length > 1 ? sibs.map((s) => {
    const sb = confirmBlockers(s.instrument, s.scores);
    return { id: s.id, name: s.name, done: s.status === "CONFIRMED", need: sb.unresolvedLow + sb.outOfRange + sb.missing.length };
  }) : [];

  // 줄 정리: 상위 척도 아래에 하위척도
  const idx = (r: Row) => { const i = scalesOf(d.instrument).findIndex((x) => x.key === r.scaleKey); return i < 0 ? 999 : i; };
  const main = d.scores.filter((r) => !r.parentScaleKey).map((r, i) => ({ r, i })).sort((a, b) => idx(a.r) - idx(b.r) || a.i - b.i).map((x) => x.r);
  const subOf = (p: Row) => d.scores.filter((r) => r.parentScaleKey && r.parentScaleKey === p.scaleKey && r.raterGroup === p.raterGroup);
  const placed = new Set<string>();
  const ordered: Row[] = [];
  for (const r of main) { ordered.push(r); for (const s of subOf(r)) { ordered.push(s); placed.add(s.id); } }
  for (const r of d.scores) if (r.parentScaleKey && !placed.has(r.id)) ordered.push(r);

  const isNeed = (r: Row) => !isBlank(r) && !r.hidden && ((r.confidence === "low" && !r.resolved) || r.confidenceReasons.includes("out_of_range"));
  const isFixed = (r: Row) => r.origin === "hr_edited" || r.origin === "hr_added";
  const shown = ordered.filter((r) => filter === "need" ? isNeed(r) || isBlank(r) : filter === "edited" ? isFixed(r) : true);
  const nNeed = d.scores.filter((r) => isNeed(r) || (isBlank(r) && !r.parentScaleKey)).length;
  const nEdited = d.scores.filter(isFixed).length;
  const withValue = main.filter((r) => !isBlank(r)).length;
  const missing = main.filter(isBlank).length;
  const primaryType = (main.find((r) => !isBlank(r)) ?? main[0])?.scoreType as ScoreTypeKey | undefined;
  const range = primaryType ? defaultRange(d.instrument, primaryType) : null;
  const koOf = (r: Row) => scalesOf(d.instrument).find((s) => s.key === r.scaleKey)?.koLabel ?? "";
  const hard = b.noValue || b.unresolvedLow > 0 || b.outOfRange > 0;
  const left = b.unresolvedLow + b.outOfRange;
  const hidden = new Set(d.hiddenSignals);
  const q = (f: string) => `/hr/diagnostics/${d.id}${f ? `?f=${f}` : ""}`;

  return (
    <>
      <p className="sub small" style={{ marginBottom: "var(--s-8)" }}><Link href={`/hr/leaders/${d.leaderId}`}>← {d.leader.name}</Link></p>
      <form id="cf" action={confirmDiagnostic}><input type="hidden" name="id" value={d.id} /></form>
      <div className="dr-head">
        <div className="ttl">
          <h1>{d.name}</h1>
          <div className="meta">
            {done ? <span className="badge ok">확인함 · 리더에게 보임</span> : <span className="badge ink">확인 전 · 리더에게 안 보임</span>}
            <span className="t14 sub">{d.leader.name}{d.fileName ? ` · ${d.fileName}` : ""}{d.pageCount ? ` · ${d.pageCount}쪽` : ""}</span>
          </div>
        </div>
        {!done && (
          <div className="dr-actions">
            <div className="dr-btns">
              <button className="btn gh" form="cf" formAction={saveDiagnostic}>임시 저장</button>
              <button className="btn primary" form="cf" disabled={hard}>확정하고 리더에게 보이기</button>
            </div>
            <span className="t12 sub">{b.noValue ? "값이 있는 척도가 하나도 없어요" : left > 0 ? `확인 필요 ${left}줄이 남았어요` : b.missing.length > 0 ? `빠진 척도 ${b.missing.length}개 확인이 남았어요` : "모두 확인했어요"}</span>
          </div>
        )}
      </div>

      {tabs.length > 0 && (
        <nav className="dr-tabs" aria-label="같은 결과지의 진단">
          {tabs.map((t) => (
            <Link key={t.id} href={`/hr/diagnostics/${t.id}`} className={t.id === d.id ? "on" : ""} aria-current={t.id === d.id ? "page" : undefined}>
              {t.name}{t.done ? <span className="done">확인 끝</span> : t.need > 0 ? <span className="badge warn">확인 필요 {t.need}</span> : <span className="badge">확인 전</span>}
            </Link>
          ))}
        </nav>
      )}

      <div className="dr-facts">
        <div><span className="k">진단 종류</span><span>{ins.displayName} <span className="sub">{d.detectedBy === "auto" ? "자동 감지" : "HR이 고름"}</span></span></div>
        <div><label htmlFor="dn">진단 이름</label><input id="dn" name="name" type="text" form="cf" defaultValue={d.name} /></div>
        <div><label htmlFor="dt">받은 시기</label><input id="dt" className="short" name="takenOn" type="text" form="cf" placeholder="2026-03" defaultValue={d.takenOn} /></div>
        {d.norm && <div><span className="k">규준</span><span>{d.norm}</span></div>}
        {primaryType && <div><span className="k">점수</span><span>{SCORE_TYPES[primaryType]?.label ?? primaryType}{range ? ` ${range[0]}~${range[1]}` : ""}</span></div>}
      </div>

      {main.length === 0 ? (
        <div className="dr-empty">
          <h2 style={{ margin: 0 }}>척도 줄이 아직 없어요</h2>
          <p className="sub">결과지를 보고 척도 이름과 값을 한 줄씩 넣어 주세요. 결과지에 없는 내용은 넣지 않습니다.</p>
        </div>
      ) : (
        <section aria-label="척도 표">
          <div className="dr-bar">
            <span className="t14"><span className="strong">{main.length}척도 중 {withValue}개 값 있음</span> <span className="sub">{missing > 0 ? ` · 빠진 척도 ${missing}` : ""}{nEdited > 0 ? ` · 고친 값 ${nEdited}` : ""}</span></span>
            <nav className="dr-seg" aria-label="줄 거르기">
              <Link href={q("")} className={!filter ? "on" : ""}>전체 {main.length}</Link>
              <Link href={q("need")} className={filter === "need" ? "on" : ""}>확인 필요 {nNeed}</Link>
              <Link href={q("edited")} className={filter === "edited" ? "on" : ""}>고친 값 {nEdited}</Link>
            </nav>
          </div>
          <div className="tblwrap">
            <table className="t dr-tbl">
              <thead><tr><th>척도</th>{multi && <th>평정자</th>}<th className="r">값</th><th>구간</th><th>근거 <span style={{ fontWeight: 400 }}>· 신뢰도 낮음만 표시</span></th><th>확인</th></tr></thead>
              <tbody>
                {shown.length === 0 && <tr><td colSpan={multi ? 6 : 5} className="empty">이 조건에 맞는 줄이 없어요.</td></tr>}
                {shown.map((r) => <ScoreRow key={r.id} r={r} d={d} editable={editable} multi={multi} ko={koOf(r)} need={isNeed(r)} />)}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editable && <AddRow d={d} ins={d.instrument} multi={ins.family === "multi_rater" || ins.key === "generic"} open={main.length === 0} />}

      {d.signalsPreview.length > 0 && (
        <section className="dr-notable" aria-labelledby="sg-t">
          <h2 id="sg-t">리더에게 보일 주목 항목</h2>
          {d.signalsPreview.map((s) => (
            <div className="dr-nrow" key={s.key}>
              <span className="t14"><span className="badge outline">{SIGNAL_LABEL[s.category]}</span> <span className="strong" style={{ marginLeft: "var(--s-8)" }}>{s.evidence}</span></span>
              {!done && <label className="chkl"><input type="checkbox" name="hide" value={s.key} form="cf" defaultChecked={hidden.has(s.key)} />빼기</label>}
              {done && hidden.has(s.key) && <span className="t12 sub">뺌</span>}
            </div>
          ))}
          <p className="t12 sub" style={{ marginTop: "var(--s-8)" }}>결과지가 직접 구분한 것만 주목 항목이 돼요.</p>
        </section>
      )}

      <div className="dr-foot">
        <div style={{ display: "grid", gap: "var(--s-8)" }}>
          {!done && b.missing.length > 0 && !b.noValue && (
            <div className="dr-miss"><label className="chkl"><input type="checkbox" name="acceptMissing" value="1" form="cf" />빠진 척도 {b.missing.length}개({b.missing.slice(0, 3).map((m) => m.name).join(", ")}{b.missing.length > 3 ? " 외" : ""})를 빈칸으로 두고 확정할게요</label></div>
          )}
          {done && <p className="t12 sub">값을 고치면 다시 확인 전이 돼요. 확정하면 결과지 원본은 지워져요.</p>}
          {!done && d.original && <p className="t12 sub"><a href={`/hr/diagnostics/${d.id}/original`} target="_blank" rel="noopener">원본 결과지 열기</a> · 확정하면 지워져요(최대 30일 보관).</p>}
          <p className="t12 sub">진단 점수는 육성에만 쓰고, 평가·인사 결정에 쓰지 않습니다.</p>
        </div>
        <details className="confirm" id="delete-diag" style={{ maxWidth: 460 }}>
          <summary className="btn danger sm">이 진단 지우기</summary>
          <form action={deleteDiagnostic} className="box danger">
            <input type="hidden" name="id" value={d.id} />
            <p>{d.leader.name}님의 &lsquo;{d.name}&rsquo; 진단을 지울까요? {done ? "리더 앱에서도 바로 사라지고, " : ""}되돌릴 수 없습니다.</p>
            <button className="btn danger solid sm">지우기</button>
          </form>
        </details>
      </div>
    </>
  );
}

function ScoreRow({ r, d, editable, multi, ko, need }: { r: Row; d: D; editable: boolean; multi: boolean; ko: string; need: boolean }) {
  const sub = !!r.parentScaleKey;
  const blank = isBlank(r);
  const textKind = SCORE_TYPES[r.scoreType as ScoreTypeKey]?.valueKind === "text";
  const fixed = r.origin === "hr_edited" || r.origin === "hr_added";
  const rf = `r-${r.id}`;
  const canEdit = editable && !r.hidden;
  const aiWas = r.aiValue != null ? fmt(r.aiValue) : r.aiValueText ?? "";
  const unit = r.max != null && (sub || r.scoreType === "rating" || r.scoreType === "raw_count") ? ` / ${fmt(r.max)}` : "";
  const band = r.bandPrinted ?? r.bandComputed;
  const reasons = r.confidenceReasons.filter((x) => REASON[x] && x !== "missing_expected");
  const outRange = r.confidenceReasons.includes("out_of_range");
  const where = r.evidencePage ? `${r.evidencePage}쪽${r.evidenceLocator ? ` ${r.evidenceLocator}` : ""}` : r.evidenceLocator || (fixed ? "HR 입력" : "");

  if (sub) {
    return (
      <tr className="sub">
        <td>{r.scaleLabel}</td>{multi && <td />}
        <td className="r num">{blank ? "–" : r.valueText ?? fmt(r.value!)}{unit}</td>
        <td>{r.scoreType === "raw_count" ? "응답 수" : ""}</td>
        <td>{where || "–"}</td><td />
      </tr>
    );
  }
  return (
    <tr className={need || (blank && !r.hidden) ? "need" : ""}>
      <td>
        <div className="dr-sc"><span className="strong">{r.scaleLabel}</span>{ko && ko !== r.scaleLabel && <span className="t12 sub">{ko}</span>}</div>
        {canEdit && (
          <form id={rf} action={saveScoreRow}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="score" value={r.id} /></form>
        )}
      </td>
      {multi && <td className="sub">{r.hidden ? (RATER_GROUPS[r.raterGroup] ?? r.raterGroup) : <>{RATER_GROUPS[r.raterGroup] ?? r.raterGroup}{r.raterCount ? ` ${r.raterCount}명` : ""}</>}</td>}
      <td className="r">
        {r.hidden ? (
          <span className="masked">응답 {r.raterCount}명 · 가림</span>
        ) : (
          <div className="dr-val">
            <span className="in">
              {canEdit ? (
                <input className={`dr-in${fixed ? " edited" : ""}${blank ? " empty" : ""}${textKind ? " wide" : ""}`} type="text" inputMode={textKind ? "text" : "decimal"} form={rf} name={textKind ? "valueText" : "value"}
                  defaultValue={r.value != null ? String(r.value) : r.valueText ?? ""} placeholder={blank ? "값 넣기" : undefined} aria-label={`${r.scaleLabel} 값`} />
              ) : <span className="strong num">{blank ? "–" : r.valueText ?? fmt(r.value!)}</span>}
              {unit && <span className="t12 sub num">{unit.trim()}</span>}
              {canEdit && <button className="btn gh sm dr-save" form={rf} aria-label={`${r.scaleLabel} 값 저장`}>저장</button>}
            </span>
            {r.origin === "hr_edited" && aiWas && <span className="src">HR 수정 · AI {aiWas}</span>}
          </div>
        )}
      </td>
      <td>{blank ? "–" : band ? <>{band}{!r.bandPrinted && <span className="t12 sub"> · 일반 기준</span>}</> : <span className="dim">–</span>}</td>
      <td>
        {blank ? <span className="sub">결과지에서 못 찾음</span> : <span className="dr-ev">{where || "–"}</span>}
        {!blank && r.confidence === "low" && reasons.length > 0 && <div className="dr-low"><span className={`badge ${r.resolved && !outRange ? "" : "warn"}`}>신뢰도 낮음 · {reasons.map((x) => REASON[x]).join(", ")}</span></div>}
      </td>
      <td>
        <ConfirmCell r={r} d={d} need={need} fixed={fixed} outRange={outRange} editable={editable} />
      </td>
    </tr>
  );
}

function ConfirmCell({ r, d, need, fixed, outRange, editable }: { r: Row; d: D; need: boolean; fixed: boolean; outRange: boolean; editable: boolean }) {
  if (r.hidden || isBlank(r)) return null;
  if (need && editable) {
    if (outRange) return <span className="t12 sub">값을 고쳐 주세요</span>;
    return (
      <span className="dr-chk">
        <form action={resolveScoreRow}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="score" value={r.id} />
          <button aria-label={`${r.scaleLabel} 결과지와 맞아요`}><span className="dr-box" /><span>확인</span></button></form>
      </span>
    );
  }
  if (r.resolved && (r.confidence === "low" || fixed)) {
    return (
      <span className="dr-chk">
        <span className="dr-box on"><i className="ic s16 i-check" /></span>{fixed ? "고쳐서 끝" : "확인함"}
        {fixed && r.origin === "hr_added" && editable && (
          <form action={deleteScoreRow}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="score" value={r.id} /><button className="btn ghost sm" aria-label={`${r.scaleLabel} 줄 지우기`}>지우기</button></form>
        )}
      </span>
    );
  }
  return null;
}

function AddRow({ d, ins, multi, open }: { d: D; ins: string; multi: boolean; open: boolean }) {
  const types = Object.entries(SCORE_TYPES) as [ScoreTypeKey, (typeof SCORE_TYPES)[ScoreTypeKey]][];
  const def = scalesOf(ins)[0]?.scoreType ?? getInstrument(ins).scaleScoreType ?? "percentile";
  const groups = Object.entries(RATER_GROUPS);
  return (
    <details className="dr-add" open={open}>
      <summary className="link t14">척도 줄 추가</summary>
      <form action={addScoreRow}>
        <input type="hidden" name="id" value={d.id} />
        <div><label htmlFor="ar-n">척도 이름</label><input id="ar-n" name="scaleLabel" type="text" required placeholder="결과지에 적힌 이름" /></div>
        <div><label htmlFor="ar-t">점수 유형</label>
          <select id="ar-t" name="scoreType" defaultValue={def}>{types.map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        <div><label htmlFor="ar-v">숫자 값</label><input id="ar-v" name="value" type="text" inputMode="decimal" /></div>
        <div><label htmlFor="ar-x">글자 값 (유형·범주일 때)</label><input id="ar-x" name="valueText" type="text" /></div>
        {multi && <div><label htmlFor="ar-g">평정자</label><select id="ar-g" name="raterGroup" defaultValue="self">{groups.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>}
        {multi && <div><label htmlFor="ar-c">응답 수</label><input id="ar-c" name="raterCount" type="text" inputMode="numeric" /></div>}
        {multi && <div><label htmlFor="ar-lo">최소 점수</label><input id="ar-lo" name="min" type="text" inputMode="decimal" placeholder="1" /></div>}
        {multi && <div><label htmlFor="ar-hi">최대 점수</label><input id="ar-hi" name="max" type="text" inputMode="decimal" placeholder="5" /></div>}
        <div><label htmlFor="ar-p">결과지 쪽</label><input id="ar-p" name="page" type="text" inputMode="numeric" /></div>
        <div className="full"><button className="btn gh sm">줄 추가</button></div>
      </form>
    </details>
  );
}
