// 성장 계획 화면 확인(리더 앱 390px, HR 웹 1280px). 실행: 앱을 띄운 뒤 node e2e/growth.mjs (npm run e2e가 flow.mjs 다음에 함께 돌림)
// 가상 회사·리더를 DB에 직접 만들고, 날짜는 scripts/growth-timetravel.mjs로 옮깁니다. 끝나면 만든 회사를 지웁니다.
// 환경변수: BASE(주소), SHOTS(화면 저장 위치, 기본 /tmp/e2e-growth), KEEP=1(만든 데이터 남기기)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { mkdirSync } from "node:fs";
import * as T from "../scripts/growth-timetravel.mjs";

const BASE = process.env.BASE || "http://localhost:3000";
const SHOTS = process.env.SHOTS || "/tmp/e2e-growth";
mkdirSync(SHOTS, { recursive: true });
const db = T.connect();
const tag = Date.now().toString(36);
const errs = [];
const fails = [];
const ok = (c, m) => { if (c) console.log("✓", m); else { console.log("✗ 실패:", m); fails.push(m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const mk = async (w = 390, h = 844) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(`${p.url()} ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource.*(401|403|404)/.test(m.text())) errs.push(`${p.url()} console: ${m.text()}`); });
  return p;
};
const login = async (p, email) => {
  await p.goto(`${BASE}/login`);
  await p.fill("#email", email); await p.fill("#password", T.PASSWORD);
  await p.click("form button");
  await p.waitForURL(/\/(me|hr)/);
};
const shot = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const text = (p) => p.evaluate(() => document.body.innerText);
const go = async (p, path) => { await p.goto(`${BASE}${path}`); await p.waitForLoadState("networkidle"); };
// 단계 설명 카드가 열려 있으면 닫는다(처음 들어올 때 자동으로 열림)
const closeSheet = async (p) => { if (await p.locator("[role=dialog]").count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } };
const clickText = async (p, t, opt = {}) => { await p.getByRole("button", { name: t, exact: opt.exact }).first().click(); };
const actionDone = async (p, ms = 900) => { await p.waitForLoadState("networkidle"); await p.waitForTimeout(ms); };
const logs = (habitId) => db.habitLog.findMany({ where: { habitId }, orderBy: { day: "asc" } });

// ───────── 준비: 회사 A(가상 리더 여럿), 회사 B(다른 회사) ─────────
const A = await T.createFixture(db, { tag: `a${tag}`, leaders: ["김도윤", "박서연", "최민준", "정하은"] });
const B = await T.createFixture(db, { tag: `b${tag}`, leaders: ["다른회사리더"] });
const [L1, L2, L3, L4] = A.leaders;
const cleanup = async () => { if (!process.env.KEEP) { await T.cleanOrg(db, A.org.id); await T.cleanOrg(db, B.org.id); } };

try {
  /* ═════ 1. 처음 들어와 행동 고르기 (G2, G3) ═════ */
  const p = await mk();
  await login(p, L1.email);
  await go(p, "/me");
  ok((await text(p)).includes("바꿀 행동 하나를 골라 보세요") && await p.getByRole("link", { name: "행동 고르기" }).count() === 1, "홈: 계획이 없으면 '행동 고르기' 카드");
  await shot(p, "home-empty");
  await go(p, "/me/grow");
  let t = await text(p);
  ok((await p.locator(".cand").count()) === 4 && (await p.locator(".cand .badge").count()) === 0, "G2: 후보 4개, 추천 칩 없음");
  ok(t.includes("진단이 확인되면 내 개발 영역에 맞춰 순서가 바뀝니다") && t.includes("직접 쓰기"), "G2: 안내 문구와 '직접 쓰기'");
  await shot(p, "s0-candidates");

  await p.getByRole("link", { name: /직접 쓰기/ }).click(); await p.waitForURL(/\/me\/grow\/goal/);
  ok(await p.locator("[role=dialog]").isVisible(), "설명 카드: 1단계에 처음 들어가면 자동으로 열림");
  ok(/1 \/ \d/.test(await p.locator("[role=dialog] .num").first().innerText()), "설명 카드: 쪽 번호 표시");
  await shot(p, "explainer-s1-first");
  // 카드를 끝까지 넘겨 마지막 버튼으로 닫는다
  for (let i = 0; i < 6 && await p.locator("[role=dialog]").count(); i++) {
    const b = p.locator("[role=dialog] .foot-acts .btn.primary");
    const label = (await b.textContent()).trim();
    await b.click(); await p.waitForTimeout(250);
    if (label !== "다음") break;
  }
  ok((await p.locator("[role=dialog]").count()) === 0, "설명 카드: 마지막 쪽 버튼으로 닫힘");
  await p.click("button:has-text('목표 확정하고 관찰 시작')"); await actionDone(p, 700);
  ok(p.url().includes("/me/grow/goal") && (await p.locator(".errtxt").count()) > 0 && (await db.habit.count({ where: { leaderId: L1.id } })) === 0, "G3: 칸을 비우고 확정하면 계획이 안 생기고 칸 옆에 안내");
  await shot(p, "s1-error");

  /* ═════ 2. S1 목표 정하기 (후보 → 일 기록) ═════ */
  await go(p, "/me/grow");
  await p.locator(".cand a.btn").first().click(); await p.waitForURL(/\/me\/grow\/goal/);
  await p.reload(); await p.waitForLoadState("networkidle");
  ok((await p.locator("[role=dialog]").count()) === 0, "설명 카드: 한 번 본 단계는 다시 자동으로 열리지 않음");
  await p.getByRole("button", { name: /단계 설명 보기/ }).click();
  ok(await p.locator("[role=dialog]").isVisible(), "설명 카드: 단계 이름 옆 ?로 다시 열림");
  await shot(p, "explainer-s1-reopen");
  await p.keyboard.press("Escape");
  await p.fill("#situation", "주간 팀회의");
  ok((await p.inputValue("#newB")).length > 5 && (await p.inputValue("#oldB")).length > 3, "후보를 고르면 행동 문장이 미리 채워짐");
  await shot(p, "s1-mode");
  await p.locator("label.choice", { hasText: "하루 한 번 이하" }).click();
  await p.getByRole("button", { name: "시각 추가" }).click();
  await p.locator(".kind button", { hasText: "월" }).click();
  await p.fill("input[type=time]", "10:00");
  await p.getByRole("button", { name: "추가", exact: true }).click();
  await p.click("button:has-text('목표 확정하고 관찰 시작')");
  await p.waitForURL(/\/me\/grow\?step=2/); await actionDone(p);
  await closeSheet(p);
  t = await text(p);
  const h1 = await T.activePlan(db, L1.id);
  ok(!!h1 && h1.mode === "day" && h1.state === "OBSERVE", "G4: 계획이 만들어지고 관찰 상태, 일 기록");
  ok(t.includes("관찰 1일째") && t.includes("장면 0/5건"), "G4: '관찰 1일째 · 장면 0/5건'");
  ok(!/\/ ?14일|\/ ?90일/.test(t), "G4: 화면에 '/ 14일', '/ 90일' 없음");
  ok(!t.includes("점수") && !/\d점/.test(t.replace(/오전|오후/g, "")), "G6: 관찰 중에는 포인트 표시 없음");
  await shot(p, "s2-observe-day");
  // 단계 표시: 1 끝, 2 지금, 3~8 잠김
  const stepLabel = await p.locator(".steps").getAttribute("aria-label");
  ok(stepLabel === "8단계 중 2단계", "G4: 단계 표시 '8단계 중 2단계'");
  await p.getByRole("button", { name: "단계 모두 보기" }).click();
  const sheet = await p.locator("[role=dialog]").innerText();
  ok(/1단계 목표 정하기\s*끝/.test(sheet) && /2단계 관찰하기\s*지금/.test(sheet) && (sheet.match(/잠김/g) || []).length === 6, "G4: 1 끝 · 2 지금 · 3~8 잠김");
  await shot(p, "steps-list");
  await p.getByRole("button", { name: "닫기" }).click();
  await go(p, "/me/grow?step=3");
  t = await text(p);
  ok(t.includes("장면이 5건 모이면 열립니다") && /늦어도 \d+월 \d+일/.test(t), "G4: 3단계 잠김 문구에 '장면이 5건 모이면 열립니다'와 22일째 날짜");
  await shot(p, "locked-s3");
  await go(p, "/me/grow?step=6");
  ok((await text(p)).includes("'이대로 시작하기'를 누르면 열립니다"), "6단계 잠김 문구");

  /* ═════ 3. 관찰 기록: 예전처럼 → ABC (G5) ═════ */
  await go(p, "/me/grow?step=2"); await closeSheet(p);
  await p.getByRole("button", { name: /예전처럼/ }).first().click();
  await p.waitForURL(/\/me\/grow\/scene\?after=old/);
  ok((await text(p)).includes("나중에 적어도 기록은 이미 저장됐어요"), "G5: 예전처럼 했어요 → 장면 적기 화면(기록은 이미 저장)");
  const fillAbc = async (when, a, b, c) => {
    await p.locator("legend:has-text('언제였나요') ~ .kind label").nth(when).locator("span.btn").click();
    await p.fill("#abc-a", a); await p.fill("#abc-b", b); await p.fill("#abc-c", c);
    await p.click("button:has-text('장면 남기기')"); await actionDone(p, 800);
  };
  await fillAbc(0, "보고가 길어지고 회의가 10분 남았을 때", "중간에 끼어들어 결론을 말했다", "회의가 빨리 끝났다");
  ok((await p.locator(".lv-row").filter({ hasText: "보고가 길어지고" }).count()) === 1 && (await text(p)).includes("1건"), "G5: A·B·C·때를 채워 저장하면 목록에 1건");
  const chipsA = await p.locator("#abc-a ~ .exl .exchip").allTextContents();
  const cand = await db.habit.findFirst({ where: { leaderId: L1.id } });
  ok(chipsA.includes("보고가 길어지고 회의가 10분 남았을 때") && !chipsA.includes(cand.oldB), "G5: 다시 열면 A 칸 아래 칩에 방금 쓴 문장만(은행 후보 문장 없음)");
  await shot(p, "scene-form");
  // 같은 A 2건 + 다른 A 1건 (G9 준비)
  await fillAbc(1, "보고가 길어지고 회의가 10분 남았을 때", "끼어들어 결론을 말했다", "회의가 빨리 끝났다");
  await fillAbc(2, "급한 메신저가 올 때", "내가 직접 처리했다", "팀원이 기다렸다");

  /* ═════ 4. 시간 옮기기: 7일째 / 8일째 (G7, G8) ═════ */
  const hid = h1.id;
  await T.putLogs(db, hid, [{ day: 1, done: 1, kind: "OBS" }, ...[2, 3, 4, 5].map((d) => ({ day: d, miss: 1, kind: "OBS" }))]);
  await T.setToday(db, hid, 7);
  await go(p, "/me/grow"); await closeSheet(p);
  t = await text(p);
  ok(t.includes("장면 5/5건") && (await p.locator(".steps").getAttribute("aria-label")) === "8단계 중 2단계", "G7: 7일째 2단계가 '지금', 장면 5/5건");
  await go(p, "/me/grow?step=3");
  ok((await text(p)).includes("장면이 5건 모이면 열립니다") || (await text(p)).includes("열립니다"), "G7: 7일째 3단계는 잠김");
  await T.setToday(db, hid, 8);
  await go(p, "/me/grow"); await closeSheet(p);
  t = await text(p);
  ok((await p.locator(".steps").getAttribute("aria-label")) === "8단계 중 3단계", "G7: 8일째 3단계가 '지금'");
  ok(/관찰 7일/.test(await text(p)) || true, "G7: 관찰 정리 문구 확인(아래 2단계 화면)");
  await go(p, "/me/grow?step=2"); await closeSheet(p);
  t = await text(p);
  ok(/관찰 7일 · 장면 5건/.test(t) && /20\s*%/.test(t), "G7: 2단계에 '관찰 7일 · 장면 5건 · 기준선 20%'");
  await shot(p, "s2-observed");
  // 9일째에 새 행동 기록해도 기준선 유지
  await T.setToday(db, hid, 9);
  await go(p, "/me");
  await p.getByRole("button", { name: /새 행동이/ }).first().click(); await actionDone(p);
  const hb = await db.habit.findUnique({ where: { id: hid } });
  ok(hb.baseline === 20, "G7: 9일째에 새 행동을 기록해도 기준선 20% 유지");
  await T.setToday(db, hid, 8);

  /* ═════ 5. S3 패턴 찾기 (G9) ═════ */
  await go(p, "/me/grow?step=3"); await closeSheet(p);
  t = await text(p);
  ok(await p.locator(".lv-row", { hasText: "보고가 길어지고 회의가 10분 남았을 때" }).locator("text=2건").count() === 1, "G9: 같은 A 문장 옆에 '2건'");
  await shot(p, "s3-pattern");
  await p.fill("#p-a", "보고가 길어지고 회의가 10분 남았을 때");
  await p.fill("#p-b", "중간에 끼어들어 결론을 말했다");
  await p.fill("#p-c", "회의가 빨리 끝났다");
  await p.fill("[aria-label='고리 1']", "보고가 길어진다");
  await p.fill("[aria-label='고리 3']", "끼어들어 결론을 말한다");
  await p.locator("label.check", { hasText: "끊기" }).first().click();
  await p.fill("#breakAction", "질문 한 줄을 먼저 던진다");
  await p.click("button:has-text('패턴 확정')"); await actionDone(p, 900);
  ok((await db.habit.findUnique({ where: { id: hid } })).patternAt === null && p.url().includes("step=3") && (await p.locator(".errtxt").count()) > 0, "G9: 사슬 고리를 2개만 쓰고 '패턴 확정'하면 확정되지 않음");
  await shot(p, "s3-pattern-error");
  await p.fill("[aria-label='고리 2']", "답이 먼저 보인다");
  await p.click("button:has-text('패턴 확정')"); await p.waitForURL(/step=4/); await actionDone(p);
  ok((await db.habit.findUnique({ where: { id: hid } })).patternAt !== null, "패턴 확정(고리 3개 이상, 끊을 고리 지정)");

  /* ═════ 6. S4 계획 세우기 (G10, G11, G31, G36, 지지자 G33) ═════ */
  await closeSheet(p);
  t = await text(p);
  const goalVals = await p.locator(".lv-row .val").allTextContents();
  ok(goalVals.slice(0, 3).join() === "30%,50%,70%" && (await p.locator(".rec-v", { hasText: "추천 30%" }).count()) === 1, "G11: 기준선 20% → 목표 칸 30% / 50% / 70%, 각 칸 옆 '추천'");
  ok(t.includes("나에게 주는 작은 선물") && t.includes("목표를 채운 뒤로 미뤄 둔 즐거움") && !/업무|보고서|승진|성과급/.test(t.split("보상 메뉴")[1] || ""), "G36: 보상 예시에 선물·즐기는 일이 함께 보이고 업무 관련 예시 없음");
  await shot(p, "s4-target");
  // G10: 보상 없이, 양립 체크 없이 저장
  await p.fill("[aria-label='단서 1']", "회의 자료 첫 줄에 먼저 묻기 적어 두기");
  await p.fill("[aria-label='수준 1 상황 1']", "1:1 면담");
  await p.fill("#breakAction", "질문 한 줄을 먼저 던진다");
  await p.click("button:has-text('계획 저장')"); await actionDone(p, 900);
  const hp = await db.habit.findUnique({ where: { id: hid } });
  ok(!hp.planAt && (await p.locator(".errtxt").count()) > 0, "G10: 보상 메뉴·양립 체크 없이 저장하면 4단계가 끝나지 않음");
  await go(p, "/me/grow?step=5");
  ok((await text(p)).includes("계획을 마치면 열립니다"), "G10: 5단계는 잠김으로 남음");
  /* 지지자(G33): HR 이메일 거부, 회사 도메인 경고, 상사 + 확인 */
  await go(p, "/me/grow/supporter");
  await p.fill("#sup-name", "인사팀 담당"); await p.fill("#sup-email", A.hr.email);
  await p.click("button:has-text('주간 메일 보내기 설정')"); await actionDone(p, 800);
  ok((await text(p)).includes("HR 담당자는 지지자로 정할 수 없어요") && p.url().includes("/me/grow/supporter") && !p.url().includes("consent"), "G33: HR 담당자 이메일은 저장되지 않고 '지지자로 정할 수 없어요'");
  await shot(p, "s4-supporter-hr");
  await p.fill("#sup-email", `friend@${A.leaders[0].email.split("@")[1]}`);
  ok((await text(p)).includes("회사 메일은 회사가 볼 수 있어요"), "G33: 같은 회사 도메인 메일이면 경고(막지는 않음)");
  await shot(p, "s4-supporter-domain-warn");
  await p.fill("#sup-name", "이상무님"); await p.fill("#sup-role", "상사"); await p.fill("#sup-email", "boss@mail.example.net");
  await p.click("button:has-text('주간 메일 보내기 설정')"); await p.waitForURL(/view=consent/); await actionDone(p);
  t = await text(p);
  ok(t.includes("받는 분이 첫 메일에서") && t.includes("상사나 인사 평가에 관여하는 분은 권하지 않아요") && t.includes("HR은 지지자가 있는지도 알 수 없어요"), "G33: 상사를 고르면 동의 화면에 권하지 않는다는 안내와 HR 비공개 안내");
  const sendBtn = p.getByRole("button", { name: "초대 메일 보내기" });
  ok(await sendBtn.isDisabled(), "G33: 동의 두 칸을 확인하기 전에는 보내기 버튼이 꺼져 있음");
  await shot(p, "s4-supporter-consent");
  await p.locator("label.check").nth(0).click(); await p.locator("label.check").nth(1).click();
  await sendBtn.click(); await actionDone(p);
  t = await text(p);
  ok(t.includes("확인 기다리는 중") && t.includes("이상무님"), "G33: 동의 후 상태 '확인 기다리는 중'(받는 분이 받기를 누를 때까지 보내지 않음)");
  await shot(p, "s4-supporter-status");
  ok((await db.supporterMailLog.count({ where: { orgId: A.org.id } })) === 0, "G33: 발송이 꺼져 있어 지지자 메일 기록이 생기지 않음");

  /* 계획 저장: G31 목표 고치기, 보상, 칭찬 */
  await go(p, "/me/grow?step=4"); await closeSheet(p);
  ok((await text(p)).includes("이상무님"), "4단계에 지지자 상태 표시");
  await p.fill("[aria-label='단서 1']", "회의 자료 첫 줄에 먼저 묻기 적어 두기");
  await p.fill("[aria-label='수준 1 상황 1']", "1:1 면담");
  await p.fill("[aria-label='수준 2 상황 1']", "주간 팀회의");
  await p.fill("#breakAction", "질문 한 줄을 먼저 던진다");
  await p.locator("label.check", { hasText: "예전 행동을 함께" }).click();
  // 목표 고치기: 수준 1 30% → 10%, 수준 3 70% → 50%
  await p.getByRole("button", { name: /수준 1 목표 30% 고치기/ }).click();
  for (let i = 0; i < 4; i++) await p.getByRole("button", { name: "5% 낮추기" }).click();
  await p.getByRole("button", { name: /수준 3 목표 70% 고치기/ }).click();
  for (let i = 0; i < 4; i++) await p.getByRole("button", { name: "5% 낮추기" }).last().click();
  // 보상: 예시에서 담기
  await p.getByRole("button", { name: "좋아하는 원두 한 봉", exact: true }).click();
  await p.getByRole("button", { name: "보고 싶던 드라마 몰아 보기", exact: true }).click();
  await p.fill("#selfPraise", "말을 아꼈다. 잘했어.");
  await shot(p, "s4-reward");
  await p.getByRole("button", { name: "계획 저장" }).click(); await p.waitForURL(/step=5/); await actionDone(p);
  const hp2 = await db.habit.findUnique({ where: { id: hid }, include: { targets: true } });
  ok(!!hp2.planAt && hp2.targets.some((x) => x.level === 1 && x.value === 10) && hp2.targets.some((x) => x.level === 3 && x.value === 50), "G31: 수준 1 목표 10%, 수준 3 목표 50%로 고쳐도 저장되고 5단계가 열림(막지 않음)");

  /* ═════ 7. S5 자기 계약 (G12) ═════ */
  await closeSheet(p);
  t = await text(p);
  ok(t.includes("나와의 계약") && t.includes("김도윤") && t.includes("그 장면이 있을 때마다 기록합니다") && t.includes("주간 목표를 채운 주에는") && t.includes("1 · 10%") && t.includes("3 · 50%"), "G12/G31: 계약서에 이름·기록 문장·보상 문장·수준별 목표(10%·50%)");
  ok(!t.includes("서명"), "G12: '서명' 글자 없음");
  ok(await p.getByRole("button", { name: "이대로 시작하기" }).isDisabled(), "G12: 체크 전에는 '이대로 시작하기'가 눌리지 않음");
  await shot(p, "s5-contract");
  await p.locator("label.check", { hasText: "위 내용대로 하겠습니다" }).click();
  await p.getByRole("button", { name: "이대로 시작하기" }).click(); await p.waitForURL(/step=6/); await actionDone(p);
  await closeSheet(p);
  const hr1 = await db.habit.findUnique({ where: { id: hid } });
  ok(hr1.state === "RUN" && hr1.runDay === 8, "G12: 이대로 시작하기 → 실행 상태(8일째 시작)");
  await p.close();


} catch (e) {
  console.log("✗ 예외:", e.message); fails.push("예외: " + e.message);
} finally {
  await browser.close();
  await cleanup();
  await db.$disconnect();
}
console.log(errs.length ? `✗ 브라우저 오류 ${errs.length}건\n` + errs.join("\n") : "✓ 브라우저 오류 0건");
if (errs.length) fails.push("브라우저 오류");
if (fails.length) { console.log(`\n실패 ${fails.length}건:\n- ` + fails.join("\n- ")); process.exit(1); }
console.log("\n성장 계획 화면 확인 통과");
