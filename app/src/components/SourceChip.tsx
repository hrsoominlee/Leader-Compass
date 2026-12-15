import { SOURCE_COLOR, SOURCE_LABEL } from "@/lib/dims";
import type { Source } from "@prisma/client";
export function SourceChip({ s }: { s: Source }) {
  return <span className="chip" style={{ background: SOURCE_COLOR[s], color: "#fff" }}>{SOURCE_LABEL[s]}</span>;
}
