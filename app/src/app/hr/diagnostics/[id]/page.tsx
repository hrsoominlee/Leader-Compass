import Link from "next/link";
import { notFound } from "next/navigation";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { KIND_LABEL } from "@/lib/diagnostics";
import { Flash, type SP } from "@/components/Flash";
import { hrDiagnostic } from "@/lib/diag-scores";
import { confirmDiagnostic, deleteDiagnostic, saveDiagnostic } from "../../actions";
import { StructuredReview } from "./Structured";

export default async function DiagReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const hr = await requireHR(); const { id } = await params; const sp = await searchParams;
  // 구조화 진단(척도별 점수)은 표 화면, 이전 방식(줄글 요약) 진단은 아래 옛 화면.
  const sd = await hrDiagnostic(hr.orgId, id);
  if (!sd) notFound();
  if (sd.instrument && !sd.legacy) {
    return (
      <>
        <Flash {...sp} />
        <StructuredReview d={sd} filter={typeof sp.f === "string" && ["need", "edited"].includes(sp.f) ? sp.f : ""} />
      </>
    );
  }
  const d = await db.diagnostic.findFirst({ where: { id, orgId: hr.orgId }, include: { leader: true } });
  if (!d) notFound();
  const done = d.status === "CONFIRMED";
  return (
    <>
      <p className="mute"><Link href={`/hr/leaders/${d.leaderId}`}>← {d.leader.name}</Link></p>
      <h1>{d.name}</h1>
      <p className="sub">{d.leader.name} · {KIND_LABEL[d.kind]}{d.fileName ? ` · ${d.fileName}` : ""} · {done ? <span className="chip ok">확인됨 · 리더 앱에 보임</span> : <span className="chip warn">확인 전 · 리더에게 안 보임</span>}</p>
      <Flash {...sp} />
      <form action={confirmDiagnostic} className="card">
        <input type="hidden" name="id" value={d.id} />
        <p className="note" style={{ marginBottom: 10 }}>결과지에 적힌 내용과 맞는지 보고, 틀린 곳만 고쳐 주세요. 한 줄에 하나씩 적습니다. 결과지에 없는 내용은 넣지 않습니다.</p>
        <div className="grid2" style={{ gap: 10 }}>
          <div><label htmlFor="n">진단 이름</label><input id="n" name="name" type="text" defaultValue={d.name} /></div>
          <div><label htmlFor="t">받은 시기</label><input id="t" name="takenOn" type="text" placeholder="2026-03" defaultValue={d.takenOn} /></div>
        </div>
        <label htmlFor="s">강점</label><textarea id="s" name="strengths" rows={4} defaultValue={d.strengths.join("\n")} />
        <label htmlFor="v">개발 영역</label><textarea id="v" name="devAreas" rows={4} defaultValue={d.devAreas.join("\n")} />
        <label htmlFor="r">리스크 (압박 상황에서 나올 수 있는 행동)</label><textarea id="r" name="risks" rows={3} defaultValue={d.risks.join("\n")} />
        <label htmlFor="dd">결과지 주요 내용 (AI 코칭 근거로만 씀)</label><textarea id="dd" name="detail" rows={5} defaultValue={d.detail} />
        <div className="row" style={{ marginTop: 14, justifyContent: "flex-start", gap: 8 }}>
          <button className="btn">{done ? "고친 내용 저장" : "확인했어요. 리더에게 보이기"}</button>
          {!done && <button className="btn gh" formAction={saveDiagnostic}>임시 저장</button>}
        </div>
      </form>
      {/* 지우기는 되돌릴 수 없으니 저장 버튼과 떨어진 오른쪽 아래에 두고, 화면 안에서 한 번 더 묻는다. */}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <details className="confirm" id="delete-diag" style={{ maxWidth: 460 }}>
          <summary className="btn danger sm" style={{ marginLeft: "auto" }}>이 진단 지우기</summary>
          <form action={deleteDiagnostic} className="box danger">
            <input type="hidden" name="id" value={d.id} />
            <p>{d.leader.name}님의 &lsquo;{d.name}&rsquo; 진단을 지울까요? {done ? "리더 앱에서도 바로 사라지고, " : ""}되돌릴 수 없습니다.</p>
            <button className="btn danger solid sm">지우기</button>
          </form>
        </details>
      </div>
    </>
  );
}
