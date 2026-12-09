// 시안 캡처: NODE_PATH=/opt/node-tools/node_modules node capture.js <출력 폴더> [파일 이름 일부]
// 리더 390px(첫 화면 844 + 전체 길이), HR 1280px·1440px(첫 화면 + 전체 길이), deviceScaleFactor 2.
// 상태 변형(?state=)은 리더 첫 화면, HR 1280 첫 화면으로 찍습니다.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || path.join(__dirname, 'png');
const only = process.argv[3] || '';
const L = [390], H = [1280, 1440];
const screens = [
  ['leader-home', L, ['empty', 'loading', 'error', 'anon']],
  ['leader-diagnostics', L, ['empty', 'loading', 'anon']],
  ['leader-grow-today', L, ['empty', 'error']],
  ['hr-dashboard', H, ['empty', 'loading', 'anon']],
  ['hr-diag-review', H, ['loading', 'error']],
];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const shot = async (name, w, h, state, full) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(__dirname, name + '.html') + (state ? '?state=' + state : ''));
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: '*{animation:none!important}' });
    if (full) {
      // 고정 요소가 중간에 찍히지 않도록 창 높이를 문서 높이로 늘린 뒤 찍음
      const fh = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: w, height: Math.max(h, fh) });
    }
    const file = `${name}${state ? '--' + state : ''}-${w}${full ? '-full' : ''}.png`;
    await page.screenshot({ path: path.join(out, file) });
    await page.close();
    console.log(file);
  };
  for (const [name, widths, states] of screens) {
    if (only && !name.includes(only)) continue;
    const mobile = widths[0] < 500, h = mobile ? 844 : 900;
    for (const w of widths) { await shot(name, w, h, '', false); await shot(name, w, h, '', true); }
    for (const s of states) await shot(name, widths[0], h, s, false);
  }
  await browser.close();
})();
