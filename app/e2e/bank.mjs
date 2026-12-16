// 문항 은행·설문에서 문항 고르기·코칭 사용량 화면 확인(HR 웹). 앱을 띄운 뒤: node e2e/bank.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3000";
const SHOTS = process.env.SHOTS || "/tmp/e2e-bank";
mkdirSync(SHOTS, { recursive: true });
const id = Date.now().toString(36);
const errs = [];
const ok = (c, m) => { if (!c) throw new Error("실패: " + m); console.log("✓", m); };

const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
p.on("pageerror", (e) => errs.push(e.message));
const rowTexts = () => p.$$eval("tbody td.qtext", (t) => t.map((x) => x.textContent));
const folderN = async (name) => Number(await p.locator(".folders a.fd", { hasText: name }).first().locator(".n").textContent());

await p.goto(`${BASE}/signup`);
await p.fill("#org", "은행 테스트 주식회사"); await p.fill("#name", "이HR"); await p.fill("#email", `bank-${id}@example.com`); await p.fill("#password", "password123");
await p.click("text=가입하고 시작하기"); await p.waitForURL("**/hr");
await p.goto(`${BASE}/hr/leaders`);
await p.fill("#name", "김도윤"); await p.fill("#email", `kim-${id}@example.com`); await p.fill("#title", "본부장"); await p.fill("#jd", "영업 조직 셋업");
await p.click("text=등록하고 초대 메일 보내기"); await p.waitForSelector(".okbox");

// 내비
await p.goto(`${BASE}/hr/bank`);
ok(await p.isVisible(".side a:has-text('문항 은행')") && await p.isVisible(".side a:has-text('코칭 사용량')"), "내비에 문항 은행·코칭 사용량");

// Q1 처음 열면 기본 문항 폴더 11개
await p.click(".folders a.fd:has-text('기본 문항')");
ok((await rowTexts()).length === 11 && (await folderN("기본 문항")) === 11, "처음 연 회사: 기본 문항 폴더, 문항 11개");

// Q6 폴더 만들기·같은 이름 거부
await p.click(".folders .fh summary"); await p.fill("#nf", "신임 팀장"); await p.click(".pop button:has-text('만들기')");
await p.waitForSelector("h2#fn:has-text('신임 팀장')"); ok(true, "폴더 만들기 → 그 폴더가 열림");
await p.click(".folders .fh summary"); await p.fill("#nf", "신임 팀장"); await p.click(".pop button:has-text('만들기')");
await p.waitForSelector(".alert"); ok((await p.textContent(".alert")).includes("같은 이름"), "같은 이름 폴더 거부");

// Q2·Q3 문항 추가(칸별 이유)
await p.click("a:has-text('문항 추가')"); await p.waitForSelector("[role=dialog]");
await p.fill("#qt", "짧아요"); await p.click("button:has-text('저장')");
await p.waitForSelector("[role=dialog] .err");
const errsTxt = await p.textContent("[role=dialog]");
ok(errsTxt.includes("영역을 골라 주세요") && errsTxt.includes("5~120자"), "영역 없음·문구 길이 오류가 칸 아래에 표시");
ok(await p.inputValue("#qt") === "짧아요", "오류가 나도 입력한 문구가 남음");
const t1 = `팀장은 의견이 갈릴 때 양쪽 이야기를 모두 듣는다 ${id}.`;
await p.fill("#qt", t1); await p.selectOption("#qd", "dir"); await p.click("button:has-text('저장')");
await p.waitForSelector(".okbox");
ok((await rowTexts()).some((x) => x.includes(t1)) && (await folderN("신임 팀장")) === 1, "문항 추가: 현재 폴더에 보이고 개수 +1");

// Q4 고치기
await p.click(`tr:has-text("${t1.slice(0, 12)}") td.more a`); await p.waitForSelector("[role=dialog]");
const t2 = `팀장은 팀원 의견이 갈리면 양쪽 이야기를 끝까지 듣는다 ${id}.`;
await p.fill("#qt", t2); await p.click("button:has-text('저장')"); await p.waitForSelector(".okbox");
ok((await rowTexts()).some((x) => x.includes(t2)), "문항 고치기");

// Q5 설문에 안 쓴 문항 삭제(대화상자 삭제)
await p.click(`tr:has-text("${t2.slice(0, 12)}") td.more a`); await p.waitForSelector("[role=dialog]");
await p.click("[role=dialog] button:has-text('삭제')"); await p.waitForSelector(".okbox");
ok(!(await rowTexts()).some((x) => x.includes(t2)) && (await folderN("신임 팀장")) === 0, "안 쓴 문항 삭제 → 목록에서 사라지고 개수 -1");

// Q7 3개 골라 다른 폴더로
await p.click(".folders a.fd:has-text('기본 문항')");
const boxes = p.locator("tbody td.cb input");
for (const i of [0, 1, 2]) await boxes.nth(i).check();
ok((await p.textContent(".selbar")).includes("3개 선택"), "선택 막대에 선택 개수");
await p.click(".selbar button:has-text('폴더로 옮기기')"); await p.click("[role=menu] button:has-text('신임 팀장')");
await p.waitForSelector(".okbox");
ok((await folderN("기본 문항")) === 8 && (await folderN("신임 팀장")) === 3, "3개 옮기기: 두 폴더 개수 3씩 바뀜");

// 폴더 이름 바꾸기
await p.click(".folders a.fd:has-text('신임 팀장')");
await p.click(".fhead summary:has-text('이름 바꾸기')"); await p.fill("#rn", "신임 팀장 과정"); await p.click(".pop button:has-text('바꾸기')");
await p.waitForSelector("h2#fn:has-text('신임 팀장 과정')"); ok(true, "폴더 이름 바꾸기");

