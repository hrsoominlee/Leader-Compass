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
ok((await p.textContent(".policy")).includes("육성 전용") && (await p.$$(".policy")).length >= 2, "진단 결과 불러오기·결과지 올리기 카드에 육성 전용 안내");
await p.click("text=올리고 AI로 정리하기"); await p.waitForURL(/\/hr\/import\/.+/);
await shot(p, "03-import-review");
await p.click("text=확인했어요. 리더에게 반영"); await p.waitForSelector(".okbox");
ok((await p.textContent(".okbox")).includes("2명에게 반영"), "진단 결과 2명 반영, 없는 사람 1명 건너뜀");

// 2. AI 맞춤 문항 설문
await p.goto(`${BASE}/hr/surveys/new?source=AI`);
for (const bx of await p.$$("input[name=leader]")) await bx.check();
await p.click("text=AI로 문항 만들기"); await p.waitForURL(/\/hr\/surveys\/(?!new).+/);
ok((await p.$$("input[name^='q:']")).length >= 5, "AI 문항 설문 생성(문항 5개 이상)");
// 칸 순서에 기대지 않고 리더 이름으로 찾는다: 김도윤 m0x, 박서연 m1x
const raterIds = Object.fromEntries(await p.$$eval("textarea[name^='raters:']", (tas) => tas.map((ta) => [ta.parentElement.querySelector("b").firstChild.textContent.trim(), ta.id])));
ok(raterIds["김도윤"] && raterIds["박서연"], "설문 대상 리더 2명 팀원 이메일 칸");
for (const [i, n] of ["김도윤", "박서연"].entries()) await p.fill(`[id="${raterIds[n]}"]`, [1, 2, 3, 4].map((k) => `m${i}${k}-${id}@example.com`).join(", "));
await p.click("form:has(textarea[name^='raters:']) button:has-text('저장')"); await p.waitForSelector(".okbox");
// 저장 뒤 화면이 다시 그려지면서 체크가 풀릴 수 있어, 화면이 멈춘 뒤 체크하고 남아 있는지 확인한다.
await p.waitForLoadState("networkidle");
for (let i = 0; i < 5 && !(await p.isChecked("input[name=reviewed]")); i++) { await p.check("input[name=reviewed]"); await p.waitForTimeout(300); }
await p.click("text=배포하기");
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
ok(await p.isVisible("text=메일 연결 전 시험용"), "메일 미연결: 발송함에 팀원 링크 익명성 경고");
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
{
  const c = await lp.textContent("body");
  ok(c.includes("Anthropic") && c.includes("국외 이전") && c.includes("지금 연습 중인 행동 이름") && c.includes("HR에 공유되지 않습니다") && c.includes("동의 철회"), "동의 화면: 수집 항목·AI·국외 이전·HR이 보는 것·철회 방법");
  ok(await lp.isVisible("text=동의하지 않고 나가기"), "동의 화면: 동의하지 않음 버튼");
}
await lp.click("text=동의하고 시작하기");
await lp.waitForSelector("text=지금 응답하기");
{
  const bar = lp.locator("#policy");
  ok((await bar.locator("summary").textContent()).includes("육성 전용 · 코칭 대화는 HR에 공유되지 않습니다") && !(await lp.isVisible("#policy .full")), "리더 앱 상단 정책 한 줄");
  // 글자 대비 4.5:1 이상
  const ratio = await bar.locator("summary span").first().evaluate((el) => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const a = lum(rgb(getComputedStyle(el).color)), b2 = lum(rgb(getComputedStyle(el.closest("details")).backgroundColor));
    return (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05);
  });
  await bar.locator("summary").click();
  ok(ratio >= 4.5 && (await lp.isVisible("#policy .full >> text=국외 이전")), `정책 줄 대비 ${ratio.toFixed(1)}:1, 누르면 동의 안내 전체`);
  await bar.locator("summary").click();
}
ok(true, "리더 홈에 응답 요청 표시");
await shot(lp, "07-leader-home");
await lp.click("text=지금 응답하기"); await lp.waitForURL("**/me/survey/**");
for (const g of await lp.$$(".likert")) await (await g.$$("label"))[3].click();
await lp.click("text=제출하기"); await lp.waitForSelector("text=응답을 보냈어요");

