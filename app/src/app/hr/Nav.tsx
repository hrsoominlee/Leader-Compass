"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { k: string; href: string; icon: string; label: string; count?: number; due?: boolean; match: (p: string) => boolean };

const starts = (...b: string[]) => (p: string) => b.some((x) => p === x || p.startsWith(x + "/"));

// 왼쪽 내비 묶음.
function groups(leaders: number, review: number): { t: string; items: Item[] }[] {
  return [
    { t: "", items: [
      { k: "home", href: "/hr", icon: "i-home", label: "대시보드", match: (p) => p === "/hr" },
      { k: "leaders", href: "/hr/leaders", icon: "i-people", label: "리더", count: leaders, match: starts("/hr/leaders") },
      { k: "diag", href: "/hr/import", icon: "i-doc", label: "진단 확인", count: review, due: true, match: starts("/hr/import", "/hr/diagnostics") },
    ] },
    { t: "설문", items: [
      { k: "bank", href: "/hr/bank", icon: "i-bank", label: "문항 은행", match: starts("/hr/bank") },
      { k: "surveys", href: "/hr/surveys", icon: "i-survey", label: "설문", match: starts("/hr/surveys") },
      { k: "pulse", href: "/hr/pulse", icon: "i-chat", label: "팀 펄스", match: starts("/hr/pulse") },
    ] },
    { t: "결과", items: [
      { k: "report", href: "/hr/report", icon: "i-report", label: "성과 리포트", match: starts("/hr/report") },
      { k: "usage", href: "/hr/usage", icon: "i-chat", label: "코칭 사용량", match: starts("/hr/usage") },
    ] },
    { t: "관리", items: [
      { k: "outbox", href: "/hr/outbox", icon: "i-mail", label: "보낸 메일", match: starts("/hr/outbox") },
      { k: "settings", href: "/hr/settings", icon: "i-gear", label: "설정", match: starts("/hr/settings") },
    ] },
  ];
}

const TITLE: [string, string][] = [
  ["/hr/leaders", "리더"], ["/hr/import", "진단 확인"], ["/hr/diagnostics", "진단 확인"], ["/hr/surveys", "설문"], ["/hr/pulse", "팀 펄스"],
  ["/hr/report", "성과 리포트"], ["/hr/bank", "문항 은행"], ["/hr/usage", "코칭 사용량"], ["/hr/outbox", "보낸 메일"], ["/hr/settings", "설정"],
];

export function SideNav({ orgName, leaders, review }: { orgName: string; leaders: number; review: number }) {
  const path = usePathname() || "/hr";
  const g = groups(leaders, review);
  return (
    <nav className="side" aria-label="HR 메뉴">
      <div className="brand">
        <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true"><path d="M1 8h26" stroke="#B6BFC9" strokeWidth="2" strokeLinecap="round" /><path d="M1 4v8M10 5v6M19 5v6M27 4v8" stroke="#8E99A6" strokeWidth="1.5" strokeLinecap="round" /><circle cx="20" cy="8" r="5" fill="#1B6676" stroke="#fff" strokeWidth="2" /></svg>
        Leader Compass
      </div>
      <div className="org"><span className="lg" aria-hidden="true">{orgName.slice(0, 1)}</span><span className="orgwho"><span className="strong">{orgName}</span><span className="fine">HR 관리자</span></span></div>
      {g.map((grp) => (
        <div key={grp.t || "main"}>
          {grp.t && <div className="grp">{grp.t}</div>}
          {grp.items.map((it) => {
            const on = it.match(path);
            return (
              <Link key={it.k} href={it.href} className={`it${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
                <i className={`ic s20 ${it.icon}`} />{it.label}
                {it.count ? <span className={`cnt${it.due ? " due" : ""}`}>{it.count}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="foot"><span className="row small sub"><i className="ic s16 i-shield" />육성 전용 · 평가에 쓰지 않음</span></div>
    </nav>
  );
}

export function Crumbs({ orgName }: { orgName: string }) {
  const path = usePathname() || "/hr";
  const cur = path === "/hr" ? "대시보드" : TITLE.find(([b]) => path === b || path.startsWith(b + "/"))?.[1] ?? "";
  return (
    <div className="path"><span>{orgName}</span><span className="sl">/</span><b>{cur}</b></div>
  );
}
