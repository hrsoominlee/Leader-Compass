import "../lc2.css";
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
      <div className="lc2 app" style={{ paddingBottom: "var(--s-48)" }}>
        <header className="top"><span className="mark">Leader Compass</span></header>
        <main>
          <h1 className="t22" style={{ marginTop: "var(--s-8)" }}>{u.name}님, 시작하기 전에 확인해 주세요</h1>
          <div className="block" style={{ marginTop: "var(--s-24)" }}>
            <ConsentText org={u.org} />
            <form action={consent}><button className="btn primary lg wide" style={{ marginTop: "var(--s-16)" }}>동의하고 시작하기</button></form>
            <form action={logout}><button className="btn lg wide">동의하지 않고 나가기</button></form>
          </div>
        </main>
      </div>
    );
  }
  return (
    <div className="lc2 app">
      {children}
      {/* 육성 전용 원칙과 대화 기록 정책: 화면 맨 아래 한 줄. 누르면 동의 때 본 안내 전체. 고정 배너로 내용을 가리지 않는다. */}
      <footer style={{ padding: "0 var(--leader-pad)", marginTop: "var(--s-32)" }}>
        <details className="pol" id="policy">
          <summary className="t12 sub"><span>{policyLine(u.org)}</span><span className="link" style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>안내 보기</span></summary>
          <div className="full t14"><ConsentText org={u.org} /></div>
        </details>
      </footer>
      <Tabs />
    </div>
  );
}
