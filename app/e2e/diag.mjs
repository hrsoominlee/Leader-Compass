// 구조화 진단 화면 확인: HR 확인 표(값 고치기·확인함·확정)와 리더 내 진단(확정된 점수만, 가림, 육성 전용)
// 한결테크(가상) 데이터를 새로 만든 뒤(showcase-seed, diag-ui-seed) 확인한다. 앱을 띄운 뒤 node e2e/diag.mjs
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error("실패: " + m); console.log("✓", m); };
const run = (c) => execSync(c, { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8", maxBuffer: 1 << 24 });
const L = JSON.parse(run("npx tsx scripts/showcase-seed.ts").trim().split("\n").pop());
const { hdsId } = JSON.parse(run("npx tsx scripts/diag-ui-seed.ts").trim().split("\n").pop());
const b = await chromium.launch();
const login = async (mail, vp) => { const p = await (await b.newContext({ viewport: vp })).newPage(); await p.goto(`${BASE}/login`); await p.fill("#email", mail); await p.fill("#password", L.password); await p.click("button:has-text('로그인')"); await p.waitForLoadState("networkidle"); return p; };

const hr = await login(L.hr, { width: 1280, height: 900 });
await hr.goto(`${BASE}/hr/diagnostics/${hdsId}`);
ok(await hr.isVisible("th:has-text('척도')") && await hr.isVisible("text=Skeptical") && await hr.isVisible("text=결과지에서 못 찾음"), "HR 확인 표: 척도·값·구간·근거, 빠진 척도 표시");
ok(await hr.isVisible("button:has-text('확정하고 리더에게 보이기')[disabled]"), "신뢰도 낮음이 남으면 확정 버튼 막힘");
// 값 고치기
await hr.fill("input[aria-label='Bold 값']", "91"); await hr.press("input[aria-label='Bold 값']", "Enter"); await hr.waitForSelector("text=고쳤습니다");
ok(await hr.isVisible("text=HR 수정 · AI 92"), "값 고치기: AI 원래 값 표시");
// 확인함 표시(남은 줄 모두)
const rem = () => hr.locator("button[aria-label$='결과지와 맞아요']");
for (let i = 0; i < 6; i++) { const n = await rem().count(); if (!n) break; await rem().first().click(); await hr.waitForFunction((k) => document.querySelectorAll("button[aria-label$='결과지와 맞아요']").length < k, n); await hr.waitForLoadState("networkidle"); }
ok(!(await hr.isVisible("button:has-text('확정하고 리더에게 보이기')[disabled]")), "확인함 처리 뒤 확정 가능");
await hr.check("input[name=acceptMissing]");
await hr.click("button:has-text('확정하고 리더에게 보이기')"); await hr.waitForSelector("text=이제 리더 앱에 보입니다");
ok(await hr.isVisible("text=확인함 · 리더에게 보임"), "HR 확정");

const lp = await login(L.yoon, { width: 390, height: 844 });
await lp.goto(`${BASE}/me/profile`); await lp.waitForSelector("#notes", { timeout: 90000 });
const t = await lp.textContent("body");
ok(t.includes("Hogan HDS") && t.includes("Hogan MVPI") && t.includes("사내 360 리더십 서베이") && t.includes("ENTJ"), "리더 내 진단: HDS·MVPI·사내 360·MBTI 점수 표시");
ok(t.includes("주목 항목") && t.includes("진단 점수는 내 성장을 돕는 데만 쓰고"), "주목 항목과 육성 전용 안내");
ok(!t.includes("Bold 91"), "윤도현 화면에 다른 리더(한서윤) 진단 없음");
const hanP = await login(L.han, { width: 390, height: 844 });
await hanP.goto(`${BASE}/me/profile`); await hanP.waitForSelector("#dg-sec, section.dx-sec", { timeout: 90000 });
ok((await hanP.textContent("body")).includes("Hogan HDS"), "한서윤 화면에는 확정한 HDS 점수가 보임");
await b.close();
