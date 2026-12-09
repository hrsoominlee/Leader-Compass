import { db } from "./db";
import { DIMS, DIM_KEYS, Dim, SOURCE_LABEL } from "./dims";
import type { Source } from "@prisma/client";

export type DimScore = { dim: Dim; label: string; self: number | null; others: number | null; raters: number };
export type Profile = {
  sources: Source[];
  items: DimScore[];
  strong: DimScore[];
  dev: DimScore[];
  blind: DimScore[];
  comments: string[];
  empty: boolean;
};

const avg = (a: number[]) => (a.length ? Math.round((a.reduce((p, c) => p + c, 0) / a.length) * 10) / 10 : null);

// 리더가 받은 모든 결과(자체 진단, AI 문항 설문, HR 문항 설문)를 공통 6영역으로 합친다.
// 같은 출처에서 여러 번 받았으면 가장 최근 것만 쓴다.
export async function leaderProfile(leaderId: string, only?: Source): Promise<Profile> {
  const all = await db.leaderScore.findMany({ where: { leaderId, ...(only ? { source: only } : {}) }, orderBy: { createdAt: "desc" } });
  const latestRef: Partial<Record<Source, string>> = {};
  for (const s of all) latestRef[s.source] ??= s.refId;
  const scores = all.filter((s) => latestRef[s.source] === s.refId);
  const sources = Object.keys(latestRef) as Source[];
  const items: DimScore[] = DIM_KEYS.map((dim) => {
    const xs = scores.filter((s) => s.dim === dim);
    return {
      dim, label: DIMS[dim],
      self: avg(xs.map((x) => x.self).filter((v): v is number => v != null)),
      others: avg(xs.map((x) => x.others).filter((v): v is number => v != null)),
      raters: xs.reduce((p, c) => p + c.raters, 0),
    };
  });
  const withO = items.filter((x) => x.others != null);
  const strong = [...withO].sort((a, b) => b.others! - a.others!).slice(0, 2);
  const dev = [...withO].sort((a, b) => a.others! - b.others!).slice(0, 3);
  const blind = withO.filter((x) => x.self != null && x.self - x.others! >= 0.8).sort((a, b) => (b.self! - b.others!) - (a.self! - a.others!));
  const cm = await db.leaderComment.findMany({ where: { leaderId, ...(only ? { source: only } : {}) }, take: 12, orderBy: { id: "desc" } });
  return { sources, items, strong, dev, blind, comments: cm.map((c) => c.text), empty: withO.length === 0 };
}

export function profileText(p: Profile) {
  if (p.empty) return "아직 반영된 리더십 데이터가 없음.";
  return [
    `데이터 출처: ${p.sources.map((s) => SOURCE_LABEL[s]).join(", ")} (5점 척도, 본인 / 팀원 평균)`,
    p.items.filter((x) => x.others != null).map((x) => `${x.label} ${x.self ?? "-"} / ${x.others}`).join(", "),
    `강점: ${p.strong.map((x) => x.label).join(", ")} / 개발 영역: ${p.dev.map((x) => x.label).join(", ")}`,
    p.blind.length ? `본인과 팀원 인식 차이가 큰 영역: ${p.blind.map((x) => x.label).join(", ")}` : "",
    p.comments.length ? `팀원 코멘트(익명): ${p.comments.slice(0, 6).map((c) => `"${c}"`).join(" ")}` : "",
  ].filter(Boolean).join("\n");
}
