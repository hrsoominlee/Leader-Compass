"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const T = [["/me", "홈"], ["/me/profile", "내 프로필"], ["/me/grow", "성장 계획"], ["/me/coach", "AI 코칭"]];
export function Tabs() {
  const p = usePathname();
  return <nav className="tabs"><div>{T.map(([h, l]) => <Link key={h} href={h} className={p === h ? "on" : ""}>{l}</Link>)}</div></nav>;
}
