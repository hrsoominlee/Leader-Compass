// 행동 고르기 후보(S0). 후보 문장은 우리가 쓴 은행(habits.ts)에서만 나온다.
// 순서: HR이 확인한 진단의 개발 영역(구조화 주목 항목의 영역, 줄글 개발 영역은 낱말 규칙) + 설문 개발 영역을 영역별 근거 수로 센다.
// 근거 수가 많은 영역 먼저, 같으면 최근 진단 먼저. 근거 없는 영역은 기본 순서로 뒤에 붙는다. 모든 조회는 회사(orgId)와 리더로 거른다.
import { leaderProfile } from "./profile";
import { HABITS } from "./habits";
import { DIM_KEYS, DIMS, isDim, type Dim } from "./dims";
import { leaderDiagnostics } from "./diag-scores";

// 개발 영역 문장 → 공통 6영역(낱말 규칙). 맞는 영역이 없으면 null.
const RULES: [Dim, RegExp][] = [
  ["grow", /육성|코칭|위임|맡기|맡겨|성장|멘토|피드백|권한/],
  ["comm", /경청|소통|듣|공감|의견|묻/],
  ["collab", /협업|협력|조율|팀워크|부서|동료/],
  ["change", /변화|혁신|도전|새로운|유연/],
  ["dir", /방향|비전|목표 제시|우선순위|전략/],
  ["exec", /실행|성과|결과|책임|마감|추진/],
];
export const dimOfText = (t: string): Dim | null => RULES.find(([, re]) => re.test(t))?.[0] ?? null;

type Ev = { dim: Dim; diag: string; text: string; at: string };

async function diagEvidence(orgId: string, leaderId: string): Promise<Ev[]> {
  const ds = await leaderDiagnostics(orgId, leaderId);
  const out: Ev[] = [];
  for (const d of ds) {
    const at = d.takenOn || (d.confirmedAt ? d.confirmedAt.toISOString().slice(0, 7) : "");
    if (d.legacySummary) {
      for (const t of d.legacySummary.devAreas) { const dim = dimOfText(t); if (dim) out.push({ dim, diag: d.name, text: t, at }); }
    } else {
      for (const s of d.signals) {
        if (s.category !== "development") continue;
        const dim = s.dim && isDim(s.dim) ? s.dim : dimOfText(s.scaleLabel);
        if (dim) out.push({ dim, diag: d.name, text: s.scaleLabel, at });
      }
    }
  }
  return out;
}

export async function candidatesFor(leaderId: string, orgId: string) {
  const [p, evs] = await Promise.all([leaderProfile(leaderId), diagEvidence(orgId, leaderId)]);
  const stat = DIM_KEYS.map((dim) => {
    const de = evs.filter((e) => e.dim === dim);
    const sv = p.dev.find((d) => d.dim === dim);
    return { dim, n: de.length + (sv ? 1 : 0), at: de.reduce((m, e) => (e.at > m ? e.at : m), ""), de, sv };
  });
  const order = [...stat].sort((a, b) => b.n - a.n || (b.at > a.at ? 1 : b.at < a.at ? -1 : 0) || DIM_KEYS.indexOf(a.dim) - DIM_KEYS.indexOf(b.dim));
  // 영역에서 은행 후보를 한 개씩 번갈아 꺼내지 않고 순서대로 꺼내 4개를 채운다.
  const cands = order.flatMap((s) => HABITS[s.dim].map((x, k) => ({ ...x, dim: s.dim, id: `${s.dim}-${k}` }))).slice(0, 4).map((c) => {
    const s = stat.find((x) => x.dim === c.dim)!;
    const e = [...s.de].sort((a, b) => (b.at > a.at ? 1 : -1))[0];
    const basis = e ? `${e.diag} · 개발 영역 '${e.text}'` : s.sv ? `${DIMS[c.dim]} · 팀원 ${s.sv.others}점` : "";
    return { ...c, basis };
  });
  return { cands, hasEvidence: cands.length > 0 && cands[0].basis !== "" };
}
