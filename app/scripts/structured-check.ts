// 구조화 진단 서버 함수 단위 확인(DB 사용, AI 없음). 실행: cd app && DATABASE_URL=... npx tsx scripts/structured-check.ts
// 가상 회사 두 곳을 만들어 확인하고 끝에 지운다. 실패가 하나라도 있으면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../src/lib/db";
import { INSTRUMENTS, SCORE_TYPES, detectInstruments, computeBand } from "../src/lib/instruments";
import { addScore, confirmBlockers, confirmStructured, createEmptyStructured, createStructuredDiagnostics, deleteScore, hrDiagnostic, leaderDiagnostics, legacyDiagnostics, maskRow, normalizeScore, resolveScore, updateScore, writeInhouse360FromLeaderScores, type ScoreInput } from "../src/lib/diag-scores";
import { computeSignals, type SignalRow } from "../src/lib/diag-signals";
import { canonicalDiagName, checkCitations, citationFacts } from "../src/lib/citations";
import { finishCoachReply } from "../src/lib/coach";
import { purgeDiagnosticFiles, readOriginal, storeOriginal } from "../src/lib/diag-files";
import { structuredDiagText } from "../src/lib/diag-text";
import { extractStructured, parseExtraction } from "../src/lib/extract";

let fail = 0, pass = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.log("✗ 실패:", m); } };

