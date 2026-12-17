import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { logout } from "../actions";
import { SideNav, Crumbs } from "./Nav";
import "./hr-v2.css";

export default async function HRLayout({ children }: { children: React.ReactNode }) {
  const u = await requireHR();
  const [leaders, review] = await Promise.all([
    db.user.count({ where: { orgId: u.orgId, role: "LEADER" } }),
    db.diagnostic.count({ where: { orgId: u.orgId, status: "REVIEW" } }),
  ]);
  return (
    <div className="hv">
      <div className="shell">
        <SideNav orgName={u.org.name} leaders={leaders} review={review} />
        <div className="main">
          <header className="hbar">
            <Crumbs orgName={u.org.name} />
            <span className="who-me"><span className="small sub">{u.name}</span>
              <form action={logout}><button className="btn ghost sm">로그아웃</button></form></span>
          </header>
          <main className="page">{children}</main>
        </div>
      </div>
    </div>
  );
}
