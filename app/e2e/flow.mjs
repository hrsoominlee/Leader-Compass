// 전체 흐름 확인: 회사 가입 → 리더 초대 → 진단 결과 불러오기 → AI 문항 설문 → 팀원·리더 응답 → 마감 → 리더 앱
// 실행: 앱을 띄운 뒤 node e2e/flow.mjs  (BASE로 주소, SHOTS로 화면 저장 위치 변경)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { writeFileSync, mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3000";
const SHOTS = process.env.SHOTS || "/tmp/e2e";
mkdirSync(SHOTS, { recursive: true });
const id = Date.now().toString(36);
const hrMail = `hr-${id}@example.com`, l1 = `kim-${id}@example.com`, l2 = `park-${id}@example.com`;
const errs = [];
const local = (u) => u.replace(/^https?:\/\/[^/]+/, BASE);

const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
p.on("pageerror", (e) => errs.push(e.message));
const shot = (pg, n) => pg.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const ok = (c, m) => { if (!c) throw new Error("실패: " + m); console.log("✓", m); };

await p.goto(`${BASE}/signup`);
await p.fill("#org", "테스트 주식회사"); await p.fill("#name", "이HR"); await p.fill("#email", hrMail); await p.fill("#password", "password123");
await p.click("text=가입하고 시작하기"); await p.waitForURL("**/hr");
ok(await p.isVisible("text=AI로 맞춤 문항 만들기"), "회사 가입 후 HR 대시보드와 세 버튼");
await shot(p, "01-hr-dashboard");

for (const [n, e, t] of [["김도윤", l1, "상무 · 신사업영업본부장"], ["박서연", l2, "상무 · 생산본부장"]]) {
  await p.goto(`${BASE}/hr/leaders`);
  await p.fill("#name", n); await p.fill("#email", e); await p.fill("#title", t);
  await p.fill("#jd", "신규 B2B 솔루션 영업 조직 셋업\n기존 영업 인력의 솔루션 영업 전환\n차세대 팀장 3명 육성");
  await p.click("text=등록하고 초대 메일 보내기"); await p.waitForSelector(".okbox");
}
ok(await p.isVisible(`text=${l2}`), "리더 2명 등록");
await shot(p, "02-leaders");

// 1. 진단 결과 불러오기 (100점 척도, 없는 사람 1명 포함)
const csv = `이메일,성명,VIS_방향제시,RES_성과책임,DEV_인재육성,COL_부서협업,COM_경청소통,CHG_변화주도,TXT_개선점\n${l1},김도윤,66,90,56,70,62,66,회의에서 결론이 정해진 느낌이다\n${l2},박서연,80,84,78,74,76,70,현장을 잘 안다\nnobody@example.com,없는사람,50,50,50,50,50,50,\n`;
writeFileSync(`${SHOTS}/diag.csv`, "﻿" + csv);
await p.goto(`${BASE}/hr/import`);
await p.fill("#title", "2026 리더십 역량 진단");
await p.setInputFiles("#file", `${SHOTS}/diag.csv`);
await p.click("text=올리고 AI로 정리하기"); await p.waitForURL(/\/hr\/import\/.+/);
await shot(p, "03-import-review");
await p.click("text=확인했어요. 리더에게 반영"); await p.waitForSelector(".okbox");
ok((await p.textContent(".okbox")).includes("2명에게 반영"), "진단 결과 2명 반영, 없는 사람 1명 건너뜀");

// 2. AI 맞춤 문항 설문
await p.goto(`${BASE}/hr/surveys/new?source=AI`);
for (const bx of await p.$$("input[name=leader]")) await bx.check();
await p.click("text=AI로 문항 만들기"); await p.waitForURL(/\/hr\/surveys\/(?!new).+/);
ok((await p.$$("input[name^='q:']")).length >= 5, "AI 문항 설문 생성(문항 5개 이상)");
const raterBoxes = await p.$$("textarea[name^='raters:']");
for (const [i, tb] of raterBoxes.entries()) await tb.fill([1, 2, 3, 4].map((k) => `m${i}${k}-${id}@example.com`).join(", "));
await p.click("form:has(textarea[name^='raters:']) button:has-text('저장')"); await p.waitForSelector(".okbox");
await p.check("input[name=reviewed]"); await p.click("text=배포하기");
await p.waitForSelector("text=배포했습니다");
ok(await p.isVisible("text=배포했습니다"), "설문 배포 " + ((await p.$(".alert")) ? await p.textContent(".alert") : ""));
await shot(p, "04-survey-live");

// 보낸 메일에서 링크 읽기
await p.goto(`${BASE}/hr/outbox`);
const rowsM = await p.$$eval("tbody tr", (trs) => trs.map((tr) => [tr.children[2]?.textContent || "", tr.querySelector(".copy")?.textContent || ""]));
const links = rowsM.map((r) => r[1]);
// 김도윤 팀원 링크 4개 먼저, 박서연 팀원 링크 4개 뒤
const raterLinks = [...rowsM.filter((r) => r[1].includes("/r/") && r[0].includes("김도윤")), ...rowsM.filter((r) => r[1].includes("/r/") && r[0].includes("박서연"))].map((r) => r[1]);
ok(raterLinks.length === 8, `팀원 링크 ${raterLinks.length}개 발송함에 기록`);
await shot(p, "05-outbox");

