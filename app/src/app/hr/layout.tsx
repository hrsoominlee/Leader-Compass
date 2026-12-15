import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { logout } from "../actions";

export default async function HRLayout({ children }: { children: React.ReactNode }) {
  const u = await requireHR();
  return (
    <div className="hr">
      <nav>
        <div className="org"><b>{u.org.name}</b><span className="mute">{u.name} · HR 관리자</span></div>
        <Link href="/hr">대시보드</Link>
        <Link href="/hr/leaders">리더</Link>
        <Link href="/hr/import">진단 결과 불러오기</Link>
        <Link href="/hr/surveys">설문</Link>
        <Link href="/hr/pulse">팀 펄스</Link>
        <Link href="/hr/report">성과 리포트</Link>
        <Link href="/hr/outbox">보낸 메일</Link>
        <Link href="/hr/settings">설정</Link>
        <form action={logout} style={{ marginTop: "auto" }}><button className="btn gh sm">로그아웃</button></form>
      </nav>
      <main>{children}</main>
    </div>
  );
}
