import ExcelJS from "exceljs";
import { aiJson } from "./ai";
import { DIMS, isDim } from "./dims";

export type Row = Record<string, string>;
// 열 역할: email/empno/name = 리더 찾기, <영역>:others / <영역>:self = 점수, cmt = 주관식, skip = 안 씀
export type Mapping = Record<string, string>;

function parseCsv(text: string): Row[] {
  const lines: string[][] = [];
  let cur: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { cur.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      cur.push(cell); cell = ""; if (cur.some((c) => c.trim())) lines.push(cur); cur = [];
    } else cell += ch;
  }
  cur.push(cell); if (cur.some((c) => c.trim())) lines.push(cur);
  const [head, ...rest] = lines;
  if (!head) return [];
  const h = head.map((x) => x.replace(/^﻿/, "").trim());
  return rest.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").trim()])));
}

async function parseXlsx(buf: ArrayBuffer): Promise<Row[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const head: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => (head[i] = String(c.text ?? "").trim()));
  const rows: Row[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const r: Row = {};
    head.forEach((k, i) => { if (k) r[k] = String(row.getCell(i).text ?? "").trim(); });
    if (Object.values(r).some((v) => v)) rows.push(r);
  });
  return rows;
}

export async function parseFile(name: string, buf: ArrayBuffer): Promise<Row[]> {
  if (/\.xlsx$/i.test(name)) return parseXlsx(buf);
  return parseCsv(new TextDecoder("utf-8").decode(buf));
}

const KW: [RegExp, string][] = [
  [/e-?mail|이메일|메일/i, "email"], [/사번|emp/i, "empno"], [/성명|이름|name/i, "name"],
  [/방향|비전|vision|전략/i, "dir"], [/성과|실행|책임|result|exec/i, "exec"], [/육성|코칭|개발|develop|coach/i, "grow"],
  [/협업|협력|collab|팀워크/i, "collab"], [/소통|경청|커뮤니|communi|listen/i, "comm"], [/변화|혁신|change/i, "change"],
  [/강점|개선|의견|코멘트|주관|comment|text/i, "cmt"],
];

export function guessMapping(cols: string[], rows: Row[]): Mapping {
  const m: Mapping = {};
  for (const c of cols) {
    const hit = KW.find(([re]) => re.test(c));
    let role = hit ? hit[1] : "skip";
    const numeric = rows.slice(0, 20).every((r) => !r[c] || !isNaN(Number(r[c])));
    if (isDim(role)) role = numeric ? `${role}:${/본인|self|자기/i.test(c) ? "self" : "others"}` : "cmt";
    m[c] = role;
  }
  return m;
}

export async function aiMapping(cols: string[], rows: Row[]): Promise<Mapping | null> {
  const sample = rows.slice(0, 3);
  const res = await aiJson<Mapping>(
    "너는 HR 데이터 정리 도우미다. 회사 리더십 진단 결과 파일의 열 이름과 예시 값을 보고 각 열의 역할을 정한다. JSON 객체 하나만 출력한다.",
    `역할 목록:
- email: 리더 이메일 / empno: 리더 사번 / name: 리더 이름
- <영역>:others = 팀원·타인 평균 점수, <영역>:self = 본인 점수. 영역은 ${Object.entries(DIMS).map(([k, v]) => `${k}(${v})`).join(", ")}
- cmt: 주관식 코멘트 / skip: 쓰지 않음
열 이름: ${JSON.stringify(cols)}
예시 행: ${JSON.stringify(sample)}
출력 형식: {"열 이름": "역할"}`,
  );
  if (!res) return null;
  const ok = (v: string) => ["email", "empno", "name", "cmt", "skip"].includes(v) || /^(dir|exec|grow|collab|comm|change):(self|others)$/.test(v);
  return Object.fromEntries(cols.map((c) => [c, ok(res[c]) ? res[c] : "skip"]));
}

// 점수를 5점 척도로 맞춘다(100점이면 /20, 7점이면 5/7배).
export function scaleOf(rows: Row[], mapping: Mapping) {
  const vals = rows.flatMap((r) => Object.entries(mapping).filter(([, v]) => v.includes(":")).map(([c]) => Number(r[c]))).filter((v) => !isNaN(v));
  const max = Math.max(0, ...vals);
  return max <= 5 ? 1 : max <= 7 ? 5 / 7 : max <= 10 ? 0.5 : 0.05;
}
