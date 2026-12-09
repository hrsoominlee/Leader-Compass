// 가상 진단 결과지 PDF 두 개를 만든다(사람·진단 이름 모두 가상). 로컬에서 한 번 돌려 결과를 커밋한다.
// 실행: NODE_PATH=<playwright가 있는 node_modules> node scripts/fixtures/make-fixtures.cjs
// 만든 뒤 pdftotext로 한글이 들어갔는지 확인하고, 그 텍스트를 같은 이름의 .txt로 저장한다(ai-check.ts의 대조용).
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const css = `body{font-family:"WenQuanYi Zen Hei","Noto Sans CJK KR","Noto Sans KR",sans-serif;font-size:12px;color:#222;margin:32px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4px 6px;text-align:left}.meta{color:#555}`;

const style = `<h1>마음결 리더십 스타일 진단 결과 보고서</h1>
<p class="meta">대상자: 한서윤 (가온물산 영업기획팀 팀장) · 실시일: 2026년 9월 · 이 보고서는 가상의 예시입니다.</p>
<h2>1. 척도별 점수 (100점 기준)</h2>
<table><tr><th>척도</th><th>점수</th><th>설명</th></tr>
<tr><td>방향 제시</td><td>82</td><td>목표와 우선순위를 분명하게 말하는 정도</td></tr>
<tr><td>실행 추진</td><td>88</td><td>마감을 지키고 일을 끝까지 밀어붙이는 정도</td></tr>
<tr><td>경청</td><td>41</td><td>상대 의견을 끝까지 듣고 되묻는 정도</td></tr>
<tr><td>위임</td><td>38</td><td>일을 맡기고 결과를 기다리는 정도</td></tr>
<tr><td>감정 조절</td><td>55</td><td>압박 속에서 말투와 표정을 고르게 유지하는 정도</td></tr></table>
<h2>2. 강점</h2>
<p>목표를 숫자로 정리해 팀에 빠르게 공유한다. 마감이 다가올수록 집중력이 높아지고 일정 관리가 꼼꼼하다.</p>
<h2>3. 개발이 필요한 부분</h2>
<p>회의에서 결론을 먼저 말해 팀원 의견이 나오기 전에 논의가 끝나는 경우가 있다. 중요한 보고서는 직접 다시 고쳐 쓰는 경향이 있어 팀원에게 일을 맡기는 폭이 좁다.</p>
<h2>4. 압박 상황에서 나타날 수 있는 행동</h2>
<p>일정이 밀리면 말이 짧아지고 지시가 많아진다. 진행 상황을 하루에 여러 번 확인한다.</p>`;

const r360 = `<h1>2026 가온물산 사내 360 피드백 결과</h1>
<p class="meta">대상자: 한서윤 팀장 · 실시: 2026년 11월 · 응답: 본인 1명, 팀원 6명, 상사 1명 · 이 보고서는 가상의 예시입니다.</p>
<h2>1. 영역별 평균 (5점 만점)</h2>
<table><tr><th>영역</th><th>본인</th><th>팀원 평균</th></tr>
<tr><td>목표 공유</td><td>4.2</td><td>4.4</td></tr>
<tr><td>일의 마무리</td><td>4.5</td><td>4.6</td></tr>
<tr><td>의견 듣기</td><td>4.0</td><td>2.9</td></tr>
<tr><td>성장 지원</td><td>3.8</td><td>3.1</td></tr>
<tr><td>칭찬과 인정</td><td>3.5</td><td>2.7</td></tr></table>
<h2>2. 주관식 의견 요약</h2>
<p>잘하는 점: 방향이 분명해서 무엇을 해야 하는지 헷갈리지 않는다. 바쁜 시기에도 일정을 놓치지 않는다.</p>
<p>바라는 점: 회의에서 말을 끝까지 들어 주면 좋겠다. 잘한 일을 알아봐 주는 말이 적다. 보고서를 다시 써 주기보다 어디를 고치면 되는지 알려 주면 좋겠다.</p>
<p>원문 코멘트(작성자 정민호): "마감 주간에는 질문하기가 어렵습니다."</p>`;

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, body] of [["style-report", style], ["feedback-360", r360]]) {
    await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`);
    const pdf = path.join(dir, `${name}.pdf`);
    await page.pdf({ path: pdf, format: "A4", printBackground: true });
    const txt = execFileSync("pdftotext", ["-layout", pdf, "-"]).toString("utf8");
    if (!/마음결|사내 360/.test(txt) || !/[가-힣]{20,}/.test(txt.replace(/\s/g, ""))) throw new Error(`${name}: PDF에서 한글을 읽지 못함`);
    fs.writeFileSync(path.join(dir, `${name}.txt`), txt);
    console.log(name, "ok", txt.length, "자");
  }
  await browser.close();
})();
