// 캡처: NODE_PATH=/opt/node-tools/node_modules node capture.js <출력 폴더>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const out = process.argv[2] || '/tmp/cf';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const go = async (file, w, h, name, full) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.goto('file://' + path.join(__dirname, file)); await p.waitForTimeout(400);
    await p.addStyleTag({ content: '*{animation:none!important}' });
    if (full) { const fh = await p.evaluate(() => document.documentElement.scrollHeight); await p.setViewportSize({ width: w, height: Math.max(h, fh) }); }
    await p.screenshot({ path: path.join(out, name) }); await p.close(); console.log(name);
  };
  for (const s of ['first','answered','helpful','reasons','sent','loading','error']) await go(`leader-coach-feedback.html?s=${s}`, 390, 844, `leader-${s}-390.png`, false);
  await go('overview.html', 1800, 900, 'coach-feedback-leader-overview.png', true);
  await go('hr-coach-feedback.html', 1280, 800, 'coach-feedback-hr-card-1280.png', true);
  await b.close();
})();