// HR 마감
await p.goto(`${BASE}/hr/surveys`); await p.click("table a"); await p.click("text=마감하고 결과 반영"); await p.waitForSelector("text=마감했습니다");
const closeMsg = await p.textContent(".okbox");
ok(closeMsg.includes("1명에게 결과가 반영") && closeMsg.includes("반영하지 않았습니다"), "마감: 기준 넘은 리더만 반영, 미달 리더는 익명 보호");

// 팀원 주관식 코멘트는 HR 진단 확인 화면에 보이지 않음(리더 본인 앱에만)
await p.goto(`${BASE}/hr/leaders`); await p.click("text=김도윤"); await p.waitForURL(/\/hr\/leaders\/.+/); await p.waitForSelector("a[href^='/hr/diagnostics/']");
const diagHrefs = await p.$$eval("a[href^='/hr/diagnostics/']", (as) => as.map((a) => a.getAttribute("href")));
let cmtLeak = false;
for (const h of diagHrefs) { await p.goto(`${BASE}${h}`); if ((await p.textContent("main")).includes("먼저 물어봐 주시면")) cmtLeak = true; }
ok(diagHrefs.length >= 2 && !cmtLeak, `HR 진단 확인 화면 ${diagHrefs.length}개에 팀원 코멘트 비노출`);

// 어떤 진단이든 결과지로 넣기(여기서는 호건 형식 텍스트). AI가 없으면 HR이 직접 적고 확인한다.
writeFileSync(`${SHOTS}/hogan.txt`, "Hogan HPI 결과 요약\n야망 85, 사교성 70, 대인 감수성 40, 신중성 35\n");
await p.goto(`${BASE}/hr/leaders`); await p.click("text=김도윤");
await p.fill("#dn", "Hogan HPI"); await p.fill("#dt", "2026-03"); await p.setInputFiles("#df", `${SHOTS}/hogan.txt`);
await p.click("text=올리고 요약 확인하기"); await p.waitForURL(/\/hr\/diagnostics\/.+/);
await p.fill("#s", "목표를 높게 잡고 밀어붙이는 편"); await p.fill("#v", "팀원 감정 신호를 놓치기 쉬움"); await p.fill("#r", "압박 상황에서 결론을 서두름");
await p.click("text=확인했어요. 리더에게 보이기"); await p.waitForSelector("text=이제 리더 앱에 보입니다");
ok(await p.isVisible("text=확인됨 · 리더 앱에 보임"), "결과지(호건) 올리기 → HR 확인");
await shot(p, "11-hr-diag-review");
// 진단 지우기: 화면 안 확인 단계를 거쳐야 지워짐
await p.goto(`${BASE}/hr/leaders`); await p.click("text=김도윤"); await p.waitForURL(/\/hr\/leaders\/.+/);
ok((await p.textContent(".policy")).includes("육성 전용") && (await p.textContent(".policy")).includes("팀원 코멘트는 리더 본인 앱에서만"), "리더 상세에 육성 전용 안내 항상 표시");
await p.fill("#dn", "삭제 시험"); await p.click("text=올리고 요약 확인하기"); await p.waitForURL(/\/hr\/diagnostics\/.+/);
ok(!(await p.isVisible("button:has-text('지우기')")), "진단 지우기: 처음엔 확인 버튼이 숨어 있음");
await p.click("#delete-diag summary");
ok(await p.isVisible("text=되돌릴 수 없습니다"), "진단 지우기: 리더 이름·진단 이름과 되돌릴 수 없음 안내");
await p.click("#delete-diag button:has-text('지우기')"); await p.waitForSelector("text=진단을 지웠습니다");
ok(!(await p.isVisible("text=삭제 시험")), "진단 지우기 확인 후 삭제");

