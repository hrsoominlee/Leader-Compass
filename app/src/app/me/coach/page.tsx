import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiReady } from "@/lib/ai";
import { sendChat } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";

const EX = ["다음 주에 성과가 낮은 팀장과 면담이 있어요. 어떻게 시작하죠?", "팀원들이 회의에서 의견을 안 내요.", "다른 부서와 일정 때문에 계속 부딪혀요."];

export default async function Coach() {
  const u = await requireLeader();
  const msgs = await db.chatMessage.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "asc" }, take: 60 });
  return (
    <>
      <h1>AI 코칭</h1>
      <p className={u.org.chatLogging ? "alert" : "okbox"} style={{ margin: "8px 0 12px" }}>{u.org.chatLogging ? "회사 정책에 따라 이 대화는 HR에 기록됩니다." : "이 대화는 회사(HR)에 공유되지 않습니다."}</p>
      {!aiReady() && <p className="alert" style={{ marginBottom: 12 }}>AI 코치가 아직 연결되지 않았습니다. 관리자 설정이 끝나면 답변합니다.</p>}
      <div className="msgs" style={{ marginBottom: 14 }}>
        <div className="m bot">{u.name}님, 안녕하세요. 내 리더십 결과{u.org.useJd && u.jd ? "와 현재 역할" : ""}을 바탕으로 코칭해 드려요. 요즘 어떤 상황이 고민이세요?</div>
        {msgs.map((m) => <div key={m.id} className={`m ${m.role === "me" ? "me" : "bot"}`}>{m.text}</div>)}
      </div>
      {msgs.length === 0 && <div className="stack" style={{ marginBottom: 12 }}>{EX.map((q) => <form key={q} action={sendChat}><input type="hidden" name="q" value={q} /><button className="btn gh sm" style={{ textAlign: "left", height: "auto", padding: "8px 12px" }}>{q}</button></form>)}</div>}
      <form action={sendChat} className="row" style={{ flexWrap: "nowrap" }}>
        <input type="text" name="q" placeholder="고민되는 상황을 적어 주세요" required style={{ flex: 1 }} aria-label="질문" />
        <SubmitButton>보내기</SubmitButton>
      </form>
    </>
  );
}
