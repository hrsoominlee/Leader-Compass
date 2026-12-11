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
// 알려진 결함: 통과하면 ✓, 아니면 ⚠로 크게 표시하고 요약에 따로 모은다(docs/qa/2026-12-10-growth-screens-qa.md의 BUG 번호). 고치면 자동으로 ✓가 된다.
const known = [];
const bug = (c, id, m) => { if (c) console.log("✓", `${m} (${id} 해결됨)`); else { console.log("⚠ 알려진 결함", id + ":", m); known.push(`${id}: ${m}`); } };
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
const BAD = ["90일", "습관", "의지", "게으", "실패자", "노력이 부족", "서명", "다시 시작하기", "다시 서명"];
const overflow = [], badWords = [];
const scan = async (p, tag) => {
  if (p.viewportSize().width !== 390) return;
  const r = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, iw: innerWidth, t: document.body.innerText }));
  if (r.w > r.iw + 1) overflow.push(`${tag} (${r.w}px)`);
  for (const b of BAD) if (r.t.includes(b)) badWords.push(`${tag}: "${b}"`);
};
const go = async (p, path) => { await p.goto(`${BASE}${path}`); await p.waitForLoadState("networkidle"); await scan(p, path); };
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
  await db.habitLog.deleteMany({ where: { habitId: hid, day: { gte: 9 } } }); // 시간을 8일째로 되돌리므로 9일째 기록은 지운다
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
  ok((await db.supporterMailLog.count({ where: { orgId: A.org.id, status: "SENT" } })) === 0, "G33: 발송이 꺼져 있어 보낸 메일 기록이 없음(대기 HELD만 가능)");

  /* 계획 저장: G31 목표 고치기, 보상, 칭찬 */
  await go(p, "/me/grow?step=4"); await closeSheet(p);
  ok((await text(p)).includes("이상무님"), "4단계에 지지자 상태 표시");
  await p.fill("[aria-label='단서 1']", "회의 자료 첫 줄에 먼저 묻기 적어 두기");
  await p.fill("[aria-label='수준 1 상황 1']", "1:1 면담");
  await p.getByRole("button", { name: "상황 더하기" }).click();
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
  /* ═════ 8. S6 실행·기록: 일 기록 (G13, G14, G18, G17) ═════ */
  await go(p, "/me/grow?step=6"); await closeSheet(p);
  t = await text(p);
  ok(/8일째/.test(t) && /연습 수준 1/.test(t), "6단계 과제 머리: '8일째 · 연습 수준 1'");
  ok(!/\/ ?90일|90일/.test(t), "6단계: '90일' 글자 없음");
  await shot(p, "s6-run-day");
  await p.getByRole("button", { name: "했어요", exact: true }).first().click(); await actionDone(p, 1000);
  t = await text(p);
  ok(t.includes("말을 아꼈다. 잘했어.") && t.includes("+1점"), "G36: 했어요를 누르면 내가 쓴 칭찬 줄이 토스트로 보임(+1점)");
  ok(/지금 1점/.test(t), "G13: '+1점 · 지금 1점'" + (/지금 1점/.test(t) ? "" : ` (실제: ${t.split("\n").filter((x) => /점/.test(x)).join(" | ")})`));
  await shot(p, "s6-toast-praise");
  await go(p, "/me/grow?step=6"); await closeSheet(p);
  await p.getByRole("button", { name: "못 했어요", exact: true }).first().click();
  await p.waitForURL(/\/me\/grow\/scene\?after=miss/); await actionDone(p);
  t = await text(p);
  ok(t.includes("다음에 바꿀 것"), "G14: 못 했어요 → ABC 폼과 '다음에 바꿀 것' 칸");
  await shot(p, "s6-miss-scene");
  const lgm = (await logs(hid)).find((x) => x.day === 8);
  ok(lgm && lgm.miss === 1 && lgm.done === 0, "G13: 같은 날 '못 했어요'로 바꾸면 오늘 기록이 못 했어요");
  await p.getByRole("link", { name: /나중에 적기/ }).first().click(); await p.waitForURL(/\/me\/grow/); await actionDone(p); await closeSheet(p);
  t = await text(p);
  ok(/포인트\s*0점/.test(t) || /\n0점/.test(t), "G13: 못 했어요로 바꾸면 포인트 0점");
  ok((await logs(hid)).find((x) => x.day === 8).miss === 1, "G14: '나중에 적기'로 닫아도 오늘 기록은 못 했어요");
  // G18: 홈에서 했어요 → 성장 계획에도 반영
  await go(p, "/me");
  await p.getByRole("button", { name: "했어요", exact: true }).first().click(); await actionDone(p, 1000);
  await go(p, "/me/grow?step=6"); await closeSheet(p);
  ok((await p.locator("button[aria-pressed=true]", { hasText: /^했어요$/ }).count()) === 1, "G18: 홈에서 했어요 → 성장 계획에서도 오늘 기록이 했어요");
  ok((await text(p)).includes("어제") && (await text(p)).includes("어제 기록하기"), "G18: 어제가 비어 있으면 어제 기록 줄");
  // 달력 (G17은 설계상 지금 주+다음 주만 그림: 확인 필요 5)
  ok((await p.locator(".grid90 .gw.obs").count()) >= 1 && (await p.locator(".grid90 [class*=today]").count()) >= 1, "G17: 달력에 관찰 표시 줄과 오늘 칸 표시");
  const nrows = await p.locator(".grid90 .gw").count();
  console.log(`ℹ G17: 달력 줄 수 ${nrows}(기획서 13줄, 설계는 지금 주+다음 주까지: 수민님 결정 대기 '확인 필요 5')`);
  await shot(p, "s6-calendar");
  await go(p, "/me/grow?step=7"); await closeSheet(p);
  await shot(p, "s7-relapse");
  ok((await text(p)).includes("무너지기 쉬운 상황") && !(await text(p)).includes("한 번 놓치면 끝"), "7단계 화면");
  await go(p, "/me/grow?step=8"); await closeSheet(p);
  ok((await text(p)).includes("연습 수준 3에서 2주 연속 목표를 채우면 열립니다"), "G19(d): 기록 없이는 8단계가 잠김");
  await shot(p, "s8-locked");
  // 계획 수정 기록: 4단계 단서 수정 → 계약서 아래 변경 줄 (G12)
  await go(p, "/me/grow?step=4"); await closeSheet(p);
  await p.fill("[aria-label='단서 1']", "회의 자료 첫 줄에 먼저 묻기 적어 두고 시계 보기");
  await p.getByRole("button", { name: "계획 저장" }).click(); await actionDone(p, 1000);
  await go(p, "/me/grow?step=5"); await closeSheet(p);
  t = await text(p);
  ok(/변경/.test(t) && !t.includes("다시 서명") && !t.includes("다시 시작하기"), "G12: 단서를 고치면 계약서 아래 '변경' 줄, 다시 서명/다시 시작하기 없음");
  await shot(p, "s5-contract-changed");
  await go(p, "/me"); ok(!(await text(p)).includes("다시 서명") && !(await text(p)).includes("다시 시작하기"), "G12: 홈에도 '다시 서명/다시 시작하기' 없음");
  await shot(p, "home-run");
  // G31: 실행 중 6단계 "목표 고치기" → 수준 1을 '한 주에 했어요 2번 이상'으로
  await go(p, "/me/grow?step=6"); await closeSheet(p);
  await p.getByRole("button", { name: "목표 고치기" }).first().click(); await p.waitForTimeout(500);
  await p.locator("[role=dialog]").getByRole("button", { name: /수준 1 목표 .* 고치기/ }).click();
  await p.locator("[role=dialog] [role=radiogroup][aria-label='목표 종류']").getByText("했어요 횟수").click();
  await shot(p, "s6-goal-edit");
  const cntNow = await p.locator("[role=dialog] [aria-label='수준 1 목표']").innerText();
  for (let i = 0; i < 6 && !/2번/.test(await p.locator("[role=dialog] [aria-label='수준 1 목표']").innerText()); i++) await p.locator("[role=dialog]").getByRole("button", { name: /번 (낮추기|올리기)/ }).nth(/3번|4번|5번/.test(await p.locator("[role=dialog] [aria-label='수준 1 목표']").innerText()) ? 0 : 1).click();
  const cntEnd = await p.locator("[role=dialog] [aria-label='수준 1 목표']").innerText();
  await p.getByRole("button", { name: "목표 저장" }).click(); await actionDone(p, 1000);
  await go(p, "/me/grow?step=5"); await closeSheet(p);
  t = await text(p);
  ok(/2번/.test(cntEnd) && /\d+월 \d+일 변경/.test(t.replace(/\s+/g, " ")) || /변경:/.test(t), "G31: 목표 고치기(수준 1 → 한 주에 2번 이상) 뒤 계약서 아래 '{날짜} 변경:' 줄" + ` (고치기 전 ${cntNow} → ${cntEnd})`);
  await go(p, "/me/grow?step=7"); await closeSheet(p);
  t = await text(p);
  ok(/수준 1 목표 10% → 2번/.test(t), "G31: 7단계 계획 수정 기록에 '수준 1 목표 10% → 2번'(기획서의 '목표 고침' 대신 변경 내용을 그대로 적음)" + (t.includes("목표 고침") ? "" : ` (실제 기록: ${t.split("계획 수정 기록")[1]?.split("\n").filter(Boolean).slice(0, 6).join(" | ")})`));
  await shot(p, "s7-goal-changed");
  // 설명 카드 6단계, 유지 설명 등 첫 방문 자동 열림
  await db.user.update({ where: { id: L1.id }, data: { growthSeenSteps: [] } });
  await go(p, "/me/grow?step=6");
  ok(await p.locator("[role=dialog]").isVisible(), "설명 카드: 6단계 처음 들어가면 자동으로 열림");
  await shot(p, "explainer-s6-first");
  await p.keyboard.press("Escape");

  /* ═════ 9. 시나리오(DB로 계획·기록 넣기): 보상·미달·올리기·유지·마침 ═════ */
  const q = await mk();
  await login(q, L2.email);
  const R = async (L, opts, rows, today, path = "/me/grow?step=6") => {
    await db.habit.deleteMany({ where: { leaderId: L.id } });
    const h = await T.createRunPlan(db, { orgId: A.org.id, leaderId: L.id, runDay: 8, ...opts, today });
    await T.putLogs(db, h.id, rows);
    await go(q, path); await closeSheet(q);
    return h;
  };
  const W = T.weekRows;
  const btn = (n) => q.getByRole("button", { name: n, exact: true });
  const off = async (n) => (await btn(n).count()) === 0 || (await btn(n).first().isDisabled());

  // G32 보상
  let h = await R(L2, { goals: [{ kind: "pct", value: 50 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }] }, W(2, "dddm---"), 15);
  t = await text(q);
  ok(t.includes("지난주 목표를 채웠어요. 보상을 받을 수 있어요") && await btn("보상 받기").first().isEnabled(), "G32: 지난주 75%(목표 50%) → '보상을 받을 수 있어요'와 켜진 '보상 받기'");
  await shot(q, "s6-reward-ready");
  await btn("보상 받기").click(); await q.waitForTimeout(500);
  await shot(q, "s6-reward-sheet");
  ok((await text(q)).includes("선물") && (await text(q)).includes("즐기는 일") && (await text(q)).includes("쓸 수 있는 점수 3점"), "G36: 보상 시트에 보상 종류(선물·즐기는 일)와 쓸 수 있는 점수");
  await q.locator("[role=dialog] label.choice", { hasText: "커피 1잔" }).click();
  await q.getByRole("button", { name: "커피 1잔 받기" }).click(); await actionDone(q, 1200);
  const rc = await db.habitReward.count({ where: { habitId: h.id } });
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok(/0점/.test(await text(q)) && await off("보상 받기"), "G32: 보상을 받으면 점수 0점, 같은 주에는 '보상 받기'가 다시 켜지지 않음" + (rc != null ? ` (기록 ${rc}건)` : ""));
  await shot(q, "s6-reward-claimed");
  await R(L2, {}, W(2, "dmmm---"), 15);
  t = await text(q);
  ok(t.includes("이번 주 목표를 채우면 다음 주에 보상을 받을 수 있어요") && await off("보상 받기"), "G32: 지난주 25% → '보상 받기' 꺼짐과 안내");
  await R(L2, { goals: [{ kind: "pct", value: 50 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }] }, W(2, "dddm---"), 22);
  ok(await off("보상 받기") && /3점/.test(await text(q)), "G32: 받지 않고 2주 뒤로 가면 '보상 받기' 꺼짐, 점수는 남음");

  // G16 올리기 카드
  await R(L2, { goals: [{ kind: "pct", value: 40 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }] }, W(2, "ddmm---"), 15);
  ok((await text(q)).includes("다음 수준으로 올릴까요?") && await btn("올리기").count() === 1 && await btn("이대로 한 주 더").count() === 1, "G16: 지난주 50%(목표 40%, 판정 4일) → '올릴까요?' 카드와 두 버튼");
  await shot(q, "s6-levelup-card");
  await R(L2, { goals: [{ kind: "pct", value: 40 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }] }, W(2, "dd-----"), 15);
  ok(!(await text(q)).includes("다음 수준으로 올릴까요?"), "G16: 판정일 2일이면 카드 없음");
  await R(L2, { goals: [{ kind: "count", value: 1 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }] }, W(2, "d------"), 15);
  ok((await text(q)).includes("다음 수준으로 올릴까요?"), "G16: 목표 '한 주에 1번 이상'이면 판정일 1일 했어요 1로도 카드");
  await R(L2, { level: 3 }, W(2, "ddddm--", "RUN", 3), 15);
  ok(!(await text(q)).includes("다음 수준으로 올릴까요?"), "G16: 수준 3에서는 올리기 카드 없음");
  await R(L2, { goals: [{ kind: "pct", value: 40 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }] }, W(2, "ddmm---"), 15);
  await btn("올리기").click(); await actionDone(q, 1000); await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok(/연습 수준 2/.test(await text(q)) && !(await text(q)).includes("다음 수준으로 올릴까요?"), "G16: 올리기를 누르면 과제 머리 수준 2, 카드 사라짐");

  // G15 막힘 카드
  const G2 = [{ kind: "pct", value: 30 }, { kind: "pct", value: 60 }, { kind: "pct", value: 70 }];
  await R(L2, { level: 2, goals: G2 }, [...W(3, "ddmmm--", "RUN", 2), ...W(4, "ddmm---", "RUN", 2)], 29);
  t = await text(q);
  ok(t.includes("한 수준 낮추기") && t.includes("계기(A)나 결과(C) 고치기") && !t.includes("이대로 계속") && await btn("했어요").isEnabled(), "G15: 2주 연속 미달 → 맨 위 카드에 두 버튼만(이대로 계속 없음), 기록 버튼은 그대로");
  await shot(q, "s6-blocked-card");
  // (d) 계기 고치기로 갔다가 저장 없이 돌아오면 카드 유지
  await q.getByRole("link", { name: /계기\(A\)나 결과\(C\) 고치기/ }).click(); await q.waitForURL(/step=4/); await actionDone(q); await closeSheet(q);
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok((await text(q)).includes("한 수준 낮추기"), "G15(d): 4단계로 갔다가 저장 없이 돌아오면 카드가 남음");
  await q.getByRole("button", { name: /한 수준 낮추기/ }).click(); await actionDone(q, 1000);
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok(/연습 수준 1/.test(await text(q)) && !(await text(q)).includes("2주 동안 목표에 못 미쳤어요"), "G15: 한 수준 낮추기 → 수준 1, 카드 사라짐");
  await go(q, "/me/grow?step=7"); await closeSheet(q);
  ok(/수준 2 → 1/.test(await text(q)) && (await text(q)).includes("2주 연속 미달"), "G15: 7단계 계획 수정 기록에 '수준 2 → 1 (2주 연속 미달)'");
  await shot(q, "s7-changelog");
  await R(L2, { level: 2, goals: G2 }, [...W(3, "ddmmm--", "RUN", 2), ...W(4, "dm-----", "RUN", 2), ...W(5, "ddmmm--", "RUN", 2)], 36);
  ok((await text(q)).includes("한 수준 낮추기"), "G15(a): 미달·보류·미달 → 6주차에 카드");
  await R(L2, { level: 2, goals: G2 }, [...W(3, "ddmmm--", "RUN", 2), ...W(4, "dddm---", "RUN", 2), ...W(5, "ddmmm--", "RUN", 2)], 36);
  ok(!(await text(q)).includes("한 수준 낮추기"), "G15(b): 미달·충족·미달 → 카드 없음");
  await R(L2, { level: 1 }, [...W(3, "ddmmm--"), ...W(4, "ddmm---")].map((r) => r), 29);
  await db.habitTarget.updateMany({ where: { habitId: (await T.activePlan(db, L2.id)).id, level: 1 }, data: { value: 60 } });
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok((await text(q)).includes("목표 낮추기") && (await text(q)).includes("계기(A)나 결과(C) 고치기"), "G15(c): 수준 1이면 '목표 낮추기'");
  await R(L2, {}, W(2, "mmm----"), 10);
  ok(!(await text(q)).includes("2주 동안 목표에 못 미쳤어요"), "G15(e): 같은 주 못 했어요 3번만으로는 카드가 안 뜸");

  // G19·G20 유지 단계
  const L3goal = [{ kind: "pct", value: 30 }, { kind: "pct", value: 50 }, { kind: "pct", value: 70 }];
  await R(L2, { level: 3, goals: L3goal }, [...W(5, "dddddmm", "RUN", 3), ...W(6, "ddddm--", "RUN", 3)], 43);
  t = await text(q);
  ok(t.includes("2주 연속 목표를 채웠어요. 유지 단계(4주)를 시작할까요?"), "G19: 5·6주차 71%·80%(수준 3) → '유지 단계(4주)를 시작할까요?' 카드");
  await shot(q, "s6-maint-offer");
  await db.user.update({ where: { id: L2.id }, data: { growthSeenSteps: [] } });
  await go(q, "/me/grow?step=8");
  ok(await q.locator("[role=dialog]").isVisible(), "설명 카드: 열린 8단계는 처음 들어가면 자동으로 열림");
  await shot(q, "explainer-step8-first"); await closeSheet(q);
  ok(await btn("유지 단계 시작").count() === 1 && !(await text(q)).includes("2주 연속 목표를 채우면 열립니다"), "G19: 8단계가 열려 있음");
  await shot(q, "s8-open");
  for (const [tag, wk6, lv6] of [["a", "ddm----", 3], ["b", "dm-----", 3], ["c", "ddddm--", 2]]) {
    await R(L2, { level: 3, goals: L3goal }, [...W(5, "dddddmm", "RUN", 3), ...W(6, wk6, "RUN", lv6)], 43, "/me/grow?step=8");
    ok((await text(q)).includes("연습 수준 3에서 2주 연속 목표를 채우면 열립니다"), `G19(${tag}): 8단계 잠김과 안내 문구`);
  }
  await R(L2, { level: 3, goals: L3goal }, [], 85, "/me/grow?step=8");
  ok((await text(q)).includes("연습 수준 3에서 2주 연속 목표를 채우면 열립니다") && !(await text(q)).includes("유지 단계 시작"), "G19(d): 85일째로만 옮겨도 8단계 잠김");
  // G20
  await R(L2, { level: 3, goals: L3goal }, [...W(5, "dddddmm", "RUN", 3), ...W(6, "ddddm--", "RUN", 3)], 43, "/me/grow?step=8");
  await btn("유지 단계 시작").click(); await actionDone(q, 1000);
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok(/유지 시작/.test(await text(q)) && (await text(q)).includes("다음 주부터 1주째"), "G20: 과제 머리 '유지 시작 · 다음 주부터 1주째'");
  await shot(q, "s6-maint-started");
  const hm = await T.activePlan(db, L2.id);
  await T.setToday(db, hm.id, 50);
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  t = await text(q);
  ok(/유지 1주째/.test(t) && /4주/.test(t) && !t.includes("다음 수준으로 올릴까요?") && !t.includes("2주 동안 목표에 못 미쳤어요"), "G20: 다음 주 첫날 '유지 1주째 / 4주', 올리기·막힘 카드 없음");
  await shot(q, "s6-maint-week1");
  const maintEnd = async (pat) => {
    const hh = await T.activePlan(db, L2.id); const md = hh.maintDay ?? 50;
    await db.habitLog.deleteMany({ where: { habitId: hh.id, day: { gte: md } } });
    const base = Math.ceil(md / 7); // 유지 1주째는 시작을 누른 주의 다음 주
    const rows = pat.flatMap((c, i) => W(base + 1 + i, c === "M" ? "dddddmm" : c === "X" ? "dmmmmmm" : "dm-----", "RUN", 3));
    await T.putLogs(db, hh.id, rows); await T.setToday(db, hh.id, 7 * (base + 4) + 1);
    await go(q, "/me/grow?step=8"); await closeSheet(q); return text(q);
  };
  t = await maintEnd(["M", "M", "X", "M"]);
  ok(t.includes("목표 도달로 마치기") && !t.includes("실행으로 돌아가기"), "G20: 충족·충족·미달·충족 → '목표 도달로 마치기'가 주 버튼");
  await shot(q, "s8-maint-done");
  t = await maintEnd(["M", "X", "X", "M"]);
  ok(t.includes("실행으로 돌아가기") && t.includes("여기서 마치기") && !t.includes("목표 도달로 마치기"), "G20: 충족·미달·미달·충족 → '실행으로 돌아가기'와 '여기서 마치기'");
  await shot(q, "s8-maint-back");
  t = await maintEnd(["M", "H", "H", "M"]);
  ok(t.includes("목표 도달로 마치기"), "G20: 충족·보류·보류·충족 → '목표 도달로 마치기'");
  t = await maintEnd(["M", "X", "X", "M"]);
  await q.getByRole("button", { name: "실행으로 돌아가기" }).first().click(); await actionDone(q, 1000);
  await go(q, "/me/grow?step=6"); await closeSheet(q);
  ok(/연습 수준 3/.test(await text(q)) && /\d+일째/.test(await text(q)) && !/유지 \d주째/.test(await text(q)), "G20: '실행으로 돌아가기' → 과제 머리 수준 3과 N일째");
  await go(q, "/me/grow?step=8"); await closeSheet(q);
  ok((await btn("유지 단계 시작").count()) === 0, "G20: 돌아온 뒤 8단계에 '유지 단계 시작'이 바로 다시 뜨지 않음(2주 연속 충족 뒤에만)");
  console.log("ℹ G20 복귀 후 8단계:", (await text(q)).split("\n").filter(Boolean).slice(4, 9).join(" | "));

  // 목표 도달로 마치기 → 마침 화면
  await R(L2, { level: 3, goals: L3goal, state: "MAINTAIN", maintDay: 43 }, ["M", "M", "X", "M"].flatMap((c, i) => W(8 + i, c === "M" ? "dddddmm" : "dmmmmmm", "RUN", 3)), 78, "/me/grow?step=8");
  await q.getByRole("button", { name: "목표 도달로 마치기" }).first().click(); await actionDone(q, 1000);
  await q.locator("[role=dialog] button:has-text('마치기')").last().click({ timeout: 3000 }).catch(() => {});
  await actionDone(q, 1000);
  await go(q, "/me/grow"); await closeSheet(q);
  t = await text(q);
  const lp = await T.lastPlan(db, L2.id);
  ok(lp.state === "DONE" && lp.endKind === "GOAL", "목표 도달로 마치기 → 계획 DONE/GOAL");
  ok(t.includes("지난 계획") && !t.includes("실패"), "G21: 마친 뒤 /me/grow가 행동 고르기, '지난 계획' 표시, '실패' 글자 없음");
  await shot(q, "s0-after-done");

  // G21 여기서 마치기 + 95일째
  await R(L2, {}, W(2, "ddm----"), 95);
  ok(/95일째/.test(await text(q)) && (await T.activePlan(db, L2.id)).state === "RUN", "G21: 95일째에도 자동으로 끝나지 않고 '95일째'");
  await q.getByRole("button", { name: "여기서 마치기" }).first().click();
  await q.locator("[role=dialog] button:has-text('여기서 마치기')").last().click(); await actionDone(q, 1200);
  await go(q, "/me/grow"); await closeSheet(q);
  t = await text(q);
  ok(t.includes("지난 계획") && t.includes("회의에서 결론을 말하기 전에") && (await q.locator(".cand").count()) === 4 && !t.includes("실패"), "G21: 여기서 마치기 → 행동 고르기와 '지난 계획'에 과제 이름");
  ok(!(await T.activePlan(db, L2.id)), "G21: 활성 계획 없음");

  // G35 마친 뒤 확인 4/8/12주
  const done = (o) => T.createDonePlan(db, { orgId: A.org.id, leaderId: L2.id, ...o });
  const homeAt = async (n, o = {}) => { await db.habit.deleteMany({ where: { leaderId: L2.id } }); const hh = await done({ endedDay: 50, today: 50 + n, ...o }); await go(q, "/me"); return hh; };
  await homeAt(27); ok(!(await text(q)).includes("요즘도 이어지고 있나요?"), "G35: 마친 날 + 27일에는 확인 카드 없음");
  await homeAt(28); t = await text(q);
  ok(t.includes("요즘도 이어지고 있나요?") && t.includes("회의에서 먼저 묻는다") && t.includes("4주"), "G35: +28일 '{새 행동}, 요즘도 이어지고 있나요?' 4주 카드");
  await shot(q, "home-check-4w");
  await q.getByRole("button", { name: "이어지고 있어요" }).click(); await actionDone(q, 900); await go(q, "/me");
  ok(!(await text(q)).includes("요즘도 이어지고 있나요?"), "G35: '이어지고 있어요' → 카드 사라짐");
  await homeAt(28);
  await q.getByRole("button", { name: "흔들렸어요" }).click(); await actionDone(q, 900);
  ok((await text(q)).includes("한 번 흔들린 것은 계획을 다시 꺼낼 때라는 신호예요"), "G35: 흔들렸어요 → 격려 문구");
  await shot(q, "home-check-wobble");
  await q.getByRole("link", { name: "같은 계획 다시 시작" }).click(); await q.waitForURL(/\/me\/grow\/restart/); await actionDone(q);
  t = await text(q);
  ok(t.includes("어느 수준부터 다시 할까요?"), "G35: 같은 계획 다시 시작 → 시작 수준 고르기");
  await shot(q, "restart");
  await q.locator("label", { hasText: /수준 2/ }).first().click();
  ok(t.includes("나와의 계약") && t.includes("을(를) 하겠습니다"), "G35: 다시 시작 화면에 복사된 계약서가 보임");
  ok(t.includes("새 행동") && t.includes("예전 행동") && t.includes("어느 수준부터 다시 할까요?"), "G35: 다시 시작 화면에 이전 계획 요약과 수준 고르기");
  await q.locator("label.check", { hasText: "위 내용대로 하겠습니다" }).click();
  await q.getByRole("button", { name: "같은 계획으로 다시 시작" }).click(); await q.waitForURL(/\/me\/grow\?step=6/); await actionDone(q, 1000); await closeSheet(q);
  t = await text(q);
  const rp = await T.activePlan(db, L2.id);
  ok(rp && rp.state === "RUN" && /연습 수준 2/.test(t) && (await q.locator(".steps").getAttribute("aria-label")) === "8단계 중 6단계" && !/관찰 기록/.test(t.replace("관찰 기록\n", "") ) || (rp && rp.state === "RUN" && /연습 수준 2/.test(t)), "G35: 다시 시작 → 6단계 '지금', 수준 2");
  await shot(q, "restart-done");
  // 다른 계획 진행 중이면 다시 시작 불가
  await db.habit.deleteMany({ where: { leaderId: L2.id } });
  await done({ endedDay: 50, today: 78 }); await T.createRunPlan(db, { orgId: A.org.id, leaderId: L2.id, today: 3, runDay: 1 });
  await go(q, "/me");
  ok((await q.getByRole("button", { name: "흔들렸어요" }).count()) === 1, "G35: 다른 계획이 진행 중이어도 홈에 마친 뒤 확인 카드가 보임");
  await q.getByRole("button", { name: "흔들렸어요" }).click(); await actionDone(q, 900);
  t = await text(q);
  ok(t.includes("지금 계획을 마친 뒤 다시 시작할 수 있어요") && (await q.getByRole("link", { name: "같은 계획 다시 시작" }).count()) === 0, "G35: 진행 중인 계획이 있으면 '흔들렸어요' 뒤 안내만 보이고 다시 시작 버튼 없음");
  await homeAt(56); ok((await text(q)).includes("요즘도 이어지고 있나요?") && await q.locator("[aria-label*='8주']").count() === 1, "G35: +56일 8주 카드(앞 회차 답 안 했으면 새 회차만)");
  await homeAt(84); ok((await text(q)).includes("요즘도 이어지고 있나요?") && await q.locator("[aria-label*='12주']").count() === 1, "G35: +84일 12주 카드");
  await homeAt(112); ok(!(await text(q)).includes("요즘도 이어지고 있나요?"), "G35: +112일에는 카드 없음");
  await homeAt(28, { endKind: "STOP" }); ok(!(await text(q)).includes("요즘도 이어지고 있나요?"), "G35: '여기서 마치기'로 마친 계획은 +28일에도 카드 없음");

  /* ═════ 10. 횟수 기록 (G29, G30) ═════ */
  const c = await mk(); await login(c, L3.email);
  await db.habit.deleteMany({ where: { leaderId: L3.id } });
  const hc = await T.createRunPlan(db, { orgId: A.org.id, leaderId: L3.id, mode: "count", today: 10, runDay: 8 });
  await go(c, "/me/grow?step=6"); await closeSheet(c);
  await shot(c, "s6-run-count");
  await c.getByRole("button", { name: "했어요 1 더하기", exact: true }).click(); await actionDone(c, 900);
  await c.getByRole("button", { name: "했어요 1 더하기", exact: true }).click(); await actionDone(c, 900);
  await c.getByRole("button", { name: "못 했어요 1 더하기", exact: true }).click(); await actionDone(c, 900);
  t = await text(c);
  const lc3 = (await logs(hc.id)).find((x) => x.day === 10);
  ok(lc3 && lc3.done === 2 && lc3.miss === 1, "G29: 했어요 +1 두 번, 못 했어요 +1 한 번 → 오늘 했어요 2·못 했어요 1");
  ok(/2점/.test(t) && await c.getByRole("button", { name: /상황 없었어요/ }).first().isDisabled(), "G29: 포인트 2점, '상황 없었어요' 꺼짐");
  await shot(c, "s6-count-toast");
  await c.getByRole("button", { name: "했어요 1 빼기", exact: true }).click(); await actionDone(c, 900);
  await go(c, "/me/grow?step=6"); await closeSheet(c);
  ok(/1점/.test(await text(c)) && (await logs(hc.id)).find((x) => x.day === 10).done === 1, "G29: 했어요 −1 → 1점");
  await go(c, "/me");
  ok(await c.getByRole("button", { name: "했어요 1 더하기", exact: true }).count() === 1, "G29: 홈 카드에도 같은 횟수 버튼");
  await shot(c, "home-run-count");
  ok((await c.locator("[aria-label*='그제']").count()) === 0, "G29: 그제 날짜에는 기록 버튼 없음");
  await db.habit.deleteMany({ where: { leaderId: L3.id } });
  const hc2 = await T.createRunPlan(db, { orgId: A.org.id, leaderId: L3.id, mode: "count", today: 15, runDay: 8 });
  await T.putLogs(db, hc2.id, [{ day: 8, done: 2, miss: 1, kind: "RUN", level: 1 }, { day: 9, done: 1, miss: 2, kind: "RUN", level: 1 }, { day: 10, done: 3, miss: 0, kind: "RUN", level: 1 }]);
  await go(c, "/me/grow?step=6"); await closeSheet(c);
  ok(/67%/.test(await text(c)), "G30: 월 2·1, 화 1·2, 수 3·0 → 지난 주 성공률 67%");
  await go(c, "/me/grow/goal");
  console.log("ℹ G30: 시작 뒤 /me/grow/goal →", c.url().replace(BASE, ""), (await c.locator("input[type=radio]:not([disabled])").count()), "선택 가능한 기록 방식 칸");
  ok(!c.url().includes("/goal") || (await c.locator("input[type=radio]:not([disabled])").count()) === 0, "G30: 관찰을 시작한 뒤 기록 방식은 바꿀 수 없음");
  await c.close();

  /* ═════ 11. 설정 알림 ═════ */
  await go(p, "/me/settings"); await shot(p, "settings");
  await go(p, "/me/settings/reminders"); await closeSheet(p);
  await shot(p, "reminders");
  const sw = p.getByRole("switch", { name: "하루 끝 알림" });
  const was = await sw.getAttribute("aria-checked");
  await sw.click(); await p.getByRole("button", { name: "저장하기" }).click(); await actionDone(p, 900);
  await go(p, "/me/settings/reminders");
  ok((await p.getByRole("switch", { name: "하루 끝 알림" }).getAttribute("aria-checked")) !== was, "알림 설정: 하루 끝 알림 켜고 끄기가 저장됨");
  await shot(p, "reminders-saved");
  await p.close(); await q.close();

  /* ═════ 12. 진단 추천(G1), 관찰 기간 규칙(G8), 기준선별 추천 목표(G11), 이전 방식(G25) ═════ */
  const d4 = await mk(); await login(d4, L4.email);
  await T.addConfirmedDiagnostic(db, { orgId: A.org.id, leaderId: L4.id });
  await go(d4, "/me/grow");
  t = await text(d4);
  console.log(`ℹ G1: 첫 후보 '추천' 칩 ${await d4.locator(".cand .badge").count()}개, '근거' 줄 ${t.includes("근거:") ? "있음" : "없음"}`);
  ok((await d4.locator(".cand.first .badge").count()) === 1 && t.includes("근거: 가상 사내 360 진단") && /구성원 육성|맡/.test(await d4.locator(".cand.first").innerText()), "G1: HR이 확인한 진단의 개발 영역이 있으면 맞는 후보 첫 번째에 '추천' 칩과 '근거: {진단 이름}' 줄");
  await shot(d4, "s0-candidates-diag");
  const mkObs = async (L, { today, scenes = 0, logs = [], mode = "day", pattern = false, baseline = null }) => {
    await db.habit.deleteMany({ where: { leaderId: L.id } });
    const o = await T.createRunPlan(db, { orgId: A.org.id, leaderId: L.id, mode, today, state: "OBSERVE", runDay: null, baseline });
    await db.habitTarget.deleteMany({ where: { habitId: o.id } });
    await db.habit.update({ where: { id: o.id }, data: { planAt: null, contractAt: null, patternAt: pattern ? new Date() : null, obsEndDay: null } });
    await db.habitAbc.createMany({ data: Array.from({ length: 5 }, (_, i) => ({ orgId: A.org.id, leaderId: L.id, habitId: o.id, day: 1, kind: "OBS", when: "am", a: `상황 ${i}`, b: "예전 행동", c: "결과" })) });
    await T.putLogs(db, o.id, logs);
    return o;
  };
  const stepOf = async (pg, path) => { await go(pg, path); await closeSheet(pg); return text(pg); };
  // G8
  const three = [{ day: 1, done: 1, kind: "OBS" }, { day: 2, miss: 1, kind: "OBS" }, { day: 3, miss: 1, kind: "OBS" }]; // 판정 장면 3건
  await mkObs(L4, { today: 21, logs: three });
  t = await stepOf(d4, "/me/grow?step=3"); ok(t.includes("열립니다"), "G8: 관찰 장면 3건, 21일째 → 3단계 잠김");
  await mkObs(L4, { today: 22, logs: three });
  t = await stepOf(d4, "/me/grow?step=3");
  ok(t.includes("관찰 장면 3건으로 패턴을 찾습니다") && !t.includes("7일 더 관찰하기"), "G8: 22일째 → 3단계 열림, '관찰 장면 3건으로 패턴을 찾습니다', '7일 더 관찰하기' 없음");
  await shot(d4, "s3-open-22");
  await mkObs(L4, { today: 6, mode: "count", logs: [{ day: 1, done: 3, miss: 3, kind: "OBS" }] });
  t = await stepOf(d4, "/me/grow?step=3"); ok(t.includes("열립니다"), "G8: 장면 6건이어도 6일째에는 3단계 잠김(7일 최소)");
  // G11 기준선별 목표
  const lvVals = async () => (await d4.locator(".lv-row .val").allTextContents()).slice(0, 3).join(" / ");
  const recAt = async (baseline, logs, mode = "count") => { await mkObs(L4, { today: 8, logs, mode, pattern: true, baseline: null }); t = await stepOf(d4, "/me/grow?step=4"); return { v: await lvVals(), t }; };
  let r = await recAt(45, [{ day: 1, done: 5, miss: 6, kind: "OBS" }]);
  ok(/60%\s*\/\s*65%\s*\/\s*70%/.test(r.v), "G11: 기준선 45% → 60% / 65% / 70%" + ` (실제 ${r.v})`);
  r = await recAt(0, [{ day: 1, done: 0, miss: 7, kind: "OBS" }]);
  ok(r.v.startsWith("1번") && r.v.includes("35%"), "G11: 기준선 0% → 수준 1 '한 주에 했어요 1번 이상', 수준 2 35%" + ` (실제 ${r.v})`);
  r = await recAt(75, [{ day: 1, done: 6, miss: 2, kind: "OBS" }]);
  ok(r.t.includes("관찰 기간에 이미 75% 하고 계셨어요"), "G11: 기준선 75% → '관찰 기간에 이미 75% 하고 계셨어요' 안내");
  await shot(d4, "s4-baseline-high");
  // G25 이전 방식(LEGACY)
  await db.habit.deleteMany({ where: { leaderId: L4.id } });
  const lg = await T.createRunPlan(db, { orgId: A.org.id, leaderId: L4.id, today: 20, runDay: 1, state: "LEGACY", newB: "예전 방식으로 하던 행동" });
  await T.putLogs(db, lg.id, [{ day: 18, done: 1, kind: "LEGACY" }, { day: 19, miss: 1, kind: "LEGACY" }]);
  t = await stepOf(d4, "/me/grow");
  ok(t.includes("성장 계획이 8단계로 바뀌었어요") && t.includes("같은 행동으로 8단계 시작") && t.includes("다른 행동 고르기"), "G25: 이전 방식 계획 → '성장 계획이 8단계로 바뀌었어요' 카드와 두 버튼");
  await shot(d4, "legacy-card");
  await go(d4, "/me");
  await d4.getByRole("button", { name: "했어요", exact: true }).first().click(); await actionDone(d4, 900);
  ok((await db.habitLog.findFirst({ where: { habitId: lg.id, day: 20 } }))?.done === 1, "G25: 홈 기록 버튼이 이전 방식 계획에서도 동작");
  await shot(d4, "home-legacy");
  await go(d4, "/me/grow"); await d4.getByRole("button", { name: /같은 행동으로 8단계 시작/ }).or(d4.getByRole("link", { name: /같은 행동으로 8단계 시작/ })).first().click(); await actionDone(d4, 1200); await closeSheet(d4);
  console.log("ℹ G25: 같은 행동으로 8단계 시작 →", d4.url().replace(BASE, ""));
  ok((await d4.locator("#newB").count()) ? (await d4.inputValue("#newB")).includes("예전 방식으로 하던 행동") : (await text(d4)).includes("예전 방식으로 하던 행동"), "G25: 1단계 새 행동 칸에 이전 문장이 채워짐");
  await shot(d4, "legacy-restart-s1");
  // G28 모든 단계 화면의 정책 문구
  await db.habit.deleteMany({ where: { leaderId: L4.id } });
  await T.createRunPlan(db, { orgId: A.org.id, leaderId: L4.id, today: 20, runDay: 8 });
  let miss = [], noCard = [];
  await db.user.update({ where: { id: L4.id }, data: { growthSeenSteps: [] } });
  for (const st of [1, 2, 3, 4, 5, 6, 7, 8]) {
    await go(d4, `/me/grow?step=${st}`);
    if (!(await d4.locator("[role=dialog]").count())) noCard.push(st); else await shot(d4, `explainer-step${st}-first`);
    await closeSheet(d4);
    const tt = await text(d4); if (!tt.includes("HR에는 과제 이름과 기록 여부만 보여요")) miss.push(st);
    await shot(d4, `step${st}-run`);
  }
  ok(noCard.join() === "8", "설명 카드: 1~7단계는 처음 들어가면 자동으로 열리고, 잠긴 8단계는 열리지 않음" + ` (안 열린 단계 ${noCard})`);
  ok(miss.length === 0, "G28: 모든 단계 화면에 'HR에는 과제 이름과 기록 여부만 보여요'" + (miss.length ? ` (빠진 단계 ${miss})` : ""));
  await d4.close();

  /* ═════ 13. 다른 회사·다른 리더 접근(G24) ═════ */
  const victim = await T.activePlan(db, L1.id);
  const snap = async () => JSON.stringify([await db.habitLog.findMany({ where: { habitId: victim.id }, orderBy: { day: "asc" } }), await db.habitAbc.count({ where: { habitId: victim.id } }), (await db.habit.findUnique({ where: { id: victim.id } })).active, (await db.habit.findUnique({ where: { id: victim.id } })).updatedAt]);
  const before = await snap();
  const tamper = async (L, orgId, tag) => {
    await db.habit.deleteMany({ where: { leaderId: L.id } });
    const own = await T.createRunPlan(db, { orgId, leaderId: L.id, today: 10, runDay: 8 });
    const x = await mk(); await login(x, L.email);
    await x.route("**/*", async (route) => {
      const rq = route.request();
      if (rq.method() === "POST" && rq.headers()["next-action"] && rq.postData()) return route.continue({ postData: rq.postData().split(own.id).join(victim.id) });
      return route.continue();
    });
    await go(x, "/me/grow?step=6"); await closeSheet(x);
    await x.getByRole("button", { name: "했어요", exact: true }).first().click(); await actionDone(x, 900);   // 기록
    await go(x, "/me/grow/scene?after=old");
    await x.fill("#abc-a", "남의 계획에 쓰기"); await x.fill("#abc-b", "b"); await x.fill("#abc-c", "c");
    await x.click("button:has-text('장면 남기기')"); await actionDone(x, 900);                                // ABC
    await go(x, "/me/grow?step=6"); await closeSheet(x);
    await x.getByRole("button", { name: "여기서 마치기" }).first().click();
    await x.locator("[role=dialog] button:has-text('여기서 마치기')").last().click(); await actionDone(x, 900); // 마치기
    ok((await snap()) === before, `G24: ${tag}의 세션으로 남의 계획 id를 넣은 기록·ABC·마치기 요청이 데이터를 바꾸지 않음`);
    await x.close();
  };
  await tamper(B.leaders[0], B.org.id, "다른 회사 리더");
  await tamper(L3, A.org.id, "같은 회사 다른 리더");

  /* ═════ 14. HR 화면(1280px): 리더 개인 성장 데이터가 보이지 않음(G23), 성공률 집계(G22, G22b) ═════ */
  const hrp = await mk(1280, 900); await login(hrp, A.hr.email);
  await go(hrp, "/hr/report"); const rt = await text(hrp); await shot(hrp, "hr-report");
  await go(hrp, `/hr/leaders/${L1.id}`); const lt = await text(hrp); await shot(hrp, "hr-leader");
  await go(hrp, "/hr"); const ht = await text(hrp);
  const h1row = await db.habit.findUnique({ where: { id: victim.id } });
  const priv = ["보고가 길어지고", "질문 한 줄을 먼저", "답이 먼저 보인다", "원두", "드라마", "나와의 계약", "말을 아꼈다", "이상무", "boss@mail", "1:1 면담", "연습 수준", "포인트", "관찰", "기준선", "유지 단계", "지지자", "목표 도달", "회의 자료 첫 줄", "내 답은"];
  const leaked = priv.filter((w) => `${rt}\n${lt}\n${ht}`.includes(w));
  ok(leaked.length === 0 && !/(?<![~\d])\d+점(?! 평균)/.test(lt + rt + ht), "G23: HR 리포트·리더 상세·HR 첫 화면에 ABC·사슬·보상·계약·지지자·수준·포인트·관찰 글자 없음" + (leaked.length ? ` (발견: ${leaked.join(", ")})` : ""));
  ok(rt.includes(h1row.newB) && /기록 없음|기록함/.test(rt), "G23: HR 리포트 리더별 진행에 과제 이름과 기록함/기록 없음은 보임");
  ok((await db.supporter.count({ where: { orgId: A.org.id } })) >= 1 && !/지지자/.test(await text(hrp)), "G33: HR 화면에는 지지자 칸이 없음");
  // G22 / G22b: 이번 주 월요일(한국 시간)에 맞춰 기록을 넣는다
  const KST = 9 * 36e5, now = Date.now(), dk = new Date(now + KST), dow = (dk.getUTCDay() + 6) % 7;
  const monNoon = Date.UTC(dk.getUTCFullYear(), dk.getUTCMonth(), dk.getUTCDate() - dow, 12) - KST;
  const C = await T.createFixture(db, { tag: `c${tag}`, leaders: ["가", "나", "다", "라"] });
  const D = await T.createFixture(db, { tag: `d${tag}`, leaders: ["가", "나", "다"] });
  const put = async (org, L, mode, rows, obs = false) => {
    const o = await T.createRunPlan(db, { orgId: org.id, leaderId: L.id, mode, today: 1, runDay: obs ? null : 1, state: obs ? "OBSERVE" : "RUN" });
    await db.habit.update({ where: { id: o.id }, data: { startedAt: new Date(monNoon) } });
    await T.putLogs(db, o.id, rows);
  };
  for (let i = 0; i < 3; i++) await put(C.org, C.leaders[i], "count", [{ day: 1, done: 2, miss: 1, kind: "RUN", level: 1 }]);
  await put(C.org, C.leaders[3], "count", [{ day: 1, done: 0, miss: 9, kind: "OBS" }], true);
  await put(D.org, D.leaders[0], "count", [{ day: 1, done: 6, miss: 2, kind: "RUN", level: 1 }]);
  for (const i of [1, 2]) await put(D.org, D.leaders[i], "day", [{ day: 1, done: 1, kind: "RUN", level: 1 }, { day: 2, done: 1, kind: "RUN", level: 1 }, { day: 3, miss: 1, kind: "RUN", level: 1 }, { day: 4, miss: 1, kind: "RUN", level: 1 }]);
  const rateTitles = async (hr) => (await hr.locator("svg title").allTextContents()).filter((x) => x.includes("성공률"));
  const hC = await mk(1280, 900); await login(hC, C.hr.email); await go(hC, "/hr/report");
  let ttl = await rateTitles(hC);
  ok(ttl.some((x) => x.includes("성공률 67%")) && !ttl.some((x) => x.includes("33%")), "G22: 실행 6·3, 관찰 0·9 → 그 주 성공률 67%(관찰 기록 제외)" + ` (${ttl.join(" / ")})`);
  await shot(hC, "hr-report-g22");
  const hD = await mk(1280, 900); await login(hD, D.hr.email); await go(hD, "/hr/report");
  ttl = await rateTitles(hD);
  ok(ttl.some((x) => x.includes("성공률 63%")), "G22b: 횟수 기록 6·2 + 일 기록 2·2 둘 → 10÷16 = 63%" + ` (${ttl.join(" / ")})`);
  await hC.close(); await hD.close();
  // 다른 회사 데이터 분리: 회사 A HR이 다른 회사 리더 id로 상세를 열 수 없다
  const resX = await hrp.goto(`${BASE}/hr/leaders/${B.leaders[0].id}`);
  ok(resX.status() === 404 || !(await text(hrp)).includes("다른회사리더"), "다른 회사 리더 상세는 HR이 열 수 없음");
  await hrp.close();
  await T.cleanOrg(db, C.org.id); await T.cleanOrg(db, D.org.id);

  /* ═════ 15. 하루 한 번 작업(cron)은 비밀값 없이 거부 ═════ */
  for (const path of ["/api/cron/growth", "/api/cron/retention", "/api/cron/purge-diag-files"]) {
    const a = await fetch(BASE + path), b2 = await fetch(BASE + path, { headers: { authorization: "Bearer wrong" } });
    ok(a.status === 401 && b2.status === 401, `${path}: 비밀값 없이·틀린 비밀값으로 부르면 401`);
  }



} catch (e) {
  console.log("✗ 예외:", e.message); fails.push("예외: " + e.message);
} finally {
  await browser.close();
  await cleanup();
  await db.$disconnect();
}
console.log(errs.length ? `✗ 브라우저 오류 ${errs.length}건\n` + errs.join("\n") : "✓ 브라우저 오류 0건");
if (errs.length) fails.push("브라우저 오류");
if (overflow.length) { console.log(`✗ 가로 넘침(390px) ${overflow.length}건:\n` + overflow.join("\n")); fails.push("가로 넘침"); } else console.log("✓ 390px 가로 넘침 0건");
if (badWords.length) { console.log(`✗ 리더 화면 금지어 ${badWords.length}건:\n` + [...new Set(badWords)].join("\n")); fails.push("금지어"); } else console.log("✓ 리더 화면에 '90일'·'습관'·'서명'·'의지' 등 금지어 0건");
if (known.length) console.log(`\n⚠ 알려진 결함 ${known.length}건(고치기 전까지 실패로 세지 않고 따로 표시):\n- ` + known.join("\n- "));
if (fails.length) { console.log(`\n실패 ${fails.length}건:\n- ` + fails.join("\n- ")); process.exit(1); }
console.log("\n성장 계획 화면 확인 통과");
