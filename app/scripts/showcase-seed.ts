// 시연용 가상 회사 만들기(로컬 DB 전용, 운영 DB에 쓰지 않음). 화면 캡처와 시연에 씁니다.
// 실행: cd app && npx tsx scripts/showcase-seed.ts   → 마지막 줄에 로그인 정보(JSON)를 찍습니다.
// 지우기: npx tsx scripts/showcase-seed.ts clean
// 사람·회사·점수는 모두 가상입니다(example.com). 코칭 답은 AI 품질 점검(ai-check, 실제 모델)이 같은 가상 리더·진단으로 받은 답을 그대로 넣습니다.
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { createStructuredDiagnostics, confirmStructured, leaderDiagnostics, type ScoreInput } from "../src/lib/diag-scores";

const ORG = "한결테크(가상)";
const DAY = 864e5;

async function clean() {
  for (const o of await db.organization.findMany({ where: { name: ORG }, select: { id: true } })) await db.organization.delete({ where: { id: o.id } });
}

const COACH = [
  {
    q: "다음 주에 분기 목표 회의를 하는데, 팀원들이 숫자 목표에 부담을 느끼는 것 같아요. 회의를 어떻게 시작하면 좋을까요?",
    a: `숫자 목표는 방향이 분명해서 팀이 헷갈리지 않는다는 점에서 서윤님의 강점입니다(2026 사내 360 피드백). 다만 회의에서 결론이 먼저 나와 의견을 낼 틈이 없다고 느끼는 팀원이 있을 수 있어요(마음결 리더십 스타일 진단 개발 영역). 그래서 이번에는 숫자를 던지는 대신 질문으로 시작해 보시길 권합니다.

1. 지난 분기에 잘된 일을 한두 가지 구체적으로 짚어 주세요. 잘한 일을 알아봐 주는 말을 바라는 의견이 있었으니, 숫자 이야기 전에 분위기를 열어 주는 역할도 합니다(2026 사내 360 피드백).

2. 그다음 "이번 분기 목표는 아직 초안입니다. 어디가 부담되는지 먼저 듣고 싶어요"라고 말하고 팀원 이야기를 먼저 들으세요. 말을 끝까지 들어 달라는 바람이 있었으니, 중간에 정리하거나 결론을 내지 말고 되물어 보세요(2026 사내 360 피드백).

3. 목표 숫자는 유지하되, 달성 방법은 팀원이 제안하게 하세요. "이 숫자를 맞추려면 무엇이 필요할까요?"처럼 물으면 스스로 판단하도록 돕는 방향과도 맞습니다.

4. 서윤님의 결론과 최종 정리는 회의 마지막에 하세요. 일정이 밀리면 말이 짧아지고 지시가 늘 수 있다고 하니, 시작 전에 이 점을 한 번 떠올려 두면 좋습니다(마음결 리더십 스타일 진단).

근거: 마음결 리더십 스타일 진단, 2026 사내 360 피드백`,
  },
];

