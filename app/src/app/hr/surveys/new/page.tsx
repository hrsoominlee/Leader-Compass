import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiReady } from "@/lib/ai";
import { bankForPicking } from "@/lib/bank";
import { BankPicker } from "./BankPicker";
import { createSurvey } from "../../actions";

export default async function NewSurvey({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const hr = await requireHR();
  const ai = (await searchParams).source === "AI";
  const leaders = await db.user.findMany({ where: { orgId: hr.orgId, role: "LEADER" }, orderBy: { name: "asc" } });
  const picking = ai ? null : await bankForPicking(hr.orgId);
  return (
    <>
      <h1>{ai ? "AI로 맞춤 문항 만들기" : "문항 직접 만들어 보내기"}</h1>
      <p className="sub">{ai ? "리더의 직무기술서(JD)와 회사가 바라는 리더상을 바탕으로 AI가 문항을 만듭니다. 다음 화면에서 읽고 고친 뒤 보냅니다." : "문항 은행에서 문항을 골라 설문을 시작하세요. 다음 화면에서 고치거나 더할 수 있습니다."}</p>
      {ai && !aiReady() && <p className="alert" style={{ marginBottom: 14 }}>AI 연결이 아직 설정되지 않아 기본 문항으로 시작합니다. 운영 환경에 AI 키를 넣으면 맞춤 문항이 만들어집니다.</p>}
      <form className="card" action={createSurvey}>
        <input type="hidden" name="source" value={ai ? "AI" : "HR"} />
        <label htmlFor="title">설문 이름 (비우면 자동)</label>
        <input id="title" name="title" type="text" />
        <label>받는 리더</label>
        {leaders.length === 0 ? <p className="mute">먼저 리더를 등록해 주세요.</p> : (
          <div className="chips" style={{ gap: 12 }}>
            {leaders.map((l) => <label key={l.id} style={{ margin: 0, fontWeight: 500, color: "var(--ink)" }}><input type="checkbox" name="leader" value={l.id} /> {l.name} <span className="mute">{l.title}</span>{ai && !l.jd && <span className="mute"> (JD 없음)</span>}</label>)}
          </div>
        )}
        {ai ? (
          <>
            <label htmlFor="jd">직무기술서(JD) — 비우면 첫 번째로 고른 리더의 JD를 씁니다</label>
            <textarea id="jd" name="jd" rows={5} />
            <p className="mute" style={{ marginTop: 6 }}>회사가 바라는 리더상: {hr.org.leaderPrinciples || "설정에서 넣을 수 있습니다."}</p>
          </>
        ) : (
          picking && <BankPicker data={picking} />
        )}
        {ai && <button className="btn" style={{ marginTop: 16 }}>AI로 문항 만들기</button>}
      </form>
    </>
  );
}
