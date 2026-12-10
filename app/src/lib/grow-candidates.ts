// 행동 고르기 후보(S0). 후보 문장은 우리가 쓴 은행(habits.ts)에서만 나온다. 순서는 설문 점수 개발 영역 순(진단 개발 영역 문장 반영은 아직).
import { leaderProfile } from "./profile";
import { HABITS } from "./habits";
import { DIM_KEYS, DIMS } from "./dims";

export async function candidatesFor(leaderId: string) {
  const p = await leaderProfile(leaderId);
  const order = p.dev.length ? [...p.dev.map((d) => d.dim), ...DIM_KEYS.filter((d) => !p.dev.some((x) => x.dim === d))] : DIM_KEYS;
  const cands = order.flatMap((d) => HABITS[d].map((x, k) => ({ ...x, dim: d, id: `${d}-${k}` }))).slice(0, 4).map((c) => {
    const ev = p.dev.find((d) => d.dim === c.dim);
    return { ...c, basis: ev ? `${DIMS[c.dim]} · 팀원 ${ev.others}점` : "" };
  });
  return { cands, hasEvidence: !p.empty };
}