// 리더: 받은 진단 목록(엑셀 일괄 + 앱 설문 + 호건) 3개, 진단 문의
await lp.goto(`${BASE}/me`);
ok(await lp.isVisible("text=받은 진단 3개"), "리더 홈에 받은 진단 목록 3개");
await lp.click("text=진단에 대해 HR에 묻기"); await lp.fill("textarea[name=text]", "작년에 받은 MBTI 결과도 넣을 수 있나요?"); await lp.click("text=HR에 보내기");
await lp.waitForSelector("text=HR에 보냈어요");
await p.goto(`${BASE}/hr`); await p.fill("textarea[name=answer]", "네, 결과지를 보내 주시면 올려 드릴게요."); await p.click("text=답 보내기"); await p.waitForSelector("text=답을 보냈습니다");
await lp.goto(`${BASE}/me`); ok(await lp.isVisible("text=결과지를 보내 주시면"), "진단 문의 → HR 답 → 리더 홈에 표시");

// 리더 프로필: 진단별 카드
await lp.goto(`${BASE}/me/profile`);
await lp.waitForSelector(".dx-synth", { timeout: 90000 });
ok((await lp.isVisible("h2:has-text('2026 리더십 역량 진단')")) && (await lp.isVisible("h2:has-text('Hogan HPI')")) && (await lp.isVisible("text=진단을 함께 보면")), "리더 프로필에 진단별 결과와 종합 칸");
ok((await lp.textContent("main, body")).includes("먼저 물어봐 주시면"), "팀원 코멘트는 리더 본인 프로필에만 보임");
await shot(lp, "08-leader-profile");
await lp.goto(`${BASE}/me/grow`);
// 미리 만든 후보는 없고, 진단 기반 AI 제안(키가 없으면 안내)과 '직접 쓰기'만 있다.
ok((await lp.locator(".cand").count()) === 0 || (await lp.isVisible("text=근거:")), "성장 계획 시작: 고정 후보 없음(AI 제안만)");
await lp.click("a:has-text('직접 쓰기')"); await lp.waitForURL(/\/me\/grow\/goal/);
ok(await lp.isVisible("text=목표 확정하고 관찰 시작"), "새 흐름: 직접 쓰기 → 목표 화면(상황·기록 방식)");
await lp.waitForTimeout(600); if (await lp.isVisible("[role=dialog]")) { await lp.keyboard.press("Escape"); await lp.waitForTimeout(300); }
await lp.fill("#situation", "주간 1:1 면담");
await lp.fill("#oldB", "1:1에서 내가 먼저 해결책을 말한다"); await lp.fill("#newB", "1:1에서 해결책을 말하기 전에 팀원 생각을 먼저 묻는다"); await lp.fill("#metric", "해결책보다 질문을 먼저 했으면 했어요"); await lp.check("input[name=mode][value=day]");
await lp.click("button:has-text('목표 확정하고 관찰 시작')"); await lp.waitForURL(/\/me\/grow(\?|$)/);
await lp.waitForSelector("text=관찰");
ok(true, "목표 확정 → 관찰 시작");
// 처음 들어간 단계에는 설명 카드가 열린다(닫으면 다시 안 뜸)
if (await lp.isVisible("[role=dialog]")) { await lp.keyboard.press("Escape"); }
await shot(lp, "09-leader-grow");
await lp.goto(`${BASE}/me`);
const todayCard = lp.locator("#today");
await todayCard.locator("button:has-text('새 행동이')").click(); await lp.waitForSelector("text=기록했어요", { timeout: 8000 });
ok(await lp.isVisible("#today button[aria-pressed=true]"), "리더 홈 맨 위 오늘의 행동 카드에서 바로 기록");
ok(!(await lp.isVisible("button:has-text('행동 바꾸기')")), "다른 행동으로 바꾸기: 확인 전엔 바꾸기 버튼 숨김");
await lp.goto(`${BASE}/me/grow`); if (await lp.isVisible("[role=dialog]")) await lp.keyboard.press("Escape");
await lp.click("#change-habit >> text=다른 행동으로 바꾸기");
ok(await lp.isVisible("text=기록 1일"), "다른 행동으로 바꾸기: N일째·기록 일수 확인 단계");
await lp.click("[role=dialog] >> text=계속하기");
ok(!(await lp.isVisible("button:has-text('행동 바꾸기')")), "계속하기: 지금 행동 유지");
await lp.goto(`${BASE}/me/coach`); await lp.fill("input[type=text][name=q]", "팀장이 보고할 때 자꾸 답을 먼저 주게 돼요"); await lp.click("button:has-text('보내기')");
await lp.waitForSelector(".m.bot >> nth=1", { timeout: 90000 });
ok(true, "AI 코칭 답변 저장");
await shot(lp, "10-leader-coach");
{ const h = await lp.$eval(".m.mine", (el) => el.getBoundingClientRect().height); ok(h < 200, `내 말풍선 높이 ${Math.round(h)}px(화면 높이만큼 늘어나지 않음)`); }
await lp.screenshot({ path: `${SHOTS}/16-leader-coach.png` });

