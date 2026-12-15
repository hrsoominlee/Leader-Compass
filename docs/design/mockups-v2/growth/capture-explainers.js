// 단계 설명 카드 시안 캡처(2026-12-10 수정: 수민님이 A 단계 설명 카드만 선택).
// NODE_PATH=/opt/node-tools/node_modules node capture-explainers.js [출력 폴더]
// 리더 390px, deviceScaleFactor 2. <id>-first.png(첫 화면 844). ex-entry는 전체 길이 <id>.png도.
// 끝에 explainers-overview.png(? 진입 + 8단계 카드 첫 장)와 explainers-s2.png(ex-entry, 2단계 카드 3장 나란히).
// 캡처하며 점검: 카드 본문 2줄 이하, 낱말 풀이 줄마다 1줄, 시트 안 넘침.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.resolve(process.argv[2] || __dirname);
const COUNTS = { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 2, 8: 3 };
const NAMES = { 1: '목표 정하기', 2: '관찰하기', 3: '패턴 찾기', 4: '계획 세우기', 5: '자기 계약', 6: '실행·기록', 7: '재발 대비', 8: '유지·종료' };
const SCREENS = [['ex-entry', '단계 이름 옆 ? (다시 보기)']];
for (const n of Object.keys(COUNTS)) for (let k = 1; k <= COUNTS[n]; k++) SCREENS.push([`ex-s${n}-${k}`, `${n}단계 ${NAMES[n]} ${k}/${COUNTS[n]}`]);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const problems = [];
  for (const [id] of SCREENS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.join(__dirname, 'growth.html') + '?s=' + id);
    await page.evaluate(() => document.fonts.ready);
    const chk = await page.evaluate(() => {
      const r = [];
      const b = document.querySelector('#exb'); if (b && b.getBoundingClientRect().height > 26 * 2 + 2) r.push('본문 3줄 이상');
      document.querySelectorAll('.dfn dd').forEach(d => { if (d.getBoundingClientRect().height > 22 + 2) r.push('낱말 2줄: ' + d.textContent); });
      const s = document.querySelector('.exs'); if (s && s.scrollHeight > s.clientHeight + 1) r.push('시트 넘침 ' + (s.scrollHeight - s.clientHeight) + 'px');
      document.querySelectorAll('.fig').forEach(f => { if (f.scrollWidth > f.clientWidth + 1 || f.scrollHeight > f.clientHeight + 1) r.push('그림 넘침'); });
      return r;
    });
    if (chk.length) problems.push(id + ': ' + chk.join(', '));
    await page.screenshot({ path: path.join(out, `${id}-first.png`) });
    if (id === 'ex-entry') {
      const fh = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 390, height: Math.max(844, fh) });
      await page.screenshot({ path: path.join(out, `${id}.png`) });
    }
    await page.close();
  }
  console.log(problems.length ? '점검 걸림:\n' + problems.join('\n') : '점검 통과: 본문 2줄 이하, 낱말 1줄, 넘침 없음');
  const label = Object.fromEntries(SCREENS);
  const sheet = async (file, ids, cols, title, sub) => {
    const tiles = ids.map((id, i) => `<figure><figcaption><b>${String(i + 1).padStart(2, '0')}</b> ${label[id]}<span>${id}</span></figcaption><img src="file://${path.join(out, id + '-first.png')}"></figure>`).join('');
    const html = `<html><head><meta charset="utf-8"><style>
      body{margin:0;padding:48px;background:#E9EDF1;font-family:Pretendard,sans-serif;color:#161A20}
      h1{font-size:40px;margin:0 0 8px} p{font-size:20px;margin:0 0 40px;color:#525C69}
      .g{display:grid;grid-template-columns:repeat(${cols},390px);gap:40px 32px}
      figure{margin:0} figcaption{font-size:18px;line-height:28px;margin-bottom:12px;font-weight:600}
      figcaption b{color:#26307F;margin-right:6px} figcaption span{display:block;font-size:13px;line-height:16px;color:#646F7B;font-weight:400}
      img{width:390px;display:block;border-radius:12px;box-shadow:0 4px 16px rgba(22,26,32,.12)}</style></head>
      <body><h1>${title}</h1><p>${sub}</p><div class="g">${tiles}</div></body></html>`;
    const tmp = path.join(out, '_sheet.html');
    fs.writeFileSync(tmp, html);
    const page = await browser.newPage({ viewport: { width: 48 * 2 + cols * 390 + (cols - 1) * 32, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto('file://' + tmp);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, file), fullPage: true });
    await page.close();
    fs.unlinkSync(tmp);
    console.log(file);
  };
  const SUB = '리더 앱 390px · 2026-12-10 · 예시 리더는 가상(오세진 팀장, 세온물산)';
  await sheet('explainers-overview.png', ['ex-entry', ...Object.keys(COUNTS).map(n => `ex-s${n}-1`)], 3,
    '단계 설명 카드 시안', `? 다시 보기 + 8단계 카드 첫 장 · ${SUB}`);
  await sheet('explainers-s2.png', ['ex-entry', 'ex-s2-1', 'ex-s2-2', 'ex-s2-3'], 4,
    '2단계 관찰하기 설명 카드', `? 진입 + 카드 3장 · ${SUB}`);
  await browser.close();
})();
