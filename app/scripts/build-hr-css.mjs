// HR 웹 v2 스타일 생성: docs/design/tokens.css + mockups-v2(mockup.css, hr-v2/hr-v2.css)를 .hv 아래로 좁히고
// scripts/hr-v2-extra.css(앱 전용 덧붙임: 옛 클래스 호환, 실제 입력)를 붙여 src/app/hr/hr-v2.css를 만든다.
// 손으로 고치지 말고 시안 CSS 또는 hr-v2-extra.css를 고친 뒤 다시 만든다: node scripts/build-hr-css.mjs
import { readFileSync, writeFileSync } from "node:fs";
const D = "/home/claude/Leader-Compass/docs/design/";
const files = [D + "tokens.css", D + "mockups-v2/mockup.css", D + "mockups-v2/hr-v2/hr-v2.css"];
const mapSel = (s) => {
  s = s.trim();
  if (s === "body" || s === "html" || s === ":root") return ".hv";
  if (s === "*") return ".hv, .hv *";
  return ".hv " + s;
};
function scope(css) {
  let out = "", i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) { out += css.slice(i); break; }
    const head = css.slice(i, open).trim();
    let d = 1, j = open + 1;
    while (j < css.length && d) { if (css[j] === "{") d++; else if (css[j] === "}") d--; j++; }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith("@media") || head.startsWith("@supports")) out += `${head}{${scope(body)}}\n`;
    else if (head.startsWith("@keyframes")) out += `${head}{${body}}\n`;
    else out += head.split(",").map(mapSel).join(", ") + `{${body}}\n`;
    i = j;
  }
  return out;
}
let all = "/* HR 웹 v2. scripts/build-hr-css.mjs가 만든 파일입니다. 손으로 고치지 마세요. */\n";
for (const f of files) {
  let c = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;/g, "");
  if (f.endsWith("tokens.css")) c = c.replace(/\/\* 공통 기본값 \*\/[\s\S]*$/, "");
  // 앱의 옛 전역 클래스(.bar .tabs .dl .me .line)와 이름이 겹치지 않게
  c = c.replace(/\.bar(?![-\w])/g, ".hbar").replace(/\.tabs(?![-\w])/g, ".htabs").replace(/\.dl(?![-\w])/g, ".dlist").replace(/\.me(?![-\w])/g, ".hme")
    .replace(/--line\s*:/g, "--hline:").replace(/var\(--line\)/g, "var(--hline)");
  all += scope(c);
}
all += readFileSync(new URL("./hr-v2-extra.css", import.meta.url), "utf8");
writeFileSync(new URL("../src/app/hr/hr-v2.css", import.meta.url), all);
console.log("ok", all.length);