// HR 성과 리포트: 참여율, 설문 응답률, 리더 3명 미만이라 성공률 가림, 기록 메모 비노출
await lp.goto(`${BASE}/me/grow/scene`); await lp.locator("input[name=when]").first().check({ force: true }); for (const k of ["a", "b", "c"]) await lp.fill(`#abc-${k}`, `비공개메모-${id}`); await lp.click("button:has-text('장면 남기기')"); await lp.waitForTimeout(1500);
await p.goto(`${BASE}/hr/report`);
const rep = await p.textContent("main");
ok(rep.includes("초대 수락") && rep.includes("50%") && rep.includes("1 / 2명"), "성과 리포트 참여율(초대 수락 1/2명)");
ok(rep.includes("63%") && rep.includes("(5 / 8명)"), "성과 리포트 설문 응답률(팀원 5/8명)");
// 기획서 2판 4-2·8장: 이 리더는 관찰 중이라 관찰 기록은 주간 성공률에 넣지 않는다(기록 여부에는 들어감). 실행 기록 계산은 npm run check:growth(G22).
ok(rep.includes("아직 기록이 없습니다") && !(await p.$("svg[aria-label='주간 성공률 추이']")), "관찰 기록은 주간 성공률에 넣지 않음(막대 없음)");
ok(rep.includes("팀 펄스가 쌓이면 열립니다") && rep.includes("기록함") && !rep.includes(`비공개메모-${id}`), "팀 펄스 자리, 리더별 기록 여부만, 기록 메모 비노출");
await shot(p, "12-hr-report");

