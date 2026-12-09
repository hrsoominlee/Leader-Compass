// 와이어프레임 캡처: node capture.js [출력 폴더]
// 리더 390px, HR 1440px, deviceScaleFactor 2. 리더는 첫 화면(844)과 전체 길이 두 장.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || path.join(__dirname, 'png');
const shots = [
  ['leader-home', 390, 844], ['leader-diagnostics', 390, 844], ['leader-grow-today', 390, 844],
  ['hr-dashboard', 1440, 900], ['hr-diag-review', 1440, 900],
];
(async () => {
  const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [name, w, h] of shots) {
    if (!fs.existsSync(path.join(__dirname, name + '.html'))) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(__dirname, name + '.html'));
    await page.evaluate(() => document.fonts.ready);
    if (w < 500) await page.screenshot({ path: path.join(out, `${name}-390-first.png`) });
    // 전체 길이: 고정 요소(하단 탭)가 중간에 찍히지 않도록 창 높이를 문서 높이로 늘린 뒤 찍음
    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: w, height: Math.max(h, full) });
    await page.screenshot({ path: path.join(out, `${name}-${w}.png`) });
    await page.close();
  }
  await browser.close();
  console.log('saved to', out);
})();
