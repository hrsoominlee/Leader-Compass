import { notFound } from "next/navigation";
import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";

// 회사 정책이 "대화 기록"일 때만 열린다. 리더 앱에도 기록 중임이 항상 표시된다.
export default async function LeaderChat({ params }: { params: Promise<{ id: string }> }) {
  const hr = await requireHR(); const { id } = await params;
  const l = await db.user.findFirst({ where: { id, orgId: hr.orgId, role: "LEADER" } });
  if (!l) notFound();
  if (!hr.org.chatLogging) return (<><h1>{l.name} · 코칭 대화</h1><div className="card" style={{ marginTop: 12 }}><p className="sub">회사 정책이 &quot;기록 안 함&quot;이라 대화를 볼 수 없습니다. 설정에서 바꿀 수 있고, 바꾸면 리더 앱에 기록 중임이 표시됩니다.</p></div></>);
  const msgs = await db.chatMessage.findMany({ where: { leaderId: l.id, logged: true }, orderBy: { createdAt: "asc" }, take: 200 });
  return (
    <>
      <h1>{l.name} · 코칭 대화</h1>
      <p className="sub" style={{ marginBottom: 14 }}>&quot;기록&quot; 정책이 켜져 있을 때 나눈 대화만 보입니다. 육성 목적 외에 쓰지 않습니다. <Link href={`/hr/leaders/${l.id}`}>리더로 돌아가기</Link></p>
      <div className="card msgs" style={{ background: "#F7F8FA" }}>
        {msgs.length === 0 && <p className="mute">아직 대화가 없습니다.</p>}
        {msgs.map((m) => <div key={m.id} className={`m ${m.role === "me" ? "mine" : "bot"}`}>{m.text}</div>)}
      </div>
    </>
  );
}