// 팀 펄스: HR이 팀원 3명으로 시작 → 팀원 3명 응답 → 리더 앱 추이, HR에는 응답 수만
await p.goto(`${BASE}/hr/pulse`);
const kimPulse = p.locator("form[data-leader='김도윤']");
ok((await kimPulse.locator("textarea").inputValue()).includes(`m01-${id}@example.com`), "팀 펄스: 최근 설문 팀원 이메일을 채워 둠");
await kimPulse.locator("textarea").fill([1, 2, 3].map((k) => `pulse${k}-${id}@example.com`).join("\n"));
await kimPulse.locator("button:has-text('저장하고 시작')").click(); await p.waitForSelector("text=팀 펄스를 시작했습니다");
ok((await p.textContent(".okbox")).includes("팀원 3명에게"), "팀 펄스 시작, 1회차 3명 발송");
{
  const card = p.locator("form[data-leader='김도윤']");
  const t = await card.textContent();
  ok(t.includes("1회차 진행 중") && t.includes("응답 0 / 3명") && t.includes("다음 회차까지 14일") && !(await card.locator("button:has-text('회차 보내기')").isVisible()), "HR 팀 펄스: 진행 중이면 보내기 대신 회차 상태, 보내기 버튼 숨김");
  await card.locator("details[data-confirm=stop] summary").click();
  ok(await card.locator("text=다음 회차가 가지 않습니다").isVisible(), "중지: 화면 안 확인 단계");
  await card.locator("details[data-confirm=stop] summary").click();
}
await p.goto(`${BASE}/hr/outbox`);
const pulseLinks = (await p.$$eval("tbody tr", (trs) => trs.map((tr) => tr.querySelector(".copy")?.textContent || ""))).filter((l) => l.includes("/p/"));
ok(pulseLinks.length === 3, `팀 펄스 링크 ${pulseLinks.length}개 발송함에 기록`);
ok((await p.textContent("tbody")).includes("김도윤님 팀 펄스를 시작합니다"), "팀 펄스 시작 시 리더에게 알림 메일");
await lp.goto(`${BASE}/me`);
ok(await lp.isVisible("text=아직 열린 회차가 없어요"), "응답 전: 리더 앱 팀 펄스 가림");
{ const n = await lp.textContent("#pulse-notice"); ok(n.includes("팀원 3명") && n.includes("1회차") && n.includes("예정") && !n.includes("@"), "리더 홈 팀 펄스 진행 안내(팀원 수·다음 회차, 이메일 없음)"); }
await lp.screenshot({ path: `${SHOTS}/15-leader-home.png`, fullPage: true });
for (const [k, link] of pulseLinks.entries()) {
  await rp.goto(local(link));
  for (const g of await rp.$$(".likert")) await (await g.$$("label"))[3 + (k % 2)].click(); // 4, 5, 4점
  await rp.click("text=제출하기"); await rp.waitForSelector("text=응답해 주셔서 감사합니다");
}
await rp.goto(local(pulseLinks[0])); ok(await rp.isVisible("text=응답해 주셔서 감사합니다"), "팀원 3명 펄스 응답, 같은 링크 다시 응답 불가");
await lp.goto(`${BASE}/me`);
const pulseCard = await lp.textContent("#pulse");
ok(pulseCard.includes("1회차") && pulseCard.includes("4.3") && !pulseCard.includes("pulse1-"), "리더 앱 팀 펄스 추이(1회차 평균 4.3, 응답자 비노출)");
await lp.locator("#pulse").scrollIntoViewIfNeeded(); await shot(lp, "13-leader-pulse");
await p.goto(`${BASE}/hr/pulse`);
const hrPulse = await p.locator("form[data-leader='김도윤']").textContent();
ok(hrPulse.includes("응답 3 / 3명") && !hrPulse.includes("4.3"), "HR 팀 펄스: 응답 수만 보이고 점수 비노출");
ok(hrPulse.includes("1회차 끝남") && hrPulse.includes("다음 회차까지"), "HR 팀 펄스: 응답이 다 모이면 회차 끝남 표시");
await shot(p, "17-hr-pulse");
await p.locator("form[data-leader='김도윤'] details[data-confirm=send] summary").click();
await p.locator("form[data-leader='김도윤'] button:has-text('2회차 보내기')").click(); await p.waitForSelector("text=2회차를 팀원 3명에게");
ok(true, "확인 단계 거쳐 다음 회차 보내기(2회차)");
await shot(p, "14-hr-pulse");
await lp.goto(`${BASE}/me`);
ok((await lp.textContent("#pulse")).includes("가린 회차 1개"), "응답 전 2회차는 리더 앱에서 가림");
await p.goto(`${BASE}/hr/pulse`);
await p.locator("form[data-leader='김도윤'] details[data-confirm=stop] summary").click();
await p.locator("form[data-leader='김도윤'] button:has-text('멈추기')").click(); await p.waitForSelector("text=팀 펄스를 멈췄습니다");
await lp.goto(`${BASE}/me`); ok(await lp.isVisible("text=HR이 팀 펄스를 멈췄습니다"), "중지 확인 → 리더 홈에 멈춤 안내");
await p.goto(`${BASE}/hr/report`);
ok((await p.textContent("main")).includes("리더 3명 이상이 시작 무렵과 90일 무렵 회차를 모두 채우면 열립니다"), "성과 리포트 90일 전후 팀 펄스: 리더 3명 미만 가림");