async function main() {
  /* 1. 스키마 */
  const docs = path.join(__dirname, "../../docs/specs/diagnostic-schemas.json");
  if (fs.existsSync(docs)) ok(fs.readFileSync(docs, "utf8") === fs.readFileSync(path.join(__dirname, "../src/lib/diagnostic-schemas.json"), "utf8"), "앱 스키마 JSON이 docs/specs 원본과 같음");
  ok(INSTRUMENTS.every((i) => (i.scales ?? []).every((s) => s.scoreType in SCORE_TYPES)), "모든 스키마 척도의 scoreType이 scoreTypes 키");
  const hds = INSTRUMENTS.find((i) => i.key === "hogan_hds")!;
  ok(hds.scales!.length === 11, "HDS 척도 11개");

  /* 2. 정리·검사(순수) */
  const n1 = normalizeScore("hogan_hds", { scaleLabel: "Bold", scoreType: "percentile", value: 92, evidence: { page: 4, locator: "Percentile 표 6행", readFrom: "printed_number" } }, "ai").data;
  ok(n1.scaleKey === "bold" && n1.bandComputed === "High Risk" && n1.confidence === "high", "HDS Bold 92: 계산 구간 High Risk, 신뢰도 높음");
  const n2 = normalizeScore("hogan_hds", { scaleLabel: "Bold", scoreType: "percentile", value: 92, bandPrinted: "Moderate Risk" }, "ai").data;
  ok(n2.bandPrinted === "Moderate Risk" && n2.bandComputed === null && n2.confidenceReasons.includes("band_mismatch") && n2.confidence === "low", "인쇄 구간과 계산 구간이 다르면 인쇄 구간 + 신뢰도 낮음(band_mismatch)");
  ok(normalizeScore("hogan_hds", { scaleLabel: "Bold", scoreType: "percentile", value: 70, evidence: { readFrom: "chart_reading" } }, "ai").data.confidence === "low", "그래프 읽기 값은 항상 신뢰도 낮음");
  ok(normalizeScore("hogan_hds", { scaleLabel: "Bold", scoreType: "percentile", value: 120 }, "ai").data.confidenceReasons.includes("out_of_range"), "AI 범위 밖 값: 저장하되 out_of_range");
  ok(normalizeScore("hogan_hds", { scaleLabel: "Bold", scoreType: "percentile", value: 120 }, "hr_edited").errors.length > 0, "HR 범위 밖 값: 저장 거부(H4)");
  ok(normalizeScore("hogan_hds", { scaleLabel: "대담성", scoreType: "percentile", value: 50 }, "ai").data.scaleKey === "bold", "한국어 이름(koLabel)으로 척도 찾기");
  ok(normalizeScore("hogan_hds", { scaleLabel: "Volatile", scoreType: "raw_count", value: 3, max: 5 }, "ai").data.parentScaleKey === "excitable", "하위척도 → 상위 척도 연결");
  ok(normalizeScore("hogan_hds", { scaleLabel: "Boldness?", scoreType: "percentile", value: 50 }, "ai").data.confidenceReasons.includes("label_fuzzy"), "스키마에 없는 이름은 label_fuzzy");
  ok(normalizeScore("inhouse_360", { scaleLabel: "경청", scoreType: "rating", value: 3.1, min: 1, max: 5, raterGroup: "direct_reports" }, "ai").data.confidenceReasons.includes("rater_count_missing"), "360 응답 수 없음 → rater_count_missing");
  ok(computeBand("hogan_hpi", "ambition", 74.5, false)?.band === "Above Average", "HPI 74.5 → Above Average(경계 소수)");
  const det = detectInstruments("Hogan Development Survey ... Excitable Skeptical Cautious Reserved Leisurely Bold Mischievous Colorful Imaginative Diligent Dutiful");
  ok(det[0]?.key === "hogan_hds", "감지: HDS 결과지 글자 → hogan_hds");
  ok(detectInstruments("2026 리더십 다면 진단 결과 360").map((x) => x.key).includes("inhouse_360"), "감지: 사내 360");
  ok((await extractStructured("x.pdf", new ArrayBuffer(0))) === null, "extractStructured: 빈 파일·AI 미연결이면 null(화면은 빈 표로 엶)");

  /* 2-1. AI 추출 답 검증(parseExtraction, 순수). 가상 Hogan 묶음 결과지 정답으로 만든 가짜 AI 답 */
  {
    const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/hogan-bundle.answers.json"), "utf8"));
    const rawScores = (d: { page: number; scales: { key: string; label: string; value: number; band: string | null; chartOnly?: boolean }[]; subscales: { label: string; parentKey: string; value: number; max: number }[] }) => [
      ...d.scales.map((s) => ({ scaleKey: s.key, scaleLabel: s.label, scoreType: "percentile", value: s.chartOnly ? 60 : s.value, bandPrinted: s.band, page: d.page, locator: `${d.page}쪽 표`, readFrom: s.chartOnly ? "chart_reading" : "printed_number", confidence: s.chartOnly ? "low" : "high", reasons: s.chartOnly ? ["chart_reading"] : [] })),
      ...d.subscales.map((s) => ({ scaleKey: null, scaleLabel: s.label, parentScaleKey: s.parentKey, scoreType: "raw_count", value: s.value, max: s.max, page: d.page, locator: "하위척도 표", readFrom: "printed_number", confidence: "high" })),
    ];
    const raw = {
      diagnostics: fx.diagnostics.map((d: { instrumentKey: string }) => ({ instrumentKey: d.instrumentKey, name: `${d.instrumentKey} 윤도현`, takenOn: "2026-10", norm: "Global", scores: rawScores(d as never) })),
      warnings: ["이 영역의 점수는 새로운 사람을 만날 때 먼저 말을 거는 빈도와 함께 읽어 볼 수 있습니다."],
    };
    // 해석 문장을 척도 이름·위치 칸에 넣은 줄, 값 없는 줄, 같은 척도 다른 값(충돌)을 섞는다
    raw.diagnostics[1].scores.push({ scaleKey: "bold", scaleLabel: "높은 구간의 점수는 바쁜 시기에 혼자 결론을 내리고 싶어지는 마음과 함께 살펴보면 좋습니다", scoreType: "percentile", value: 92 } as never);
    raw.diagnostics[1].scores.push({ scaleKey: "skeptical", scaleLabel: "Skeptical", scoreType: "percentile", value: null } as never);
    raw.diagnostics[0].scores.push({ scaleKey: "adjustment", scaleLabel: "Adjustment", scoreType: "percentile", value: 83, page: 1, readFrom: "printed_number", confidence: "high" } as never);
    const px = parseExtraction(raw, { pageCount: 3 })!;
    ok(px && px.diagnostics.map((d) => d.instrumentKey).join(",") === "hogan_hpi,hogan_hds,hogan_mvpi", "추출 검증: 묶음 결과지 → 진단 3건");
    const hdsX = px.diagnostics[1];
    ok(hdsX.scores.filter((s) => !s.parentScaleKey).length === 10 && !hdsX.scores.some((s) => s.scaleKey === "skeptical"), "추출 검증: 값 없는 척도 줄은 빼고(저장 때 빈 줄로 깖), 해석 문장 줄은 버림");
    ok(!JSON.stringify(px).includes("바쁜 시기에") && !JSON.stringify(px).includes("먼저 말을 거는"), "추출 검증: 결과지 해석 문장은 어느 칸(경고 포함)에도 남지 않음");
    const adj = px.diagnostics[0].scores.filter((s) => s.scaleKey === "adjustment");
    ok(adj.length === 2 && adj.every((s) => s.confidence === "low" && s.confidenceReasons?.includes("conflict")), "추출 검증: 같은 척도 두 값 → 둘 다 신뢰도 낮음(conflict)");
    const aes = px.diagnostics[2].scores.find((s) => s.scaleKey === "aesthetics")!;
    ok(aes && normalizeScore("hogan_mvpi", aes, "ai").data.confidenceReasons.includes("chart_reading"), "추출 검증: 막대만 있는 척도 → 그래프 읽기, 신뢰도 낮음");
    const sub = hdsX.scores.filter((s) => s.parentScaleKey === "bold");
    ok(sub.length === 3 && sub.every((s) => s.confidence !== "low"), "추출 검증: Bold 하위척도 3개(스키마와 같은 수) 신뢰도 유지");
    ok(px.diagnostics.every((d) => d.scores.every((s) => s.evidence?.page)), "추출 검증: 근거 쪽 번호 유지");
    const hint = parseExtraction({ diagnostics: [{ instrumentKey: "generic", name: "누리테크 다면 진단", scores: [{ scaleLabel: "경청·소통", scoreType: "rating", value: 2.8, min: 1, max: 5, raterGroup: "direct_reports", raterCount: 7, page: 1 }] }] }, { hint: "inhouse_360" })!;
    ok(hint.diagnostics[0].instrumentKey === "inhouse_360" && hint.diagnostics[0].detectedBy === "hr", "추출 검증: HR이 고른 진단 종류 우선");
  }

  /* 3. DB: 회사 두 곳 */
  const tag = crypto.randomBytes(4).toString("hex");
  const A = await db.organization.create({ data: { name: `점검A-${tag}`, minRaters: 3 } });
  const B = await db.organization.create({ data: { name: `점검B-${tag}` } });
  try {
    const LA = await db.user.create({ data: { orgId: A.id, email: `la-${tag}@example.com`, name: "가상리더", role: "LEADER" } });
    await db.user.create({ data: { orgId: B.id, email: `lb-${tag}@example.com`, name: "다른회사리더", role: "LEADER" } });

    // HDS: 11개 중 Skeptical 빠짐, Colorful 그래프 읽기, Bold AI 82(실제 92)
    const names = hds.scales!.map((s) => s.name).filter((n) => n !== "Skeptical");
    const scores: ScoreInput[] = names.map((n, i) => ({ scaleLabel: n, scoreType: "percentile", value: n === "Bold" ? 82 : 20 + i * 5, evidence: { page: 4, locator: `Percentile 표 ${i + 1}행`, readFrom: n === "Colorful" ? "chart_reading" : "printed_number" } }));
    scores.push({ scaleLabel: "Volatile", scoreType: "raw_count", value: 3, max: 5, evidence: { page: 6, readFrom: "printed_number" } });
    let threw = false;
    try { await createStructuredDiagnostics(B.id, LA.id, [{ instrumentKey: "hogan_hds", detectedBy: "auto", name: "x", scores }]); } catch { threw = true; }
    ok(threw, "다른 회사 리더로는 진단을 만들 수 없음(orgId)");
    const [hid] = await createStructuredDiagnostics(A.id, LA.id, [{ instrumentKey: "hogan_hds", detectedBy: "auto", name: "Hogan HDS", takenOn: "2026-03", scores }], { fileName: "hogan.pdf" });
    let h = (await hrDiagnostic(A.id, hid))!;
    ok(h.status === "REVIEW" && h.scores.filter((s) => !s.parentScaleKey).length === 11, "HDS 진단 확인 전, 주척도 줄 11개(빠진 Skeptical은 값 없는 줄)");
    ok(h.blockers!.unresolvedLow === 1 && h.blockers!.missing.length === 1 && !h.blockers!.canConfirm, "확정 막힘: 신뢰도 낮음 1줄, 빠진 척도 1개");
    ok((await hrDiagnostic(B.id, hid)) === null, "다른 회사 HR은 진단을 열 수 없음");
    let c = await confirmStructured(A.id, hid);
    ok(!c.ok && /신뢰도 낮음 1줄/.test(c.error), "신뢰도 낮음 남으면 확정 거부(H1)");
    ok(!(await confirmStructured(B.id, hid)).ok, "다른 회사로 확정 불가");
    ok((await leaderDiagnostics(A.id, LA.id)).length === 0, "확정 전 진단은 리더 조회에 없음(H3)");

    const bold = h.scores.find((s) => s.scaleKey === "bold")!;
    ok(!(await updateScore(A.id, bold.id, { value: 120 })).ok, "HR 120 입력 거부(H4)");
    ok(!(await updateScore(B.id, bold.id, { value: 92 })).ok, "다른 회사 줄 수정 불가");
    ok((await updateScore(A.id, bold.id, { value: 92 })).ok, "HR Bold 82 → 92");
    const colorful = h.scores.find((s) => s.scaleKey === "colorful")!;
    ok((await resolveScore(A.id, colorful.id)).ok, "그래프 읽기 줄 확인함");
    c = await confirmStructured(A.id, hid);
    ok(!c.ok && /빠진 척도 1개/.test(c.error), "빠진 척도는 한 번 묻기(이대로 확정할까요)");
    ok((await addScore(A.id, hid, { scaleLabel: "Skeptical", scoreType: "percentile", value: 45 })).ok, "HR이 빠진 Skeptical 추가(H5)");
    h = (await hrDiagnostic(A.id, hid))!;
    const sk = h.scores.filter((s) => s.scaleKey === "skeptical");
    ok(sk.length === 1 && sk[0].origin === "hr_added" && sk[0].value === 45, "Skeptical 출처 HR 추가, 값 없는 줄은 대체됨");
    const b2 = h.scores.find((s) => s.scaleKey === "bold")!;
    ok(b2.value === 92 && b2.origin === "hr_edited" && b2.aiValue === 82, "Bold 92, 출처 HR 수정(AI 값 82)(H2)");
    ok(h.signalsPreview.some((s) => s.category === "pressure_watch" && s.scaleKey === "bold"), "주목 항목 미리보기: Bold High Risk");
    c = await confirmStructured(A.id, hid);
    ok(c.ok, "확정 통과");
    let L = await leaderDiagnostics(A.id, LA.id);
    ok(L.length === 1 && L[0].scores.filter((s) => !s.parentScaleKey).length === 11 && L[0].scores.every((s) => s.value != null), "리더 조회: HDS 11개 척도 값(P1)");
    ok(L[0].scores.find((s) => s.scaleKey === "bold")?.band === "High Risk" && L[0].scores.find((s) => s.scaleKey === "bold")?.bandSource === "computed", "확정 뒤 계산 구간 표시(일반 기준 구분)");
    ok(L[0].signals.length === 1 && L[0].signals[0].evidence.includes("92") && L[0].signals[0].evidence.includes("High Risk"), "주목 항목: Bold 92 · High Risk");
    ok((await leaderDiagnostics(B.id, LA.id)).length === 0, "다른 회사 orgId로 리더 조회 시 없음");
    // 고치면 다시 확인 전
    ok((await updateScore(A.id, b2.id, { value: 92, bandPrinted: null })).ok && (await hrDiagnostic(A.id, hid))!.status === "REVIEW", "확정 뒤 고치면 다시 확인 전");
    ok((await leaderDiagnostics(A.id, LA.id)).length === 0, "다시 확인 전이면 리더 조회에서 빠짐");
    ok((await confirmStructured(A.id, hid, { hiddenSignals: ["pressure_watch:bold", "없는키"] })).ok, "다시 확정(HR이 주목 항목 뺌)");
    L = await leaderDiagnostics(A.id, LA.id);
    ok(L[0].signals.length === 0, "HR이 뺀 주목 항목은 리더에게 없음");
    await confirmStructured(A.id, hid); // 다시 원래대로(주목 항목 보임) — 이미 확정이라 hiddenSignals 비움
    ok((await deleteScore(B.id, b2.id)).ok === false, "다른 회사 줄 삭제 불가");

    // 빈 표(E5): AI 없이 진단 종류만 고름
    const eid = await createEmptyStructured(A.id, LA.id, "hogan_hpi", { name: "Hogan HPI" });
    const e = (await hrDiagnostic(A.id, eid))!;
    ok(e.scores.length === 7 && e.scores.every((s) => s.value == null) && e.blockers!.noValue, "빈 표: HPI 7개 척도 빈 값, 값 없으면 확정 불가");

    // 사내 360: 가림·주목 항목
    const r360: SignalRow[] = [
      ...[["comm", "경청·소통", 4.2, 2.9], ["dir", "방향 제시", 3.8, 4.1], ["exec", "실행·성과", 4.0, 4.4], ["grow", "구성원 육성", 3.5, 3.2]].flatMap(([k, l, sv, ov]) => [
        { scaleKey: k as string, scaleLabel: l as string, parentScaleKey: null, scoreType: "rating", value: sv as number, raterGroup: "self", raterCount: 1, bandPrinted: null, bandComputed: null, bandConfirmed: false, dim: k as string },
        { scaleKey: k as string, scaleLabel: l as string, parentScaleKey: null, scoreType: "rating", value: ov as number, raterGroup: "direct_reports", raterCount: 6, bandPrinted: null, bandComputed: null, bandConfirmed: false, dim: k as string },
      ]),
    ];
    const sig = computeSignals("inhouse_360", r360);
    ok(sig.filter((s) => s.category === "strength").map((s) => s.scaleKey).join() === "exec,dir", "360 강점: 팀원 평균 상위 2개");
    ok(sig.filter((s) => s.category === "development").map((s) => s.scaleKey).join() === "comm,grow", "360 개발 영역: 하위 2개(낮은 순)");
    ok(sig.some((s) => s.category === "perception_gap" && s.scaleKey === "comm" && s.evidence.includes("4.2") && s.evidence.includes("2.9")), "360 인식 차이: 본인 4.2 / 팀원 2.9");
    ok(computeSignals("inhouse_360", r360.map((r) => ({ ...r, value: r.raterGroup === "self" ? r.value : 3.5 + (r.value! % 0.1) }))).filter((s) => s.category !== "perception_gap").length === 0, "영역 간 차이 0.3 미만이면 강점·개발 영역 없음");
    ok(computeSignals("hogan_hpi", [{ scaleKey: "ambition", scaleLabel: "Ambition", parentScaleKey: null, scoreType: "percentile", value: 95, raterGroup: "self", raterCount: null, bandPrinted: "High", bandComputed: null, bandConfirmed: false }]).length === 0, "HPI는 주목 항목 없음");
    const m2 = maskRow({ raterGroup: "peers", raterCount: 2, value: 3.3, valueText: null }, 3, "leader");
    const mm = maskRow({ raterGroup: "manager", raterCount: 1, value: 3.3, valueText: null }, 3, "leader");
    const mh = maskRow({ raterGroup: "manager", raterCount: 1, value: 3.3, valueText: null }, 3, "hr_after");
    ok(m2.hidden && m2.value === null && !mm.hidden && mh.hidden, "응답 2명 집단 가림, 상사 점수는 리더에게 보이고 확정 뒤 HR에는 가림");

    // 사내 360 줄 만들기(설문 마감과 같은 함수)
    const sv = await db.survey.create({ data: { orgId: A.id, source: "HR", title: "점검 설문" } });
    for (const [dim, self, others] of [["comm", 4.2, 2.9], ["dir", 3.8, 4.1]] as const) await db.leaderScore.create({ data: { orgId: A.id, leaderId: LA.id, source: "HR", refId: sv.id, label: "점검 설문", dim, self, others, raters: 6 } });
    const sd = await db.diagnostic.create({ data: { orgId: A.id, leaderId: LA.id, name: "점검 설문", kind: "SURVEY", refId: sv.id, status: "CONFIRMED", confirmedAt: new Date() } });
    ok((await writeInhouse360FromLeaderScores(A.id, sd.id)) === 4, "앱 설문 → 사내 360 점수 줄 4개(영역 2 × 본인·팀원)");
    L = await leaderDiagnostics(A.id, LA.id);
    const s360 = L.find((d) => d.id === sd.id)!;
    ok(s360.instrument === "inhouse_360" && s360.scores.find((s) => s.scaleKey === "comm" && s.raterGroup === "direct_reports")?.raterCount === 6, "사내 360 진단: 팀원 6명 응답 수 보존");
    ok(s360.signals.some((s) => s.category === "development" && s.scaleKey === "comm"), "사내 360 주목 항목: 경청·소통 개발 영역");

    // 이전 방식 진단 → 다시 올려 대신하기
    const old = await db.diagnostic.create({ data: { orgId: A.id, leaderId: LA.id, name: "예전 호건", kind: "FILE", legacy: true, strengths: ["가상"], status: "CONFIRMED", confirmedAt: new Date() } });
    ok((await legacyDiagnostics(A.id)).some((d) => d.id === old.id), "HR 다시 올릴 목록에 이전 방식 진단");
    ok((await leaderDiagnostics(A.id, LA.id)).find((d) => d.id === old.id)?.legacySummary?.strengths[0] === "가상", "이전 방식 진단은 리더에게 이전 요약으로 보임");
    const [nid] = await createStructuredDiagnostics(A.id, LA.id, [{ instrumentKey: "generic", detectedBy: "hr", name: "OO 리더십 진단", scores: [{ scaleLabel: "전략", scoreType: "raw_score", value: 12 }] }], { replacesId: old.id });
    ok((await confirmStructured(A.id, nid)).ok, "일반 구조(기타) 진단 확정");
    ok(!(await leaderDiagnostics(A.id, LA.id)).some((d) => d.id === old.id) && !(await legacyDiagnostics(A.id)).some((d) => d.id === old.id), "대신한 진단 확정 뒤 이전 방식 진단은 리더·HR 목록에서 숨김");

    /* 4. 인용 검사기 */
    L = await leaderDiagnostics(A.id, LA.id);
    const facts = citationFacts(L.map((d) => ({ name: d.name, takenOn: d.takenOn, instrument: d.instrument, legacy: d.legacy, scores: d.scores })));
    const good = "압박 상황에서 의견을 밀어붙이는 쪽으로 기울 수 있습니다. (Hogan HDS Bold 92 · High Risk / 점검 설문 경청·소통 팀원 2.9, 6명)\n근거: Hogan HDS, 점검 설문";
    const rg = checkCitations(good, facts);
    ok(rg.ok && rg.text === good, "인용 검사기: 확정 숫자만 쓴 문장 통과");
    const bad = "Bold 점수가 97점이라 주의가 필요합니다. 하루 3분씩 메모해 보세요. MBTI로 보면 ENTJ 성향입니다. 90일 동안 이어 가 보세요.\n근거: Hogan HDS, MBTI";
    const rb = checkCitations(bad, facts);
    ok(!rb.ok && !rb.text.includes("97") && !rb.text.includes("MBTI") && rb.text.includes("하루 3분") && rb.text.includes("90일"), "인용 검사기: 없는 숫자·받지 않은 진단 문장 삭제, 시간 숫자는 유지");
    ok(rb.text.endsWith("근거: Hogan HDS"), "인용 검사기: 근거 줄에서 받지 않은 진단 뺌");
    ok(!checkCitations("Hogan HPI 결과로 보면 야망이 높습니다.", facts).ok, "받지 않은 HPI 언급 걸러냄(HDS만 받음)");
    ok(checkCitations("점검 설문 경청·소통 팀원 평균은 2.9점(1~5)입니다.", facts).ok, "척도 범위 숫자(1~5) 허용");
    const legacyOnly = citationFacts([{ name: "예전 진단", instrument: "", legacy: true, scores: [] }]);
    ok(!checkCitations("예전 진단에서 경청이 3.2점입니다.", legacyOnly).ok, "이전 방식 진단은 숫자 근거로 인정하지 않음");
    // 연도를 뗀 진단 이름(리더가 알아보는 이름)은 근거로 인정, 이름 안 숫자("360")는 인용 숫자로 보지 않음
    const f360 = citationFacts([{ name: "2026 사내 360 피드백", takenOn: "2026-11", instrument: "inhouse_360", legacy: false, scores: [{ scaleLabel: "의견 듣기", value: 2.9, raterCount: 6, min: 1, max: 5 }] }]);
    const c360 = checkCitations("의견 듣기는 팀원이 덜 보고 있습니다. (사내 360 피드백 의견 듣기 팀원 2.9, 6명)\n근거: 사내 360 피드백", f360);
    ok(c360.ok && c360.text.endsWith("근거: 2026 사내 360 피드백"), "인용 검사기: 연도 뗀 진단 이름 인정, 근거 줄은 전체 이름으로");
    ok(canonicalDiagName("「2026 사내 360 피드백」", ["2026 사내 360 피드백"]) === "2026 사내 360 피드백" && canonicalDiagName("360 피드백", ["2026 사내 360 피드백"]) === null, "진단 이름 맞추기: 괄호 표시 허용, 다른 줄임은 불인정");
    ok(finishCoachReply("답입니다.\n근거: 사내 360 피드백, JD", { truncated: false, diagNames: ["2026 사내 360 피드백"] }).endsWith("근거: 2026 사내 360 피드백, JD"), "코칭 근거 줄: 연도 뗀 이름을 전체 이름으로");
    ok(checkCitations("MBTI 결과는 받은 진단에 없어 유형을 짐작하지 않습니다.", facts).ok, "인용 검사기: 받지 않은 진단을 '없다'고 밝히는 문장은 남김");
    ok(!checkCitations("MBTI 결과는 없지만 ENTJ 성향으로 보이며 Bold 97점입니다.", facts).ok, "인용 검사기: 없다고 말해도 없는 숫자를 쓰면 지움");
    ok(structuredDiagText(L).includes("근거에 쓸 진단 이름(한 줄에 하나, 글자 그대로)"), "AI 문맥 글: 근거에 쓸 진단 이름 목록");
    ok(structuredDiagText(L).includes("Bold: 92") && !structuredDiagText(L).includes("예전 호건"), "AI 문맥 글: 확정 점수 표, 대신된 이전 진단 제외");

    /* 5. 원본 결과지 임시 보관 */
    const saved = process.env.DIAG_FILE_KEY;
    delete process.env.DIAG_FILE_KEY;
    ok((await storeOriginal(A.id, "a.pdf", "application/pdf", Buffer.from("x"))) === null, "키 없으면 원본 보관 안 함(업로드는 계속)");
    process.env.DIAG_FILE_KEY = crypto.randomBytes(32).toString("base64");
    const plain = Buffer.from("%PDF-1.4 가상 결과지 Bold 92");
    const fid = (await storeOriginal(A.id, "hogan.pdf", "application/pdf", plain))!;
    const raw = await db.diagnosticFile.findUnique({ where: { id: fid } });
    ok(raw && !Buffer.from(raw.data).includes(Buffer.from("Bold 92")) && raw.expiresAt.getTime() - Date.now() > 29 * 864e5, "DB에는 암호문만, 30일 기한");
    ok((await readOriginal(A.id, fid))?.data.equals(plain), "같은 회사 HR은 복호화해 열 수 있음");
    ok((await readOriginal(B.id, fid)) === null, "다른 회사는 원본을 열 수 없음");
    const [fd] = await createStructuredDiagnostics(A.id, LA.id, [{ instrumentKey: "generic", detectedBy: "hr", name: "파일 점검", scores: [{ scaleLabel: "전략", scoreType: "raw_score", value: 1 }] }], { fileId: fid });
    await purgeDiagnosticFiles({ orgId: A.id });
    ok(await db.diagnosticFile.findUnique({ where: { id: fid } }), "확정 전·기한 전에는 원본 유지");
    ok((await hrDiagnostic(A.id, fd))?.original?.fileId === fid, "HR 확인 화면에 원본 열기 정보");
    await confirmStructured(A.id, fd);
    ok(!(await db.diagnosticFile.findUnique({ where: { id: fid } })) && (await db.diagnostic.findUnique({ where: { id: fd } }))?.fileId === null, "확정하면 원본 바로 삭제");
    const fid2 = (await storeOriginal(A.id, "b.pdf", "application/pdf", plain, new Date(Date.now() - 31 * 864e5)))!;
    await createStructuredDiagnostics(A.id, LA.id, [{ instrumentKey: "generic", detectedBy: "hr", name: "기한 점검", scores: [] }], { fileId: fid2 });
    const pr = await purgeDiagnosticFiles();
    ok(pr.deleted >= 1 && !(await db.diagnosticFile.findUnique({ where: { id: fid2 } })), "30일 지난 원본은 정리 작업이 지움");
    if (saved) process.env.DIAG_FILE_KEY = saved; else delete process.env.DIAG_FILE_KEY;

    /* 6. 확정 규칙(순수) */
    const br = confirmBlockers("inhouse_360", [{ scaleKey: null, scaleLabel: "x", parentScaleKey: null, value: 9, valueText: null, confidence: "low", confidenceReasons: ["out_of_range"], resolved: true, scoreType: "rating", min: 1, max: 5 }]);
    ok(br.outOfRange === 1 && !br.canConfirm, "범위 밖 값은 확인함으로 넘길 수 없음");
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [A.id, B.id] } } });
  }

  /* 7. 기존 데이터 이전 검사(마이그레이션) */
  const mig = await db.diagnostic.findMany({ where: { kind: { in: ["SURVEY", "BULK"] } }, select: { id: true, orgId: true, leaderId: true, refId: true, instrument: true, _count: { select: { scores: true } } } });
  let bad = 0;
  for (const d of mig) {
    const ls = await db.leaderScore.findMany({ where: { orgId: d.orgId, leaderId: d.leaderId, refId: d.refId ?? "" } });
    const want = ls.reduce((p, s) => p + (s.self != null ? 1 : 0) + (s.others != null ? 1 : 0), 0);
    if (d.instrument !== "inhouse_360" || d._count.scores !== want) bad++;
  }
  ok(bad === 0, `기존 앱 설문·엑셀 진단 ${mig.length}건: 점수 줄 수가 LeaderScore와 같음`);
  const files = await db.diagnostic.count({ where: { kind: "FILE", legacy: false, instrument: "" } });
  ok(files === 0, "기존 결과지(FILE) 진단은 모두 구조화 전 진단(legacy)으로 표시");

  console.log(`\n통과 ${pass}, 실패 ${fail}`);
  await db.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
