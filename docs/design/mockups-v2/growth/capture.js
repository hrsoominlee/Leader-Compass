// 성장 계획 시안 캡처: NODE_PATH=/opt/node-tools/node_modules node capture.js <출력 폴더> [화면 id 일부]
// 리더 390px, deviceScaleFactor 2. 화면마다 전체 길이(<id>.png)와 첫 화면 844(<id>-first.png).
// 시트가 열린 화면은 첫 화면만 찍습니다. 끝에 overview.png(첫 화면을 라벨과 함께 바둑판으로)를 만듭니다.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.resolve(process.argv[2] || __dirname);
const only = process.argv[3] || '';
const SCREENS = [
  ['h-observe', '홈 · 관찰 중'],
  ['h-practice', '홈 · 실행 중'],
  ['h-blocked', '홈 · 2주 연속 미달 카드'],
  ['h-maint', '홈 · 유지 단계'],
  ['h-check', '홈 · 마친 뒤 4주 확인'],
  ['h-check-wobble', '홈 · 확인: 흔들렸어요'],
  ['s1-mode', 'S1 · 기록 방식·상황 시각'],
  ['s2-observe-day', 'S2 · 관찰(일 기록)'],
  ['s2-observe-count', 'S2 · 관찰(횟수 기록)'],
  ['s4-target', 'S4 · 목표 추천과 고치기'],
  ['s4-reward', 'S4 · 보상 메뉴와 칭찬 한 줄'],
  ['s5-contract', 'S5 · 계약 이대로 시작하기'],
  ['s6-day', 'S6 · 실행(일 기록)'],
  ['s6-count', 'S6 · 실행(횟수 기록)'],
  ['s6-praise-day', 'S6 · 했어요 뒤 칭찬 토스트(일)'],
  ['s6-praise-count', 'S6 · +1 뒤 칭찬 토스트(횟수)'],
  ['s6-levelup', 'S6 · 수준 올리기 제안'],
  ['s6-blocked', 'S6 · 2주 미달: 둘 중 고르기'],
  ['s6-reward', 'S6 · 주간 보상 받기'],
  ['s4-supporter', 'S4 · 지지자(회사 메일 경고)'],
  ['s4-supporter-hr', 'S4 · 지지자(HR 계정 거부)'],
  ['s4-supporter-consent', 'S4 · 지지자 동의'],
  ['s4-supporter-status', 'S4 · 지지자 상태'],
  ['settings-reminder', '설정 · 알림'],
  ['sr-restart', 'SR · 같은 계획 다시 시작'],
];
const SHEET = ['s6-reward', 's6-praise-day', 's6-praise-count'];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const done = [];
  for (const [id, label] of SCREENS) {
    if (only && !id.includes(only)) continue;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(__dirname, 'growth.html') + '?s=' + id);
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
      .g{display:grid;grid-template-columns:repeat(6,390px);gap:40px 32px}
      figure{margin:0} figcaption{font-size:18px;line-height:28px;margin-bottom:12px;font-weight:600}
      figcaption b{color:#26307F;margin-right:6px} figcaption span{display:block;font-size:13px;line-height:16px;color:#646F7B;font-weight:400}
      img{width:390px;display:block;border-radius:12px;box-shadow:0 4px 16px rgba(22,26,32,.12)}</style></head>
      <body><h1>성장 계획 화면 시안 · 기획서 2판</h1><p>리더 앱 390px · 첫 화면 기준 · 2026-12-10 · 가상 데이터(세온물산, 정하린, 한도윤, 김민서)</p><div class="g">${tiles}</div></body></html>`;
    fs.writeFileSync(path.join(out, '_overview.html'), html);
    const page = await browser.newPage({ viewport: { width: 48 * 2 + 6 * 390 + 5 * 32, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto('file://' + path.join(out, '_overview.html'));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, 'overview.png'), fullPage: true });
    fs.unlinkSync(path.join(out, '_overview.html'));
    await page.close();
    console.log('overview.png');
  }
  await browser.close();
})();
