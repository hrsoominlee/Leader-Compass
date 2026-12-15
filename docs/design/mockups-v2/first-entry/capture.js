// 첫 진입 흐름 시안 캡처: NODE_PATH=/opt/node-tools/node_modules node capture.js <출력 폴더> [화면 id 일부]
// 리더 390px, deviceScaleFactor 2. 화면마다 전체 길이(<id>.png)와 첫 화면 844(<id>-first.png).
// 시트가 열린 화면은 첫 화면만 찍습니다. 끝에 overview.png(첫 화면을 라벨과 함께 바둑판으로)를 만듭니다.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.resolve(process.argv[2] || __dirname);
const only = process.argv[3] || '';
const SCREENS = [
  ['c-consent', '1 · 이용 안내·동의'],
  ['c-consent-log', '1 · 동의(회사가 대화 기록 켬)'],
  ['c-consent-error', '1 · 동의 저장 실패'],
  ['c-reconsent', '다시 동의 · 정책 바뀜'],
  ['d-multi', '2 · 진단 요약(진단 4개)'],
  ['d-scores-only', '2 · 주목 항목 없는 진단만'],
  ['d-anon', '2 · 360 팀원 익명 기준 미만'],
  ['d-loading', '2 · 불러오는 중'],
  ['p-pick', '3a · 행동 고르기(진단 근거)'],
  ['p-pick-nodiag', '3a · 결과지 확인 중(2단계 흐름)'],
  ['p-start', '3b · 상황·기록 방식 정하고 시작'],
  ['p-start-error', '3b · 빈도 안 고름'],
  ['h-day1', '도착 · 홈 관찰 1일째'],
  ['h-later', '홈 · 나중에 고르기'],
];
const SHEET = [];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const done = [];
  for (const [id, label] of SCREENS) {
    if (only && !id.includes(only)) continue;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(__dirname, 'first-entry.html') + '?s=' + id);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, `${id}-first.png`) });
    if (!SHEET.includes(id)) {
      const fh = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 390, height: Math.max(844, fh) });
      await page.screenshot({ path: path.join(out, `${id}.png`) });
    } else fs.copyFileSync(path.join(out, `${id}-first.png`), path.join(out, `${id}.png`));
    await page.close();
    done.push([id, label]);
    console.log(id);
  }
  if (!only) {
    const tiles = done.map(([id, label], i) => `<figure><figcaption><b>${String(i + 1).padStart(2, '0')}</b> ${label}<span>${id}</span></figcaption><img src="file://${path.join(out, id + '-first.png')}"></figure>`).join('');
    const html = `<html><head><meta charset="utf-8"><style>
      body{margin:0;padding:48px;background:#E9EDF1;font-family:Pretendard,sans-serif;color:#161A20}
      h1{font-size:40px;margin:0 0 8px} p{font-size:20px;margin:0 0 40px;color:#525C69}
      .g{display:grid;grid-template-columns:repeat(7,390px);gap:40px 32px}
      figure{margin:0} figcaption{font-size:18px;line-height:28px;margin-bottom:12px;font-weight:600}
      figcaption b{color:#26307F;margin-right:6px} figcaption span{display:block;font-size:13px;line-height:16px;color:#646F7B;font-weight:400}
      img{width:390px;display:block;border-radius:12px;box-shadow:0 4px 16px rgba(22,26,32,.12)}</style></head>
      <body><h1>리더 첫 진입 흐름 시안 · 동의 → 진단 요약 → 행동 고르기(약 3분)</h1><p>리더 앱 390px · 첫 화면 기준 · 2026-12-09 · 가상 데이터(세온물산, 정하린) · 기획: docs/design/2026-12-09-first-entry.md</p><div class="g">${tiles}</div></body></html>`;
    fs.writeFileSync(path.join(out, '_overview.html'), html);
    const page = await browser.newPage({ viewport: { width: 48 * 2 + 7 * 390 + 6 * 32, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto('file://' + path.join(out, '_overview.html'));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, 'overview.png'), fullPage: true });
    fs.unlinkSync(path.join(out, '_overview.html'));
    await page.close();
    console.log('overview.png');
  }
  await browser.close();
})();