// 다른 회사는 이 데이터를 못 봄
const op = await (await b.newContext()).newPage();
await op.goto(`${BASE}/signup`); await op.fill("#org", "다른 회사"); await op.fill("#name", "최HR"); await op.fill("#email", `other-${id}@example.com`); await op.fill("#password", "password123");
await op.click("text=가입하고 시작하기"); await op.waitForURL("**/hr");
await op.goto(`${BASE}/hr/leaders`);
ok(!(await op.isVisible(`text=${l1}`)), "다른 회사 HR은 이 회사 리더를 볼 수 없음");

// 대화 기록 정책: 끔 상태 대화는 HR이 못 봄
await p.goto(`${BASE}/hr/leaders`); await p.click("text=김도윤"); 
ok(!(await p.isVisible("text=코칭 대화 보기")), "대화 기록 정책 꺼짐: HR에 대화 보기 없음");

// 동의 문구 버전: 대화 기록 정책이 바뀌면 리더에게 다시 동의를 받음
// 리더가 코칭 화면을 열어 둔 채 HR이 기록을 켜고, 리더가 그 화면에서 보내도 재동의 전에는 저장되지 않아야 함
await lp.goto(`${BASE}/me/coach`); await lp.waitForSelector("input[name=q]");
await p.goto(`${BASE}/hr/settings`); await p.check("input[name=chatLogging]"); await p.click("button:has-text('저장')"); await p.waitForSelector("text=다시 동의합니다");
const staleQ = `재동의전질문-${id}`;
await lp.fill("input[type=text][name=q]", staleQ); await lp.click("button:has-text('보내기')");
await lp.waitForSelector("text=동의하고 시작하기");
ok((await lp.textContent("body")).includes("HR이 볼 수 있게 기록"), "대화 기록 정책 변경 → 열어 둔 화면에서 보내도 리더 재동의 화면");
await lp.click("text=동의하고 시작하기"); await lp.waitForSelector("#pulse");
ok((await lp.textContent("#policy summary")).includes("코칭 대화가 HR에 기록됩니다"), "기록 정책 켜짐: 상단 정책 줄에 표시");
await lp.goto(`${BASE}/me/coach`); ok(!(await lp.textContent("body")).includes(staleQ), "재동의 전에 보낸 질문은 저장되지 않음(리더 화면)");
await p.goto(`${BASE}/hr/leaders`); await p.click("text=김도윤"); await p.click("text=코칭 대화 보기"); await p.waitForURL(/\/chat$/);
ok(!(await p.textContent("body")).includes(staleQ), "재동의 전에 보낸 질문은 HR 대화 보기에 없음");
await p.goto(`${BASE}/hr/settings`); await p.uncheck("input[name=chatLogging]"); await p.click("button:has-text('저장')"); await p.waitForSelector("text=다시 동의합니다");

// 로그인 잠금: 5번 틀리면 잠김
const xp = await (await b.newContext()).newPage();
for (let i = 0; i < 6; i++) { await xp.goto(`${BASE}/login`); await xp.fill("#email", hrMail); await xp.fill("#password", "wrong-pass"); await xp.click("button:has-text('로그인')"); await xp.waitForSelector(".err"); }
ok((await xp.textContent(".err")).includes("잠갔습니다"), "로그인 5번 실패 시 잠금");
await xp.goto(`${BASE}/forgot`); await xp.fill("#email", hrMail); await xp.click("text=재설정 링크 받기");
await xp.waitForSelector("text=재설정 링크를 보냈습니다"); ok(true, "비밀번호 재설정 요청 화면");

ok(errs.length === 0, `브라우저 오류 0건 ${errs.join(" | ")}`);
await b.close();
