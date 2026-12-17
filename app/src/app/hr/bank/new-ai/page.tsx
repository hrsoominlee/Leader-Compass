import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiReady } from "@/lib/ai";
import { aiFolderName, ensureBank } from "@/lib/bank";
import { GOAL_MAX_LEN, GOAL_MAX_LINES } from "@/lib/bank-gen";
import { AiItems } from "./AiItems";

export default async function NewAi() {
  const hr = await requireHR();
  await ensureBank(hr.orgId);
  const folders = await db.questionFolder.findMany({ where: { orgId: hr.orgId }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, name: true } });
  return (
    <>
      <div className="head">
        <div><p className="ctx">직무기술서 없이 측정할 것만으로 만들어요</p><h1>AI로 문항 만들기</h1></div>
        <div className="acts"><Link className="btn ghost" href="/hr/bank">문항 은행으로</Link></div>
      </div>
      <AiItems folders={folders} ready={aiReady()} hasPrinciples={!!hr.org.leaderPrinciples.trim()} defaultFolder={aiFolderName()} maxLines={GOAL_MAX_LINES} maxLen={GOAL_MAX_LEN} />
    </>
  );
}