async function main() {
  // growth-timetravel.mjs는 명령줄 부분에 top-level await가 있어 동적으로 불러온다.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T: any = await import("./growth-timetravel.mjs");
  await clean();
  if (process.argv[2] === "clean") { console.log("지웠습니다"); return; }
  const tag = "show" + Date.now().toString(36);
  const F = await T.createFixture(db, { tag, orgName: ORG, leaders: ["한서윤", "윤도현", "김도윤", "박서연", "최민준", "정하은"] });
  const org = F.org.id;
  await db.organization.update({ where: { id: org }, data: { leaderPrinciples: "팀원이 스스로 판단하도록 돕는 리더" } });
  await db.user.update({ where: { id: F.hr.id }, data: { name: "정유진", title: "HR 관리자" } });
  const titles = ["영업기획팀 팀장", "생산기술팀 팀장", "신사업영업본부 상무", "물류운영팀 팀장", "재무팀 팀장", "고객지원팀 팀장"];
  for (const [i, l] of F.leaders.entries()) await db.user.update({ where: { id: l.id }, data: { title: titles[i] } });
  const [han, yoon, ...rest] = F.leaders;
  await db.user.update({ where: { id: han.id }, data: { jd: "영업기획팀(팀원 6명) 리드. 분기 영업 목표 수립, 지역 영업팀 실적 분석 보고, 신규 프로모션 기획. 주간 실적 회의 진행." } });

  // 한서윤: 진단 2개(AI 점검과 같은 가상 결과지 내용), HR 확인 완료
  const now = new Date();
  await db.diagnostic.create({ data: { orgId: org, leaderId: han.id, name: "마음결 리더십 스타일 진단", takenOn: "2026-09", kind: "FILE", fileName: "style-report.pdf", legacy: true, status: "CONFIRMED", confirmedAt: now,
    strengths: ["목표를 숫자로 정리해 빠르게 공유하는 편", "마감 일정 관리가 꼼꼼한 편"], devAreas: ["회의에서 결론을 먼저 말해 의견이 덜 나옴", "보고서를 직접 고쳐 써 위임 폭이 좁음"], risks: ["일정이 밀리면 말이 짧아지고 지시가 늘어남"], detail: "방향 제시 82, 실행 추진 88, 경청 41, 위임 38, 감정 조절 55(100점 기준)." } });
  await db.diagnostic.create({ data: { orgId: org, leaderId: han.id, name: "2026 사내 360 피드백", takenOn: "2026-11", kind: "FILE", fileName: "feedback-360.pdf", legacy: true, status: "CONFIRMED", confirmedAt: now,
    strengths: ["방향이 분명하다는 팀원 의견", "바쁜 시기에도 일정을 놓치지 않음"], devAreas: ["의견 듣기 팀원 2.9점, 본인 4.0점으로 차이", "칭찬과 인정이 적다는 의견(팀원 2.7점)"], risks: [], detail: "팀원 6명 응답. 목표 공유 4.4, 일의 마무리 4.6, 의견 듣기 2.9, 성장 지원 3.1, 칭찬과 인정 2.7(5점 만점)." } });

  // 종합 해석: AI 점검(실제 모델)이 같은 두 진단으로 받은 답. 앱과 같은 키로 넣어 두면 화면이 AI를 다시 부르지 않는다.
  const sd = await leaderDiagnostics(org, han.id);
  const key = "v2|" + sd.map((d) => `${d.id}:${d.confirmedAt?.getTime() ?? 0}`).sort().join(",");
  await db.user.update({ where: { id: han.id }, data: { synth: fs.readFileSync(path.join(__dirname, "fixtures/showcase-synth.txt"), "utf8").trim(), synthKey: key } });

  // 윤도현: 호건 3종 결과지(가상)를 척도 표로 넣고 HR 확인
  const ans = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/hogan-bundle.answers.json"), "utf8"));
  const items = ans.diagnostics.map((d: { instrumentKey: string; page: number; scales: { key: string; label: string; value: number; band: string | null }[]; subscales?: { label: string; parentKey: string; value: number; max: number }[] }) => ({
    instrumentKey: d.instrumentKey, detectedBy: "auto" as const, name: { hogan_hpi: "Hogan HPI", hogan_hds: "Hogan HDS", hogan_mvpi: "Hogan MVPI" }[d.instrumentKey] ?? d.instrumentKey, takenOn: ans.takenOn,
    scores: [
      ...d.scales.map((s): ScoreInput => ({ scaleKey: s.key, scaleLabel: s.label, scoreType: "percentile", value: s.value, bandPrinted: s.band, evidence: { page: d.page, readFrom: "printed_number" } })),
      ...(d.subscales ?? []).map((s): ScoreInput => ({ scaleLabel: s.label, parentScaleKey: s.parentKey, scoreType: "raw_count", value: s.value, max: s.max, evidence: { page: d.page, readFrom: "printed_number" } })),
    ],
  }));
  const ids = await createStructuredDiagnostics(org, yoon.id, items, { fileName: "hogan-bundle.pdf" });
  await db.diagnosticScore.updateMany({ where: { diagnosticId: { in: ids } }, data: { resolved: true, bandConfirmed: true } });
  for (const id of ids) {
    const r = await confirmStructured(org, id, { acceptMissing: true });
    if (!r.ok) console.error("확인 실패", id, r.error);
  }

  // 성장 계획: 한서윤 36일째(실행 5주차), 나머지 리더도 기록이 있어야 HR 주간 성공률이 열린다(3명 이상)
  const runWeeks = (pat: string[]) => pat.flatMap((w, i) => T.weekRows(i + 2, w, "RUN", i < 2 ? 1 : 2));
  const plans = [
    { l: han, today: 36, newB: "주간 실적 회의에서 결론을 말하기 전에 팀원 두 명에게 먼저 묻는다", situation: "주간 실적 회의", weeks: ["dmdnmdd", "ddmdndd", "dddmdnd", "ddddmdd", "dd-----"] },
    { l: rest[0], today: 29, newB: "보고서를 직접 고치기 전에 고칠 곳만 짚어 준다", situation: "보고서 검토", weeks: ["mdmdnmd", "ddmdmdn", "dddmndd", "d------"] },
    { l: rest[1], today: 33, newB: "1:1 면담에서 잘한 일 하나를 먼저 말한다", situation: "1:1 면담", weeks: ["dmmdnnd", "mddmddn", "ddmdddn", "dmdddnd", "-------"] },
    { l: rest[2], today: 22, newB: "회의 끝에 팀원 의견을 한 줄씩 듣는다", situation: "팀 회의", weeks: ["mmdmdnd", "dmdmddn", "d------"] },
  ];
  for (const p of plans) {
    const h = await T.createRunPlan(db, { orgId: org, leaderId: p.l.id, today: p.today, runDay: 8, newB: p.newB, situation: p.situation, baseline: 25, level: 2, selfPraise: "오늘도 먼저 물었다. 잘했다." });
    await T.putLogs(db, h.id, [...T.weekRows(1, "dmmnmdm", "OBS"), ...runWeeks(p.weeks)]);
  }

  // AI 코칭 대화(한서윤): 실제 모델 답
  let t = Date.now() - 2 * 3600e3;
  for (const c of COACH) {
    await db.chatMessage.create({ data: { leaderId: han.id, role: "me", text: c.q, createdAt: new Date(t) } });
    await db.chatMessage.create({ data: { leaderId: han.id, role: "bot", text: c.a, createdAt: new Date(t + 11e3) } });
    t += 60e3;
  }
  console.log(JSON.stringify({ orgId: org, hr: F.hr.email, han: han.email, yoon: yoon.email, password: T.PASSWORD, day: DAY }));
}

main().finally(() => db.$disconnect());
