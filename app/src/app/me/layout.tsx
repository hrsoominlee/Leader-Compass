import { requireLeader } from "@/lib/auth";
import { Tabs } from "@/components/Tabs";
import { ConsentText, policyLine } from "@/components/ConsentText";
import { logout } from "../actions";
import { consent } from "./actions";
import { needsConsent } from "@/lib/consent";

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const u = await requireLeader();
  if (needsConsent(u)) {
    return (
      <div className="me">
        <div className="brand"><i />Leader Compass</div>
        <h1>{u.name}님, 시작하기 전에 확인해 주세요</h1>
        <div className="card" style={{ marginTop: 14 }}>
          <ConsentText org={u.org} />
          <form action={consent}><button className="btn full" style={{ marginTop: 16 }}>동의하고 시작하기</button></form>
          <form action={logout}><button className="btn gh full" style={{ marginTop: 8 }}>동의하지 않고 나가기</button></form>
        </div>
      </div>
    );
  }
  return (
    <div className="me">
      <div className="top"><div className="brand" style={{ margin: 0 }}><i />Leader Compass</div><form action={logout}><button className="btn gh sm">로그아웃</button></form></div>
      {/* 모든 화면 공통: 육성 전용 원칙과 대화 기록 정책. 누르면 동의 때 본 안내 전체를 다시 본다. */}
      <details className={`policy pbar${u.org.chatLogging ? " logged" : ""}`} id="policy">
        <summary><span>{policyLine(u.org)}</span><span className="more">안내 보기</span></summary>
        <div className="full"><ConsentText org={u.org} /></div>
      </details>
      {children}
      <Tabs />
    </div>
  );
}
