import { Top } from "@/components/lc/Top";
import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiReady } from "@/lib/ai";
import { chatGate } from "@/lib/ai-limits";
import { sendChat } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";
import { RateAnswer } from "@/components/lc/RateAnswer";
import { CHAT_FALLBACK } from "@/lib/chat-feedback";

const EX = ["다음 주에 성과가 낮은 팀장과 면담이 있어요. 어떻게 시작하죠?", "팀원들이 회의에서 의견을 안 내요.", "다른 부서와 일정 때문에 계속 부딪혀요."];

export default async function Coach({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const u = await requireLeader();
  const { m: notice } = await searchParams;
  const gate = await chatGate(u);
  // 최신 60개를 가져와 화면에는 오래된 것부터 보여 준다.
  const msgs = (await db.chatMessage.findMany({ where: { leaderId: u.id }, orderBy: { createdAt: "desc" }, take: 60, include: { feedback: { select: { helpful: true, reasons: true } } } })).reverse();
  const rated = await db.chatFeedback.count({ where: { leaderId: u.id } });
  return (
    <>
      <Top back="/me" title="AI 코칭" /><main>
      <p className={u.org.chatLogging ? "alert" : "okbox"} style={{ margin: "8px 0 12px" }}>답은 AI가 만들어요. {u.org.chatLogging ? "회사 정책에 따라 대화가 HR에 기록돼요." : "대화 내용은 HR에 공유되지 않아요."}</p>
      {!aiReady() && <p className="alert" style={{ marginBottom: 12 }}>AI 코치가 아직 연결되지 않았습니다. 관리자 설정이 끝나면 답변합니다.</p>}
      <div className="msgs" style={{ marginBottom: 14 }}>
        <div className="turn"><div className="m bot">{u.name}님, 안녕하세요. 받은 진단{u.org.useJd && u.jd ? "와 현재 역할" : ""}을 바탕으로 답해 드려요. 무엇이든 물어보세요.</div><div className="afoot"><span className="ai">AI 답변</span></div></div>
        {msgs.map((m) => {
          if (m.role === "me") return <div key={m.id} className="m mine">{m.text}</div>;
          const mm = m.text.match(/\n?근거:\s*(.+)\s*$/);
          const body = mm ? m.text.slice(0, mm.index).trim() : m.text;
          const ev = mm ? mm[1].split(/[,·]/).map((x) => x.trim()).filter((x) => x && x !== "없음") : [];
          const fallback = m.text === CHAT_FALLBACK;
          return (
            <div key={m.id} className="turn">
              <div className="m bot">{body}{ev.length > 0 && <div className="evid">{ev.map((x) => <span key={x}>근거 · {x}</span>)}</div>}</div>
              {!fallback && <div className="afoot"><span className="ai">AI 답변</span><RateAnswer id={m.id} initial={m.feedback ? (m.feedback.helpful ? "up" : "down") : null} initialReasons={m.feedback?.reasons ?? []} first={rated === 0} /></div>}
            </div>
          );
        })}
      </div>
      {msgs.length === 0 && <div className="stack" style={{ marginBottom: 12 }}>{EX.map((q) => <form key={q} action={sendChat}><input type="hidden" name="q" value={q} /><button className="btn gh sm" style={{ textAlign: "left", height: "auto", padding: "8px 12px" }}>{q}</button></form>)}</div>}
      {notice ? <p className="alert" role="status" style={{ marginBottom: 8 }}>{notice}</p>
        : !gate.ok ? <p className="alert" role="status" style={{ marginBottom: 8 }}>{gate.reason}</p>
        : gate.leftToday <= 5 ? <p className="sub" style={{ marginBottom: 8 }}>오늘 남은 질문 {gate.leftToday}번</p> : null}
      <form action={sendChat} className="row" style={{ flexWrap: "nowrap" }}>
        <input type="text" name="q" placeholder="무엇이든 물어보세요" required maxLength={2000} style={{ flex: 1 }} aria-label="질문" />
        <SubmitButton>보내기</SubmitButton>
      </form>
    </main></>
  );
}
