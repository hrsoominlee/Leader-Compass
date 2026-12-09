// 어떤 입력 경로든 이 6개 공통 영역으로 묶어 비교한다. cmt는 주관식 코멘트.
export const DIMS = {
  dir: "방향 제시",
  exec: "실행·성과",
  grow: "구성원 육성",
  collab: "협업",
  comm: "경청·소통",
  change: "변화 관리",
} as const;
export type Dim = keyof typeof DIMS;
export const DIM_KEYS = Object.keys(DIMS) as Dim[];
export const isDim = (d: string): d is Dim => d in DIMS;
export const dimLabel = (d: string) => (isDim(d) ? DIMS[d] : d === "cmt" ? "주관식" : d);

export const SOURCE_LABEL = { OWN: "자체 진단", AI: "AI 맞춤 문항", HR: "HR 문항" } as const;
export const SOURCE_COLOR = { OWN: "#2F6FDE", AI: "#7C5CE0", HR: "#E07A2E" } as const;
