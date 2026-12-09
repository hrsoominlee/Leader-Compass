import { requireLeader } from "@/lib/auth";
import { Tabs } from "@/components/Tabs";
import { logout } from "../actions";
import { consent } from "./actions";
import { needsConsent } from "@/lib/consent";

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const u = await requireLeader();
  if (needsConsent(u)) {
    return (
      <div className="me">
        <div className="brand"><i />Leader Compass</div>
        <h1>{u.name}님, 시작하기 전에</h1>
        <div className="card" style={{ marginTop: 14 }}>
          <h3>이 앱은 이렇게 씁니다</h3>
          <ul style={{ paddingLeft: 18, color: "var(--sub)" }} className="stack">
            <li>{u.org.name}이 준비한 리더십 진단·설문 결과를 바탕으로 코칭합니다.</li>
            <li>결과와 코칭 내용은 <b>육성에만</b> 씁니다. 평가·보상·승진 판단에 쓰지 않습니다.</li>
            <li>팀원 응답은 {u.org.minRaters}명 이상 모였을 때만, 누가 답했는지 알 수 없게 합쳐서 보여 드립니다.</li>
            <li>AI 코칭 대화는 {u.org.chatLogging ? "회사 정책에 따라 HR이 볼 수 있게 기록됩니다." : "회사(HR)에 공유되지 않습니다."}</li>
          </ul>
          <form action={consent}><button className="btn full" style={{ marginTop: 16 }}>확인했어요, 시작하기</button></form>
        </div>
      </div>
    );
  }
  return (
    <div className="me">
      <div className="top"><div className="brand" style={{ margin: 0 }}><i />Leader Compass</div><form action={logout}><button className="btn gh sm">로그아웃</button></form></div>
      {children}
      <Tabs />
    </div>
  );
}
