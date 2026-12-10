import Link from "next/link";
import { requireLeader } from "@/lib/auth";
import { logout } from "@/app/actions";
import { Top } from "@/components/lc/Top";

export default async function SettingsPage() {
  const u = await requireLeader();
  return (
    <>
      <Top back="/me" title="내 정보와 설정" />
      <main>
        <p className="t16 strong">{u.name}</p>
        <p className="t14 sub">{u.email}</p>
        <nav className="list" style={{ marginTop: "var(--s-24)" }}>
          <Link className="list-row" href="/me/settings/reminders">성장 계획 알림</Link>
          <Link className="list-row" href="/me#policy">진단 데이터 사용 안내 다시 보기</Link>
        </nav>
        <form action={logout} style={{ marginTop: "var(--s-32)" }}><button className="btn lg wide">로그아웃</button></form>
      </main>
    </>
  );
}
