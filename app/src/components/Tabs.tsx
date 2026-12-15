"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// 리더 앱 하단 탭(시안 v2: 오늘, 내 진단, 성장 계획, AI 코칭). 맨 아래 고정, 내용 하단 여백은 .app이 가진다.
const T: [string, string, string, (p: string) => boolean][] = [
  ["/me", "i-today", "오늘", (p) => p === "/me" || p.startsWith("/me/survey")],
  ["/me/profile", "i-diag", "내 진단", (p) => p.startsWith("/me/profile")],
  ["/me/grow", "i-grow", "성장 계획", (p) => p.startsWith("/me/grow")],
  ["/me/coach", "i-chat", "AI 코칭", (p) => p.startsWith("/me/coach")],
];
export function Tabs() {
  const p = usePathname();
  return (
    <nav className="tabbar" aria-label="주 메뉴">
      {T.map(([h, i, l, on]) => <Link key={h} href={h} className={on(p) ? "on" : ""} aria-current={on(p) ? "page" : undefined}><i className={`ic ${i}`} />{l}</Link>)}
    </nav>
  );
}
