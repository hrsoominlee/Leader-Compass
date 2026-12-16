// 구조화 진단 화면 확인용 가상 데이터 덧붙이기(로컬 DB 전용). 먼저 showcase-seed.ts를 실행해 한결테크(가상)를 만든 뒤 실행합니다.
//  - 한서윤: 확인 전 Hogan HDS·HPI·MVPI(같은 결과지): 빠진 척도, 그래프 읽기, 이름 다름, 구간 불일치, 하위척도 포함
//  - 윤도현: 확정된 사내 360(평정자 4집단, 동료 2명이라 가림)과 MBTI
// 실행: cd app && npx tsx scripts/diag-ui-seed.ts
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { createStructuredDiagnostics, confirmStructured, type ScoreInput } from "../src/lib/diag-scores";

async function main() {
  const org = await db.organization.findFirst({ where: { name: "한결테크(가상)" }, select: { id: true } });
  if (!org) throw new Error("먼저 npx tsx scripts/showcase-seed.ts");
  const han = await db.user.findFirstOrThrow({ where: { orgId: org.id, name: "한서윤" } });
  const yoon = await db.user.findFirstOrThrow({ where: { orgId: org.id, name: "윤도현" } });
  for (const d of await db.diagnostic.findMany({ where: { orgId: org.id, leaderId: { in: [han.id, yoon.id] }, instrument: { in: ["hogan_hds", "hogan_hpi", "hogan_mvpi", "inhouse_360", "mbti"] }, fileName: { in: ["hogan-2026-03.pdf", "ui-seed.pdf"] } }, select: { id: true } })) await db.diagnostic.delete({ where: { id: d.id } });

  const ans = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/hogan-bundle.answers.json"), "utf8"));
  const nm = { hogan_hpi: "Hogan HPI", hogan_hds: "Hogan HDS", hogan_mvpi: "Hogan MVPI" } as Record<string, string>;
  const items = ans.diagnostics.map((d: { instrumentKey: string; page: number; scales: { key: string; label: string; value: number; band: string | null }[]; subscales?: { label: string; parentKey: string; value: number; max: number }[] }) => ({
    instrumentKey: d.instrumentKey, detectedBy: "auto" as const, name: nm[d.instrumentKey], takenOn: "2026-03", norm: "Global", pageCount: 12,
    scores: [
      ...d.scales.filter((s) => !(d.instrumentKey === "hogan_hds" && s.key === "skeptical")).map((s, i): ScoreInput => {
        const hds = d.instrumentKey === "hogan_hds";
        return {
          scaleKey: s.key, scaleLabel: hds && s.key === "mischievous" ? "Mischevious" : s.label, scoreType: "percentile", value: s.value, bandPrinted: hds && s.key === "bold" ? "Moderate Risk" : s.band,
          evidence: { page: d.page + 3, locator: `표 ${i + 1}행`, readFrom: hds && s.key === "leisurely" ? "chart_reading" : "printed_number" },
        };
      }),
      ...(d.subscales ?? []).map((s): ScoreInput => ({ scaleLabel: s.label, parentScaleKey: s.parentKey, scoreType: "raw_count", value: s.value, max: s.max, evidence: { page: d.page + 3, locator: "하위척도 표", readFrom: "printed_number" } })),
    ],
  }));
  const ids = await createStructuredDiagnostics(org.id, han.id, items, { fileName: "hogan-2026-03.pdf" });
  // HPI·MVPI는 확인 끝으로(탭 표시), HDS만 확인 전으로 둔다.
  const rest = await db.diagnostic.findMany({ where: { id: { in: ids }, instrument: { in: ["hogan_hpi", "hogan_mvpi"] } }, select: { id: true } });
  for (const r of rest) { await db.diagnosticScore.updateMany({ where: { diagnosticId: r.id }, data: { resolved: true } }); const c = await confirmStructured(org.id, r.id, { acceptMissing: true }); if (!c.ok) console.error(c.error); }

  // 윤도현: 사내 360 + MBTI(확정)
  const a360 = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/inhouse-360.answers.json"), "utf8")).diagnostics[0];
  const rows: ScoreInput[] = a360.rows.map((r: { label: string; raterGroup: string; raterCount: number; value: number }) => ({
    scaleLabel: r.label, scoreType: "rating", min: 1, max: 5, raterGroup: r.raterGroup, raterCount: r.raterCount, value: r.value, evidence: { page: 1, locator: "영역별 평균", readFrom: "printed_number" },
  }));
  const mbti: ScoreInput[] = [
    { scaleKey: "type", scaleLabel: "Reported type", scoreType: "type_letter", valueText: "ENTJ", evidence: { page: 1, readFrom: "printed_number" } },
    { scaleKey: "ei", scaleLabel: "Extraversion–Introversion", scoreType: "category", valueText: "Moderate", subtype: "E", evidence: { page: 2, readFrom: "printed_number" } },
    { scaleKey: "sn", scaleLabel: "Sensing–Intuition", scoreType: "category", valueText: "Clear", subtype: "N", evidence: { page: 2, readFrom: "printed_number" } },
    { scaleKey: "tf", scaleLabel: "Thinking–Feeling", scoreType: "category", valueText: "Slight", subtype: "T", evidence: { page: 2, readFrom: "printed_number" } },
    { scaleKey: "jp", scaleLabel: "Judging–Perceiving", scoreType: "category", valueText: "Very Clear", subtype: "J", evidence: { page: 2, readFrom: "printed_number" } },
  ];
  const ids2 = await createStructuredDiagnostics(org.id, yoon.id, [
    { instrumentKey: "inhouse_360", detectedBy: "hr", name: "사내 360 리더십 서베이", takenOn: "2026-11", scores: rows },
    { instrumentKey: "mbti", detectedBy: "auto", name: "MBTI", takenOn: "2026-05", scores: mbti },
  ], { fileName: "ui-seed.pdf" });
  for (const id of ids2) { await db.diagnosticScore.updateMany({ where: { diagnosticId: id }, data: { resolved: true } }); const c = await confirmStructured(org.id, id, { acceptMissing: true }); if (!c.ok) console.error(c.error); }
  const hds = await db.diagnostic.findFirstOrThrow({ where: { leaderId: han.id, instrument: "hogan_hds" }, select: { id: true } });
  console.log(JSON.stringify({ hdsId: hds.id }));
}
main().finally(() => db.$disconnect());
