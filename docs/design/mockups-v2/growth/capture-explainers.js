// 방법 설명 시안 캡처(2026-12-10): NODE_PATH=/opt/node-tools/node_modules node capture-explainers.js [출력 폴더]
// 리더 390px, deviceScaleFactor 2. <id>-first.png(첫 화면 844)와 <id>.png(전체 길이, 시트 화면은 첫 화면과 같음).
// 끝에 explainers-overview.png(첫 화면 바둑판). 기존 capture.js 화면과 overview.png는 건드리지 않습니다.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.resolve(process.argv[2] || __dirname);
const SCREENS = [
  ['ex-entry', '단계 이름 옆 ? · 용어 점선 밑줄'],
  ['ex-s2-1', '2단계 설명 카드 1/3'],
  ['ex-s2-2', '2단계 설명 카드 2/3'],
  ['ex-s2-3', '2단계 설명 카드 3/3'],
  ['ex-s4-1', '4단계 설명 카드 1/3'],
  ['ex-term', '용어 시트 · 기준선'],
  ['ex-guide', '성장 계획 안내'],
  ['ex-guide-terms', '성장 계획 안내 · 용어 풀이'],
];
const SHEET = ['ex-s2-1', 'ex-s2-2', 'ex-s2-3', 'ex-s4-1', 'ex-term'];
const SCROLL = { 'ex-guide-terms': '#terms' };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [id] of SCREENS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(__dirname, 'growth.html') + '?s=' + id);
    await page.evaluate(() => document.fonts.ready);
    if (SCROLL[id]) await page.evaluate(sel => { const el = document.querySelector(sel); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 16); }, SCROLL[id]);
    await page.screenshot({ path: path.join(out, `${id}-first.png`) });
    if (SHEET.includes(id) || SCROLL[id]) fs.copyFileSync(path.join(out, `${id}-first.png`), path.join(out, `${id}.png`));
    else {
      const fh = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 390, height: Math.max(844, fh) });
      await page.screenshot({ path: path.join(out, `${id}.png`) });
    }
    await page.close();
    console.log(id);
  }
  const tiles = SCREENS.map(([id, label], i) => `<figure><figcaption><b>${String(i + 1).padStart(2, '0')}</b> ${label}<span>${id}</span></figcaption><img src="file://${path.join(out, id + '-first.png')}"></figure>`).join('');
  const html = `<html><head><meta charset="utf-8"><style>
    body{margin:0;padding:48px;background:#E9EDF1;font-family:Pretendard,sans-serif;color:#161A20}
    h1{font-size:40px;margin:0 0 8px} p{font-size:20px;margin:0 0 40px;color:#525C69}
    .g{display:grid;grid-template-columns:repeat(4,390px);gap:40px 32px}
    figure{margin:0} figcaption{font-size:18px;line-height:28px;margin-bottom:12px;font-weight:600}
    figcaption b{color:#26307F;margin-right:6px} figcaption span{display:block;font-size:13px;line-height:16px;color:#646F7B;font-weight:400}
    img{width:390px;display:block;border-radius:12px;box-shadow:0 4px 16px rgba(22,26,32,.12)}</style></head>
    <body><h1>성장 계획 방법 설명 시안</h1><p>단계 설명 카드 · ? 다시 보기 · 용어 풀이 · 성장 계획 안내 · 리더 앱 390px · 2026-12-10 · 예시 리더는 가상(오세진 팀장, 세온물산)</p><div class="g">${tiles}</div></body></html>`;
  fs.writeFileSync(path.join(out, '_ex_overview.html'), html);
  const page = await browser.newPage({ viewport: { width: 48 * 2 + 4 * 390 + 3 * 32, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(out, '_ex_overview.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, 'explainers-overview.png'), fullPage: true });
  fs.unlinkSync(path.join(out, '_ex_overview.html'));
  await browser.close();
  console.log('explainers-overview.png');
})();