// Q8·Q9 설문 만들기에서 은행 문항 고르기
await p.goto(`${BASE}/hr/surveys/new?source=HR`);
ok(await p.isDisabled(".pick button:has-text('이 문항으로 시작')"), "고른 문항이 없으면 시작 버튼 비활성");
await p.check("input[name=leader]");
await p.click(".pick nav button:has-text('신임 팀장 과정')");
await p.click(".pick button:has-text('이 폴더 전부 넣기')");
await p.click(".pick nav button:has-text('기본 문항')");
await p.locator(".pitem button:has-text('넣기')").first().click();
ok(/4개/.test(await p.textContent(".chosen .colh")), "폴더 전부 + 다른 폴더 1개 = 4개 고름");
await p.click(".pick button:has-text('이 문항으로 시작')"); await p.waitForURL(/\/hr\/surveys\/(?!new).+/);
const svUrl = p.url();
const qv = await p.$$eval("input[name^='q:'], textarea[name^='q:']", (v) => v.map((x) => x.value));
ok(qv.length === 4, `설문 상세에 고른 문항 4개 ${qv.length}`);
const usedText = qv[0];

// Q4 은행에서 고쳐도 설문은 그대로, Q10 쓴 설문 수
await p.goto(`${BASE}/hr/bank`);
await p.click(`tr:has-text("${usedText.slice(0, 14)}") td.more a`); await p.waitForSelector("[role=dialog]");
ok((await p.textContent("[role=dialog]")).includes("설문 1개에서 쓴 문항"), "쓴 문항 고치기 대화상자에 안내");
await p.fill("#qt", usedText.replace(/.$/, "") + " 수정.".replace(/^ /, " ")); await p.click("button:has-text('저장')"); await p.waitForSelector(".okbox");
await p.goto(svUrl);
const qv2 = await p.$$eval("input[name^='q:'], textarea[name^='q:']", (v) => v.map((x) => x.value));
ok(qv2[0] === usedText, "은행 문구를 고쳐도 이미 만든 설문은 그대로");

// Q5 쓴 문항 삭제: 확인 전에는 삭제 못 함
await p.goto(`${BASE}/hr/bank`);
await p.click(`tr:has-text("${usedText.slice(0, 12)}") td.more a`); await p.waitForSelector("[role=dialog]");
ok(await p.isDisabled("[role=dialog] button:has-text('삭제')"), "쓴 문항은 확인 체크 전까지 삭제 버튼 비활성");
await p.check("[role=dialog] .df input[type=checkbox]"); await p.click("[role=dialog] button:has-text('삭제')"); await p.waitForSelector(".okbox");
ok((await p.textContent(".okbox")).includes("이미 만든 설문은 바뀌지 않습니다"), "쓴 문항 삭제: 이미 만든 설문은 바뀌지 않는다는 안내");

// 목록 선택 막대 "설문에 넣기"(준비 중 설문에)
await p.click(".folders a.fd:has-text('기본 문항')");
await p.locator("tbody td.cb input").nth(4).check();
await p.click(".selbar button:has-text('설문에 넣기')"); await p.click("[role=menu] button[role=menuitem]");
await p.waitForURL(/\/hr\/surveys\/(?!new).+/);
ok((await p.$$eval("input[name^='q:'], textarea[name^='q:']", (v) => v.length)) >= 4, "선택 막대에서 준비 중 설문에 문항 넣기");

// Q6 폴더 지우기: 문항은 분류 안 됨으로
await p.goto(`${BASE}/hr/bank`);
const before = Number(await p.locator(".folders a.fd", { hasText: "모든 문항" }).locator(".n").textContent());
await p.click(".folders a.fd:has-text('신임 팀장 과정')");
await p.click(".fhead summary:has-text('폴더 지우기')"); await p.click(".pop button:has-text('폴더 지우기')");
await p.waitForSelector(".okbox");
const after = Number(await p.locator(".folders a.fd", { hasText: "모든 문항" }).locator(".n").textContent());
ok(before === after && (await folderN("분류 안 됨")) >= 1, "폴더 지우기: 문항은 분류 안 됨으로, 전체 개수 그대로");

// 검색
await p.goto(`${BASE}/hr/bank`); await p.fill("input[name=q]", "존재하지않는문구zz"); await p.press("input[name=q]", "Enter");
await p.waitForSelector("td.empty"); ok(true, "검색 결과 없음 안내");

// AI 문항 만들기 화면
await p.goto(`${BASE}/hr/bank/new-ai`);
ok(await p.isVisible("#goals") && await p.isVisible("text=사람 이름이나 회사 기밀은 적지 마세요"), "AI 문항 만들기 입력 화면과 안내");

// 코칭 사용량
await p.goto(`${BASE}/hr/usage`);
const ub = await p.textContent("body");
ok(ub.includes("리더 육성 지원용입니다. 많이 쓴 것이 좋은 리더라는 뜻이 아니며 평가에 쓰지 않습니다."), "사용량 화면에 고정 문구");
ok(ub.includes("김도윤") && ub.includes("회사 합계") && !/순위|우수|1위/.test(await p.textContent("main")), "리더 행과 회사 합계, 순위·우수 낱말 없음");
await p.selectOption("#per", "last"); await p.waitForURL(/p=last/);
ok((await p.textContent("main")).includes("지난 달"), "기간 바꾸기(지난 달)");
await p.click("th a:has-text('질문 수')"); await p.waitForURL(/sort=questions/); ok(true, "질문 수 정렬");

ok(errs.length === 0, `브라우저 오류 0건 ${errs.join(" | ")}`);
await b.close();