// 팀원 응답: 리더별 4명 중 김도윤 쪽 3명, 박서연 쪽 2명만 응답
const rp = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
let answered = 0;
for (const [i, link] of raterLinks.entries()) {
  const leaderIdx = Math.floor(i / 4), k = i % 4;
  if ((leaderIdx === 0 && k === 3) || (leaderIdx === 1 && k >= 2)) continue;
  await rp.goto(local(link));
  const groups = await rp.$$(".likert");
  for (const [gi, g] of groups.entries()) await (await g.$$("label"))[((gi + k) % 3) + 1].click();
  const ta = await rp.$("textarea"); if (ta) await ta.fill(`먼저 물어봐 주시면 좋겠어요 (${k})`);
  if (answered === 0) await shot(rp, "06-rater");
  await rp.click("text=제출하기"); await rp.waitForSelector("text=응답해 주셔서 감사합니다");
  answered++;
}
ok(answered === 5, "팀원 5명 응답(로그인 없이)");

// 리더 초대 수락 → 동의 → 셀프 체크
const lp = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
lp.on("pageerror", (e) => errs.push(e.message));
const kimInvite = links.filter((l) => l.includes("/invite/")).pop();
await lp.goto(local(kimInvite));
await lp.fill("#password", "leaderpass1"); await lp.click("button:has-text('시작하기')"); await lp.waitForURL("**/me");
await lp.click("text=확인했어요, 시작하기");
await lp.waitForSelector("text=지금 응답하기");
ok(true, "리더 홈에 응답 요청 표시");
await shot(lp, "07-leader-home");
await lp.click("text=지금 응답하기"); await lp.waitForURL("**/me/survey/**");
for (const g of await lp.$$(".likert")) await (await g.$$("label"))[3].click();
await lp.click("text=제출하기"); await lp.waitForSelector("text=응답을 보냈어요");

// HR 마감
await p.goto(`${BASE}/hr/surveys`); await p.click("table a"); await p.click("text=마감하고 결과 반영"); await p.waitForSelector("text=마감했습니다");
const closeMsg = await p.textContent(".okbox");
ok(closeMsg.includes("1명에게 결과가 반영") && closeMsg.includes("반영하지 않았습니다"), "마감: 기준 넘은 리더만 반영, 미달 리더는 익명 보호");

// 리더 프로필(진단 + AI 문항 합침), 성장 계획, 코칭
await lp.goto(`${BASE}/me/profile`);
ok((await lp.isVisible("text=자체 진단")) && (await lp.isVisible("text=AI 맞춤 문항")), "리더 프로필에 두 결과 합쳐짐");
await shot(lp, "08-leader-profile");
await lp.goto(`${BASE}/me/grow`); await lp.click("button:has-text('이 행동으로 시작') >> nth=0");
await lp.click("button:has-text('했어요') >> nth=0"); await lp.waitForSelector("text=오늘 기록");
ok(true, "성장 계획 시작과 오늘 기록");
await shot(lp, "09-leader-grow");
await lp.goto(`${BASE}/me/coach`); await lp.fill("input[type=text][name=q]", "팀장이 보고할 때 자꾸 답을 먼저 주게 돼요"); await lp.click("button:has-text('보내기')");
await lp.waitForSelector(".m.bot >> nth=1", { timeout: 90000 });
ok(true, "AI 코칭 답변 저장");
await shot(lp, "10-leader-coach");

// 다른 회사는 이 데이터를 못 봄
const op = await (await b.newContext()).newPage();
await op.goto(`${BASE}/signup`); await op.fill("#org", "다른 회사"); await op.fill("#name", "최HR"); await op.fill("#email", `other-${id}@example.com`); await op.fill("#password", "password123");
await op.click("text=가입하고 시작하기"); await op.waitForURL("**/hr");
await op.goto(`${BASE}/hr/leaders`);
ok(!(await op.isVisible(`text=${l1}`)), "다른 회사 HR은 이 회사 리더를 볼 수 없음");

// 대화 기록 정책: 끔 상태 대화는 HR이 못 봄
await p.goto(`${BASE}/hr/leaders`); await p.click("text=김도윤"); 
ok(!(await p.isVisible("text=코칭 대화 보기")), "대화 기록 정책 꺼짐: HR에 대화 보기 없음");

// 로그인 잠금: 5번 틀리면 잠김
const xp = await (await b.newContext()).newPage();
for (let i = 0; i < 6; i++) { await xp.goto(`${BASE}/login`); await xp.fill("#email", hrMail); await xp.fill("#password", "wrong-pass"); await xp.click("button:has-text('로그인')"); await xp.waitForSelector(".err"); }
ok((await xp.textContent(".err")).includes("잠갔습니다"), "로그인 5번 실패 시 잠금");
await xp.goto(`${BASE}/forgot`); await xp.fill("#email", hrMail); await xp.click("text=재설정 링크 받기");
await xp.waitForSelector("text=재설정 링크를 보냈습니다"); ok(true, "비밀번호 재설정 요청 화면");

ok(errs.length === 0, `브라우저 오류 0건 ${errs.join(" | ")}`);
await b.close();
