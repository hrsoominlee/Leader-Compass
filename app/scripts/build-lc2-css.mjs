import { readFileSync, writeFileSync } from "node:fs";
const D = "/home/claude/Leader-Compass/docs/design/";
const files = [D+"tokens.css", D+"mockups-v2/mockup.css", D+"mockups-v2/leader.css", D+"mockups-v2/growth/growth.css"];
const mapSel = (s) => {
  s = s.trim();
  if (s === "body" || s === "html") return ".lc2";
  if (s === ".app") return ".lc2.app";
  if (s === "*") return ".lc2, .lc2 *";
  if (s.startsWith(".app ")) return ".lc2.app " + s.slice(5);
  return ".lc2 " + s;
};
function scope(css) {
  let out = "", i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) { out += css.slice(i); break; }
    const head = css.slice(i, open).trim();
    // find matching close
    let d = 1, j = open + 1;
    while (j < css.length && d) { if (css[j] === "{") d++; else if (css[j] === "}") d--; j++; }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith("@media") || head.startsWith("@supports")) out += `${head}{${scope(body)}}\n`;
    else if (head.startsWith("@keyframes")) out += `${head}{${body}}\n`;
    else if (head === ":root") out += `:root{${body}}\n`;
    else out += head.split(",").map(mapSel).join(", ") + `{${body}}\n`;
    i = j;
  }
  return out;
}
let all = "/* 리더 앱 디자인 시스템 v2. docs/design/tokens.css + mockups-v2(mockup, leader, growth).css를 .lc2 아래로 좁혀 합친 것. 값은 토큰 변수만 씁니다. 손으로 고치지 말고 시안 CSS를 고친 뒤 다시 만듭니다(scripts/build-lc2-css.mjs). */\n";
for (const f of files) {
  let c = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;/g, "");
  if (f.endsWith("tokens.css")) c = c.replace(/\/\* 공통 기본값 \*\/[\s\S]*$/, "").replace(/\n\/\*.*$/, "");
  if (f.endsWith("growth.css")) c = c.replace(/\.bar(?![-\w])/g, ".kbar").replace(/\.dl(?![-\w])/g, ".dlist"); // 옛 화면의 .bar(점수 막대)·.dl(목록)과 이름이 겹치지 않게
  all += scope(c);
}
all += `
/* 앱 전용 덧붙임(시안에는 없는 실제 입력·전환) */
/* 입력 칸 ? 도움말(FieldHelp): 누르는 영역 44, 보이는 아이콘 16 */
.lc2 .fq-wrap{display:grid;gap:var(--s-8)}
.lc2 .fq-row{display:flex;align-items:center;gap:var(--s-4);min-height:var(--s-24)}
.lc2 .fq{width:var(--touch);height:var(--touch);margin:calc(-1 * var(--s-12)) calc(-1 * var(--s-12)) calc(-1 * var(--s-12)) calc(-1 * var(--s-8));display:inline-flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--n-500);padding:0;cursor:pointer;flex:none}
.lc2 .fq[aria-expanded="true"]{color:var(--b-700)}
.lc2 .fq-body{background:var(--n-50);border-radius:var(--r-4);padding:var(--s-8) var(--s-12);color:var(--n-700);font-weight:var(--w-regular)}
.lc2 .fq-body[hidden]{display:none}
.lc2 legend .fq{display:inline-flex;vertical-align:middle}
.lc2{font-family:var(--font);color:var(--n-900);background:var(--n-0);font-size:var(--t-16);line-height:var(--lh-16);word-break:keep-all;overflow-wrap:break-word}
.lc2 h1,.lc2 h2,.lc2 h3{margin:0;text-wrap:balance;letter-spacing:var(--track-title)}
.lc2 p{margin:0;text-wrap:pretty}
.lc2 label{margin:0;color:inherit;font-size:inherit;font-weight:inherit;display:block}
.lc2 :focus-visible{outline:2px solid var(--b-600);outline-offset:2px}
.lc2 button{font:inherit}
.lc2 .inp{width:100%;font:inherit;font-size:var(--t-16);color:var(--n-900);min-height:var(--touch);height:var(--touch)}
.lc2 textarea.inp{height:auto;padding:var(--s-8) var(--s-12);resize:vertical;line-height:var(--lh-16)}
.lc2 select.inp{appearance:auto}
.lc2 .inp:focus{outline:2px solid var(--b-600);outline-offset:-1px}
.lc2 button.btn,.lc2 a.btn{min-height:36px}
.lc2 button.btn.lg,.lc2 a.btn.lg{min-height:var(--touch)}
.lc2 .btn[disabled],.lc2 .recL[disabled]{cursor:not-allowed}
.lc2 .btn.danger{color:var(--err-600);background:var(--n-0);border-color:var(--n-300)}
.lc2 .choice{cursor:pointer;width:100%;text-align:left;font:inherit;color:inherit}
.lc2 .choice input{position:absolute;opacity:0;width:1px;height:1px}
.lc2 .choice:has(input:checked){border:2px solid var(--b-700);padding:calc(var(--s-16) - 1px)}
.lc2 .choice:has(input:checked) .rd{border:6px solid var(--b-700)}
.lc2 .choice:has(input:focus-visible){outline:2px solid var(--b-600);outline-offset:2px}
.lc2 .check input{position:absolute;opacity:0;width:1px;height:1px}
.lc2 .check .bx::after{content:"";width:6px;height:11px;border:solid var(--n-0);border-width:0 2px 2px 0;transform:rotate(45deg) translate(-1px,-1px);opacity:0}
.lc2 .check input:checked+.bx{background:var(--b-700);border-color:var(--b-700)}
.lc2 .check input:checked+.bx::after{opacity:1}
.lc2 .check input:focus-visible+.bx{outline:2px solid var(--b-600);outline-offset:2px}
.lc2 .check{cursor:pointer}
.lc2 .sw{border:0;cursor:pointer;padding:0}
.lc2 .toast{animation:lcin .18s ease-out}
@keyframes lcin{from{opacity:0;transform:translate(-50%,8px)}}
@media (prefers-reduced-motion:reduce){.lc2 .toast{animation:none}}
.lc2 .scrim{border:0;padding:0}
.lc2 .sheet{overflow-y:auto}
.lc2 .sheet.exs{height:auto;min-height:min(672px,92vh)}
.lc2 .rec,.lc2 .recL{cursor:pointer}
.lc2 .rec[aria-pressed=true]{background:var(--b-300);color:var(--b-900)}
.lc2 .rec[disabled]{opacity:.55;cursor:not-allowed}
.lc2 .hero .rec3 .rec{width:100%}
.lc2 .hero .none[disabled]{opacity:.7;cursor:not-allowed}
.lc2 .hero .none{cursor:pointer}
.lc2 .recL{width:100%}
.lc2 .list-row{background:none;border:0;border-bottom:var(--line);width:100%;text-align:left;font:inherit;cursor:pointer}
.lc2 details.pol{background:var(--n-0)}
.lc2 details.pol>summary{list-style:none;cursor:pointer;min-height:var(--touch);display:flex;align-items:center;gap:var(--s-8)}
.lc2 details.pol>summary::-webkit-details-marker{display:none}
.lc2 .pol .full{border-top:var(--line);padding-top:var(--s-12);margin-top:var(--s-8)}
.lc2 .pol .consent ul{padding-left:var(--s-16);color:var(--n-600)}
.lc2 .pol .consent h3{margin-top:var(--s-12);font-size:var(--t-16)}
.lc2 .sk-line{height:12px}
.lc2 .stepper .v{width:100%}
.lc2 .errbox{color:var(--err-600)}
.lc2 .more-cards{display:grid;gap:var(--s-12)}
.lc2 .cand{display:grid;gap:var(--s-8);padding:var(--s-16) 0;border-bottom:var(--line)}
.lc2 .cand.first{border-top:var(--line)}
.lc2 .gw .cell.ct{aspect-ratio:1}
.lc2 .gw .cell.ct.is-today{outline:2px solid var(--b-700);outline-offset:2px}
.lc2 details.fold>summary{list-style:none;cursor:pointer;min-height:var(--touch);display:flex;align-items:center}
.lc2 details.fold>summary::-webkit-details-marker{display:none}
.lc2 .hero .lnk{background:none;border:0;padding:0;cursor:pointer}
.lc2 .hero a.opt,.lc2 a.opt{text-decoration:none}
.lc2 .card{border:var(--line);border-radius:var(--r-12);padding:var(--s-16);margin-top:var(--s-16);background:var(--n-0)}
.lc2 .chip{display:inline-flex;align-items:center;height:24px;padding:0 var(--s-8);border-radius:var(--r-4);font-size:var(--t-12);font-weight:var(--w-strong);background:var(--b-50);color:var(--b-700)}
.lc2 .chip.gray{background:var(--n-100);color:var(--n-800)}
.lc2 .policy{background:var(--surface-quiet);border-radius:var(--r-8);padding:var(--s-12) var(--s-16);color:var(--n-800);font-size:var(--t-14);line-height:var(--lh-14)}
.lc2 .alert{background:var(--warn-50);border-radius:var(--r-8);padding:var(--s-12) var(--s-16);color:var(--n-900);font-size:var(--t-14);line-height:var(--lh-14)}
.lc2 .okbox{background:var(--ok-50);border-radius:var(--r-8);padding:var(--s-12) var(--s-16);color:var(--n-900);font-size:var(--t-14);line-height:var(--lh-14)}
.lc2 .stack>*+*{margin-top:var(--s-12)}
.lc2 button.sw{border:0;padding:0;cursor:pointer}
.lc2 .ptsline{display:flex;justify-content:space-between;gap:var(--s-12);padding:var(--s-12) var(--s-16);background:var(--surface-quiet);border-radius:var(--r-8)}
.lc2 .hero-empty{gap:var(--s-12)}
.lc2 .hero-empty .btn,.lc2 .hero .btn.inv{background:var(--n-0);color:var(--b-900);border:0}
.lc2 .hero .btn.ghostb{background:transparent;color:var(--n-0);border:0;box-shadow:inset 0 0 0 1px var(--b-300)}
.lc2 .tbl{width:100%;border-collapse:collapse}
.lc2 .tbl td,.lc2 .tbl th{padding:var(--s-12) 0;border-bottom:var(--line);text-align:left;font-weight:inherit}
.lc2 .tbl td:last-child,.lc2 .tbl th:last-child{text-align:right}

/* 내 진단(구조화 점수) 화면: 시안 leader-diagnostics */
.lc2 .dx-sum{padding:0 0 var(--s-16)}
.lc2 .dx-sec{padding-top:var(--s-32);scroll-margin-top:56px}
.lc2 .dx-sec+.dx-sec{margin-top:var(--s-16);border-top:8px solid var(--n-50);margin-left:calc(-1*var(--leader-pad));margin-right:calc(-1*var(--leader-pad));padding-left:var(--leader-pad);padding-right:var(--leader-pad)}
.lc2 .dx-head{display:grid;gap:var(--s-4);margin-bottom:var(--s-16)}
.lc2 .dx-notes{display:grid}
.lc2 .dx-nt{display:grid;grid-template-columns:1fr auto;gap:var(--s-4) var(--s-16);align-items:center;padding:var(--s-16) 0;border-bottom:var(--line)}
.lc2 .dx-nt:first-child{border-top:var(--line)}
.lc2 .dx-nt .what{display:grid;gap:var(--s-4);justify-items:start}
.lc2 .dx-nt .dxfig{text-align:right}
.lc2 .dx-synth{margin-top:var(--s-16);padding:var(--s-16);background:var(--surface-quiet);border-radius:var(--r-8);display:grid;gap:var(--s-8)}
.lc2 .dx-axis{position:relative;height:28px}
.lc2 .dx-axis .lab{position:absolute;top:0;font-size:var(--t-12);line-height:var(--lh-12);color:var(--n-600);transform:translateX(-50%);white-space:nowrap}
.lc2 .dx-axis .lab.edge0{transform:none}
.lc2 .dx-axis .lab.edge1{transform:translateX(-100%)}
.lc2 .dx-axis .ruler{position:absolute;left:0;right:0;top:14px;height:12px}
.lc2 .dx-axis .ruler .tick{top:2px}
.lc2 .dx-axis .ruler .track{display:none}
.lc2 .dx-rows{display:grid;border-top:var(--line)}
.lc2 .dx-r{display:grid;grid-template-columns:1fr auto;column-gap:var(--s-12);row-gap:var(--s-8);padding:var(--s-12) 0;border-bottom:var(--line)}
.lc2 .dx-r .name{display:grid;min-width:0}
.lc2 .dx-r .val{text-align:right;display:grid;justify-items:end;align-content:center}
.lc2 .dx-r .ruler{grid-column:1/-1}
.lc2 .dx-pc .dx-r,.lc2 .dx-axis-pc{display:grid;grid-template-columns:96px 1fr 72px;column-gap:var(--s-12);align-items:center}
.lc2 .dx-pc .dx-r{padding:var(--s-8) 0;min-height:52px}
.lc2 .dx-pc .dx-r .ruler{grid-column:2;grid-row:1}
.lc2 .dx-pc .dx-r .val{grid-column:3;grid-row:1}
.lc2 .dx-pc .dx-r .name{grid-column:1;grid-row:1}
.lc2 .dx-axis-pc>.dx-axis{grid-column:2}
.lc2 .dx-r.flag{background:var(--surface-quiet);margin:0 calc(-1*var(--s-8));padding-left:var(--s-8);padding-right:var(--s-8);border-radius:var(--r-4)}
.lc2 .dx-legend{display:flex;gap:var(--s-12);flex-wrap:wrap;align-items:center}
.lc2 .dx-legend span{display:inline-flex;gap:var(--s-4);align-items:center}
.lc2 .lg-dot{width:12px;height:12px;border-radius:50%;display:inline-block}
.lc2 .lg-dot.hollow{border:2px solid var(--d-700)}
.lc2 .lg-dot.fill{background:var(--d-compare)}
.lc2 .lg-dia{width:9px;height:9px;transform:rotate(45deg);border:2px solid var(--n-700);display:inline-block;margin:0 2px}
.lc2 .dx-foot{padding:var(--s-32) 0 var(--s-16);display:grid;gap:var(--s-8)}
.lc2 .dx-ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lc2 .dx-type{display:flex;align-items:baseline;gap:var(--s-12);margin-bottom:var(--s-8)}
.lc2 .dx-list{margin:0;padding-left:var(--s-16);display:grid;gap:var(--s-4)}
.lc2 .dx-rank{display:grid;grid-template-columns:48px 1fr;gap:var(--s-12);align-items:baseline}
`;
writeFileSync("/home/claude/Leader-Compass/app/src/app/lc2.css", all);
console.log(all.length);
