import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash, type SP } from "@/components/Flash";
import { addHrAdmin, saveSettings } from "../actions";

export default async function Settings({ searchParams }: { searchParams: SP }) {
  const hr = await requireHR(); const sp = await searchParams; const o = hr.org;
  const admins = await db.user.findMany({ where: { orgId: o.id, role: "HR" } });
  return (
    <>
      <h1>설정</h1>
      <p className="sub">{o.name}의 운영 원칙입니다.</p>
      <Flash {...sp} />
      <form className="card" action={saveSettings}>
        <h2>운영 원칙</h2>
        <label htmlFor="principles">회사가 리더에게 바라는 점 (AI 맞춤 문항과 코칭에 쓰입니다)</label>
        <textarea id="principles" name="principles" rows={3} defaultValue={o.leaderPrinciples} placeholder="예: 결론보다 이유를 먼저 말하고, 구성원이 스스로 판단할 기회를 줍니다." />
        <label htmlFor="minRaters">익명 기준: 팀원 응답이 몇 명 이상일 때 결과를 열까요? (3~10)</label>
        <input id="minRaters" name="minRaters" type="text" inputMode="numeric" defaultValue={o.minRaters} style={{ maxWidth: 120 }} />
        <label style={{ fontWeight: 500, color: "var(--ink)" }}><input type="checkbox" name="useJd" defaultChecked={o.useJd} /> 코칭에 직무기술서(JD) 반영</label>
        <label style={{ fontWeight: 500, color: "var(--ink)" }}><input type="checkbox" name="chatLogging" defaultChecked={o.chatLogging} /> 코칭 대화를 HR이 볼 수 있게 기록 (켜면 리더 앱에 항상 표시됩니다. 권장: 끔)</label>
        <p className="okbox" style={{ marginTop: 12 }}>육성 전용: 진단 결과, 설문 응답, 코칭 데이터는 리더 육성에만 씁니다. 평가·보상·승진 판단에 쓰지 않습니다.</p>
        <button className="btn" style={{ marginTop: 14 }}>저장</button>
      </form>
      <div className="card">
        <h2>HR 관리자</h2>
        <ul style={{ paddingLeft: 18, marginBottom: 10 }}>{admins.map((a) => <li key={a.id}>{a.name} <span className="mute">{a.email}{!a.passwordHash && " · 초대 수락 대기"}</span></li>)}</ul>
        <form action={addHrAdmin} className="grid2">
          <div><label htmlFor="an">이름</label><input id="an" name="name" type="text" required /></div>
          <div><label htmlFor="ae">이메일</label><input id="ae" name="email" type="email" required /></div>
          <button className="btn gh" style={{ width: "fit-content" }}>HR 관리자 초대</button>
        </form>
      </div>
    </>
  );
}
