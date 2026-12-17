import { SOURCE_LABEL } from "@/lib/dims";
import type { Source } from "@prisma/client";
// 진단 방법 표시. 색 대신 테두리 태그(색은 상태·데이터에만 씁니다).
export function SourceChip({ s }: { s: Source }) {
  return <span className="tag">{SOURCE_LABEL[s]}</span>;
}
